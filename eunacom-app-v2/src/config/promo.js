// Client side of the promo rules. The rules live in api/_promo.js (shared with checkout);
// the live promo comes from useSubscription().promo, which reads the admin setting.
export { resolvePromo, parsePromoSetting, DEFAULT_PROMO } from '../../api/_promo.js'

export function promoPrice(clpString, percent) {
  const num = parseInt(String(clpString).replace(/\D/g, ''), 10)
  return `$${Math.round(num * (1 - percent / 100)).toLocaleString('es-CL')}`
}

// Promo con scope 'oferta': solo para quien abre la app directo en /oferta (link de grupos/redes).
// Se marca al cargar la página (no al navegar dentro de la app) y dura 3 días en este navegador.
const VIA_KEY = 'eunacom_via_oferta'
const VIA_DAYS = 3
try {
  if (typeof window !== 'undefined' && window.location.pathname.startsWith('/oferta')) localStorage.setItem(VIA_KEY, String(Date.now()))
} catch {}
export function cameViaOferta() {
  try { const t = Number(localStorage.getItem(VIA_KEY)); return !!t && Date.now() - t < VIA_DAYS * 86400000 } catch { return false }
}
export const promoVia = () => (cameViaOferta() ? 'oferta' : null)
