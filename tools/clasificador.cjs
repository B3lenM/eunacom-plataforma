// Clasificador de preguntas: sección del hub + especialidad clínica + limpieza de texto
const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const SECCION_POR_CLAVE = [
  ['cardio', 'cardio'], ['cardiolog', 'cardio'], ['respir', 'respiratorio'], ['neumolog', 'respiratorio'],
  ['gastro', 'gastro'], ['digest', 'gastro'], ['hemat', 'hemato'], ['nefro', 'nefro'], ['reuma', 'reuma'],
  ['inmunolog', 'reuma'], ['neurolog', 'neuro'], ['neuropsiqui', 'neuro'], ['endocrin', 'endocrino'],
  ['diabetes', 'diabetes'], ['infectolog', 'infecto'], ['psiquiatr', 'psiquiatria'], ['salud_publica', 'saludpublica'],
  ['dermat', 'dermato'], ['otorrino', 'otorrino'], ['oftalmo', 'oftalmo'], ['oftalmolog', 'oftalmo'],
  ['trauma', 'trauma'], ['traumatolog', 'trauma'], ['urolog', 'uro'], ['gineco', 'ginecologia'],
  ['obstetr', 'obstetricia'], ['gine_obste', 'obstetricia'], ['pediatr', 'pediatria'], ['cirug', 'cxyanestesia'],
  ['anestesia', 'cxyanestesia'], ['laboratorio', 'laboratorio'], ['imagen', 'imagenologia'],
];
function seccionDe(texto) {
  const t = norm(texto).replace(/\s+/g, '_');
  for (const p of SECCION_POR_CLAVE) if (t.indexOf(p[0]) >= 0) return p[1];
  return null;
}
const KEYWORDS = {
  cardio: ['infarto', 'angina', 'arritmia', 'fibrilacion', 'taquicardia', 'bradicardia', 'insuficiencia cardiaca', 'valvulopat', 'miocardiopat', 'endocarditis', 'pericarditis', 'hipertension arterial', 'electrocardiograma', 'shock cardiogenico', 'sincope', 'estenosis aortica', 'soplo', 'coronari', 'antiarritmic', 'digoxina'],
  respiratorio: ['epoc', 'asma', 'neumonia', 'bronquitis', 'derrame pleural', 'neumotorax', 'tuberculosis', 'hemoptisis', 'espirometria', 'oxigeno', 'ventilacion', 'embolia pulmonar', 'apnea', 'faringitis', 'laringitis', 'amigdalitis'],
  gastro: ['dolor abdominal', 'dispepsia', 'ulcera', 'reflujo', 'hepatitis', 'cirrosis', 'ascitis', 'ictericia', 'diarrea', 'constipacion', 'endoscopia', 'pancreatitis', 'colecistitis', 'hernia hiatal', 'hemorragia digestiva', 'melena', 'hematemesis', 'celiaca', 'crohn', 'colitis'],
  hemato: ['anemia', 'hemoglobina', 'plaquetas', 'leucemia', 'linfoma', 'coagulacion', 'trombosis', 'anticoagul', 'pancitopenia', 'transfusion', 'ferropenica', 'mieloma', 'hematocrito', 'trombocitopenia'],
  nefro: ['creatinina', 'insuficiencia renal', 'nefrotico', 'nefritico', 'dialisis', 'hiperkalemia', 'hiponatremia', 'hipernatremia', 'proteinuria', 'hematuria', 'diuretico', 'glomerulonefritis', 'acidosis tubular'],
  reuma: ['artritis', 'lupus', 'esclerodermia', 'vasculitis', 'gota', 'artrosis', 'espondilitis', 'reumatoide', 'fibromialgia', 'sjogren', 'polimialgia'],
  neuro: ['cefalea', 'epilepsia', 'convulsion', 'acv', 'demencia', 'delirium', 'parkinson', 'esclerosis multiple', 'meningitis', 'neuropatia', 'paralisis facial', 'ictus', 'alzheimer'],
  endocrino: ['tiroides', 'tiroidea', 'hipotiroidismo', 'hipertiroidismo', 'tsh', 'cortisol', 'suprarrenal', 'prolactina', 'acromegalia', 'hipofisis', 'osteoporosis', 'cushing', 'addison', 'hipercalcemia'],
  diabetes: ['diabetes', 'glicemia', 'hba1c', 'insulina', 'hipoglucemia', 'metformina', 'cetoacidosis', 'dislipidemia', 'colesterol', 'trigliceridos', 'estatina'],
  infecto: ['sepsis', 'antibiotic', 'antibi', 'vih', 'tubercul', 'celulitis', 'herpes', 'influenza', 'covid', 'dengue', 'vacuna', 'infeccion urinaria'],
  psiquiatria: ['depresion', 'ansiedad', 'suicid', 'esquizofrenia', 'psicosis', 'bipolar', 'insomnio', 'alcohol', 'trastorno de personalidad', 'panico', 'antidepresivo', 'litio'],
  pediatria: ['lactante', 'recien nacido', 'neonato', 'pediatric', 'escolar', 'adolescente', 'desarrollo psicomotor', 'ictericia neonatal', 'lactancia', 'percentil', 'apgar'],
  ginecologia: ['anticonceptiv', 'menstrual', 'amenorrea', 'menopausia', 'utero', 'ovario', 'mamografia', 'papanicolau', 'endometriosis', 'piso pelvico'],
  obstetricia: ['parto', 'puerperio', 'prenatal', 'cesarea', 'eclampsia', 'preeclampsia', 'metrorragia', 'aborto', 'gestacional', 'monitoreo fetal'],
  dermato: ['dermatitis', 'psoriasis', 'melanoma', 'nevo', 'urticaria', 'acne', 'herpes zoster', 'eritema', 'prurito', 'lesion cutanea'],
  oftalmo: ['ojo rojo', 'agudeza visual', 'glaucoma', 'retina', 'catarata', 'conjuntivitis', 'fondo de ojo', 'diplopia', 'queratitis'],
  otorrino: ['oido', 'audicion', 'otitis', 'hipoacusia', 'vertigo', 'tinnitus', 'epistaxis', 'sinusitis', 'rinosinus', 'disfonia'],
  trauma: ['fractura', 'luxacion', 'esguince', 'politraumatizado', 'traumatismo', 'ortopedia', 'femur', 'radio distal', 'tobillo'],
  uro: ['prostata', 'urolitiasis', 'calculo renal', 'colico renal', 'vejiga', 'testiculo', 'hidronefrosis', 'retencion urinaria'],
  cxyanestesia: ['abdomen agudo', 'apendicitis', 'preoperatorio', 'anestesia', 'postoperatorio', 'sutura', 'hernia inguinal', 'laparoscopia'],
  saludpublica: ['epidemiologia', 'cohorte', 'casos y controles', 'sensibilidad', 'especificidad', 'salud publica', 'bioetica', 'consentimiento', 'incidencia', 'prevalencia', 'odds ratio'],
};
const PESO = [];
Object.keys(KEYWORDS).forEach(function (esp) { KEYWORDS[esp].forEach(function (k) { PESO.push([k, esp]); }); });
function especialidadDe(texto) {
  const t = norm(texto);
  const punt = {};
  PESO.forEach(function (kw) { if (t.indexOf(kw[0]) >= 0) punt[kw[1]] = (punt[kw[1]] || 0) + (kw[0].length > 12 ? 2 : 1); });
  let mejor = null;
  Object.keys(punt).forEach(function (k) { if (!mejor || punt[k] > punt[mejor]) mejor = k; });
  return mejor || 'general';
}
function limpia(t) {
  let s = String(t || '').replace(/\s+/g, ' ').trim();
  s = s.replace(/\b(calificaci[oó]n|puntos)\s+[\d.,]+\s*(de|del)\s+[\d.,]+\s*\(?\s*\d*%?\s*\)?/gi, ' ');
  s = s.replace(/\b(comenzado el|finalizado en)\s+[^.]{0,45}/gi, ' ');
  return s.replace(/\s+/g, ' ').trim();
}
module.exports = { seccionDe, especialidadDe, limpia, norm, KEYWORDS };