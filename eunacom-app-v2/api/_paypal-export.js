// PayPal export — modo gratuito (sin pasarelas de pago).
export default async function handler(req, res) {
  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json');
  return res.end(JSON.stringify({ ok: true, message: 'modo gratuito' }));
}
