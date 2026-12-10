import { getTurso, ensureOnce } from './_turso.js'
import { requireUser, ownUserId, isAdminUser, getAuthUser } from './_auth.js'
import { getActivePromo } from './_promo.js'
import { PAYPAL_API, PLAN_MAP, activatePremium } from './_paypal-export.js'
import { APP_PLANS, resolveCoupon, MIN_CHARGE_CLP, creditApplies, LIFETIME_MONTHS } from './_tienda.js'
import { S3Client, GetObjectCommand } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { handleBooks, fulfillBookOrder, getUpgradeCredit, markCreditUsed, guestEmail } from './_books.js'
import { handleRegalo } from './_regalos.js'
import { syncPlaySubscription, verifyPlayLifetime, acknowledgePlayPurchase, PLAY_LIFETIME } from './_play-billing.js'
import { Resend } from 'resend'

const ACCESS_TOKEN = process.env.MP_ACCESS_TOKEN || 'APP_USR-7082707557004383-062820-0010b807284702f3c66366d196d3cefa-3123324373'

// PayPal can't charge CLP, so in-app PayPal orders use these regular USD prices (promo discount applied on top).
const PAYPAL_USD = { '1m': 32.99, '3m': 60.99, 'life': 141.99, '6m': 59.99, '1y': 99.99 } // CLP / 920, a .99

async function paypalToken() {
  const { PAYPAL_CLIENT_ID, PAYPAL_CLIENT_SECRET } = process.env
  if (!PAYPAL_CLIENT_ID || !PAYPAL_CLIENT_SECRET) return null
  const r = await fetch(`${PAYPAL_API}/v1/oauth2/token`, {
    method: 'POST',
    headers: {
      'Authorization': `Basic ${Buffer.from(`${PAYPAL_CLIENT_ID}:${PAYPAL_CLIENT_SECRET}`).toString('base64')}`,
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    body: 'grant_type=client_credentials'
  })
  if (!r.ok) return null
  return (await r.json()).access_token
}

// Precios de planes: api/_tienda.js
const PLANS = {
  ...Object.fromEntries(APP_PLANS.map(p => [p.id, { title: `EUNACOM Examen - ${p.name} Premium`, price: p.price }])),
  'offer': { title: 'Oferta Última Semana - 1 Mes', price: 5000 }
}

// Precio final de un plan: el mayor entre cupón de email (?discount, verificado), promo admin y
// cupón de redes (SHORTS20); después se descuenta lo pagado en libros los últimos 7 días.
// Email coupon (?discount=30|40|50): valid only if we emailed it to this user, and only for a while
// after the email.
const EMAIL_DISCOUNT_DAYS = { 30: 3, 40: 8, 50: 3 } // 30 %: cupón del día 4, vence en 72 h (los 40/50 % ya no se mandan; valen para correos antiguos)
async function emailDiscount(db, userId, discount) {
  const pct = [30, 40, 50].includes(Number(discount)) ? Number(discount) : 0
  if (!pct || !userId) return { percent: 0, expiresAt: null, expired: false }
  const r = await db.execute({
    sql: `SELECT MAX(sent_at) AS sent_at FROM email_campaign_logs WHERE user_id = ? AND campaign_type = ?`,
    args: [userId, `discount_${pct}`]
  }).catch(() => ({ rows: [] }))
  const sentAt = r.rows?.[0]?.sent_at
  if (!sentAt) return { percent: 0, expiresAt: null, expired: false }
  const sent = new Date(String(sentAt).replace(' ', 'T') + (String(sentAt).includes('Z') ? '' : 'Z'))
  const expires = new Date(sent.getTime() + EMAIL_DISCOUNT_DAYS[pct] * 86400000)
  if (Number.isNaN(expires.getTime()) || expires < new Date()) return { percent: 0, expiresAt: null, expired: true }
  return { percent: pct, expiresAt: expires.toISOString(), expired: false }
}

async function planPricing(db, { userId, planId, discount, coupon, via }) {
  const plan = PLANS[planId]
  const requestedPct = (await emailDiscount(db, userId, discount)).percent
  let promo = await getActivePromo(db)
  if (promo?.onlyOferta && via !== 'oferta') promo = null // promo solo para quien llegó por el link de /oferta
  const couponPct = planId === 'offer' ? 0 : (resolveCoupon(coupon)?.percent || 0)
  const discountPct = Math.max(requestedPct, promo?.percent || 0, couponPct)
  const discounted = discountPct > 0 ? Math.round(plan.price * (1 - discountPct / 100)) : plan.price
  const credit = creditApplies(planId) ? (await getUpgradeCredit(db, userId).catch(() => ({ amount: 0 }))).amount : 0
  const finalPrice = credit ? Math.max(MIN_CHARGE_CLP, discounted - credit) : discounted
  return { plan, discountPct, discounted, credit: discounted - finalPrice, finalPrice }
}

// PayPal (USD) para un carro de libros. Apple Pay / Google Pay los ofrece PayPal en su página.
async function bookPaypalOrder({ userId, orderId, title, usd }) {
  const token = await paypalToken()
  if (!token) return null
  const r = await fetch(`${PAYPAL_API}/v2/checkout/orders`, {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      intent: 'CAPTURE',
      purchase_units: [{ custom_id: `${userId}|books|${orderId}`, description: title.slice(0, 120), amount: { currency_code: 'USD', value: usd } }],
      application_context: {
        brand_name: 'EUNACOM App', user_action: 'PAY_NOW', shipping_preference: 'NO_SHIPPING',
        return_url: 'https://www.eunacomapp.cl/biblioteca?paypal_books=return',
        cancel_url: 'https://www.eunacomapp.cl/biblioteca?books=failure'
      }
    })
  })
  if (!r.ok) return null
  const order = await r.json()
  return order.links?.find(l => l.rel === 'approve' || l.rel === 'payer-action')?.href || null
}

async function bookPaypalCapture(paypalOrderId) {
  const token = await paypalToken()
  if (!token) return null
  const r = await fetch(`${PAYPAL_API}/v2/checkout/orders/${encodeURIComponent(paypalOrderId)}/capture`, {
    method: 'POST', headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' }
  })
  const order = r.ok ? await r.json() : await (await fetch(`${PAYPAL_API}/v2/checkout/orders/${encodeURIComponent(paypalOrderId)}`, {
    headers: { 'Authorization': `Bearer ${token}` }
  })).json()
  const unit = order.purchase_units?.[0]
  return { status: order.status, id: order.id, customId: unit?.payments?.captures?.[0]?.custom_id || unit?.custom_id }
}

// Lector en línea: link de 10 minutos al PDF en R2 (bucket R2_BOOKS_BUCKET, clave libros/<ruta en books/dist>)
async function signBookFile(path, { expiresIn = 600, filename, privateOnly = false, attachment = false } = {}) {
  if (privateOnly && !process.env.R2_BOOKS_BUCKET) return null // nunca firmar desde el bucket público
  const accountId = process.env.R2_BOOKS_ACCOUNT_ID || process.env.VITE_R2_ACCOUNT_ID || process.env.R2_ACCOUNT_ID
  // Claves propias del bucket de libros (R2_BOOKS_*) si existen; si no, las generales de R2
  const accessKeyId = process.env.R2_BOOKS_ACCESS_KEY_ID || process.env.VITE_R2_ACCESS_KEY_ID || process.env.R2_ACCESS_KEY_ID
  const secretAccessKey = process.env.R2_BOOKS_SECRET_ACCESS_KEY || process.env.VITE_R2_SECRET_ACCESS_KEY || process.env.R2_SECRET_ACCESS_KEY
  if (!accountId || !accessKeyId || !secretAccessKey) return null
  const s3 = new S3Client({ region: 'auto', endpoint: `https://${accountId}.r2.cloudflarestorage.com`, credentials: { accessKeyId, secretAccessKey }, forcePathStyle: true })
  const Bucket = process.env.R2_BOOKS_BUCKET || process.env.VITE_R2_BUCKET || process.env.R2_BUCKET || 'eunacomvideos'
  const disp = filename ? { ResponseContentDisposition: `${attachment ? 'attachment' : 'inline'}; filename="${filename}"`, ResponseContentType: 'application/pdf' } : {}
  return getSignedUrl(s3, new GetObjectCommand({ Bucket, Key: `libros/${path}`, ...disp }), { expiresIn })
}

// Libro gratis de /regalo/<slug>: solo desde el bucket privado (R2_BOOKS_BUCKET) y correo por Resend
const signGiftFile = (path, o) => signBookFile(path, { ...o, privateOnly: true })
async function sendGiftEmail({ to, subject, html }) {
  if (!process.env.RESEND_API_KEY) throw new Error('RESEND_API_KEY missing')
  const from = `Academia Examen EUNACOM <${process.env.RESEND_SENDER_EMAIL || 'equipo@eunacomapp.cl'}>`
  const { error } = await new Resend(process.env.RESEND_API_KEY).emails.send({ from, to, subject, html })
  if (error) throw new Error(error.message)
}

// ── Plan sin cuenta (links de grupos/redes): la persona paga solo con su correo ─────────────────
// El pago queda en guest_plan_grants (una fila por pago: el webhook repetido no suma meses dos veces)
// y pasa solo a la cuenta con ese correo, ya sea que exista o que la cree después.
const GUEST_PREFIX = 'guest:'
const GUEST_EMAIL_RE = /^[^\s@|]+@[^\s@|]+\.[^\s@|]+$/
const GUEST_PLAN_MONTHS = { '1m': 1, offer: 1, '3m': 3, '6m': 6, '1y': 12, life: LIFETIME_MONTHS }
const ensureGuestGrants = db => ensureOnce('user-profiles:guest_plan_grants-table', () => db.execute({
  sql: `CREATE TABLE IF NOT EXISTS guest_plan_grants (payment_ref TEXT PRIMARY KEY, email TEXT NOT NULL, plan_id TEXT NOT NULL,
        months INTEGER NOT NULL, amount INTEGER, created_at TEXT DEFAULT (datetime('now')), user_id TEXT, claimed_at TEXT)`, args: []
}))

async function extendPremium(db, userId, months) {
  const r = await db.execute({ sql: `SELECT premium_until FROM user_profiles WHERE id = ?`, args: [userId] }).catch(() => ({ rows: [] }))
  let base = new Date()
  const cur = r.rows?.[0]?.premium_until ? new Date(r.rows[0].premium_until) : null
  if (cur && cur > base) base = cur
  if (months === 12) base.setFullYear(base.getFullYear() + 1)
  else base.setMonth(base.getMonth() + months)
  await db.execute({
    sql: `UPDATE user_profiles SET is_premium = 1, premium_until = ?, plan_months = ?, updated_at = datetime('now') WHERE id = ?`,
    args: [base.toISOString(), months, userId]
  })
  return base.toISOString()
}

// Pasa a la cuenta los planes pagados sin cuenta con este correo. Devuelve cuántos activó.
async function claimGuestPlans(db, userId, email) {
  const mail = String(email || '').trim().toLowerCase()
  if (!userId || !mail || String(userId).startsWith(GUEST_PREFIX)) return 0
  await ensureGuestGrants(db)
  const g = await db.execute({ sql: `SELECT payment_ref, months FROM guest_plan_grants WHERE email = ? AND claimed_at IS NULL`, args: [mail] })
  let n = 0
  for (const row of g.rows || []) {
    const u = await db.execute({
      sql: `UPDATE guest_plan_grants SET claimed_at = datetime('now'), user_id = ? WHERE payment_ref = ? AND claimed_at IS NULL`,
      args: [userId, row.payment_ref]
    })
    if (u.rowsAffected) { await extendPremium(db, userId, Number(row.months)); n++ }
  }
  if (n) console.log(`[Guest plan] ${n} plan(es) sin cuenta activados para ${userId}`)
  return n
}

async function sendGuestPlanEmail(email, planId) {
  const name = APP_PLANS.find(p => p.id === planId)?.name || 'tu plan'
  const url = `https://www.eunacomapp.cl/dashboard?guest=1&email=1`
  await sendGiftEmail({
    to: email,
    subject: `Tu plan ${name} de EUNACOM App está pagado: crea tu cuenta para entrar`,
    html: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;color:#0b2545;line-height:1.55">
      <img src="https://www.eunacomapp.cl/logo.png" width="60" alt="EUNACOM App" style="display:block;margin:20px auto 6px">
      <h2 style="text-align:center;margin:6px 0 14px">¡Pago recibido! 🎉</h2>
      <p>Tu plan <b>${name}</b> de EUNACOM App ya está pagado y guardado a nombre de <b>${email}</b>.</p>
      <p>Para entrar, crea tu cuenta (o inicia sesión) <b>con este mismo correo</b>. El plan se activa solo apenas entras.</p>
      <p style="text-align:center;margin:26px 0"><a href="${url}" style="background:#2563eb;color:#fff;text-decoration:none;font-weight:bold;padding:14px 28px;border-radius:10px;display:inline-block">Crear mi cuenta y entrar →</a></p>
      <p style="font-size:13px;color:#64748b">¿Problemas? Responde este correo o escríbenos por WhatsApp al +1 (929) 360-3799.</p></div>`
  })
}

// Preferencia de Mercado Pago (Webpay) para un carro de libros
async function bookPreference(db, { userId, title, amount, externalReference }) {
  const r = await db.execute({ sql: 'SELECT email FROM user_profiles WHERE id = ?', args: [userId] }).catch(() => ({ rows: [] }))
  const mpRes = await fetch('https://api.mercadopago.com/checkout/preferences', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${ACCESS_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      items: [{ title, quantity: 1, unit_price: amount, currency_id: 'CLP' }],
      payer: { email: guestEmail(userId) || r.rows?.[0]?.email || 'test@test.com' },
      external_reference: externalReference,
      back_urls: {
        success: 'https://www.eunacomapp.cl/biblioteca?books=success',
        failure: 'https://www.eunacomapp.cl/biblioteca?books=failure',
        pending: 'https://www.eunacomapp.cl/biblioteca?books=pending'
      },
      auto_return: 'approved',
      notification_url: 'https://www.eunacomapp.cl/api/user-profiles'
    })
  })
  if (!mpRes.ok) return null
  return (await mpRes.json()).init_point
}

export default async function handler(req, res) {
  const db = getTurso()

  try {
    await ensureOnce('user-profiles:user_profiles-schema', async () => {
    // Ensure table exists and has all columns
    await db.execute({
      sql: `CREATE TABLE IF NOT EXISTS user_profiles (
        id TEXT PRIMARY KEY,
        email TEXT NOT NULL,
        first_name TEXT,
        last_name TEXT,
        avatar_character TEXT,
        exam_month TEXT,
        exam_year TEXT,
        prep_months TEXT,
        nationality TEXT,
        country TEXT,
        country_code TEXT,
        whatsapp TEXT,
        inscrito_eunacom TEXT,
        ayuda_inscripcion TEXT,
        profile_type TEXT,
        graduation_year TEXT,
        university TEXT,
        sede TEXT,
        goal TEXT,
        study_hours TEXT,
        weak_area TEXT,
        xp INTEGER DEFAULT 50,
        onboarding_done INTEGER DEFAULT 0,
        is_premium INTEGER DEFAULT 0,
        premium_until TEXT,
        plan_months INTEGER,
        created_at TEXT DEFAULT (datetime('now')),
        updated_at TEXT DEFAULT (datetime('now'))
      )`,
      args: []
    }).catch(() => {})

    const ensureCols = [
      'first_name TEXT', 'last_name TEXT', 'avatar_character TEXT',
      'exam_month TEXT', 'exam_year TEXT', 'prep_months TEXT',
      'nationality TEXT', 'country TEXT', 'country_code TEXT',
      'whatsapp TEXT', 'inscrito_eunacom TEXT', 'ayuda_inscripcion TEXT',
      'profile_type TEXT', 'graduation_year TEXT', 'university TEXT', 'sede TEXT',
      'goal TEXT', 'study_hours TEXT', 'weak_area TEXT', 'xp INTEGER DEFAULT 50',
      'onboarding_done INTEGER DEFAULT 0', 'is_premium INTEGER DEFAULT 0',
      'premium_until TEXT', 'plan_months INTEGER'
    ]
    for (const col of ensureCols) {
      await db.execute({ sql: `ALTER TABLE user_profiles ADD COLUMN ${col}`, args: [] }).catch(() => {})
    }
    })

    // --- MERCADO PAGO WEBHOOK & IPN HANDLING ---
    const topic = req.query?.topic || req.body?.topic || req.query?.type || req.body?.type
    const action = req.body?.action
    const isMpWebhook =
      topic === 'payment' ||
      topic === 'merchant_order' ||
      req.body?.type === 'payment' ||
      (typeof action === 'string' && action.startsWith('payment.')) ||
      (req.query?.id && req.query?.topic) ||
      (req.query?.['data.id'] && (req.query?.type || req.query?.topic)) ||
      Boolean(req.body?.data?.id && (req.body?.type === 'payment' || (typeof action === 'string' && action.startsWith('payment.'))))

    if (isMpWebhook) {
      try {
        let paymentId =
          req.body?.data?.id ||
          req.query?.['data.id'] ||
          req.query?.id ||
          req.body?.id ||
          (req.body?.resource ? String(req.body.resource).split('/').pop() : null)

        if (topic === 'merchant_order' && paymentId) {
          const moRes = await fetch(`https://api.mercadopago.com/merchant_orders/${paymentId}`, {
            headers: { 'Authorization': `Bearer ${ACCESS_TOKEN}` }
          })
          if (moRes.ok) {
            const moData = await moRes.json()
            const approvedPayment = moData.payments?.find(p => p.status === 'approved')
            if (approvedPayment?.id) {
              paymentId = approvedPayment.id
            }
          }
        }

        if (!paymentId) {
          return res.status(200).json({ received: true, msg: 'Not a payment event or missing ID' })
        }

        console.log(`[MP Webhook] Processing payment ID: ${paymentId}`)

        const mpRes = await fetch(`https://api.mercadopago.com/v1/payments/${paymentId}`, {
          headers: { 'Authorization': `Bearer ${ACCESS_TOKEN}` }
        })

        if (!mpRes.ok) {
          console.error(`[MP Webhook] Failed to fetch payment ${paymentId}: ${mpRes.status}`)
          return res.status(200).json({ received: true, msg: 'Failed to fetch payment details' })
        }

        const paymentData = await mpRes.json()
        console.log(`[MP Webhook] Payment ${paymentId} status: ${paymentData.status}, ext_ref: ${paymentData.external_reference}`)

        if (paymentData.status === 'approved') {
          const externalReference = paymentData.external_reference
          if (externalReference) {
            const [userId, planId, refPart, flag] = externalReference.split('|')
            if (userId && planId === 'books') {
              await fulfillBookOrder(db, refPart, `mp:${paymentId}`)
              console.log(`[MP Webhook] Books order ${refPart} paid for ${userId}`)
            } else if (userId && userId.startsWith(GUEST_PREFIX)) {
              const email = userId.slice(GUEST_PREFIX.length).toLowerCase()
              await ensureGuestGrants(db)
              const ins = await db.execute({
                sql: `INSERT OR IGNORE INTO guest_plan_grants (payment_ref, email, plan_id, months, amount) VALUES (?, ?, ?, ?, ?)`,
                args: [`mp:${paymentId}`, email, planId, GUEST_PLAN_MONTHS[planId] || 1, Math.round(Number(paymentData.transaction_amount) || 0)]
              })
              const acct = await db.execute({ sql: `SELECT id FROM user_profiles WHERE LOWER(email) = ? ORDER BY created_at LIMIT 1`, args: [email] })
              if (acct.rows?.[0]?.id) await claimGuestPlans(db, acct.rows[0].id, email)
              else if (ins.rowsAffected) await sendGuestPlanEmail(email, planId).catch(e => console.error('[Guest plan] email failed', e))
              console.log(`[MP Webhook] Guest plan ${planId} paid by ${email} (${acct.rows?.[0]?.id ? 'account found' : 'waiting for sign-up'})`)
            } else if (userId) {
              // Calculate expiration date - accumulate if existing subscription is active
              const existing = await db.execute({
                sql: `SELECT is_premium, premium_until, plan_months FROM user_profiles WHERE id = ?`,
                args: [userId]
              }).catch(() => ({ rows: [] }))

              let baseDate = new Date()
              if (existing.rows && existing.rows.length > 0 && existing.rows[0].premium_until) {
                const currentExpires = new Date(existing.rows[0].premium_until)
                if (currentExpires > baseDate) {
                  baseDate = currentExpires
                }
              }

              let monthsToAdd = 1
              if (planId === '1m' || planId === 'offer') monthsToAdd = 1
              else if (planId === '3m') monthsToAdd = 3
              else if (planId === '6m') monthsToAdd = 6
              else if (planId === '1y') monthsToAdd = 12
              else if (planId === 'life') monthsToAdd = 1200

              if (monthsToAdd === 12) {
                baseDate.setFullYear(baseDate.getFullYear() + 1)
              } else {
                baseDate.setMonth(baseDate.getMonth() + monthsToAdd)
              }
              const premiumUntil = baseDate.toISOString()

              await ensureOnce('user-profiles:premium-columns', async () => {
              await db.execute({ sql: `ALTER TABLE user_profiles ADD COLUMN is_premium INTEGER DEFAULT 0`, args: [] }).catch(() => {})
              await db.execute({ sql: `ALTER TABLE user_profiles ADD COLUMN premium_until TEXT`, args: [] }).catch(() => {})
              await db.execute({ sql: `ALTER TABLE user_profiles ADD COLUMN plan_months INTEGER`, args: [] }).catch(() => {})
              })

              await db.execute({
                sql: `UPDATE user_profiles SET is_premium = 1, premium_until = ?, plan_months = ?, updated_at = datetime('now') WHERE id = ?`,
                args: [premiumUntil, monthsToAdd, userId]
              })

              if (flag === 'credit') await markCreditUsed(db, userId, `mp:${paymentId}`).catch(() => {})
              console.log(`[MP Webhook] Premium activated for ${userId} until ${premiumUntil}`)
            }
          }
        }
        return res.status(200).json({ received: true })
      } catch (err) {
        console.error('[MP Webhook] Error:', err)
        return res.status(200).json({ received: true, error: err.message })
      }
    }

    // --- LIBRO GRATIS (/regalo/<slug>, reels «Comenta PALABRA») ---
    if (await handleRegalo(db, req, res, { signFile: signGiftFile, sendEmail: sendGiftEmail, secret: process.env.REGALO_SECRET })) return

    // --- LIBROS (tienda /biblioteca) ---
    if (await handleBooks(db, req, res, {
      createPreference: bookPreference, paypalOrder: bookPaypalOrder, paypalCapture: bookPaypalCapture, signFile: signBookFile,
      authUser: getAuthUser, // reader_get / reader_put: los datos del lector son de quien inició sesión (no del userId enviado)
    })) return

    // --- BAJA de los correos de la app (link del pie y List-Unsubscribe one-click) ---
    if ((req.query?.action || req.body?.action) === 'app_baja') {
      const { appBaja } = await import('./_drip-emails.js')
      const ok = await appBaja(db, req.query?.u || req.body?.u, req.query?.k || req.body?.k)
      res.setHeader('Content-Type', 'text/html; charset=utf-8')
      return res.status(ok ? 200 : 404).send(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><body style="font-family:Arial,sans-serif;max-width:420px;margin:60px auto;padding:0 20px;color:#0b2545;text-align:center"><h2>${ok ? 'Listo, no te escribiremos más' : 'Link no válido'}</h2><p style="color:#475569">${ok ? 'Te sacamos de los correos de EUNACOM App.' : 'Si quieres darte de baja, responde cualquier correo nuestro.'}</p><p><a href="https://www.eunacomapp.cl" style="color:#0f62b0">eunacomapp.cl</a></p></body>`)
    }

    // --- EMAIL DISCOUNT STATUS (/oferta?discount=…): is it this user's, and until when ---
    if (req.method === 'POST' && req.body?.action === 'discount_status') {
      return res.status(200).json(await emailDiscount(db, req.body.userId, req.body.discount))
    }

    // --- PLAN SIN CUENTA: Mercado Pago solo con el correo (links de grupos y redes) ---
    if (req.method === 'POST' && req.body?.action === 'guest_checkout') {
      const email = String(req.body.email || '').trim().toLowerCase()
      const { planId, coupon, via } = req.body
      if (!GUEST_EMAIL_RE.test(email) || !PLANS[planId] || planId === 'offer') return res.status(400).json({ error: 'Correo o plan no válido' })
      const userId = GUEST_PREFIX + email
      const { plan, discountPct, finalPrice } = await planPricing(db, { userId, planId, discount: null, coupon, via })
      const mpRes = await fetch('https://api.mercadopago.com/checkout/preferences', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${ACCESS_TOKEN}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: [{ title: `${plan.title}${discountPct > 0 ? ` (${discountPct}% DCTO)` : ''}`, quantity: 1, unit_price: finalPrice, currency_id: 'CLP' }],
          payer: { email },
          external_reference: `${userId}|${planId}|${Date.now()}`,
          back_urls: {
            success: 'https://www.eunacomapp.cl/dashboard?payment=success&guest=1',
            failure: 'https://www.eunacomapp.cl/oferta?payment=failure',
            pending: 'https://www.eunacomapp.cl/dashboard?payment=pending&guest=1'
          },
          auto_return: 'approved',
          notification_url: 'https://www.eunacomapp.cl/api/user-profiles'
        })
      })
      if (!mpRes.ok) return res.status(500).json({ error: 'Error creando preferencia Mercado Pago' })
      const data = await mpRes.json()
      return res.json({ init_point: data.init_point, price: finalPrice })
    }

    // Everything below acts for the logged-in caller only (admins may act on others).
    const authUser = await requireUser(req, res)
    if (!authUser) return
    const wantedUserId = req.query?.userId || req.body?.userId || (req.method === 'POST' && !req.body?.action ? req.body?.id : null)
    if (ownUserId(req, res, authUser, wantedUserId) === null) return

    // --- CHECKOUT CREATION ---
    if (req.method === 'POST' && req.body?.action === 'checkout') {
      const { userId, planId, discount, coupon, via } = req.body
      if (!userId || !planId || !PLANS[planId]) return res.status(400).json({ error: 'Missing or invalid parameters' })

      const result = await db.execute({ sql: 'SELECT email FROM user_profiles WHERE id = ?', args: [userId] })
      let payerEmail = 'test@test.com'
      if (result.rows && result.rows.length > 0) payerEmail = result.rows[0].email

      // A URL coupon (?discount=30|40|50) only counts if we actually emailed that coupon to this user
      const { plan, discountPct, credit, finalPrice } = await planPricing(db, { userId, planId, discount, coupon, via })
      const externalReference = `${userId}|${planId}|${Date.now()}${credit ? '|credit' : ''}`

      const mpRes = await fetch('https://api.mercadopago.com/checkout/preferences', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${ACCESS_TOKEN}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: [{
            title: `${plan.title}${discountPct > 0 ? ` (${discountPct}% DCTO)` : ''}${credit ? ' (- libros)' : ''}`,
            quantity: 1,
            unit_price: finalPrice,
            currency_id: 'CLP'
          }],
          payer: { email: payerEmail },
          external_reference: externalReference,
          back_urls: {
            success: 'https://www.eunacomapp.cl/dashboard?payment=success',
            failure: 'https://www.eunacomapp.cl/dashboard?payment=failure',
            pending: 'https://www.eunacomapp.cl/dashboard?payment=pending'
          },
          auto_return: 'approved',
          notification_url: 'https://www.eunacomapp.cl/api/user-profiles'
        })
      })

      if (!mpRes.ok) return res.status(500).json({ error: 'Error creando preferencia Mercado Pago' })
      const data = await mpRes.json()
      return res.json({ init_point: data.init_point })
    }

    // --- PAYPAL ORDER (in-app, discount-aware) ---
    if (req.method === 'POST' && req.body?.action === 'paypal_order') {
      const { userId, planId, coupon, discount, via } = req.body
      if (!userId || !PAYPAL_USD[planId]) return res.status(400).json({ error: 'Missing or invalid parameters' })
      const token = await paypalToken()
      if (!token) return res.status(503).json({ error: 'PayPal API not configured' })

      // Same CLP pricing as Webpay, converted proportionally to the plan's USD price
      const { discountPct: pct, credit, finalPrice } = await planPricing(db, { userId, planId, discount, coupon, via })
      const value = (PAYPAL_USD[planId] * (finalPrice / PLANS[planId].price)).toFixed(2)
      const r = await fetch(`${PAYPAL_API}/v2/checkout/orders`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          intent: 'CAPTURE',
          purchase_units: [{
            custom_id: `${userId}|${planId}${credit ? '|credit' : ''}`,
            description: pct > 0 ? `${PLANS[planId].title} (${pct}% DCTO)` : PLANS[planId].title,
            amount: { currency_code: 'USD', value }
          }],
          application_context: {
            brand_name: 'EUNACOM App',
            user_action: 'PAY_NOW',
            shipping_preference: 'NO_SHIPPING',
            return_url: 'https://www.eunacomapp.cl/dashboard?paypal=return',
            cancel_url: 'https://www.eunacomapp.cl/dashboard?paypal=cancel'
          }
        })
      })
      if (!r.ok) return res.status(502).json({ error: 'Error creando orden PayPal' })
      const order = await r.json()
      const approve = order.links?.find(l => l.rel === 'approve' || l.rel === 'payer-action')?.href
      return res.json({ approve_url: approve, order_id: order.id })
    }

    // --- PAYPAL CAPTURE (buyer returns from PayPal with ?token=ORDER_ID) ---
    if (req.method === 'POST' && req.body?.action === 'paypal_capture') {
      const { userId, orderId } = req.body
      if (!userId || !orderId) return res.status(400).json({ error: 'Missing parameters' })
      const token = await paypalToken()
      if (!token) return res.status(503).json({ error: 'PayPal API not configured' })

      const r = await fetch(`${PAYPAL_API}/v2/checkout/orders/${encodeURIComponent(orderId)}/capture`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' }
      })
      const data = await r.json()
      // Already captured (e.g. page reloaded) → read the order instead
      const order = r.ok ? data : await (await fetch(`${PAYPAL_API}/v2/checkout/orders/${encodeURIComponent(orderId)}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      })).json()
      const unit = order.purchase_units?.[0]
      const capture = unit?.payments?.captures?.[0]
      const [orderUser, planId, flag] = String(capture?.custom_id || unit?.custom_id || '').split('|')
      if (order.status !== 'COMPLETED' || orderUser !== userId || !PLAN_MAP[planId]) {
        return res.status(400).json({ error: 'Pago PayPal no completado', status: order.status })
      }
      // Each order activates once — replaying an old order id must not extend the plan again
      await ensureOnce('user-profiles:paypal_inapp_orders-table', () => db.execute({ sql: `CREATE TABLE IF NOT EXISTS paypal_inapp_orders (order_id TEXT PRIMARY KEY, user_id TEXT, plan_id TEXT, captured_at TEXT DEFAULT (datetime('now')))`, args: [] }))
      const ins = await db.execute({ sql: `INSERT OR IGNORE INTO paypal_inapp_orders (order_id, user_id, plan_id) VALUES (?, ?, ?)`, args: [order.id, userId, planId] })
      if (!ins.rowsAffected) return res.json({ success: true, already_processed: true })
      const premiumUntil = await activatePremium(db, userId, PLAN_MAP[planId].months)
      if (flag === 'credit') await markCreditUsed(db, userId, `paypal:${order.id}`).catch(() => {})
      return res.json({ success: true, premium_until: premiumUntil })
    }

    // --- GOOGLE PLAY (Android app) ---
    // Subscription bought (or re-checked at app start) in the Android app
    if (req.method === 'POST' && req.body?.action === 'play_subscription') {
      const { userId, purchaseToken } = req.body
      if (!userId || !purchaseToken) return res.status(400).json({ error: 'Missing parameters' })
      const r = await syncPlaySubscription(db, purchaseToken, userId)
      if (!r.ok) return res.status(r.status).json({ error: r.error })
      return res.json({ success: true, active: r.active, premium_until: r.expiry })
    }
    // «De por vida» bought in the Android app (one-time Play product, see api/_play-billing.js)
    if (req.method === 'POST' && req.body?.action === 'play_lifetime') {
      const { userId, purchaseToken } = req.body
      if (!userId || !purchaseToken) return res.status(400).json({ error: 'Missing parameters' })
      const v = await verifyPlayLifetime({ userId, purchaseToken })
      if (!v.ok) return res.status(v.status).json({ error: v.error })
      await ensureOnce('user-profiles:play_lifetime_orders-table', () => db.execute({ sql: `CREATE TABLE IF NOT EXISTS play_lifetime_orders (order_id TEXT PRIMARY KEY, user_id TEXT NOT NULL, purchase_token TEXT, created_at TEXT DEFAULT (datetime('now')))`, args: [] }))
      const ins = await db.execute({ sql: `INSERT OR IGNORE INTO play_lifetime_orders (order_id, user_id, purchase_token) VALUES (?, ?, ?)`, args: [v.orderId, userId, purchaseToken] })
      let premiumUntil = null
      if (ins.rowsAffected) premiumUntil = await activatePremium(db, userId, LIFETIME_MONTHS)
      if (!v.acknowledged) await acknowledgePlayPurchase({ productId: PLAY_LIFETIME, purchaseToken }).catch(e => console.error('[Play] lifetime ack failed', e))
      return res.json({ success: true, premium_until: premiumUntil, already_processed: !ins.rowsAffected })
    }
    // Google's real-time notifications (Pub/Sub push subscription pointed at ?play_rtdn=<PLAY_RTDN_SECRET>):
    // renewals, cancellations, refunds → refresh premium_until
    if (req.method === 'POST' && req.query?.play_rtdn) {
      if (!process.env.PLAY_RTDN_SECRET || req.query.play_rtdn !== process.env.PLAY_RTDN_SECRET) return res.status(403).end()
      try {
        const n = JSON.parse(Buffer.from(req.body?.message?.data || '', 'base64').toString('utf8') || '{}')
        const token = n.subscriptionNotification?.purchaseToken
        if (token) {
          const r = await syncPlaySubscription(db, token)
          console.log(`[Play RTDN] type ${n.subscriptionNotification.notificationType}: ${r.ok ? `${r.userId} ${r.state} until ${r.expiry}` : r.error}`)
        }
      } catch (e) { console.error('[Play RTDN] error', e) }
      return res.status(200).end() // 2xx so Pub/Sub does not retry forever
    }

    // --- DONATE CREATION ---
    if (req.method === 'POST' && req.body?.action === 'donate') {
      const { userId } = req.body
      if (!userId) return res.status(400).json({ error: 'userId required' })

      const result = await db.execute({ sql: 'SELECT email FROM user_profiles WHERE id = ?', args: [userId] })
      let payerEmail = 'test@test.com'
      if (result.rows && result.rows.length > 0) payerEmail = result.rows[0].email
      
      const mpRes = await fetch('https://api.mercadopago.com/checkout/preferences', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${ACCESS_TOKEN}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: [{ title: "Donación App EUNACOM", description: "Aporte voluntario (USD $9 approx)", quantity: 1, unit_price: 9000, currency_id: "CLP" }],
          payer: { email: payerEmail },
          back_urls: {
            success: "https://www.eunacomapp.cl/dashboard?donation=success",
            failure: "https://www.eunacomapp.cl/dashboard?donation=failure",
            pending: "https://www.eunacomapp.cl/dashboard?donation=pending"
          },
          auto_return: "approved"
        })
      })

      if (!mpRes.ok) return res.status(500).json({ error: 'Error creando preferencia de donación' })
      const data = await mpRes.json()
      return res.json({ init_point: data.init_point })
    }

    // --- GET PROFILE ---
    if (req.method === 'GET') {
      const userId = req.query.userId
      if (!userId) return res.status(400).json({ error: 'userId required' })

      const result = await db.execute({
        sql: 'SELECT * FROM user_profiles WHERE id = ?',
        args: [userId]
      })
      let profile = result.rows[0] || null

      // Planes pagados sin cuenta con este correo → se activan ahora en esta cuenta
      if (profile?.email && await claimGuestPlans(db, userId, profile.email).catch(e => { console.error('[Guest plan] claim failed', e); return 0 })) {
        profile = (await db.execute({ sql: 'SELECT * FROM user_profiles WHERE id = ?', args: [userId] })).rows[0] || profile
      }

      // If user profile is not active premium, check if this email has an active subscription under another user_id (e.g. Google OAuth vs email/password duplicate ID)
      if (profile && profile.email) {
        const isCurrentActive = profile.is_premium === 1 && (!profile.premium_until || new Date(profile.premium_until) > new Date())
        if (!isCurrentActive) {
          const emailCheck = await db.execute({
            sql: `SELECT is_premium, premium_until, plan_months FROM user_profiles WHERE LOWER(email) = LOWER(?) AND is_premium = 1 AND (premium_until IS NULL OR datetime(premium_until) > datetime('now')) ORDER BY premium_until DESC LIMIT 1`,
            args: [profile.email]
          }).catch(() => ({ rows: [] }))

          if (emailCheck.rows && emailCheck.rows.length > 0) {
            const active = emailCheck.rows[0]
            profile.is_premium = active.is_premium
            profile.premium_until = active.premium_until
            profile.plan_months = active.plan_months
            // Sync to this profile row in background
            await db.execute({
              sql: `UPDATE user_profiles SET is_premium = 1, premium_until = ?, plan_months = ?, updated_at = datetime('now') WHERE id = ?`,
              args: [active.premium_until, active.plan_months, userId]
            }).catch(() => {})
          }
        }
      }

      return res.json({ data: profile })
    }

    // --- CREATE / UPDATE PROFILE ---
    if (req.method === 'POST') {
      const {
        id, email, first_name, last_name,
        exam_month, exam_year, prep_months,
        nationality, country, country_code, whatsapp,
        inscrito_eunacom, ayuda_inscripcion, onboarding_done,
        profile_type, graduation_year, university, sede, goal,
        study_hours, weak_area, xp
      } = req.body

      if (!id || !email) return res.status(400).json({ error: 'id and email required' })
      // Premium is inherited by email below, so the email must be the caller's own
      if (!isAdminUser(authUser) && String(email).toLowerCase() !== authUser.email) {
        return res.status(403).json({ error: 'Forbidden' })
      }

      await ensureOnce('user-profiles:profile-post-columns', async () => {
      // Ensure all columns exist if adding to old DB (catch errors if they already exist)
      const newCols = [
        'exam_month TEXT', 'exam_year TEXT', 'prep_months TEXT',
        'nationality TEXT', 'country TEXT', 'country_code TEXT',
        'whatsapp TEXT', 'inscrito_eunacom TEXT', 'ayuda_inscripcion TEXT',
        'profile_type TEXT', 'graduation_year TEXT', 'university TEXT', 'sede TEXT',
        'goal TEXT', 'study_hours TEXT', 'weak_area TEXT', 'xp INTEGER DEFAULT 50',
        'avatar_character TEXT',
        'onboarding_done INTEGER DEFAULT 0', 'is_premium INTEGER DEFAULT 0',
        'premium_until TEXT', 'plan_months INTEGER',
        "created_at TEXT DEFAULT (datetime('now'))",
        "updated_at TEXT DEFAULT (datetime('now'))"
      ]
      for (const col of newCols) {
        await db.execute({ sql: `ALTER TABLE user_profiles ADD COLUMN ${col}`, args: [] }).catch(() => {})
      }
      })

      // Check if this email already has active premium under another user_id
      let isPremiumInit = 0
      let premiumUntilInit = null
      let planMonthsInit = null
      try {
        const emailCheck = await db.execute({
          sql: `SELECT is_premium, premium_until, plan_months FROM user_profiles WHERE LOWER(email) = LOWER(?) AND is_premium = 1 AND (premium_until IS NULL OR datetime(premium_until) > datetime('now')) ORDER BY premium_until DESC LIMIT 1`,
          args: [email]
        })
        if (emailCheck.rows && emailCheck.rows.length > 0) {
          isPremiumInit = 1
          premiumUntilInit = emailCheck.rows[0].premium_until
          planMonthsInit = emailCheck.rows[0].plan_months
        }
      } catch (e) {}

      await db.execute({
        sql: `INSERT INTO user_profiles (
                id, email, first_name, last_name, avatar_character, exam_month, exam_year, prep_months,
                nationality, country, country_code, whatsapp, inscrito_eunacom, ayuda_inscripcion,
                profile_type, graduation_year, university, sede, goal, study_hours, weak_area, xp,
                onboarding_done, is_premium, premium_until, plan_months, updated_at
              )
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
              ON CONFLICT(id) DO UPDATE SET
                email = excluded.email,
                first_name = COALESCE(excluded.first_name, user_profiles.first_name),
                last_name = COALESCE(excluded.last_name, user_profiles.last_name),
                avatar_character = COALESCE(excluded.avatar_character, user_profiles.avatar_character),
                exam_month = COALESCE(excluded.exam_month, user_profiles.exam_month),
                exam_year = COALESCE(excluded.exam_year, user_profiles.exam_year),
                prep_months = COALESCE(excluded.prep_months, user_profiles.prep_months),
                nationality = COALESCE(excluded.nationality, user_profiles.nationality),
                country = COALESCE(excluded.country, user_profiles.country),
                country_code = COALESCE(excluded.country_code, user_profiles.country_code),
                whatsapp = COALESCE(excluded.whatsapp, user_profiles.whatsapp),
                inscrito_eunacom = COALESCE(excluded.inscrito_eunacom, user_profiles.inscrito_eunacom),
                ayuda_inscripcion = COALESCE(excluded.ayuda_inscripcion, user_profiles.ayuda_inscripcion),
                profile_type = COALESCE(excluded.profile_type, user_profiles.profile_type),
                graduation_year = COALESCE(excluded.graduation_year, user_profiles.graduation_year),
                university = COALESCE(excluded.university, user_profiles.university),
                sede = COALESCE(excluded.sede, user_profiles.sede),
                goal = COALESCE(excluded.goal, user_profiles.goal),
                study_hours = COALESCE(excluded.study_hours, user_profiles.study_hours),
                weak_area = COALESCE(excluded.weak_area, user_profiles.weak_area),
                xp = COALESCE(excluded.xp, user_profiles.xp, 50),
                onboarding_done = MAX(excluded.onboarding_done, user_profiles.onboarding_done),
                is_premium = CASE WHEN user_profiles.is_premium = 1 THEN 1 ELSE excluded.is_premium END,
                premium_until = COALESCE(user_profiles.premium_until, excluded.premium_until),
                plan_months = COALESCE(user_profiles.plan_months, excluded.plan_months),
                updated_at = datetime('now')`,
        args: [
          id, email, first_name || '', last_name || '', req.body.avatar_character || 'dr_strange',
          exam_month || 'Diciembre', exam_year || '2026', prep_months || '',
          nationality || '', country || '', country_code || '', whatsapp || '',
          inscrito_eunacom || '', ayuda_inscripcion || '',
          profile_type || '', graduation_year || '', university || '', sede || '', goal || '',
          study_hours || '', weak_area || '', xp || 50, onboarding_done ? 1 : 0,
          isPremiumInit, premiumUntilInit, planMonthsInit
        ]
      })

      // Trigger Welcome Email in background if not already sent
      try {
        if (process.env.RESEND_API_KEY && email && email.includes('@')) {
          const logCheck = await db.execute({
            sql: `SELECT id FROM email_campaign_logs WHERE user_id = ? AND campaign_type = 'welcome'`,
            args: [id]
          }).catch(() => ({ rows: [] }))

          if (!logCheck.rows || logCheck.rows.length === 0) {
            const { Resend } = await import('resend')
            const { getWelcomeEmailHtml } = await import('./_email-templates.js')
            const resend = new Resend(process.env.RESEND_API_KEY)
            const sender = process.env.RESEND_SENDER_EMAIL || 'equipo@eunacomapp.cl'
            const welcomeHtml = getWelcomeEmailHtml({ firstName: first_name || '' })
            
            resend.emails.send({
              from: `EUNACOM App <${sender}>`,
              to: email,
              subject: `🩺 ¡Bienvenido/a Dr(a). ${first_name || 'Colega'}! Tu plan para aprobar el EUNACOM`,
              html: welcomeHtml
            }).then(async (sendRes) => {
              if (sendRes?.data?.id) {
                const logId = `log_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`
                await db.execute({
                  sql: `INSERT INTO email_campaign_logs (id, user_id, email, campaign_type, subject)
                        VALUES (?, ?, ?, 'welcome', ?)`,
                  args: [logId, id, email, `¡Bienvenido/a Dr(a). ${first_name || 'Colega'}!`]
                }).catch(() => {})
              }
            }).catch(err => console.error('[Welcome Email Error]:', err?.message))
          }
        }
      } catch (welcomeErr) {
        console.error('[Welcome Email Trigger Error]:', welcomeErr?.message)
      }

      return res.json({ ok: true })
    }
    // --- DELETE PROFILE ---
    if (req.method === 'DELETE') {
      const { userId } = req.body
      if (!userId) return res.status(400).json({ error: 'userId required' })

      // Delete all user data across all tables
      await db.execute({ sql: 'DELETE FROM tests WHERE user_id = ?', args: [userId] }).catch(() => {})
      await db.execute({ sql: 'DELETE FROM user_progress WHERE user_id = ?', args: [userId] }).catch(() => {})
      await db.execute({ sql: 'DELETE FROM clase_progress WHERE user_id = ?', args: [userId] }).catch(() => {})
      await db.execute({ sql: 'DELETE FROM user_profiles WHERE id = ?', args: [userId] })
      
      return res.json({ ok: true })
    }

    return res.status(405).json({ error: 'Method not allowed' })
  } catch (err) {
    console.error('user-profiles error:', err)
    return res.status(500).json({ error: err.message })
  }
}
