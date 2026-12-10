import bundledClassesList from '../data/classesList.json'
import { promoVia } from '../config/promo'
import { supabase } from './supabase'

// Frontend HTTP client — calls our Vercel API routes (or local vite-node proxy in dev)
// Never exposes Turso credentials to the browser.

const BASE = import.meta.env.PROD ? '' : ''  // always relative — works locally + on Vercel

// Login token for the server, which identifies the caller from it (not from userId/adminEmail).
export async function authHeaders() {
  const { data } = await supabase.auth.getSession()
  const token = data?.session?.access_token
  return token ? { Authorization: `Bearer ${token}` } : {}
}

export async function apiFetch(path, options = {}) {
  const res = await fetch(BASE + path, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(await authHeaders()), ...(options.headers || {}) }
  })
  if (!res.ok) {
    const err = await res.text()
    throw new Error(`API error ${res.status}: ${err}`)
  }
  return res.json()
}

// Authenticated file download (window.open can't send the login token).
async function apiDownload(path, filename) {
  const res = await fetch(BASE + path, { headers: await authHeaders() })
  if (!res.ok) throw new Error(`API error ${res.status}`)
  const url = URL.createObjectURL(await res.blob())
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

// ── USER PROGRESS ─────────────────────────────────────────────────────────────

export async function fetchProgress(userId) {
  const data = await apiFetch(`/api/progress?userId=${userId}`)
  return data.data || []
}

export async function fetchProgressBySpecialty(userId) {
  const data = await apiFetch(`/api/progress?bySpecialty=1&userId=${userId}`)
  return data.data || []
}

export async function insertProgress(userId, questionId, isCorrect, isOmitted = false) {
  return apiFetch('/api/progress', {
    method: 'POST',
    body: JSON.stringify({ userId, questionId, isCorrect, isOmitted })
  })
}

// ── TESTS ─────────────────────────────────────────────────────────────────────

export async function fetchTests(userId) {
  const data = await apiFetch(`/api/tests?userId=${userId}`)
  return data.data || []
}

export async function fetchReviewQuestions(userId) {
  const data = await apiFetch(`/api/questions?reviewUserId=${userId}`)
  return data.data || []
}

// Intentos de Libros Gordos (id "lg-…"): ?lg=test para que en dev los atienda la base local
const testsUrl = id => String(id || '').startsWith('lg-') ? '/api/tests?lg=test' : '/api/tests'

export async function createTest(testObj) {
  // testObj: { id, userId, mode, timeLimitSeconds, totalQuestions, questions }
  return apiFetch(testsUrl(testObj.id), {
    method: 'POST',
    body: JSON.stringify(testObj)
  })
}

export async function saveTestProgress(id, answers, currentIndex, timeLeftSeconds, tutorState = null) {
  return apiFetch(testsUrl(id), {
    method: 'PATCH',
    body: JSON.stringify({ id, answers, currentIndex, timeLeftSeconds, tutorState })
  })
}

export async function completeTest(id, answers, currentIndex, score) {
  return apiFetch(testsUrl(id), {
    method: 'PATCH',
    body: JSON.stringify({ id, answers, currentIndex, status: 'completed', score })
  })
}

export async function deleteTest(id) {
  return apiFetch(`/api/tests?id=${id}`, { method: 'DELETE' })
}

// ── LIBROS GORDOS ONLINE ──────────────────────────────────────────────────────
// Errores de acceso vuelven como { error: 'revoked' | 'not_found' | 'claimed_by_other' | 'no_access' | … }

async function lgFetch(params) {
  const res = await fetch('/api/tests?' + new URLSearchParams({ ...params }).toString())
  const data = await res.json().catch(() => ({ error: 'network' }))
  return res.ok ? data : { ...data, error: data.error || `http_${res.status}` }
}

export const fetchLibroGordoLink = (token, userId) => lgFetch({ lg: 'link', token, userId })
export const fetchLibroGordoQuestions = (book, userId, token) => lgFetch({ lg: 'questions', book, userId, ...(token ? { token } : {}) })

// ── AI TUTOR ──────────────────────────────────────────────────────────────────

export async function askTutor(payload) {
  const data = await apiFetch('/api/tutor', {
    method: 'POST',
    body: JSON.stringify(payload)
  })
  return data.message || data.error
}

// ── MIS CLASES (MedScribe & Catalog) ──────────────────────────────────────────
let _cachedCatalog = null

async function getLocalClassesCatalog() {
  if (_cachedCatalog) return _cachedCatalog
  try {
    const res = await fetch('/data/classesCatalog.json')
    if (res.ok) {
      _cachedCatalog = await res.json()
      return _cachedCatalog
    }
  } catch {}
  return bundledClassesList || []
}

async function clasesFetch(path, options = {}) {
  return apiFetch(path, options)
}

export async function fetchClases() {
  try {
    const data = await clasesFetch('/api/clases')
    if (data && Array.isArray(data.data) && data.data.length > 0) {
      return data.data
    }
  } catch (err) {
    console.warn('API /api/clases error, using bundled catalog:', err)
  }
  // Fallback to bundled catalog (guaranteed 547 classes, never empty)
  const catalog = (Array.isArray(bundledClassesList) && bundledClassesList.length > 0) 
    ? bundledClassesList 
    : await getLocalClassesCatalog()

  return catalog.map(r => ({
    id: r.id,
    saved_at: r.saved_at,
    specialty: r.specialty || 'General',
    subsystem: r.subsystem || 'General',
    lesson_number: r.lesson_number || 1,
    topic: r.topic,
    slides_file: r.slides_file || null,
    video_dir: r.video_dir || null,
  }))
}

export async function fetchClase(id) {
  try {
    const data = await clasesFetch(`/api/clases?id=${encodeURIComponent(id)}`)
    if (data && data.data) {
      return data.data
    }
  } catch (err) {
    console.warn('API /api/clases?id error, checking bundled catalog:', err)
  }
  // Fallback to full bundled catalog
  const catalog = await getLocalClassesCatalog()
  const norm = s => (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  const found = catalog.find(c => c.id === id || norm(c.id) === norm(id) || norm(c.topic) === norm(id))
  if (found) return found

  // Final fallback to lightweight catalog basic info
  const light = (bundledClassesList || []).find(c => c.id === id || norm(c.id) === norm(id) || norm(c.topic) === norm(id))
  return light || null
}

export async function saveClase({ id, userId, topic, summary, keyPoints, quiz }) {
  return clasesFetch('/api/clases', {
    method: 'POST',
    body: JSON.stringify({ id, topic, summary, keyPoints, quiz })
  })
}

export async function deleteClase(id) {
  return clasesFetch(`/api/clases?id=${id}`, { method: 'DELETE' })
}

// ── CLASE PROGRESS ──────────────────────────────────────────────

export async function fetchClaseProgress(userId) {
  const data = await apiFetch(`/api/clase-progress?userId=${userId}`)
  return data.data || []
}

export async function saveClaseProgress(payload) {
  // payload may include: userId, claseId, readClase, readPuntos,
  // quizCompleted, quizScore, quizCorrect, quizTotal, quizAnswers, videoWatched
  return apiFetch('/api/clase-progress', {
    method: 'POST',
    body: JSON.stringify(payload)
  })
}

// ── EUNACOM QUESTIONS ────────────────────────────────────────────

export async function fetchEunacomQuestions({ claseId, eunacomCode, specialty, limit = 50, offset = 0 } = {}) {
  const params = new URLSearchParams()
  if (claseId) params.set('clase_id', claseId)
  else if (eunacomCode) params.set('eunacom_code', eunacomCode)
  else if (specialty) params.set('specialty', specialty)
  params.set('limit', String(limit))
  params.set('offset', String(offset))
  const data = await apiFetch(`/api/questions?${params.toString()}`)
  return data.data || []
}

// ── PERFIL EUNACOM (Biblioteca) ──────────────────────────────────

export async function fetchPerfil(params = {}) {
  const qs = new URLSearchParams(params).toString()
  return apiFetch(`/api/perfil${qs ? '?' + qs : ''}`)
}

// ── LEADERBOARD & STREAKS ────────────────────────────────────────────────────

export async function fetchLeaderboard(options = {}, maybeUserId = null) {
  let period = 'all'
  let userId = null
  let university = null
  let sede = null
  let country = null

  if (typeof options === 'string') {
    period = options
    userId = maybeUserId
  } else if (typeof options === 'object' && options !== null) {
    period = options.period || 'all'
    userId = options.userId || null
    university = options.university || null
    sede = options.sede || null
    country = options.country || null
  }

  const params = new URLSearchParams({ period })
  if (userId) params.set('userId', userId)
  if (university) params.set('university', university)
  if (sede) params.set('sede', sede)
  if (country) params.set('country', country)

  return apiFetch(`/api/leaderboard?${params.toString()}`)
}

// ── STUDY PLAN SETTINGS ──────────────────────────────────────────────────────

export async function fetchStudyPlanSettings(userId) {
  const data = await apiFetch(`/api/study-plan?userId=${userId}`)
  return data.data || null
}

export async function saveStudyPlanSettings(payload) {
  return apiFetch('/api/study-plan', {
    method: 'POST',
    body: JSON.stringify(payload)
  })
}

// ── USER PROFILES (Onboarding) ──────────────────────────────────────────────

export async function fetchUserProfile(userId) {
  const data = await apiFetch(`/api/user-profiles?userId=${userId}`)
  return data.data || null
}

export async function saveUserProfile(profile) {
  return apiFetch('/api/user-profiles', {
    method: 'POST',
    body: JSON.stringify(profile)
  })
}

// ── ADMIN: ALL USERS ─────────────────────────────────────────────────────────

const getAdminEmail = (email) => {
  if (email && email === 'dr.felipeyanez@gmail.com') return email
  if (typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
    return 'dr.felipeyanez@gmail.com'
  }
  return email || 'dr.felipeyanez@gmail.com'
}

export async function fetchAdminUsers(adminEmail) {
  const data = await apiFetch(`/api/admin-users?adminEmail=${encodeURIComponent(getAdminEmail(adminEmail))}`)
  return data.data || []
}

export async function fetchAdminUserDetail(userId, adminEmail) {
  const params = new URLSearchParams({ userId, adminEmail: getAdminEmail(adminEmail) })
  return apiFetch(`/api/admin-users?${params.toString()}`)
}

export async function grantPremiumAccess(adminEmail, targetUserId, months) {
  return apiFetch('/api/admin-users', {
    method: 'PATCH',
    body: JSON.stringify({ adminEmail: getAdminEmail(adminEmail), userId: targetUserId, months })
  })
}

// ── PAYMENTS (Mercado Pago) ───────────────────────────────────────────────────

export async function createCheckoutSession(userId, planId, discount = null, coupon = null) {
  return apiFetch('/api/user-profiles', {
    method: 'POST',
    body: JSON.stringify({ action: 'checkout', userId, planId, discount, coupon, via: promoVia() })
  })
}

// Plan sin cuenta: Mercado Pago solo con el correo; el plan pasa a la cuenta con ese correo
export async function createGuestCheckout(email, planId, coupon = null) {
  return apiFetch('/api/user-profiles', {
    method: 'POST',
    body: JSON.stringify({ action: 'guest_checkout', email, planId, coupon, via: promoVia() })
  })
}

export async function createPaypalOrder(userId, planId, coupon = null, discount = null) {
  return apiFetch('/api/user-profiles', {
    method: 'POST',
    body: JSON.stringify({ action: 'paypal_order', userId, planId, coupon, discount, via: promoVia() })
  })
}

// Email discount (?discount=30|40|50): { percent, expiresAt, expired } for this user
export async function getEmailDiscount(userId, discount) {
  return apiFetch('/api/user-profiles', {
    method: 'POST',
    body: JSON.stringify({ action: 'discount_status', userId, discount })
  })
}

// ── Libros ──
export async function fetchUserBooks(userId) {
  return apiFetch(`/api/user-profiles?action=books&userId=${encodeURIComponent(userId)}`)
}

export async function createBookCheckout(userId, skus) {
  return apiFetch('/api/user-profiles', {
    method: 'POST',
    body: JSON.stringify({ action: 'book_checkout', userId, skus })
  })
}

export async function createBookPaypalOrder(userId, skus) {
  return apiFetch('/api/user-profiles', {
    method: 'POST',
    body: JSON.stringify({ action: 'book_paypal_order', userId, skus })
  })
}

export async function captureBookPaypal(userId, paypalOrderId) {
  return apiFetch('/api/user-profiles', {
    method: 'POST',
    body: JSON.stringify({ action: 'book_paypal_capture', userId, paypalOrderId })
  })
}

export async function fetchBookRead(userId, item, file = 0, mode = '') {
  return apiFetch(`/api/user-profiles?action=book_read&userId=${encodeURIComponent(userId)}&item=${encodeURIComponent(item)}&file=${file}${mode ? `&mode=${mode}` : ''}`)
}

// Lector web: datos del lector por libro (avance, destacados, notas, marcadores). bookKey = `<item>:<archivo>` o `_prefs`
export async function fetchReaderData(userId, bookKey) {
  return apiFetch(`/api/user-profiles?action=reader_get&userId=${encodeURIComponent(userId)}&bookKey=${encodeURIComponent(bookKey)}`)
}

export async function saveReaderData(userId, bookKey, data) {
  return apiFetch('/api/user-profiles', {
    method: 'POST',
    body: JSON.stringify({ action: 'reader_put', userId, bookKey, data })
  })
}

export async function fetchBookPurchases(adminEmail) {
  return apiFetch(`/api/user-profiles?action=book_purchases&adminEmail=${encodeURIComponent(adminEmail)}`)
}

export async function grantBooks(adminEmail, data) {
  return apiFetch('/api/user-profiles', {
    method: 'POST',
    body: JSON.stringify({ action: 'book_grant', adminEmail, ...data })
  })
}

export async function markBookCreditUsed(adminEmail, userId, ref) {
  return apiFetch('/api/user-profiles', {
    method: 'POST',
    body: JSON.stringify({ action: 'book_credit_used', adminEmail, userId, ref })
  })
}

export async function capturePaypalOrder(userId, orderId) {
  return apiFetch('/api/user-profiles', {
    method: 'POST',
    body: JSON.stringify({ action: 'paypal_capture', userId, orderId })
  })
}

export async function createDonationSession(userId) {
  return apiFetch('/api/user-profiles', {
    method: 'POST',
    body: JSON.stringify({ action: 'donate', userId })
  })
}

// ── PAYPAL TRANSACTIONS (Admin) ───────────────────────────────────────────────

export async function fetchPaypalTransactions(adminEmail) {
  const data = await apiFetch(`/api/paypal-export?adminEmail=${encodeURIComponent(getAdminEmail(adminEmail))}`)
  return data.data || []
}

export function downloadPaypalCsv(adminEmail) {
  return apiDownload(`/api/paypal-export?format=csv`, 'paypal-transactions.csv')
}

// ── FINANCES & REVENUE (Admin) ────────────────────────────────────────────────

export async function fetchAdminFinances(adminEmail) {
  return apiFetch(`/api/admin-users?action=finances&adminEmail=${encodeURIComponent(getAdminEmail(adminEmail))}`)
}

export function downloadFinancesCsv(adminEmail) {
  return apiDownload(`/api/admin-users?action=finances&format=csv`, 'finanzas.csv')
}

// ── MAILING CAMPAIGNS & MARKETING ────────────────────────────────────────────

export async function fetchEmailMarketingStats(adminEmail) {
  return apiFetch(`/api/admin-users?action=email_marketing&adminEmail=${encodeURIComponent(getAdminEmail(adminEmail))}`)
}

export async function triggerMarketingDrip(adminEmail, dryRun = true) {
  return apiFetch(`/api/email-marketing-cron?adminEmail=${encodeURIComponent(getAdminEmail(adminEmail))}&dryRun=${dryRun}`)
}

export async function sendTestMarketingEmail(adminEmail, testEmail, campaignType) {
  return apiFetch(`/api/email-marketing-cron?action=send_test&adminEmail=${encodeURIComponent(getAdminEmail(adminEmail))}&testEmail=${encodeURIComponent(testEmail)}&campaignType=${encodeURIComponent(campaignType)}`)
}

export async function fetchTemplatePreview(adminEmail, type) {
  return apiFetch(`/api/admin-users?action=preview_template&adminEmail=${encodeURIComponent(getAdminEmail(adminEmail))}&type=${encodeURIComponent(type)}`)
}

export async function sendCampaign(adminEmail, targetEmails, subject, htmlContent) {
  return apiFetch('/api/admin-users', {
    method: 'POST',
    body: JSON.stringify({ adminEmail: getAdminEmail(adminEmail), targetEmails, subject, htmlContent })
  })
}

// ── SEO & GOOGLE SEARCH CONSOLE (Admin) ──────────────────────────────────────

export async function fetchAdminSeo(adminEmail) {
  return apiFetch(`/api/admin-users?action=seo&adminEmail=${encodeURIComponent(getAdminEmail(adminEmail))}`)
}

// ── APP SETTINGS ─────────────────────────────────────────────────────────────────

export async function fetchAppSettings() {
  const data = await apiFetch('/api/admin-users?action=settings')
  return data.settings || {}
}

export async function updateAppSetting(adminEmail, key, value) {
  return apiFetch('/api/admin-users', {
    method: 'POST',
    body: JSON.stringify({ adminEmail, action: 'settings', key, value })
  })
}

// ── HELPERS ───────────────────────────────────────────────────────────────────

export function genId() {
  return crypto.randomUUID()
}
