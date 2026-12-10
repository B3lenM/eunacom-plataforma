// Tienda / planes — modo 100% gratuito.
// Todo el banco de preguntas, módulos, libros y vistas son de acceso libre.
// Se mantienen los nombres de exportación que usa el frontend, pero sin cobros,
// planes de pago ni restricciones.

export const LIBRARY_ITEMS = [];
export const LIBRARY_MIN_PLAN_MONTHS = 0;
export const PLAN_FREE_ITEMS = [];
export const PACKS = [];
export const TOMOS = [];
export const RECONS = [];
export const EXTRAS = [];
export const SINGLES = [];
export const COLLECTIONS = [];
export const COUPONS = [];
export const APP_PLANS = [];
export const SALE_PLANS = [];
export const TRANSFER = null;
export const RECON_JUL2026 = null;
export const MIN_CHARGE_CLP = 0;
export const UPGRADE_CREDIT_DAYS = 0;

export const PRODUCTS = [];
export const MODULES = [];
export const TRANSFERFEE = 0;
export const lootsVoucher = null;

export function fmtClp(n) {
  return String(n ?? 0);
}
export function usdPrice(n) {
  return String(n ?? 0);
}
export function cartTotal() {
  return 0;
}
export function itemFiles() {
  return [];
}
export function isReleased() {
  return true;
}
export function expandSkus(skus) {
  return Array.isArray(skus) ? [...skus] : [];
}
export function resolveCoupon() {
  return null;
}
export function creditApplies() {
  return true;
}
export function looseValue() {
  return 0;
}
