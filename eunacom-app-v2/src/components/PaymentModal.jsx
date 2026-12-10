import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { X, CheckCircle2, BookOpen, Tag, Hourglass } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { createCheckoutSession, createPaypalOrder, getEmailDiscount, createGuestCheckout } from '../lib/api';
import { isAndroidApp, PLAY_BASE_PLANS } from '../lib/playBilling';
import PlayPayButton from './PlayPayButton';
import Paywall from './Paywall';
import { useSubscription } from '../contexts/SubscriptionContext';
import { APP_PLANS, SALE_PLANS, PRODUCTS, TRANSFER, RECON_JUL2026, MIN_CHARGE_CLP, TOMOS, EXTRAS, fmtClp, creditApplies, looseValue } from '../config/tienda';
import PayButtons from './PayButtons';
import '../styles/tienda.css';
import { track } from '../lib/analytics';
import { nextExam } from '../config/examen';

const DAYS = { 1: 30, 3: 90, 6: 180, 12: 365 };
export const fmtExpiry = iso => new Date(iso).toLocaleString('es-CL', { timeZone: 'America/Santiago', weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }) + ' h';
const PLANS = SALE_PLANS.map(p => ({ ...p, price: fmtClp(p.price), days: DAYS[p.months] }));
const BIBLIOTECA = PRODUCTS.biblioteca;
export { LIB_COVERS, LIB_ITEMS } from '../config/biblioteca';
import { LIB_COVERS, LIB_ITEMS, LIB_COVERS_ALL, LIB_BOOK_COUNT, LIB_3D } from '../config/biblioteca';

// Portadas que se deslizan solas (carrusel infinito). size = alto en px.
const CoverMarquee = ({ size = 150, speed = 28, covers = LIB_3D }) => (
  <div className="cov-marquee" style={{ '--cov-h': `${size}px`, '--cov-speed': `${speed}s` }} aria-hidden="true">
    <div className="cov-marquee__track">
      {[...covers, ...covers].map((c, i) => <img key={i} src={c} alt="" className="book-3d" loading="lazy" />)}
    </div>
  </div>
);

const PaymentModal = ({ onClose }) => {
  const androidApp = isAndroidApp();
  const { user, openAuthModal } = useAuth();
  const exam = nextExam();
  const { promo, coupon, setCoupon, upgradeCredit, libraryIncluded } = useSubscription();
  const navigate = useNavigate();
  const location = useLocation();
  const onBooksPage = location.pathname.startsWith('/biblioteca') || location.pathname.startsWith('/libros');
  const [couponInput, setCouponInput] = useState(coupon?.code || '');
  const [couponError, setCouponError] = useState('');
  const [showCouponBox, setShowCouponBox] = useState(true); // el campo del código queda siempre a la vista en el pago
  const credit = upgradeCredit?.amount || 0;
  
  // Read discount from URL or localStorage (30, 40, 50)
  const [couponPercent, setCouponPercent] = useState(() => {
    try {
      const urlParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
      const qDiscount = urlParams?.get('discount');
      if (qDiscount && [30, 40, 50].includes(Number(qDiscount))) return Number(qDiscount);
      const stored = localStorage.getItem('eunacom_pending_discount');
      if (stored && [30, 40, 50].includes(Number(stored))) return Number(stored);
    } catch {}
    return 0;
  });
  // The email coupon only counts if it was emailed to this user and hasn't expired (the server checks the same)
  const [emailExpires, setEmailExpires] = useState(null);
  const [emailExpired, setEmailExpired] = useState(false);
  useEffect(() => {
    if (!user?.id || !couponPercent) return;
    let alive = true;
    getEmailDiscount(user.id, couponPercent).then(r => {
      if (!alive) return;
      if (r?.percent) { setEmailExpires(r.expiresAt); return; }
      setCouponPercent(0); setEmailExpired(!!r?.expired);
      try { localStorage.removeItem('eunacom_pending_discount'); } catch {}
    }).catch(() => {});
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);
  const socialPercent = coupon?.percent || 0;
  const discountPercent = Math.max(couponPercent, promo?.percent || 0, socialPercent);
  const isPromoDiscount = !!promo && discountPercent === promo.percent;
  const isSocialCoupon = !!coupon && discountPercent === socialPercent && !isPromoDiscount;

  // Mismo cálculo que el servidor (planPricing): descuento mayor y luego el crédito por libros
  const plansToDisplay = React.useMemo(() => {
    // En la app Android se paga con Google Play: solo los planes que existen ahí (De por vida no)
    return PLANS.filter(p => !androidApp || PLAY_BASE_PLANS[p.id] || p.id === 'life').map(p => {
      const num = APP_PLANS.find(x => x.id === p.id).price;
      const discounted = discountPercent ? Math.round(num * (1 - discountPercent / 100)) : num;
      const final = credit && creditApplies(p.id) ? Math.max(MIN_CHARGE_CLP, discounted - credit) : discounted;
      // Precio tachado: sin promo, lo que costaría pagando mes a mes (el ahorro real del plan largo)
      const monthly = APP_PLANS[0].price * p.months;
      const anchor = final !== num ? num : (p.months > 1 && !p.lifetime ? monthly : null);
      const save = anchor ? Math.round((1 - final / anchor) * 100) : 0;
      return { ...p, oldPrice: anchor ? fmtClp(anchor) : null, anchorIsMonthly: final === num && !!anchor, price: fmtClp(final), save, saveClp: anchor && final !== num ? anchor - final : 0, creditApplied: discounted - final };
    });
  }, [discountPercent, credit]);

  const applyCoupon = () => {
    if (!couponInput.trim()) { setCoupon(null); setCouponError(''); return; }
    const c = setCoupon(couponInput);
    setCouponError(c ? '' : 'Código no válido');
  };

  const [selectedPlanId, setSelectedPlanId] = useState(() => {
    // /oferta deja marcado el plan que la persona eligió; si no, el plan marcado «Más elegido» (6 meses)
    try {
      const pick = sessionStorage.getItem('eunacom_plan_pick');
      if (pick) { sessionStorage.removeItem('eunacom_plan_pick'); if (PLANS.some(p => p.id === pick)) return pick; }
    } catch {}
    return SALE_PLANS.find(p => p.popular)?.id || '3m';
  });
  const selectedPlan = plansToDisplay.find(p => p.id === selectedPlanId) || plansToDisplay[2];
  const payRef = React.useRef(null);
  const libRef = React.useRef(null);
  const scrollToPay = () => payRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  // «¿Qué trae?»: baja a la biblioteca y la ilumina un momento para que se note dónde quedó
  const [libFlash, setLibFlash] = useState(false);
  const goLib = () => {
    const el = libRef.current; if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setLibFlash(true); setTimeout(() => setLibFlash(false), 1800);
  };
  const [isMobile, setIsMobile] = useState(typeof window !== 'undefined' ? window.innerWidth < 768 : false);
  const [loadingMp, setLoadingMp] = useState(false);
  const [errorMp, setErrorMp] = useState(null);
  // Oferta especial: cuenta regresiva hasta el fin de la promo
  const [nowTs, setNowTs] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNowTs(Date.now()), 1000); return () => clearInterval(t); }, []);
  const promoLeft = promo?.end ? Math.max(0, new Date(promo.end).getTime() - nowTs) : 0;
  const pad2 = n => String(n).padStart(2, '0');
  const leftParts = { d: Math.floor(promoLeft / 864e5), h: Math.floor(promoLeft / 36e5) % 24, m: Math.floor(promoLeft / 6e4) % 60, s: Math.floor(promoLeft / 1e3) % 60 };
  

  useEffect(() => {
    track('plans_viewed', { discount_percent: discountPercent || 0, logged_in: !!user });
  }, []);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // In-app PayPal order (charges the promo price). Falls back to the fixed-price PayPal link
  // if the PayPal API isn't configured on the server.
  // Sin sesión (p. ej. en /oferta) se ven los mismos planes; al pagar se pide entrar o crear cuenta y se queda en el plan elegido
  const askLogin = () => {
    try { sessionStorage.setItem('eunacom_plan_pick', selectedPlan.id); } catch {}
    track('checkout_login_prompt', { plan: selectedPlan.id });
    openAuthModal('register', `Crea tu cuenta (o inicia sesión) para pagar ${selectedPlan.name} · ${selectedPlan.price}`);
  };

  const handlePaypal = async () => {
    if (!user) return askLogin();
    setLoadingMp(true);
    setErrorMp(null);
    try {
      track('checkout_started', { gateway: 'paypal', plan: selectedPlan.id, discount_percent: discountPercent || 0 });
      const res = await createPaypalOrder(user.id, selectedPlan.id, coupon?.code, couponPercent || null);
      if (!res.approve_url) throw new Error('No approve_url');
      window.location.href = res.approve_url;
    } catch (err) {
      console.error(err);
      if (selectedPlan.paypal) window.location.href = selectedPlan.paypal;
      else setErrorMp('No pudimos abrir PayPal. Prueba con Mercado Pago o transferencia, o escríbenos por WhatsApp.');
    }
  };

  // Sin sesión: se paga con Mercado Pago solo con el correo (el plan pasa solo a la cuenta con ese correo)
  const [guestMail, setGuestMail] = useState(() => { try { return localStorage.getItem('eunacom_guest_email') || ''; } catch { return ''; } });
  const guestRef = React.useRef(null);
  const guestMailOk = /^[^\s@|]+@[^\s@|]+\.[^\s@|]+$/.test(guestMail.trim());
  const payAsGuest = async () => {
    if (!guestMailOk) {
      setErrorMp('Escribe tu correo para pagar: ahí te llega el acceso.');
      guestRef.current?.focus();
      return;
    }
    const email = guestMail.trim().toLowerCase();
    setLoadingMp(true);
    setErrorMp(null);
    try {
      try { localStorage.setItem('eunacom_guest_email', email); } catch {}
      track('checkout_started', { gateway: 'mercadopago', plan: selectedPlan.id, discount_percent: discountPercent || 0, guest: true });
      const res = await createGuestCheckout(email, selectedPlan.id, coupon?.code);
      if (!res.init_point) throw new Error('No init_point');
      window.location.href = res.init_point;
    } catch (err) {
      console.error(err);
      setErrorMp('No pudimos abrir el pago. Inténtalo de nuevo o escríbenos por WhatsApp.');
      setLoadingMp(false);
    }
  };

  const handleMercadoPago = async () => {
    if (!user) return payAsGuest();
    setLoadingMp(true);
    setErrorMp(null);
    try {
      track('checkout_started', { gateway: 'mercadopago', plan: selectedPlan.id, discount_percent: discountPercent || 0 });
      const res = await createCheckoutSession(user.id, selectedPlan.id, couponPercent, coupon?.code);
      if (res.init_point) {
        window.location.href = res.init_point;
      } else {
        throw new Error("No se pudo obtener el link de pago.");
      }
    } catch (err) {
      console.error(err);
      setErrorMp("Ocurrió un error al procesar el pago. Inténtalo de nuevo.");
      setLoadingMp(false);
    }
  };


  useEffect(() => {
    const onKey = e => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [onClose]);

  const planValue = id => {
    const p = plansToDisplay.find(x => x.id === id);
    return parseInt(String(p.price).replace(/\D/g, ''), 10);
  };

  return (
    <div className="plan-checkout" role="dialog" aria-modal="true" aria-label="Planes EUNACOM App">
      <style>{`.plan-guest{margin:.2rem 0 .9rem;padding:.85rem;border-radius:12px;background:rgba(56,189,248,.08);border:1px solid rgba(56,189,248,.35)}
.plan-guest label{display:block;font-weight:700;font-size:.9rem;margin-bottom:.4rem}.plan-guest label small{font-weight:500;opacity:.75}
.plan-guest input{width:100%;padding:.75rem .85rem;border-radius:10px;border:1px solid rgba(148,163,184,.45);background:rgba(15,23,42,.6);color:inherit;font-size:1rem}
.plan-guest p{margin:.5rem 0 0;font-size:.78rem;opacity:.8;line-height:1.4}
.oferta-hero{position:relative;overflow:hidden;margin:0 0 1rem;padding:1.15rem 1.1rem 1.1rem;border-radius:18px;background:linear-gradient(135deg,#ff3d5e 0%,#c2185b 45%,#5b1a8a 100%);color:#fff;box-shadow:0 18px 50px -18px rgba(255,61,94,.75)}
.oferta-hero:after{content:"";position:absolute;right:-60px;top:-60px;width:220px;height:220px;border-radius:50%;background:rgba(251,191,36,.28);filter:blur(30px)}
.oferta-hero__tag{display:inline-block;background:#fbbf24;color:#1a0b14;font-weight:900;font-size:.78rem;letter-spacing:.06em;text-transform:uppercase;padding:.35rem .8rem;border-radius:999px}
.oferta-hero__main{display:flex;align-items:center;gap:1rem;margin-top:.7rem;position:relative;z-index:1}
.oferta-hero__pct{font-size:3.6rem;font-weight:900;line-height:.9;letter-spacing:-.04em;color:#fbbf24;text-shadow:0 6px 24px rgba(0,0,0,.35)}
.oferta-hero h3{margin:0;font-size:1.45rem;font-weight:900;line-height:1.1}.oferta-hero h3 u{text-decoration-color:#fbbf24;text-decoration-thickness:3px}
.oferta-hero p{margin:.3rem 0 0;font-size:.85rem;opacity:.95;line-height:1.35}
.oferta-hero__timer{display:flex;align-items:center;gap:.45rem;margin-top:.85rem;position:relative;z-index:1}
.oferta-hero__timer>span{font-size:.8rem;font-weight:700;opacity:.9;margin-right:.2rem}
.oferta-hero__timer div{min-width:3.1rem;text-align:center;background:rgba(0,0,0,.28);border-radius:10px;padding:.3rem .35rem}
.oferta-hero__timer b{display:block;font-size:1.35rem;font-weight:900;line-height:1.1;font-variant-numeric:tabular-nums}.oferta-hero__timer small{font-size:.62rem;opacity:.85;text-transform:uppercase;letter-spacing:.05em}
.oferta-hero__list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.5rem;margin-top:.9rem;position:relative;z-index:1}
.oferta-hero__list button{all:unset;cursor:pointer;display:grid;grid-template-columns:1fr auto;align-items:baseline;gap:.05rem .5rem;padding:.6rem .75rem;border-radius:12px;background:rgba(255,255,255,.14);border:1.5px solid rgba(255,255,255,.28)}
.oferta-hero__list button.on{background:rgba(255,255,255,.24);border-color:#fbbf24}
.oferta-hero__list .n{font-weight:800;font-size:.95rem;white-space:nowrap}.oferta-hero__list s{font-size:.78rem;opacity:.75;text-align:right}
.oferta-hero__list b{font-size:1.25rem;font-weight:900}.oferta-hero__list em{grid-column:1/-1;font-style:normal;font-size:.82rem;font-weight:800;color:#fde68a;white-space:nowrap}
.oferta-hero__list b{grid-column:1/-1}
.oferta-save{display:inline-block;margin:.35rem 0 .15rem;padding:.3rem .65rem;border-radius:8px;background:rgba(251,191,36,.16);border:1px solid rgba(251,191,36,.55);color:#fbbf24;font-weight:800;font-size:.85rem}
.oferta-save--pay{display:block;margin:.15rem 0;font-style:normal;text-align:right;background:none;border:0;padding:0}
@media(max-width:520px){.oferta-hero__list button{grid-template-columns:1fr;padding:.55rem .65rem;min-width:0}.oferta-hero__list s{text-align:left;order:2}.oferta-hero__list .n{order:1}.oferta-hero__list b{order:3}.oferta-hero__list em{order:4;white-space:normal}.oferta-hero__pct{font-size:2.9rem}.oferta-hero h3{font-size:1.2rem}.oferta-hero__timer div{min-width:2.7rem}}`}</style>
      <div className="plan-checkout__bar">
        <div>
          <div className="plan-checkout__brand"><img src="/logo.png" alt="" width="26" height="26" /><span>eunacom<b>app</b></span></div>
        </div>
        <button onClick={onClose} aria-label="Cerrar" className="plan-checkout__close"><X size={20} /></button>
      </div>

      {exam && exam.days <= 120 && (
        <div className="plan-countdown">
          <Hourglass size={17} />
          <span>Faltan <b>{exam.days} días</b> para el EUNACOM del {exam.label}</span>
        </div>
      )}

      <div className="plan-checkout__body">
        {isPromoDiscount && (
          <div className="oferta-hero">
            <div className="oferta-hero__tag">⏳ Oferta especial · {promo.name}</div>
            <div className="oferta-hero__main">
              <div className="oferta-hero__pct">−{discountPercent}%</div>
              <div>
                <h3>en <u>todos</u> los planes</h3>
                <p>Precio especial para quienes llegaron por este link{promo.endLabel ? <> · hasta el <b>{promo.endLabel}</b></> : null}</p>
              </div>
            </div>
            {promoLeft > 0 && (
              <div className="oferta-hero__timer" aria-label="Tiempo que queda">
                <span>Termina en</span>
                <div><b>{leftParts.d}</b><small>días</small></div>
                <div><b>{pad2(leftParts.h)}</b><small>horas</small></div>
                <div><b>{pad2(leftParts.m)}</b><small>min</small></div>
                <div><b>{pad2(leftParts.s)}</b><small>seg</small></div>
              </div>
            )}
            <div className="oferta-hero__list">
              {plansToDisplay.filter(p => p.saveClp > 0).map(p => (
                <button type="button" key={p.id} className={selectedPlan.id === p.id ? 'on' : ''} onClick={() => { setSelectedPlanId(p.id); scrollToPay(); }}>
                  <span className="n">{p.name}</span>
                  <s>{p.oldPrice}</s>
                  <b>{p.price}</b>
                  <em>Ahorras {fmtClp(p.saveClp)}</em>
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="plan-r26a">
          <img src={RECON_JUL2026.cover} alt="Reconstrucción EUNACOM Julio 2026" />
          <div>
            <span className="plan-r26a__pill">Nueva · la última antes de tu examen</span>
            <h4>Reconstrucción EUNACOM Julio 2026</h4>
            <p>180 preguntas reales con explicación</p>
            <div className="plan-r26a__pr"><s>{fmtClp(RECON_JUL2026.price)}</s><b>GRATIS</b><em>con cualquier plan</em></div>
          </div>
        </div>
        {discountPercent > 0 && !isPromoDiscount && (
          <div className="plan-banner promo">
            <span>
              {isPromoDiscount ? `🔥 ${promo.name}: ${discountPercent}% DCTO${promo.endLabel ? ` hasta el ${promo.endLabel}` : ''}` : isSocialCoupon ? `🏷️ Código ${coupon.code}: ${discountPercent}% DCTO aplicado` : `🏷️ Tu ${discountPercent}% del correo ya está aplicado${emailExpires ? ` · vence el ${fmtExpiry(emailExpires)}` : ''}`}
            </span>
            <span className="pill">VÁLIDO</span>
          </div>
        )}
        {emailExpired && !discountPercent && (
          <div className="plan-banner credit">⏳ El descuento de tu correo ya venció. Estos son los precios de hoy.</div>
        )}
        {credit > 0 && (
          <div className="plan-banner credit">
            📚 Compraste libros hace poco: te descontamos <strong>{fmtClp(credit)}</strong> de los planes de 3 meses y de por vida
            {upgradeCredit?.until ? ` (válido hasta el ${new Date(upgradeCredit.until).toLocaleDateString('es-CL')})` : ''}.
          </div>
        )}

        <h2 className="plan-checkout__h2">Elige tu plan</h2>
        <div className="plan-collab">
          <img src="/logo.png" alt="" width="34" height="34" /><span className="plan-collab__app">eunacom<b>app</b></span>
          <span className="plan-collab__link" aria-hidden="true">
            <i />
            <svg viewBox="0 0 24 24" width="18" height="18"><defs><linearGradient id="pcPlus" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#60a5fa" /><stop offset="1" stopColor="#38bdf8" /></linearGradient></defs><path d="M12 4v16M4 12h16" stroke="url(#pcPlus)" strokeWidth="3" strokeLinecap="round" /></svg>
            <i />
          </span>
          <span className="plan-collab__aeebox">
            <img src="/tienda/aee-emblem.svg" alt="" className="plan-collab__aee" />
            <span>Academia Examen EUNACOM</span>
          </span>
        </div>

        <div className="plan-grid">
          {plansToDisplay.map(plan => {
            const selected = selectedPlan.id === plan.id;
            const perMonth = Math.round(planValue(plan.id) / plan.months);
            return (
              <div
                key={plan.id}
                className={`pack-card plan-card ${plan.popular ? 'star' : ''} ${selected ? 'selected' : ''}`}
                onClick={() => setSelectedPlanId(plan.id)}
              >
                {plan.popular && <span className="pack-ribbon">⭐ Más elegido</span>}
                <h3>{plan.name}</h3>
                <p className="desc">{plan.lifetime ? 'Acceso para siempre' : `${plan.days} días de acceso`}</p>
                {plan.tagline && <p className="desc" style={{ fontWeight: 700 }}>{plan.tagline}</p>}
                <div className="pack-price">
                  {plan.price}
                  {plan.oldPrice && <span className="was">{plan.oldPrice}</span>}
                </div>
                <div className="plan-permonth">
                  {plan.lifetime ? 'Un solo pago' : plan.months > 1 ? `≈ ${fmtClp(perMonth)} al mes` : '\u00a0'}
                  {plan.save > 0 && <span className="pack-save">Ahorras {plan.save} %</span>}
                </div>
                <div>
                  {plan.saveClp > 0 && <div className="oferta-save">🔥 Ahorras {fmtClp(plan.saveClp)}</div>}
                </div>
                {plan.anchorIsMonthly && <div className="plan-anchor-note">vs. {plan.oldPrice} pagando mes a mes</div>}
                <ul className="pack-feat">
                  <li><i>✓</i>+650 clases en video</li>
                  <li><i>✓</i>+47.000 preguntas y simulacros</li>
                  <li><i>✓</i>Reconstrucciones 2013–2026</li>
                  <li><i>✓</i><span><b>Reconstrucción Julio 2026 gratis</b> <span className="plan-libval">(suelta $12.999)</span></span></li>
                  <li className="plan-anki"><img src="/tienda/anki.webp" alt="Anki" /><span><b>+15.900 flashcards tipo Anki</b></span></li>
                  {plan.includesLibrary
                    ? <li className="plan-free"><i>✓</i><span><b>Biblioteca completa: {LIB_BOOK_COUNT} libros GRATIS de Academia Examen EUNACOM</b> <span className="plan-libval">(sola vale {fmtClp(BIBLIOTECA.price)})</span></span></li>
                    : <li className="no"><i>✕</i>Biblioteca de libros</li>}
                </ul>
                {plan.includesLibrary && (
                  <button type="button" className="plan-libstrip" onClick={e => { e.stopPropagation(); goLib(); }}>
                    <CoverMarquee size={64} speed={22} />
                    <span>{LIB_BOOK_COUNT} libros: tomos, reconstrucciones, Libros Gordos, Repaso Final, atlas y más <u>¿Qué trae? →</u></span>
                  </button>
                )}
                <button
                  className={`t-btn ${selected ? 'fill' : ''}`}
                  onClick={e => { e.stopPropagation(); setSelectedPlanId(plan.id); scrollToPay(); }}
                >
                  {selected ? '✓ Elegido · Pagar' : 'Elegir'}
                </button>
              </div>
            );
          })}
        </div>

        {!onBooksPage && !libraryIncluded && (
          <button type="button" onClick={() => { onClose(); navigate('/biblioteca'); }} className="plan-books">
            <CoverMarquee size={78} speed={26} />
            <span className="plan-books__txt">
              <small>¿Solo quieres los libros?</small>
              <b>Biblioteca completa · {LIB_BOOK_COUNT} libros · {fmtClp(BIBLIOTECA.price)}</b>
              <span>Tomos, reconstrucciones, Libros Gordos, Repaso Final y atlas, para leer en la app</span>
            </span>
            <span className="plan-books__go">Ver libros →</span>
          </button>
        )}

        {/* Qué es la biblioteca (para que se entienda qué traen 3 meses y de por vida) */}
        <div ref={libRef} className={`plan-lib ${libFlash ? 'is-flash' : ''}`}>
          <CoverMarquee size={210} speed={110} />
          <div className="plan-lib__text">
            <span className="tienda-kick">📚 Incluida desde 3 meses</span>
            <h3>¿Qué es la Biblioteca EUNACOM? <span className="plan-lib__count">{LIB_BOOK_COUNT} libros</span></h3>
            <p>Los libros de Academia Examen EUNACOM para estudiar el Perfil V3. Se leen dentro de la app, en el computador o el celular.</p>
            <div className="plan-lib__grid">
              {LIB_ITEMS.map(x => (
                <div key={x.t}><b>{x.n}</b><strong>{x.t}</strong><span>{x.d}</span></div>
              ))}
            </div>
            <div className="plan-lib__anki">
              <img src="/tienda/anki.webp" alt="Anki" className="plan-lib__anki-logo" width="44" height="44" />
              <b>+15.900</b>
              <span><strong>Flashcards tipo Anki</strong> con repetición espaciada, por especialidad y código. Vienen en <u>todos</u> los planes.</span>
            </div>
            <div className="plan-lib__value">
              Por separado: <s>{fmtClp(looseValue('biblioteca'))}</s> libro por libro, o <strong>{fmtClp(BIBLIOTECA.price)}</strong> el pack de {LIB_BOOK_COUNT} libros. Con 3 meses, 6 meses o De por vida <strong>viene incluida</strong>.
            </div>
          </div>
        </div>

        {/* Pago */}
        <div ref={payRef} className="plan-pay">
          <div className="plan-pay__sum">
            <div className="plan-pay__plan">
              <small>Completar pago</small>
              <b>{selectedPlan.name}</b>
              <span>{selectedPlan.lifetime ? 'Acceso para siempre' : `${selectedPlan.days} días de acceso`}{selectedPlan.includesLibrary ? ' · con biblioteca' : ''}</span>
            </div>
            <div className="plan-pay__amt">
              {selectedPlan.oldPrice && !selectedPlan.anchorIsMonthly && <s>{selectedPlan.oldPrice}</s>}
              <strong>{selectedPlan.price}</strong>
              {selectedPlan.saveClp > 0 && <em className="oferta-save oferta-save--pay">Ahorras {fmtClp(selectedPlan.saveClp)}</em>}
              <small>CLP · pago único</small>
            </div>
          </div>

          {androidApp ? (
            <PlayPayButton plan={selectedPlan} userId={user?.id} />
          ) : (<>
          <div className="plan-pay__coupon">
            {!showCouponBox ? (
              <button type="button" onClick={() => setShowCouponBox(true)} className="plan-link"><Tag size={13} /> ¿Tienes un código de descuento?</button>
            ) : (
              <>
                <div className="plan-pay__coupon-row">
                  <Tag size={15} />
                  <input
                    value={couponInput}
                    onChange={e => { setCouponInput(e.target.value.toUpperCase()); setCouponError(''); }}
                    onKeyDown={e => e.key === 'Enter' && applyCoupon()}
                    placeholder="Código de descuento"
                    aria-label="Código de descuento"
                  />
                  <button type="button" onClick={applyCoupon}>Aplicar</button>
                </div>
                {couponError && <div className="plan-pay__coupon-msg err">{couponError}</div>}
                {coupon && !couponError && discountPercent > socialPercent && <div className="plan-pay__coupon-msg">Ya tienes un descuento mayor aplicado; los códigos no se suman.</div>}
                {coupon && !couponError && discountPercent === socialPercent && <div className="plan-pay__coupon-msg ok">Código {coupon.code} aplicado: {socialPercent}% de descuento.</div>}
              </>
            )}
          </div>
          <p className="plan-refund">
            Al pagar aceptas nuestra <a href="/reembolsos" target="_blank" rel="noopener noreferrer">Política de Reembolsos</a>: como el acceso se activa de inmediato, no hay reembolsos una vez activado.
          </p>
          {!user && (
            <div className="plan-guest">
              <label htmlFor="plan-guest-mail">Tu correo <small>(no necesitas cuenta para pagar)</small></label>
              <input
                id="plan-guest-mail"
                ref={guestRef}
                type="email"
                inputMode="email"
                autoComplete="email"
                placeholder="tucorreo@gmail.com"
                value={guestMail}
                onChange={e => { setGuestMail(e.target.value); setErrorMp(null); }}
              />
              <p>Paga con Mercado Pago y después entra a la app <b>con este mismo correo</b>: tu plan se activa solo.</p>
            </div>
          )}
          <PayButtons
            loading={loadingMp}
            onMercadoPago={handleMercadoPago}
            onPaypal={handlePaypal}
            transferAmount={selectedPlan.price}
            transferWhat={`plan ${selectedPlan.name}`}
          />
          {selectedPlan.oldPrice && !selectedPlan.anchorIsMonthly && (
            <div style={{ color: 'var(--surface-400)', fontSize: '0.72rem', marginTop: '0.5rem', textAlign: 'center' }}>
              Si PayPal te muestra el precio sin descuento, paga con Mercado Pago o transferencia, o escríbenos por WhatsApp.
            </div>
          )}
          {errorMp && <div style={{ color: '#ef4444', fontSize: '0.8rem', marginTop: '0.4rem', textAlign: 'center' }}>{errorMp}</div>}
          </>)}
        </div>
      </div>

      {isMobile && (
        <div className="plan-mobile-cta">
          <button onClick={scrollToPay}>Pagar {selectedPlan.name} · {selectedPlan.price} →</button>
        </div>
      )}
    </div>
  );
};

// En la app Android se muestra el paywall con slides (Paywall.jsx). En la web, para verlo:
// localStorage.eunacom_paywall_preview = '1'
const PlansEntry = props => {
  let preview = false;
  try { preview = localStorage.getItem('eunacom_paywall_preview') === '1'; } catch {}
  return isAndroidApp() || preview ? <Paywall {...props} /> : <PaymentModal {...props} />;
};

export default PlansEntry;
