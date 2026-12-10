#!/usr/bin/env python3
"""
Reclasificación total del material sobre la taxonomía maestra de libro_eunacom_v3
(Sección → Capítulo → Tema) en 3 capas:

  Capa 1  Normalización + diccionario médico de sinónimos y siglas (ES/EN, estilo EUNACOM)
  Capa 2  Coincidencia por tokens y contexto (título, nombre de archivo, texto del post, hoja del Excel)
          contra las 21 secciones, los 95 capítulos (bloques) y los 395 títulos de tema del libro
  Capa 3  Residuales: lista completa + overrides manuales (data/overrides_v3.json)

Salidas:
  data/reclasificacion_v3.json  → { itemId: {seccionV3, capituloV3, temaV3, confianza, capa} }
  data/residuales_v3.json       → lo que sigue sin clasificar (revisión directa)

Uso:
  python3 scripts/reclasificar_v3.py                 # informe + salidas
  python3 scripts/reclasificar_v3.py --verbose
"""
import json, re, sys, unicodedata, collections
from pathlib import Path

BASE = Path(__file__).resolve().parent.parent
def R(p, d=None):
    try:
        return json.loads((BASE / p).read_text(encoding='utf-8'))
    except Exception:
        return d if d is not None else {}

# ── normalización ──
def norm(s):
    s = unicodedata.normalize('NFD', str(s or ''))
    s = ''.join(c for c in s if unicodedata.category(c) != 'Mn')
    s = s.lower()
    s = re.sub(r'^\s*\d+[.\-\s]+', ' ', s)          # quita numeración inicial (01. / 3-)
    s = re.sub(r'\bquiz\b|\bslide ?book\b|\bslides?\b|\blecture\b|\bnotes?\b|\bpdf\b|\bmp4\b', ' ', s)
    s = re.sub(r'[^a-z0-9]+', ' ', s)
    return re.sub(r'\s+', ' ', s).strip()

def tokens(s):
    return [w for w in norm(s).split() if len(w) > 2]


# ── CAPA 1 · diccionario médico (siglas chilenas/EUNACOM + términos en inglés de los apuntes del canal) ──
SEC_ALIAS = {
    'neurologiaygeriatria': 'neuro', 'cirugiageneralyanestesia': 'cxyanestesia',
    'psiquiatriageneral': 'psiquiatria', 'neumologia': 'respiratorio',
    'oftalmologia': 'oftalmo', 'dermatologia': 'dermato', 'traumatologia': 'trauma',
    'urologia': 'uro', 'otorrinolaringologia': 'otorrino', 'cardiologia': 'cardio',
    'gastroenterologia': 'gastro', 'nefrologia': 'nefro', 'hematologia': 'hemato',
    'infectologia': 'infecto', 'reumatologia': 'reuma', 'endocrinologia': 'endocrino',
    'pediatria': 'pediatria', 'ginecologia': 'ginecologia', 'obstetricia': 'obstetricia',
    'saludpublica': 'saludpublica', 'diabetes': 'diabetes', 'cirugia': 'cxyanestesia',
    'neurologia': 'neuro',
}
SIN = {}
SIN['cardio'] = ['hta', 'hipertension arterial', 'fa', 'fibrilacion auricular', 'flutter', 'icc', 'insuficiencia cardiaca',
    'iam', 'infarto', 'sca', 'sindrome coronario', 'angina', 'tep', 'tromboembolico', 'tvp', 'rcp', 'pcr',
    'paro cardiorrespiratorio', 'arritmia', 'bloqueo av', 'valvulopatia', 'estenosis aortica', 'mitral',
    'endocarditis', 'pericarditis', 'miocardiopatia', 'miocarditis', 'sincope', 'ecg', 'electrocardiograma',
    'shock cardiogenico', 'hipertension', 'angioplastia', 'cardiopatia', 'soplo', 'aorta', 'vascular periferico',
    'cardiac', 'cardiology', 'heart', 'heart failure', 'atrial fibrillation', 'arrhythmia', 'ischemia',
    'myocardial', 'valvular', 'aortic', 'coronary', 'pericardial', 'myocarditis', 'hypertension']
SIN['respiratorio'] = ['nac', 'epoc', 'sbo', 'sbor', 'ira', 'tb', 'tbc', 'tuberculosis', 'derrame pleural', 'asma',
    'coqueluche', 'influenza', 'neumonia', 'bronquitis', 'neumotorax', 'hemoptisis', 'espirometria',
    'embolia pulmonar', 'apnea', 'sdra', 'ventilacion mecanica', 'oxigenoterapia', 'pulmonar',
    'respiratory', 'pulmonary', 'lung', 'asthma', 'copd', 'pneumonia', 'pleural', 'pneumothorax',
    'respiratory failure', 'sleep apnea', 'cystic fibrosis', 'restrictive lung', 'obstructive lung',
    'lung cancer', 'ventilation', 'bronchiectasis', 'hemoptysis']
SIN['gastro'] = ['hda', 'hdb', 'hemorragia digestiva', 'rge', 'reflujo', 'ugd', 'ulcera', 'eii', 'crohn', 'colitis ulcerosa',
    'dhc', 'cirrosis', 'ictericia', 'pancreatitis', 'celiaca', 'hepatitis', 'ascitis', 'encefalopatia hepatica',
    'varices esofagicas', 'dolor abdominal', 'diarrea', 'constipacion', 'dispepsia', 'colecistitis', 'colangitis',
    'hernia hiatal', 'melena', 'hematemesis', 'gastrointestinal', 'liver', 'hepatic', 'cirrhosis', 'colon',
    'biliary', 'biliar', 'esophagus', 'esophag', 'stomach', 'gastric', 'intestinal', 'bowel', 'celiac',
    'diverticul', 'jaundice', 'ascites', 'gastric disorders']
SIN['hemato'] = ['anemia', 'ferropenica', 'hemoglobina', 'plaquetas', 'trombocitopenia', 'leucemia', 'linfoma',
    'mieloma', 'coagulacion', 'trombosis', 'anticoagulante', 'pancitopenia', 'transfusion', 'hematocrito',
    'hemofilia', 'von willebrand', 'neutropenia', 'blood', 'coagulation', 'platelet', 'leukemia', 'lymphoma',
    'myeloma', 'hemostasis', 'hemoglobin', 'hematology']
SIN['nefro'] = ['ira', 'lra', 'injuria renal aguda', 'erc', 'enfermedad renal cronica', 'nta', 'shu', 'itu',
    'infeccion urinaria', 'litiasis', 'calculo renal', 'nefritico', 'nefrotico', 'glomerulonefritis', 'creatinina',
    'dialisis', 'hiperkalemia', 'hipokalemia', 'hiponatremia', 'hipernatremia', 'proteinuria', 'hematuria',
    'diuretico', 'acidosis tubular', 'sindrome nefrotico', 'renal', 'nephro', 'kidney', 'dialysis', 'electrolyte',
    'acid base', 'metabolic acidosis', 'metabolic alkalosis', 'nephrotic', 'nephritic', 'glomerular',
    'acute kidney', 'chronic kidney', 'urolithiasis']

STOP = set('the and with for from into de del la el los las una uno unos y en a para con sin sobre por sus su al mas menos tipo tipos caso casos parte general otras otros clinical basic introduction approach overview review chapter tema modulo capitulo'.split())
def tokens_util(s):
    return [w for w in tokens(s) if w not in STOP]

SIN['reuma'] = ['artritis reumatoide', 'lupus', 'vasculitis', 'gota', 'artrosis', 'espondilitis', 'esclerodermia',
    'sjogren', 'polimialgia', 'fibromialgia', 'reumatoide', 'rheumatology', 'arthritis', 'gout', 'autoimmune',
    'spondylo', 'scleroderma', 'myositis', 'vasculit']
SIN['neuro'] = ['acv', 'ave', 'ictus', 'tec', 'ela', 'em', 'htec', 'cefalea', 'epilepsia', 'delirium', 'demencia',
    'parkinson', 'alzheimer', 'meningitis', 'encefalitis', 'neuropatia', 'paralisis facial', 'convulsion',
    'esclerosis multiple', 'miastenia', 'hernia discal', 'lumbalgia', 'cervicalgia', 'guillain', 'geriatria',
    'caidas', 'fragilidad', 'neurology', 'brain', 'stroke', 'seizure', 'epilepsy', 'headache', 'dementia',
    'spinal cord', 'cerebral', 'neuropathy', 'multiple sclerosis', 'geriatric', 'vertigo', 'migraine']
SIN['endocrino'] = ['hipotiroidismo', 'hipertiroidismo', 'basedow', 'graves', 'cushing', 'addison', 'tiroides', 'bocio',
    'nodulo tiroideo', 'tsh', 'cortisol', 'suprarrenal', 'prolactina', 'acromegalia', 'hipofisis', 'osteoporosis',
    'hipercalcemia', 'hipocalcemia', 'feocromocitoma', 'sindrome metabolico', 'thyroid', 'adrenal', 'pituitary',
    'calcium', 'hormone', 'hypercalcemia', 'parathyroid', 'menopause', 'thyrotoxicosis', 'endocrinology']
SIN['diabetes'] = ['dm1', 'dm2', 'dmg', 'diabetes', 'cad', 'cetoacidosis', 'shh', 'estado hiperosmolar', 'glicemia',
    'hba1c', 'insulina', 'hipoglucemia', 'metformina', 'dislipidemia', 'colesterol', 'trigliceridos', 'estatina',
    'insulin', 'glycemia', 'hypoglycemia', 'dyslipidemia', 'cholesterol', 'lipid', 'ketoacidosis', 'diabetic']
SIN['infecto'] = ['vih', 'sida', 'sifilis', 'its', 'sepsis', 'choque septico', 'antibiotico', 'celulitis', 'herpes',
    'covid', 'dengue', 'vacuna', 'pni', 'tetanos', 'meningitis bacteriana', 'hepatitis viral', 'parasitosis',
    'chagas', 'malaria', 'infectious', 'infection', 'microbiology', 'bacteria', 'viral', 'virus', 'fungal',
    'antibiotic', 'hiv', 'vaccine', 'immunization', 'parasit', 'sti', 'septic']
SIN['psiquiatria'] = ['depresion', 'ansiedad', 'suicidio', 'esquizofrenia', 'psicosis', 'bipolar', 'insomnio', 'alcohol',
    'drogas', 'trastorno de personalidad', 'panico', 'antidepresivo', 'litio', 'toc', 'tda', 'autismo',
    'substance abuse', 'psychiatry', 'depression', 'anxiety', 'schizophrenia', 'suicide', 'substance',
    'addiction', 'psychosis', 'mental health', 'eating disorder', 'ptsd']
SIN['pediatria'] = ['rn', 'recien nacido', 'neonatal', 'ictericia neonatal', 'deshidratacion', 'vacunas',
    'malnutricion', 'talla baja', 'exantemas', 'desarrollo psicomotor', 'apgar', 'prematuro', 'lactante',
    'escolar', 'adolescente', 'pediatrico', 'growth', 'development', 'newborn', 'infant', 'child', 'pediatric',
    'breastfeeding', 'weaning', 'congenital', 'intussusception']

SIN['ginecologia'] = ['sua', 'pap', 'papanicolau', 'cacu', 'sop', 'ovario poliquistico', 'menstrual', 'amenorrea',
    'menopausia', 'utero', 'ovario', 'mamografia', 'endometriosis', 'miomatosis', 'prolapso', 'cancer de mama',
    'cancer cervicouterino', 'vph', 'anticonceptivos', 'climaterio', 'gynecology', 'gynaecology', 'uterus',
    'ovary', 'breast', 'contraception', 'fibroids', 'pelvic', 'cervical', 'vaginal', 'mammograph']
SIN['obstetricia'] = ['parto', 'puerperio', 'prenatal', 'control antenatal', 'cesarea', 'eclampsia', 'preeclampsia',
    'metrorragia', 'aborto', 'gestacional', 'monitoreo fetal', 'trabajo de parto', 'hemorragia postparto',
    'diabetes gestacional', 'embarazo', 'obstetrics', 'pregnancy', 'delivery', 'labor', 'postpartum',
    'miscarriage', 'ectopic', 'placenta', 'fetal', 'gestational']
SIN['dermato'] = ['dermatitis', 'psoriasis', 'melanoma', 'nevo', 'urticaria', 'acne', 'herpes zoster', 'eritema',
    'prurito', 'lesion cutanea', 'ulcera venosa', 'dermatology', 'skin', 'rash', 'eczema', 'lesion',
    'skin cancer', 'impetigo']
SIN['oftalmo'] = ['ojo rojo', 'agudeza visual', 'glaucoma', 'retina', 'catarata', 'conjuntivitis', 'fondo de ojo',
    'diplopia', 'queratitis', 'desprendimiento de retina', 'ambliopia', 'estrabismo', 'ophthalmology', 'eye',
    'visual', 'cataract', 'visual acuity', 'blurred vision', 'uveitis']
SIN['otorrino'] = ['otitis', 'amigdalitis', 'faringitis', 'laringitis', 'sinusitis', 'epistaxis', 'hipoacusia',
    'vertigo', 'tinnitus', 'disfonia', 'audicion', 'oido', 'rinosinus', 'otolaryngology', 'hearing',
    'tonsil', 'pharyng', 'laryng', 'auditory', 'rhinitis', 'facial nerve', 'salivary', 'neck mass']
SIN['trauma'] = ['fractura', 'luxacion', 'esguince', 'politraumatizado', 'traumatismo', 'ortopedia', 'femur',
    'radio distal', 'tobillo', 'cadera', 'rodilla', 'hombro', 'orthopedics', 'fracture', 'dislocation',
    'sprain', 'musculoskeletal', 'trauma', 'spine', 'bone', 'joint', 'osteomyelitis', 'compartment syndrome']
SIN['cxyanestesia'] = ['abdomen agudo', 'apendicitis', 'preoperatorio', 'anestesia', 'postoperatorio', 'sutura',
    'hernia inguinal', 'laparoscopia', 'colecistectomia', 'oclusion intestinal', 'peritonitis', 'quemaduras',
    'cirugia', 'surgery', 'surgical', 'anesthesia', 'anaesthesia', 'anesthetic', 'perioperative',
    'postoperative', 'hernia', 'laparoscopy', 'appendicitis', 'wound', 'suture', 'abdomen', 'acute abdomen',
    'bowel obstruction', 'cholecystitis', 'burns', 'preoperative', 'airway management', 'operative']
SIN['saludpublica'] = ['epidemiologia', 'cohorte', 'casos y controles', 'sensibilidad', 'especificidad',
    'salud publica', 'bioetica', 'consentimiento', 'incidencia', 'prevalencia', 'odds ratio', 'riesgo relativo',
    'tamizaje', 'promocion', 'prevencion', 'public health', 'epidemiology', 'biostatistics', 'screening',
    'prevention', 'quality', 'ethics', 'study design', 'statistics']
SIN['basicas'] = ['dna', 'rna', 'gene', 'genetic', 'molecular biology', 'protein', 'enzyme', 'biochemistry',
    'histology', 'embryology', 'physiology', 'cell biology', 'cell cycle', 'metabolism', 'receptor', 'signaling',
    'transcription', 'replication', 'elisa', 'blot', 'cytoskeleton', 'connective tissue', 'usmle', 'slidebook',
    'clicker', 'anatomy', 'biologia', 'bioquimica', 'genetica', 'histologia', 'embriologia', 'fisiologia']
# frases de más de una palabra (pesan más al puntuar)
FRASES = {}
for _sec, _ts in SIN.items():
    for _t in _ts:
        if ' ' in _t:
            FRASES[_t] = _sec

# ── términos nuevos detectados en los residuales reales (capa 3) ──
EXTRA = {
 'hemato': ['hemolysis', 'anemias', 'microcytic', 'macrocytic', 'sickle cell', 'leukemias', 'bleeding', 'bleeding disorders',
            'hematologic', 'plasmatic', 'sangrado', 'hemorragia', 'leucocitosis', 'eosinofilia', 'hemograma', 'vihg'],
 'cardio': ['cardiomyopathy', 'stemi', 'nstemi', 'antiarrhythmic', 'beta blockers', 'calcium channel blockers',
            'arrhythmias', 'degenerative valvular', 'syncope', 'insuficiencia venosa', 'venosa', 'varices',
            'extremidades inferiores', 'vascular', 'trombosis venosa', 'drenaje', 'pericardio', 'hipertrofia cardiaca'],
 'respiratorio': ['sahos', 'saos', 'gasometria', 'gasometría', 'tabaquismo', 'radiografia de torax', 'monoxido de carbono',
            'asfixia por inmersion', 'infecciones respiratorias', 'respiratorias', 'respiratoria', 'obstructiva',
            'restrictiva', 'tose', 'disnea', 'bronquial', 'oxigeno', 'destete', 'respirador bucal', 'alergica'],
 'otorrino': ['amigdalectomia', 'adenoides', 'hipertrofia adenoides', 'cuerpo extraño', 'cabeza y cuello',
            'nasosinusal', 'faringe', 'laringe', 'bucal', 'disfagia', 'ronquido', 'adenoamigdalino'],
 'gastro': ['malabsorption', 'esophageal', 'esofagica', 'esofago', 'varices esofagicas', 'dolor', 'abdomen',
            'parasitosis intestinal', 'constipacion', 'hemorroides', 'gastrointestinal bleeding'],
 'nefro': ['hyponatremia', 'hipernatremia', 'hipokalemia', 'disnatremias', 'acidosis', 'alcalosis', 'diureticos',
           'litiasis renal', 'nefrotico', 'renal cronica', 'hemodialisis', 'peritoneal'],
 'ginecologia': ['ovarian', 'amenorrhea', 'amenorrea', 'reproductive', 'reproductivo', 'calendario', 'infertilidad',
            'citologia', 'colposcopia', 'cervicouterino', 'mamario'],
 'obstetricia': ['puerperio', 'gestante', 'embarazo', 'fetal', 'ecografia obstetrica', 'cesarea', 'induccion'],
 'neuro': ['neuromuscular', 'autonomic', 'autonomo', 'nervous system', 'intracranial', 'intracraneal', 'hemorragia cerebral',
            'neuritis', 'convulsiones', 'epilepsias', 'aneurisma', 'temblor', 'ataxia', 'semiologia neurologica'],
 'endocrino': ['hormones', 'hormonas', 'vitamins', 'vitaminas', 'vitamina d', 'b12', 'folate', 'folato', 'obesidad',
            'tiroidea', 'bocio', 'hiperparatiroidismo', 'hipofisiario', 'diabetes insipida'],
 'reuma': ['spondyloarthritis', 'espondiloartritis', 'polimiositis', 'dermatomiositis', 'púrpura', 'purpura',
            'sindrome antifosfolipido', 'artropatias', 'reumatica', 'fiebre reumatica'],
 'infecto': ['penicillins', 'penicilinas', 'antibiotics', 'antibioticos', 'infections', 'infecciones', 'infeccion',
            'fiebre', 'exantema', 'zoonosis', 'antifungicos', 'antivirales', 'its', 'tuberculina', 'bcg'],
 'trauma': ['extremidad', 'extremidades', 'luxaciones', 'esguinces', 'artroscopia', 'lumbago', 'cervicalgia',
            'traumatologia', 'politrauma', 'quemadura'],
 'cxyanestesia': ['preanestesico', 'anestesicos', 'cirugia abdominal', 'hemostasia', 'drenajes', 'colostomia',
            'gastrostomia', 'ostomias', 'biopsia', 'preoperatoria'],
 'oftalmo': ['ojos', 'parpado', 'lagrimal', 'estrabismo', 'ambliopia', 'fondo de ojo'],
 'pediatria': ['infantil', 'ninos', 'niño', 'pediatrica', 'pediatrico', 'escolar', 'adolescentes', 'lactantes',
            'desarrollo', 'crecimiento', 'vacunacion', 'pnI'],
 'saludpublica': ['generalidades', 'preventiva', 'tamizaje', 'ges', 'auge', 'bioestadistica', 'epidemiologia'],
 'basicas': ['glycolysis', 'gluconeogenesis', 'glycogen', 'tca cycle', 'electron transport', 'fatty acids',
            'ketone bodies', 'amino acids', 'ammonia', 'b vitamins', 'folate', 'cell structure', 'blotting',
            'hyperlipidemia', 'pyruvate', 'shunt', 'bilirubin', 'porphyria', 'purine', 'pyrimidine', 'collagen',
            'bioquimica', 'biologia celular', 'inmunologia basica', 'histologia', 'genetica'],
}
# segunda ronda (capa 3): términos vistos en los residuales reales
SIN.setdefault('uro', [])
SIN['uro'] = ['urologia', 'vejiga', 'prostata', 'prostatico', 'urinaria', 'urinario', 'testiculo', 'testicular',
              'escrotal', 'orquiepididimitis', 'incontinencia', 'retencion urinaria', 'neurogenica', 'urolitiasis',
              'hidronefrosis', 'circuncision', 'fimosis', 'hematuria macroscopica', 'urology', 'bladder', 'prostate',
              'testicular', 'scrotal', 'penile']
EXTRA2 = {
 'pediatria': ['down syndrome', 'trisomia', 'trisomy', 'turner', 'klinefelter', 'deletion syndromes', 'sindrome de down',
            'sindrome de turner', 'geneticos pediatricos', 'malformaciones congenitas'],
 'neuro': ['muscular dystrophy', 'distrofia muscular', 'trinucleotide repeat', 'cranial nerves', 'plexus',
            'demyelinating', 'movement disorders', 'corea', 'huntington', 'lisencefalia'],
 'basicas': ['glucose', 'fructose', 'galactose', 'phenylalanine', 'tyrosine', 'meiosis', 'hardy weinberg',
            'pedigrees', 'imprinting', 'cellular adaptations', 'cell injury', 'free radicals', 'lysosomal',
            'molecular biology', 'pharmacology', 'pharmacokinetics', 'pharmacodynamics', 'receptors', 'enzymes',
            'vitamins', 'nutrients', 'metabolic pathways', 'membrane transport', 'acid base physiology',
            'autonomic drugs', 'cholinergic', 'adrenergic', 'neurotransmitters', 'histology', 'embryology'],
 'hemato': ['anticoagulants', 'antiplatelet', 'thrombolytic', 'plasma cell', 'myeloproliferative', 'thalassemias',
            'hemoglobinopathies', 'hemostatic'],
 'psiquiatria': ['antidepressants', 'antipsychotics', 'psychotic', 'mood stabilizers', 'benzodiazepines',
            'anxiolytics', 'antipsicoticos', 'antidepresivos'],
 'nefro': ['diuretics', 'potassium', 'tubulointerstitial', 'sodium', 'water balance', 'aki', 'ckd'],
 'infecto': ['beta lactams', 'gram positive', 'gram negative', 'antimicrobial', 'antimicrobials', 'antifungal',
            'antiviral', 'hypersensitivity reactions', 'immunosuppression', 'sepsis shock'],
 'cardio': ['cardiovascular', 'cardiovascular system', 'heart sounds', 'cardiac cycle', 'ecg basics'],
 'trauma': ['muscle', 'muscles', 'tendon', 'ligament', 'cartilage', 'bone metabolism'],
 'saludpublica': ['clinical trials', 'hypothesis testing', 'bias', 'epidemiologic', 'biostats', 'study designs',
            'sensitivity specificity', 'relative risk', 'screening programs', 'quality improvement'],
 'respiratorio': ['pharyngeal', 'pharynx', 'obstructive sleep', 'osa', 'alveolar', 'pleura'],
 'gastro': ['malignancy', 'inflammation', 'amyloidosis', 'spleen', 'mesenteric'],
 'ginecologia': ['placental', 'gestational trophoblastic', 'ovarios', 'endometrio'],
 'dermato': ['skin lesions', 'photodermatosis', 'hair', 'nails'],
}
# tercera ronda (capa 3): patología general, farmacología básica, bioestadística y bioética de los packs del canal
EXTRA3 = {
 'basicas': ['apoptosis', 'necrosis', 'pathologic calcification', 'neoplasia', 'neoplastic', 'pathology',
            'biochemistry', 'cell biology', 'cellbiology', 'dose response', 'drug elimination', 'pharmacology',
            'toxicology', 'carcinogenesis', 'inflammation repair', 'hemodynamic disorders', 'genetic disorders',
            'immunopathology', 'environmental pathology', 'nutritional', 'slides'],
 'saludpublica': ['informed consent', 'confidentiality', 'decision making', 'healthy patient', 'behavioral science',
            'tests of significance', 'correlations', 'risk quantification', 'predictive values', 'evidence based',
            'bioetica', 'epidemiologia clinica', 'salud publica general'],
 'psiquiatria': ['mania', 'somatic symptom', 'somatic', 'trastornos somatoformes', 'suicidio', 'psicopatologia'],
 'oftalmo': ['ekgs'],
}
for _sec, _ts in EXTRA3.items():
    SIN.setdefault(_sec, [])
    SIN[_sec].extend(_ts)
    for _t in _ts:
        if ' ' in _t:
            FRASES[_t] = _sec

# cuarta ronda: hallazgos específicos de los residuales (farmacología oncológica, micro, coagulación, etc.)
EXTRA4 = {
 'hemato': ['hypercoagulable', 'coagulopathies', 'thrombotic microangiopathy', 'microangiopathic', 'dic',
            'factor v leiden', 'protein c', 'protein s', 'antithrombin', 'von willebrand disease', 'polycythemia',
            'essential thrombocythemia', 'myelodysplastic', 'aplastic anemia', 'hemolytic anemia'],
 'gastro': ['wilson', 'hemochromatosis', 'alpha 1 antitrypsin', 'hepatic encephalopathy', 'portal hypertension',
            'hepatorenal', 'budd chiari'],
 'infecto': ['shapes and stains', 'bacterial culture', 'virulence', 'staphylococc', 'streptococc', 'gram stain',
            'culture media', 'antibiotic resistance', 'mycobacter', 'spirochet', 'ricketts', 'helminth', 'protozoa'],
 'endocrino': ['hyperaldosteronism', 'conn syndrome', 'pheochromocytoma', 'adrenal insufficiency', 'thyroid storm',
            'diabetes insipidus'],
 'ginecologia': ['endometrial', 'endometrium', 'leiomyoma', 'cervical cancer', 'ovarian cancer', 'endometrial cancer'],
 'trauma': ['knee', 'meniscus', 'acl', 'rotator cuff', 'shoulder', 'hip fracture', 'wrist', 'ankle'],
 'nefro': ['acid excretion', 'tubular', 'concentrating', 'diluting', 'nephron', 'renal replacement'],
 'respiratorio': ['carbon dioxide', 'chest', 'respiratory physiology', 'lung volumes', 'gas exchange', 'oxygen transport'],
 'cardio': ['base', 'blocks', 'branch blocks', 'antihypertensives', 'bundle', 'pressure volume', 'cardiac output',
            'cardiac cycle', 'preload', 'afterload', 'coronary circulation'],
 'reuma': ['cppd', 'chondrocalcinosis', 'pseudogout', 'septic arthritis', 'osteoarthritis'],
 'psiquiatria': ['teratogens', 'psychological', 'grief', 'personality disorders', 'somatoform'],
 'basicas': ['alkylating', 'platinum agents', 'microtubule inhibitors', 'topoisomerase', 'antimetabolites',
            'chemotherapy', 'tumor suppressors', 'oncogenes', 'cell cycle regulation', 'stem cells',
            'exercise', 'starvation', 'metabolic integration', 'connective tissues', 'epithelium'],
 'oftalmo': ['retinopathy', 'macular degeneration', 'optic neuropathy', 'visual field'],
 'uro': ['renal masses', 'renal mass', 'adrenal mass', 'scrotal mass', 'bpression'],
 'saludpublica': ['diagnostic tests', 'mass screening', 'outbreak', 'nosocomial'],
 'dermato': ['vesicles', 'papules', 'pigmented lesions'],
 'otorrino': ['sialolith', 'salivary gland', 'facial paralysis'],
 'obstetricia': ['labor and delivery', 'fetal monitoring', 'antepartum'],
 'cxyanestesia': ['anesthesia techniques', 'spinal anesthesia', 'general anesthesia', 'monitoring'],
 'pediatria': ['newborn screening', 'immunization schedule', 'growth charts'],
}
for _sec, _ts in EXTRA4.items():
    SIN.setdefault(_sec, [])
    SIN[_sec].extend(_ts)
    for _t in _ts:
        if ' ' in _t:
            FRASES[_t] = _sec
for _sec, _ts in EXTRA2.items():
    SIN.setdefault(_sec, [])
    SIN[_sec].extend(_ts)
    for _t in _ts:
        if ' ' in _t:
            FRASES[_t] = _sec
for _sec, _ts in EXTRA.items():
    SIN.setdefault(_sec, [])
    SIN[_sec].extend(_ts)
    for _t in _ts:
        if ' ' in _t:
            FRASES[_t] = _sec

# nombre y clave de cada sección como términos (así "Respiratorio"/"Nefrologia" siempre puntúan)
SEC_NOMBRE = {
 'cardio': 'cardiologia', 'respiratorio': 'respiratorio neumologia', 'gastro': 'gastroenterologia',
 'hemato': 'hematologia', 'nefro': 'nefrologia renal', 'reuma': 'reumatologia', 'neuro': 'neurologia geriatria',
 'endocrino': 'endocrinologia', 'diabetes': 'diabetes', 'infecto': 'infectologia', 'psiquiatria': 'psiquiatria',
 'pediatria': 'pediatria', 'ginecologia': 'ginecologia', 'obstetricia': 'obstetricia', 'dermato': 'dermatologia',
 'oftalmo': 'oftalmologia', 'otorrino': 'otorrinolaringologia otorrino', 'trauma': 'traumatologia',
 'cxyanestesia': 'cirugia anestesia', 'saludpublica': 'salud publica', 'uro': 'urologia urologico',
 'basicas': 'ciencias basicas fundamentos basicos',
}
for _sec, _nombres in SEC_NOMBRE.items():
    SIN.setdefault(_sec, [])
    SIN[_sec].extend(_nombres.split())

# ── raíces (stemming ligero) para que plurales y género coincidan: respiratoria/s ~ respiratorio ──
CONECT = set('and of the with in to a for on at by or y de del la el los las con en para por'.split())
def raiz(w):
    w = w.lower()
    if len(w) <= 4:
        return w
    if w.endswith('es') and len(w) > 6:
        w = w[:-2]
    elif w.endswith('s'):
        w = w[:-1]
    if len(w) > 6:
        w = w[:-1]          # recorta la vocal final (respiratorio→respiratori, respiratorias→respiratori)
    return w

RAIZ_SEC = {}
RAIZ_FRASE = {}
for _sec, _ts in SIN.items():
    s = RAIZ_SEC.setdefault(_sec, set())
    for _t in _ts:
        ws = [w for w in norm(_t).split() if w not in CONECT]
        if not ws:
            continue
        if len(ws) == 1:
            s.add(raiz(ws[0]))
        else:
            RAIZ_FRASE[tuple(raiz(w) for w in ws)] = _sec



# ── CAPA 2 · taxonomía V3 y puntuación por tokens ──
ARBOL = R('data/arbol_v3.json', {})
TAX = R('data/taxonomia_v3.json', {})
SECCIONES = {}
for _m in TAX.get('modulos', []):
    for _s in _m.get('secciones', []):
        _k = SEC_ALIAS.get(_s['key'], _s['key'])
        _temas = []
        for _c, _ts in (_s.get('capitulosLibro') or {}).items():
            _temas.extend(_ts)
        if _k not in SECCIONES:
            SECCIONES[_k] = {'nombre': _s['nombre'], 'bloques': [], 'temas': []}
        SECCIONES[_k]['bloques'].extend(_s.get('bloques', []))
        SECCIONES[_k]['temas'].extend(_temas)
# títulos de tema del libro por sección (el árbol V3 también trae los de respiratorio)
for _k, _c in (ARBOL.get('caps') or {}).items():
    _kk = SEC_ALIAS.get(_k, _k)
    if _kk not in SECCIONES:
        SECCIONES[_kk] = {'nombre': _c['capitulo'], 'bloques': [], 'temas': []}
    SECCIONES[_kk]['temas'].extend(_c.get('temas', []))


def score_secciones(texto):
    """puntúa cada sección V3: frases > términos > raíces (cubre plurales y género)."""
    t = ' ' + norm(texto) + ' '
    toks = tokens(t)
    tk = set(toks)
    rk = set(raiz(w) for w in tk)
    punt = collections.Counter()
    for frase, sec in FRASES.items():
        if frase in t:
            punt[sec] += 3 + min(len(frase.split()) - 1, 2)
    for sec, ts in SIN.items():
        for term in ts:
            if ' ' in term:
                continue
            if term in tk:
                punt[sec] += 2.0 if len(term) <= 4 else 1.2
    for sec, rs in RAIZ_SEC.items():
        for r in rs:
            if r in rk:
                punt[sec] += 1.0
    for tuple_r, sec in RAIZ_FRASE.items():
        L = len(tuple_r)
        tf = [w for w in toks if w not in CONECT]
        if L > 4 or L > len(tf):
            continue
        for i in range(len(tf) - L + 1):
            if tuple(raiz(w) for w in tf[i:i + L]) == tuple_r:
                punt[sec] += 2.5
                break
    return punt


def tokens_util_set(s):
    return set(tokens_util(s))


def similitud(a_tk, b_tk):
    if not a_tk or not b_tk:
        return 0.0
    inter = len(a_tk & b_tk)
    return inter / float(len(a_tk) + len(b_tk) - inter)


def mejor_bloque(texto_tk, sec):
    """capítulo (bloque de clases-v3) más cercano por tokens dentro de la sección."""
    s = SECCIONES.get(sec)
    if not s:
        return None, 0.0
    best, bs = None, 0.0
    for b in s.get('bloques', []):
        sc = similitud(texto_tk, tokens_util_set(b['nombre']))
        if sc > bs:
            best, bs = b, sc
    return best, bs


def mejor_tema(texto_norm, texto_tk, sec):
    """tema del libro V3 más cercano (solo si es claramente el mismo tema)."""
    s = SECCIONES.get(sec)
    if not s:
        return None, 0.0
    best, bs = None, 0.0
    for t in s.get('temas', []):
        tk = tokens_util_set(t)
        if not tk:
            continue
        sc = similitud(texto_tk, tk)
        nt = norm(t)
        if len(nt) > 6 and nt in texto_norm:
            sc += 0.35
        if sc > bs:
            best, bs = t, sc
    return best, bs


# ── clasificación de un ítem (capas 1+2, con override prioritario) ──
def clasificar(item_id, nombre, contexto='', overrides=None):
    if overrides and item_id in overrides:
        o = overrides[item_id]
        return {'seccionV3': o.get('seccionV3'), 'capituloV3': o.get('capituloV3'), 'temaV3': o.get('temaV3'),
                'confianza': 0.99, 'capa': 'override'}
    texto = ' ' + norm(nombre) + ' ' + norm(contexto) + ' '
    tn, tk = norm(nombre + ' ' + contexto), tokens_util_set(texto)
    punt = score_secciones(texto)
    if not punt:
        return {'seccionV3': None, 'capituloV3': None, 'temaV3': None, 'confianza': 0.0, 'capa': 'residual'}
    orden = punt.most_common(2)
    sec, top = orden[0]
    segunda = orden[1][1] if len(orden) > 1 else 0
    if sec == 'basicas':
        return {'seccionV3': None, 'capituloV3': None, 'temaV3': None, 'confianza': 0.0, 'capa': 'basicas'}
    cap, cap_sc = mejor_bloque(tk, sec)
    tema, tema_sc = mejor_tema(tn, tk, sec)
    conf = 0.45
    if top >= 2:
        conf = 0.55
    if top >= 4 and segunda == 0:
        conf = 0.75
    if cap_sc >= 0.30:
        conf = max(conf, 0.7)
    cap_n = ('%d. %s' % (cap['n'], cap['nombre'])) if (cap and cap_sc >= 0.30) else None
    if cap_n is None and sec in SECCIONES:
        cap_n = 'General: ' + SECCIONES[sec]['nombre']   # cubre varios temas → capítulo general de su especialidad
    if tema_sc >= 0.55:
        conf = max(conf, 0.9)
    return {'seccionV3': sec, 'capituloV3': cap_n, 'temaV3': (tema if tema_sc >= 0.55 else None),
            'confianza': round(conf, 2), 'capa': 'diccionario+tokens', 'score': top, 'score2': segunda}


def main():
    verbose = '--verbose' in sys.argv
    overrides = R('data/overrides_v3.json', {}) or {}
    tg = R('data/telegram_eunacom2026.json', {'recursos': []})
    cuest = R('eunacom_web/assets/data/cuestionarios.json', {'cuestionarios': [], 'banco': {'bloques': []}})
    videos = R('eunacom_web/assets/data/videos.json', {})

    out = {'generado': None, 'tg': {}, 'cuest': {}, 'videos': {}, 'stats': {}, 'residuales': {'tg': [], 'cuest': [], 'videos': []}}
    import datetime
    out['generado'] = datetime.datetime.now().isoformat(timespec='seconds')

    # Telegram
    for r in tg.get('recursos', []):
        nombre = r.get('nombreArchivo') or r.get('titulo') or ''
        ctx = ' '.join([r.get('titulo') or '', r.get('texto') or '', r.get('seccionNombre') or '', r.get('capituloNombre') or ''])
        c = clasificar(r['id'], nombre, ctx, overrides)
        # material global del grupo (ensayos oficiales, reconstrucciones, banco de preguntas, temario):
        # se respeta el destino que fijó el sync → nunca entra a una especialidad
        if r.get('destino') in ('ensayo', 'banco', 'general') and c.get('capa') != 'override':
            c = {'seccionV3': None, 'capituloV3': None, 'temaV3': None, 'confianza': 0.0, 'capa': 'global-grupo'}
        # la especialidad escrita en el NOMBRE del archivo manda (capa 'nombre-archivo' del sync)
        elif r.get('seccionFija') and r.get('seccionId') and c.get('capa') != 'override':
            c = {'seccionV3': r.get('seccionId'), 'capituloV3': None, 'temaV3': None,
                 'confianza': 0.85, 'capa': 'nombre-archivo'}
        out['tg'][r['id']] = c
        if not c['seccionV3']:
            out['residuales']['tg'].append({'id': r['id'], 'nombre': nombre, 'capa': c['capa']})

    # Cuestionarios (incluye banco interactivo)
    for c0 in cuest.get('cuestionarios', []):
        ctx = ' '.join([c0.get('origen') or '', c0.get('grupoNombre') or '', c0.get('seccionNombre') or ''])
        c = clasificar(c0['id'], c0.get('nombre') or '', ctx, overrides)
        # ensayos globales multiespecialidad: se quedan como global (regla del temario)
        glob = bool(re.search(r'modulo|módulo|ensayo|reconstruccion|reconstrucción|enacom|eunacom (19|20)|repaso', norm(c0.get('nombre') or '')))
        if glob and c['confianza'] < 0.9:
            c = {'seccionV3': None, 'capituloV3': None, 'temaV3': None, 'confianza': 0.0, 'capa': 'ensayo-global'}
        out['cuest'][c0['id']] = c
        if not c['seccionV3']:
            out['residuales']['cuest'].append({'id': c0['id'], 'nombre': c0.get('nombre'), 'capa': c['capa']})

    # Videos del Excel (ya vienen agrupados por especialidad: hoja de origen)
    for s in videos.get('especialidades', []):
        for v in s.get('videos', []):
            ctx = ' '.join([s.get('nombre') or '', s.get('hoja') or '', v.get('comentario') or ''])
            c = clasificar('v_' + str(v.get('id')), v.get('titulo') or '', ctx, overrides)
            out['videos']['v_' + str(v.get('id'))] = c
            if not c['seccionV3']:
                out['residuales']['videos'].append({'id': v.get('id'), 'nombre': v.get('titulo'), 'capa': c['capa']})

    # ── estadísticas ──
    def resume(d):
        c = collections.Counter(v['seccionV3'] for v in d.values())
        return c
    st = {}
    for fuente in ['tg', 'cuest', 'videos']:
        c = resume(out[fuente])
        st[fuente] = {'total': len(out[fuente]), 'porSeccion': dict(c.most_common()),
                      'sinSeccion': c.get(None, 0),
                      'porCapa': dict(collections.Counter(v['capa'] for v in out[fuente].values()).most_common())}
    out['stats'] = st

    (BASE / 'data' / 'reclasificacion_v3.json').write_text(json.dumps(out, ensure_ascii=False), encoding='utf-8')
    (BASE / 'data' / 'residuales_v3.json').write_text(json.dumps(out['residuales'], ensure_ascii=False, indent=1), encoding='utf-8')

    print('══ RECLASIFICACIÓN V3 ══  (overrides aplicados: %d)' % len(overrides))
    for fuente in ['tg', 'cuest', 'videos']:
        s = st[fuente]
        print('\n  %-8s total %5d · sin sección: %4d (%.1f%%)' % (fuente.upper(), s['total'], s['sinSeccion'], s['sinSeccion'] / max(s['total'], 1) * 100))
        print('           capas:', s['porCapa'])
        top = [(k, v) for k, v in s['porSeccion'].items() if k]
        print('           ' + ' · '.join('%s:%d' % (k, v) for k, v in top[:12]))
    print('\n  residuales → tg %d · cuest %d · videos %d' % (
        len(out['residuales']['tg']), len(out['residuales']['cuest']), len(out['residuales']['videos'])))
    print('OK -> data/reclasificacion_v3.json + data/residuales_v3.json')


if __name__ == '__main__':
    main()
