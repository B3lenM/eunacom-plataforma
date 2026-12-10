// Google Play Billing for the Android app. Inside Google Play we may only sell plans through
// Play (Google Pay, cards and Play balance appear in Google's own sheet); the server checks
// the purchase with Google and activates the plan (api/_play-billing.js).
// Modo 100% gratuito: sin API de pago de Google Play.

export const isAndroidApp = () =>
  typeof window !== 'undefined' && window.Capacitor?.getPlatform?.() === 'android'

// Plans in the app = one auto-renewing Play subscription with a base plan per length
// (create in Play Console → Subscriptions; ids must match api/_play-billing.js)
export const PLAY_SUBSCRIPTION = 'eunacom_premium'
export const PLAY_BASE_PLANS = { '1m': 'mensual', '3m': 'trimestral', '6m': 'semestral', '1y': 'anual' }
// «De por vida» no puede ser suscripción en Play: es una compra única (mismo id que api/_play-billing.js)
export const PLAY_LIFETIME = 'plan_de_por_vida'

// Modo gratuito: no hay precios ni compras de Play.
export async function getPlayPrices() {
  return {}
}

async function post() {
  return { ok: true, gratis: true }
}

export async function buyPlanWithPlay() {
  return { ok: true, gratis: true }
}

export const manageSubscription = () => Promise.resolve()

// Modo gratuito: no hay compras pendientes que sincronizar.
export async function finishPendingPlayPurchases() {
  return
}

// Modo gratuito: libros y contenidos son de acceso libre.
export const bookPlayId = sku => 'book_' + String(sku ?? '').toLowerCase().replace(/[^a-z0-9]/g, '_')

export async function getPlayBookPrices() {
  return {}
}

async function confirmBookOnServer() {
  return { ok: true, gratis: true }
}

export async function buyBookWithPlay() {
  return { ok: true, gratis: true }
}
