// asistente.js · Netlify Function OPCIONAL para el asistente IA de estudio.
// La clave de la IA vive SOLO aquí (process.env.AI_API_KEY); nunca en el cliente.
// Sin AI_API_KEY responde 501 y la web muestra «Asistente IA no configurado».
const LIMITE = 20;                 // consultas por minuto y por IP (memoria de instancia)
const hits = new Map();
function json(code, obj) {
  return { statusCode: code, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }, body: JSON.stringify(obj) };
}
exports.handler = async function (event) {
  if (event.httpMethod !== 'POST') return json(405, { error: 'method_not_allowed' });
  const ip = (event.headers && (event.headers['x-nf-client-connection-ip'] || event.headers['client-ip'])) || 'anon';
  const now = Date.now();
  const arr = (hits.get(ip) || []).filter(function (t) { return now - t < 60000; });
  if (arr.length >= LIMITE) return json(429, { error: 'limite_de_uso', detalle: 'Demasiadas consultas; espera un minuto.' });
  arr.push(now); hits.set(ip, arr);
  let body = {};
  try { body = JSON.parse(event.body || '{}'); } catch (e) { }
  const pregunta = String(body.pregunta || '').trim();
  if (pregunta.length < 10 || pregunta.length > 2000) return json(400, { error: 'pregunta_invalida' });
  const KEY = process.env.AI_API_KEY;
  const BASE = process.env.AI_BASE_URL || 'https://api.openai.com/v1';
  const MODEL = process.env.AI_MODEL || 'gpt-4o-mini';
  if (!KEY) return json(501, { error: 'ia_no_configurada', detalle: 'Define AI_API_KEY en Netlify (opcional).' });
  try {
    const r = await fetch(BASE + '/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + KEY },
      body: JSON.stringify({
        model: MODEL, max_tokens: 350,
        messages: [
          { role: 'system', content: 'Eres un asistente de estudio para el examen EUNACOM (Chile). Responde en español de Chile, breve (máx. 150 palabras): aclara la idea clave, por qué las otras alternativas no son correctas y una mnemotecnia. No inventes datos clínicos ni dosis dudosas; si no estás seguro, dilo. No reemplazas el juicio clínico.' },
          { role: 'user', content: pregunta }
        ]
      })
    });
    if (!r.ok) return json(502, { error: 'ia_error', detalle: 'HTTP ' + r.status });
    const j = await r.json();
    const texto = j && j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content;
    if (!texto) return json(502, { error: 'ia_sin_respuesta' });
    return json(200, { texto: texto, modelo: MODEL, aviso: 'Respuesta generada por IA; no reemplaza el juicio clínico.' });
  } catch (e) {
    return json(502, { error: 'ia_no_disponible' });
  }
};
