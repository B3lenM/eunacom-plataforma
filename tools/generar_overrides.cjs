#!/usr/bin/env node
// CAPA 3 · Genera data/overrides_v3.json con el mapeo explícito (itemId → sección/capítulo/tema V3)
// para los residuales que el diccionario no logró clasificar. Es auditable y editable a mano.
const fs = require('fs');
const path = require('path');
const BASE = path.join(__dirname, '..');
const R = function (p, d) { try { return JSON.parse(fs.readFileSync(path.join(BASE, p), 'utf8')); } catch (e) { return d; } };
const recl = R('data/reclasificacion_v3.json', { residuales: { tg: [], cuest: [] }, tg: {}, cuest: {} });
const tg = R('data/telegram_eunacom2026.json', { recursos: [] });
const cuest = R('eunacom_web/assets/data/cuestionarios.json', { cuestionarios: [] });

// patrones (en orden): si el nombre coincide, se asigna esa sección V3
const PATRONES = [
  [/brainstem|thalamus|hypothal|limbic|cerebell|ventricle|radiculopath|vestibular|nerve|brain|spinal|plexus|cranial|demyelin|movement disorder|neuromusc/, 'neuro', 'Neurología y Geriatría'],
  [/thrombocytopen|hypersensitivity|platelet|coagul|anemi|hemoglobin|myeloprolif|leuk|lymphom|antiplatelet|hemostas/, 'hemato', 'Hematología'],
  [/gallstone|colorectal|diarrh|fluids|bowel|intestin|colon|gastric|esophag|hepat|cirrhos|liver/, 'gastro', 'Gastroenterología'],
  [/hand|lumbar|back pain|knee|shoulder|hip|wrist|ankle|fracture|musculoskelet|bone|joint/, 'trauma', 'Traumatología'],
  [/lens|gaze|visual|retin|macul|optic|glaucom|cataract/, 'oftalmo', 'Oftalmología'],
  [/sinus|ear|hearing|auditory|laryng|pharyng|salivary|facial nerve|neck mass/, 'otorrino', 'Otorrinolaringología'],
  [/uterin|uterine|vaginal|ovar|cervical|endometri|breast|pelvic/, 'ginecologia', 'Ginecología'],
  [/fertiliz|pregnan|obstet|labor|fetal|placenta|puerper/, 'obstetricia', 'Obstetricia'],
  [/vaccin|immuniz|defense mechanism|bacteri|viral|fungal|parasit|infect|antibiotic|sepsis/, 'infecto', 'Infectología'],
  [/dissociative|psycholog|psychiatr|mood|anxiety|depress|somato|personality disorder|grief/, 'psiquiatria', 'Psiquiatría'],
  [/tubule|nephron|renal|kidney|acid excretion|diluting|concentrating|diuretic/, 'nefro', 'Nefrología'],
  [/wiggers|venous pressure|cardiac|cardio|heart|ecg|ekg|bundle|branch|pressure volume|coronary|valvul|myocard/, 'cardio', 'Cardiología'],
  [/asthma|copd|pulmon|lung|respirat|airway|pleura|oxygen|gas exchange|sleep apnea/, 'respiratorio', 'Neumología'],
  [/thyroid|adrenal|pituitar|calcium|hormone|endocrin|vitamin|obes/, 'endocrino', 'Endocrinología'],
  [/diabet|insulin|glyc|lipid|cholesterol|dislipid/, 'diabetes', 'Diabetes y Dislipidemias'],
  [/arthritis|arthrit|lupus|vasculit|gout|spondylo|rheum|autoimmun|muscle|myosit/, 'reuma', 'Reumatología'],
  [/skin|dermat|rash|papul|vesicle|pigment|hair|nail/, 'dermato', 'Dermatología'],
  [/surgery|surgical|anesthe|operat|hernia|wound|abdomen|appendic|bowel obstruction|laparosc/, 'cxyanestesia', 'Cirugía General y Anestesia'],
  [/epidemiol|biostat|screening|prevent|public health|trial|significance|sensitiv|specific|predictive value|risk|outbreak|nosocomial|consent|confidential|ethical|quality/, 'saludpublica', 'Salud Pública'],
  [/pediatric|child|infant|newborn|neonat|adolesc|growth|development|school/, 'pediatria', 'Pediatría'],
  [/urolog|bladder|prostate|testicul|scrotal|urinar|renal mass|adrenal mass/, 'uro', 'Urología'],
  // ciencias básicas (no tienen tema clínico V3 ⇒ grupo propio, nunca "Material complementario")
  [/dna|rna|gene|genetic|genom|protein|enzyme|biochem|molecul|cell|cellular|histolog|embryolog|physiolog|patholog|apoptosis|necrosis|neoplas|inflamm|immunolog|micro?bio|pharmac|drug|receptor|signal|transcript|replicat|metabol|epithel|connective|chemotherap|oncogen/, 'basicas', 'Fundamentos (ciencias básicas)'],
];

const overrides = R('data/overrides_v3.json', {}) || {};
let n = 0;
recl.residuales.tg.forEach(function (r) {
  const t = String(r.nombre || '').toLowerCase();
  for (let i = 0; i < PATRONES.length; i++) {
    if (PATRONES[i][0].test(t)) {
      overrides[r.id] = { seccionV3: PATRONES[i][1], capituloV3: null, temaV3: null, regla: 'patron: ' + PATRONES[i][1], fuente: 'residuales_v3' };
      n++;
      return;
    }
  }
  overrides[r.id] = { seccionV3: 'basicas', capituloV3: null, temaV3: null, regla: 'sin patrón → fundamentos', fuente: 'residuales_v3' };
  n++;
});
fs.writeFileSync(path.join(BASE, 'data', 'overrides_v3.json'), JSON.stringify(overrides, null, 1));
const porSec = {};
Object.keys(overrides).forEach(function (k) { const s = overrides[k].seccionV3; porSec[s] = (porSec[s] || 0) + 1; });
console.log('overrides escritos:', n, '· total en el archivo:', Object.keys(overrides).length);
console.log('  por sección:', JSON.stringify(porSec));
console.log('OK -> data/overrides_v3.json');
