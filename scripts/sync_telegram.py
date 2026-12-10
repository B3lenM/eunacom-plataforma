#!/usr/bin/env python3
"""
Sincroniza el GRUPO de Telegram «Eunacom Teorico Diciembre 2026» con la web, SIN descargar archivos.

Motor: **Telethon** (tu propia cuenta). Lee EXCLUSIVAMENTE la pestaña **Files** del grupo
(`InputMessagesFilterDocument`), nunca el chat:
  · busca el grupo por su título exacto en tus diálogos (y si no, globalmente con SearchRequest)
  · extrae solo metadatos (id, fecha, nombre, extensión, tamaño, caption, remitente, link directo)
  · purga estricta: ① sin la marca bloqueada (en remitente/reenvío/archivo/caption)
                    ② solo español  ③ solo documentos reales (cero chat y cero «Service message»)
  · escribe data/telegram_eunacom2026.json (+ .js y copia en la web) y reclasifica contra libro_eunacom_v3

Credenciales (una sola vez) en `.env` o variables de entorno:
    TELEGRAM_API_ID=1234567
    TELEGRAM_API_HASH=0123...        (desde https://my.telegram.org → API development tools)
    TELEGRAM_PHONE=+56912345678
La sesión se guarda en `telegram_session.session` (ignorada por git).

Uso:
    python3 scripts/sync_telegram.py --check            # valida credenciales y dependencias
    python3 scripts/sync_telegram.py --diagnostico      # lista tus grupos candidatos (título/ID/miembros)
    python3 scripts/sync_telegram.py                    # extrae Files del grupo y regenera los datos
    python3 scripts/sync_telegram.py --grupo "Otro grupo" --verbose
    python3 scripts/sync_telegram.py --incluir-ingles   # reactiva el material en inglés (sigue sin la marca bloqueada)
"""
import json, os, re, sys, time, unicodedata
from difflib import SequenceMatcher
from pathlib import Path

BASE = Path(__file__).resolve().parent.parent
CANAL = 'Eunacom2026'          # canal público antiguo (solo para el modo web de respaldo)
GRUPO_OBJETIVO = 'Eunacom Teorico Diciembre 2026'
GRUPO_ID_OBJETIVO = '-1003549072784'      # se puede sobrescribir con TELEGRAM_GRUPO_ID en .env
URL = 'https://t.me/s/' + CANAL
SESION = BASE / 'telegram_session'
OUT_JSON = BASE / 'data' / 'telegram_eunacom2026.json'
OUT_JS = BASE / 'data' / 'telegram_eunacom2026.js'
OUT_WEB = BASE / 'eunacom_web' / 'assets' / 'data' / 'telegram_eunacom2026.json'
VERBOSE = '--verbose' in sys.argv


def cargar_env():
    """.env sencillo (sin dependencias): CLAVE=valor por línea."""
    f = BASE / '.env'
    if not f.exists():
        return
    for linea in f.read_text(encoding='utf-8', errors='ignore').splitlines():
        linea = linea.strip()
        if not linea or linea.startswith('#') or '=' not in linea:
            continue
        k, v = linea.split('=', 1)
        os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))


def credenciales():
    """(api_id, api_hash, phone, grupo, grupo_id) desde .env / entorno."""
    cargar_env()
    api_id = os.environ.get('TELEGRAM_API_ID') or os.environ.get('TG_API_ID') or ''
    api_hash = os.environ.get('TELEGRAM_API_HASH') or os.environ.get('TG_API_HASH') or ''
    phone = os.environ.get('TELEGRAM_PHONE') or os.environ.get('TG_PHONE') or ''
    grupo = os.environ.get('TELEGRAM_GRUPO') or GRUPO_OBJETIVO
    grupo_id = os.environ.get('TELEGRAM_GRUPO_ID') or GRUPO_ID_OBJETIVO or ''
    return api_id.strip(), api_hash.strip(), phone.strip(), grupo.strip(), str(grupo_id).strip()


def instrucciones_credenciales():
    print("""
┌─ FALTAN CREDENCIALES ────────────────────────────────────────────────────────
│ 1) Abre https://my.telegram.org  e inicia sesión con tu número
│ 2) Entra en «API development tools» → crea una app (nombre/plataforma cualquiera)
│ 3) Copia el *api_id* y el *api_hash* y créate el archivo .env en la raíz del proyecto:
│
│       cp .env.example .env
│       # y edita .env con:
│       TELEGRAM_API_ID=1234567
│       TELEGRAM_API_HASH=0123456789abcdef0123456789abcdef
│       TELEGRAM_PHONE=+56912345678      (tu número, con código de país)
│
│ 4) Vuelve a ejecutar:  python3 scripts/sync_telegram.py
│    (la primera vez Telegram te pedirá el CÓDIGO que llega a tu app/WhatsApp;
│     la sesión queda guardada en telegram_session.session)
└──────────────────────────────────────────────────────────────────────────────
""")


def norm(s):
    s = unicodedata.normalize('NFD', str(s or ''))
    s = ''.join(c for c in s if unicodedata.category(c) != 'Mn')
    s = re.sub(r'[^a-z0-9 ]+', ' ', s.lower())
    return re.sub(r'\s+', ' ', s).strip()


def ratio(a, b):
    return SequenceMatcher(None, norm(a), norm(b)).ratio()


def tokens(s):
    return [t for t in norm(s).split(' ') if len(t) > 3]


# ── 1. Descubrimiento del canal (solo metadatos) ──────────────────────────────
# ── (el scraper web basado en requests/bs4 se retiró: ahora el motor es Telethon) ──

def _miembros(client, entidad):
    try:
        from telethon.tl.functions.channels import GetFullChannelRequest
        from telethon.tl.functions.messages import GetFullChatRequest
        if hasattr(entidad, 'broadcast') or hasattr(entidad, 'megagroup'):
            full = client(GetFullChannelRequest(entidad))
            return getattr(full.full_chat, 'participants_count', None)
        full = client(GetFullChatRequest(entidad.id))
        return getattr(getattr(full, 'full_chat', None), 'participants_count', None)
    except Exception:
        pass
    try:
        return getattr(client.get_participants(entidad, limit=1), 'total', None)
    except Exception:
        return None

def _entidad_por_id(client, grupo_id):
    """Resuelve el grupo por su ID (-100… o el id sin prefijo)."""
    if not grupo_id:
        return None
    cands = [str(grupo_id).strip()]
    s = cands[0].replace(' ', '')
    if s.startswith('-100'):
        cands.append(s[4:])                      # id sin el prefijo -100
    elif s.startswith('-'):
        cands.append(s[1:])
    for c in cands:
        for intento in (c, (int(c) if re.fullmatch(r'-?\d+', c) else None)):
            if intento is None:
                continue
            try:
                ent = client.get_entity(intento)
                if ent is not None:
                    return ent
            except Exception:
                continue
    try:                                          # último recurso: PeerChannel
        from telethon.tl.types import PeerChannel
        return client.get_entity(PeerChannel(int(str(grupo_id).replace('-100', '').lstrip('-'))))
    except Exception:
        return None


def buscar_grupo(client, titulo, grupo_id=None, solo_listar=False):
    """Si hay ID, lo resuelve directo; si no, busca por título en tus diálogos (y globalmente)."""
    if grupo_id:
        ent = _entidad_por_id(client, grupo_id)
        if ent is not None:
            n = _miembros(client, ent)
            print('· GRUPO POR ID')
            print('   título   : %s' % (getattr(ent, 'title', None) or getattr(ent, 'first_name', '')))
            print('   id       : %s' % getattr(ent, 'id', '—'))
            print('   username : %s' % (('@' + ent.username) if getattr(ent, 'username', None) else '(privado)'))
            print('   miembros : %s' % (n if n is not None else 'no disponible'))
            print('   tipo     : %s' % ('canal' if getattr(ent, 'broadcast', False) else 'grupo/supergrupo'))
            return ent
        print('· no pude resolver el ID %s → busco por título…' % grupo_id)
    objetivo = norm(titulo)
    print('· buscando el grupo «%s» en tus diálogos…' % titulo)
    candidatos = []
    for d in client.iter_dialogs():
        n = norm(d.name or '')
        if not n:
            continue
        sim = ratio(n, objetivo)
        if 'eunacom' in n or sim >= 0.45:
            candidatos.append((sim, d))
    candidatos.sort(key=lambda x: -x[0])
    if not candidatos or solo_listar:
        print('  candidatos (título · tipo · id · miembros · similitud):')
        for sim, d in candidatos[:15]:
            n = _miembros(client, d.entity)
            print('   %-42s %-10s %-16s %-8s %.2f' % ((d.name or '')[:42], type(d.entity).__name__,
                                                      str(d.id), str(n if n is not None else '—'), sim))
        if not candidatos:
            print('  (ninguno) → buscando globalmente con SearchRequest…')
            try:
                from telethon.tl.functions.contacts import SearchRequest
                res = client(SearchRequest(q=titulo, limit=20))
                for ch in list(getattr(res, 'chats', [])) + list(getattr(res, 'users', [])):
                    n = _miembros(client, ch)
                    print('   %-42s %-10s %-16s %-8s' % ((getattr(ch, 'title', '') or '')[:42],
                                                         type(ch).__name__, str(ch.id), str(n if n is not None else '—')))
            except Exception as e:
                print('   (SearchRequest falló:', type(e).__name__, ')')
        if solo_listar:
            return None
    elegido = None
    for sim, d in candidatos:
        if norm(d.name) == objetivo:
            elegido = d
            break
    if not elegido and candidatos and candidatos[0][0] >= 0.90:
        elegido = candidatos[0][1]
    if not elegido and grupo_id:
        try:
            elegido = next(d for _, d in candidatos if str(d.id) == str(grupo_id))
        except StopIteration:
            try:
                elegido = client.get_entity(int(grupo_id))
            except Exception:
                elegido = None
    if not elegido:
        print('  ⚠ sin coincidencia exacta: usa --diagnostico y luego --grupo-id <id>.')
        return None
    ent = getattr(elegido, 'entity', elegido)
    n = _miembros(client, ent)
    print('· GRUPO SELECCIONADO')
    print('   título   : %s' % (getattr(ent, 'title', None) or getattr(ent, 'first_name', '')))
    print('   id       : %s' % getattr(ent, 'id', '—'))
    print('   username : %s' % (('@' + ent.username) if getattr(ent, 'username', None) else '(privado)'))
    print('   miembros : %s' % (n if n is not None else 'no disponible'))
    print('   tipo     : %s' % ('canal' if getattr(ent, 'broadcast', False) else 'grupo/supergrupo'))
    return ent




def _nombre_remitente(msg):
    """Nombre real del remitente o del canal reenviado (para el filtro de marca)."""
    partes = []
    try:
        s = msg.sender
        if s is not None:
            partes += [getattr(s, 'first_name', '') or '', getattr(s, 'last_name', '') or '',
                       getattr(s, 'title', '') or '', getattr(s, 'username', '') or '']
    except Exception:
        pass
    fwd = getattr(msg, 'fwd_from', None)
    if fwd:
        partes.append(getattr(fwd, 'from_name', '') or '')
        try:
            frm = msg.forward
            partes += [getattr(frm, 'title', '') or '', getattr(frm, 'name', '') or '']
        except Exception:
            pass
    return ' '.join(p for p in partes if p).strip()


def extraer_documentos(client, entidad, tope=5000):
    """Lee SOLO la pestaña Files (InputMessagesFilterDocument). No descarga nada."""
    from telethon.tl.types import (InputMessagesFilterDocument, DocumentAttributeFilename,
                                   DocumentAttributeVideo, DocumentAttributeAudio)
    username = getattr(entidad, 'username', None)
    cid = getattr(entidad, 'id', 0)
    posts = []
    print('· leyendo la pestaña Files de «%s»…' % (getattr(entidad, 'title', 'grupo')))
    for m in client.iter_messages(entidad, limit=tope, filter=InputMessagesFilterDocument):
        doc = getattr(m, 'document', None)
        if not doc:                      # garantiza: solo documentos reales (nunca chat ni servicio)
            continue
        nombre, largo = None, None
        for a in doc.attributes:
            if isinstance(a, DocumentAttributeFilename):
                nombre = a.file_name
            elif isinstance(a, DocumentAttributeVideo):
                largo = getattr(a, 'duration', None)
        mime = (getattr(doc, 'mime_type', '') or '').lower()
        bajo = (nombre or '').lower()
        if mime.startswith('video') or any(isinstance(a, DocumentAttributeVideo) for a in doc.attributes):
            tipo = 'video'
        elif mime.startswith('audio') or any(isinstance(a, DocumentAttributeAudio) for a in doc.attributes):
            tipo = 'audio'
        else:
            tipo = 'documento'
        mm = re.search(r'\.([a-z0-9]{2,5})$', bajo)
        ext = ('.' + mm.group(1)) if mm else ''
        caption = m.message or ''
        link = ('https://t.me/%s/%d' % (username, m.id)) if username else \
               ('https://t.me/c/%d/%d' % (cid, m.id) if cid else 'https://t.me/%s/%d' % (CANAL, m.id))
        posts.append({
            'id': m.id, 'postId': '%s/%d' % (cid, m.id), 'msgId': m.id,
            'url': link, 'linkDirecto': link,
            'widget': 'https://t.me/%s/%d?embed=1&mode=tme' % (CANAL, m.id),
            'fecha': m.date.isoformat() if m.date else None,
            'titulo': (caption.split('\n')[0][:180].strip() if caption.strip() else (nombre or '')),
            'texto': caption[:400], 'remitente': _nombre_remitente(m),
            'nombreArchivo': nombre, 'extension': ext,
            'peso': ('%.2f MB' % (doc.size / 1048576.0)) if getattr(doc, 'size', None) else None,
            'tipo': tipo, 'vistas': getattr(m, 'views', None), 'contenidoBloqueado': False,
            'duracion': largo,
        })
    posts.sort(key=lambda p: p['id'])
    print('   documentos en Files: %d' % len(posts))
    return posts
    """Busca el grupo por título (normalizado) en tus diálogos; si no, globalmente."""
    objetivo = norm(titulo)
    print('· buscando el grupo «%s» en tus diálogos…' % titulo)
    candidatos = []
    for d in client.iter_dialogs():
        n = norm(d.name or '')
        if not n:
            continue
        sim = ratio(n, objetivo)
        if 'eunacom' in n or sim >= 0.45:
            candidatos.append((sim, d))
    candidatos.sort(key=lambda x: -x[0])
    if not candidatos or solo_listar:
        print('  candidatos (título · tipo · id · miembros · similitud):')
        for sim, d in candidatos[:15]:
            n = _miembros(client, d.entity)
            print('   %-42s %-10s %-16s %-8s %.2f' % ((d.name or '')[:42], type(d.entity).__name__,
                                                      str(d.id), str(n if n is not None else '—'), sim))
        if not candidatos:
            print('  (ninguno) → buscando globalmente con SearchRequest…')
            try:
                from telethon.tl.functions.contacts import SearchRequest
                res = client(SearchRequest(q=titulo, limit=20))
                for ch in list(getattr(res, 'chats', [])) + list(getattr(res, 'users', [])):
                    n = _miembros(client, ch)
                    print('   %-42s %-10s %-16s %-8s' % ((getattr(ch, 'title', '') or '')[:42],
                                                         type(ch).__name__, str(ch.id), str(n if n is not None else '—')))
            except Exception as e:
                print('   (SearchRequest falló:', type(e).__name__, ')')
        if solo_listar:
            return None
    elegido = None
    for sim, d in candidatos:
        if norm(d.name) == objetivo:
            elegido = d
            break
    if not elegido and candidatos and candidatos[0][0] >= 0.90:
        elegido = candidatos[0][1]
    if not elegido and grupo_id:
        try:
            elegido = next(d for _, d in candidatos if str(d.id) == str(grupo_id))
        except StopIteration:
            try:
                elegido = client.get_entity(int(grupo_id))
            except Exception:
                elegido = None
    if not elegido:
        print('  ⚠ sin coincidencia exacta: usa --diagnostico y luego --grupo-id <id>.')
        return None
    ent = getattr(elegido, 'entity', elegido)
    print('· GRUPO SELECCIONADO')
    print('   título   : %s' % (getattr(ent, 'title', None) or getattr(ent, 'first_name', '')))
    print('   id       : %s' % getattr(ent, 'id', '—'))
    print('   username : %s' % (('@' + ent.username) if getattr(ent, 'username', None) else '(privado)'))
    print('   miembros : %s' % (_miembros(client, ent) if _miembros(client, ent) is not None else 'no disponible'))
    print('   tipo     : %s' % ('canal' if getattr(ent, 'broadcast', False) else 'grupo/supergrupo'))
    return ent

ARBOL_JSON = BASE / 'eunacom_web' / 'assets' / 'data' / 'secciones.json'

# sinónimos/etiquetas para reforzar el match por especialidad
SINONIMOS = {
    'cardio': ['cardiologia', 'corazon', 'arritmia', 'infarto', 'ecg', 'electrocardiograma', 'insuficiencia cardiaca', 'valvulopatia', 'hipertension arterial', 'shock', 'sincope'],
    'respiratorio': ['respiratorio', 'neumologia', 'pulmon', 'epoc', 'asma', 'neumonia', 'tuberculosis', 'espirometria', 'disnea', 'pleural'],
    'gastro': ['gastro', 'gastroenterologia', 'digestivo', 'hepatologia', 'higado', 'cirrosis', 'endoscopia', 'colon', 'pancreas', 'diarrea'],
    'hemato': ['hemato', 'hematologia', 'anemia', 'leucemia', 'linfoma', 'plaquetas', 'coagulacion', 'trombosis', 'oncohematologia'],
    'nefro': ['nefro', 'nefrologia', 'renal', 'rinon', 'creatinina', 'dialisis', 'proteinuria', 'glomerular', 'electrolitos'],
    'reuma': ['reuma', 'reumatologia', 'artritis', 'lupus', 'vasculitis', 'inmunologia', 'gota', 'artrosis', 'espondilitis'],
    'diabetes': ['diabetes', 'glicemia', 'hba1c', 'insulina', 'hipoglucemia', 'dislipidemia', 'colesterol', 'trigliceridos', 'metformina'],
    'endocrino': ['endocrino', 'endocrinologia', 'tiroides', 'hipotiroidismo', 'hipertiroidismo', 'suprarrenal', 'cortisol', 'hipofisis', 'osteoporosis'],
    'infecto': ['infecto', 'infectologia', 'infeccioso', 'sepsis', 'antibiotico', 'vih', 'tuberculosis', 'vacuna', 'microbiologia', 'parasitologia'],
    'neuro': ['neuro', 'neurologia', 'geriatria', 'cefalea', 'epilepsia', 'acv', 'demencia', 'parkinson', 'esclerosis multiple', 'ave'],
    'psiquiatria': ['psiquiatria', 'salud mental', 'depresion', 'ansiedad', 'psicosis', 'esquizofrenia', 'bipolar', 'alcohol', 'ansiolitico'],
    'pediatria': ['pediatria', 'pediatrico', 'lactante', 'neonato', 'recien nacido', 'desarrollo psicomotor', 'ictericia neonatal', 'vacunacion'],
    'ginecologia': ['ginecologia', 'ginecologico', 'utero', 'ovario', 'menstrual', 'endometriosis', 'papanicolau', 'mamografia'],
    'obstetricia': ['obstetricia', 'embarazo', 'gestacion', 'parto', 'puerperio', 'prenatal', 'eclampsia', 'preeclampsia', 'metrorragia'],
    'dermato': ['dermato', 'dermatologia', 'piel', 'psoriasis', 'melanoma', 'dermatitis', 'urticaria', 'acne'],
    'oftalmo': ['oftalmo', 'oftalmologia', 'ojo rojo', 'glaucoma', 'retina', 'catarata', 'agudeza visual'],
    'otorrino': ['otorrino', 'otorrinolaringologia', 'orl', 'oido', 'otitis', 'hipoacusia', 'vertigo', 'sinusitis', 'epistaxis', 'disfonia'],
    'trauma': ['trauma', 'traumatologia', 'fractura', 'luxacion', 'ortopedia', 'politraumatizado', 'esguince'],
    'uro': ['uro', 'urologia', 'prostata', 'renal calculo', 'urolitiasis', 'vejiga', 'psa'],
    'cxyanestesia': ['cirugia', 'cirugia general', 'anestesia', 'abdomen agudo', 'apendicitis', 'preoperatorio', 'postoperatorio', 'hernia'],
    'saludpublica': ['salud publica', 'epidemiologia', 'bioetica', 'prevencion', 'cohorte', 'sensibilidad', 'especificidad', 'gestión'],
}
# variantes en inglés (los archivos del canal vienen en inglés: "Local and Regional Anesthesia-Quiz")
SINONIMOS_EN = {
    'cardio': ['cardiology', 'cardiac', 'arrhythmia', 'ecg', 'heart failure', 'hypertension', 'valvular', 'angina', 'myocardial'],
    'respiratorio': ['respiratory', 'pulmonary', 'pulmonology', 'asthma', 'copd', 'pneumonia', 'tuberculosis'],
    'gastro': ['gastroenterology', 'gastro', 'hepatology', 'liver', 'colon', 'pancreas', 'digestive'],
    'hemato': ['hematology', 'anemia', 'leukemia', 'lymphoma', 'coagulation', 'thrombosis', 'platelet'],
    'nefro': ['nephrology', 'renal', 'kidney', 'dialysis', 'glomerular', 'electrolyte'],
    'reuma': ['rheumatology', 'arthritis', 'lupus', 'vasculitis', 'immunology', 'gout'],
    'diabetes': ['diabetes', 'glycemia', 'insulin', 'dyslipidemia', 'cholesterol', 'metabolic syndrome'],
    'endocrino': ['endocrinology', 'thyroid', 'adrenal', 'pituitary', 'osteoporosis', 'cushing'],
    'infecto': ['infectious', 'infectology', 'sepsis', 'antibiotic', 'hiv', 'microbiology', 'parasitology', 'vaccine'],
    'neuro': ['neurology', 'geriatrics', 'headache', 'epilepsy', 'stroke', 'dementia', 'parkinson', 'multiple sclerosis'],
    'psiquiatria': ['psychiatry', 'mental health', 'depression', 'anxiety', 'psychosis', 'schizophrenia', 'bipolar'],
    'pediatria': ['pediatrics', 'pediatric', 'neonatal', 'newborn', 'infant', 'childhood'],
    'ginecologia': ['gynecology', 'gynaecology', 'uterus', 'ovary', 'menstrual', 'endometriosis'],
    'obstetricia': ['obstetrics', 'pregnancy', 'delivery', 'prenatal', 'eclampsia', 'postpartum', 'labor'],
    'dermato': ['dermatology', 'skin', 'psoriasis', 'melanoma', 'dermatitis', 'urticaria', 'acne'],
    'oftalmo': ['ophthalmology', 'eye', 'glaucoma', 'retina', 'cataract', 'visual acuity'],
    'otorrino': ['otolaryngology', 'ent', 'ear', 'otitis', 'hearing loss', 'vertigo', 'sinusitis', 'rhinology', 'laryng'],
    'trauma': ['traumatology', 'orthopedics', 'orthopaedics', 'fracture', 'dislocation', 'sprain', 'bone'],
    'uro': ['urology', 'prostate', 'bladder', 'kidney stone', 'urolithiasis', 'testicular'],
    'cxyanestesia': ['surgery', 'surgical', 'anesthesia', 'anaesthesia', 'anesthetic', 'appendicitis', 'hernia', 'laparoscopy', 'perioperative', 'abdomen'],
    'saludpublica': ['public health', 'epidemiology', 'bioethics', 'screening', 'prevention', 'biostatistics'],
}
for _sec, _sin in SINONIMOS_EN.items():
    SINONIMOS.setdefault(_sec, [])
    SINONIMOS[_sec] = SINONIMOS[_sec] + _sin

DESTINO_ENSAYO = ['ensayo', 'examen', 'reconstruccion', 'reconstrucción', 'prueba final', 'simulacro', 'banco de preguntas', 'eunacom 20', 'forma a', 'preguntas repetidas']
DESTINO_REPASO = ['repaso', 'resumen general', 'repaso final', 'repaso global', 'todos los modulos', 'todos los módulos']
PATRON_CUESTIONARIO = ['cuestionario', 'preguntas', 'alternativas', 'solucionario', 'respuestas', 'banco de preguntas', 'quiz', 'test']


def cargar_arbol():
    data = json.loads(ARBOL_JSON.read_text(encoding='utf-8'))
    secciones = []
    for s in data.get('secciones', []):
        caps = []
        for c in s.get('capitulos', []):
            caps.append({
                'id': c.get('id'), 'nombre': c.get('nombre'),
                'temas': [{'id': t.get('id'), 'titulo': t.get('titulo')} for t in c.get('temas', [])],
            })
        secciones.append({'id': s.get('id'), 'nombre': s.get('nombre'), 'capitulos': caps})
    return secciones


def score_seccion(texto, sec):
    """Puntaje de pertenencia de un texto a una sección (nombre + sinónimos + capítulos)."""
    t = norm(texto)
    sc = ratio(texto, sec['nombre']) * 1.2
    clave = norm(sec['id']).replace(' ', '')
    for sin in SINONIMOS.get(clave, []) + [norm(sec['nombre'])]:
        if sin and sin in t:
            sc += 0.55 + min(len(sin), 18) / 60.0
    # capítulos del temario
    for c in sec['capitulos']:
        r = ratio(texto, c['nombre'])
        if r > 0.45:
            sc += r * 0.5
    return sc
    return todos


def cargar_previos():
    """Usa los metadatos ya extraídos del canal (scripts/telegram_remaining_messages.json):
    id, file_name, size_mb — permite clasificar por contenido real sin volver a conectar."""
    fuentes = [BASE / 'scripts' / 'telegram_remaining_messages.json',
               BASE / 'data' / 'telegram_remaining_messages.json']
    for f in fuentes:
        if f.exists():
            try:
                data = json.loads(f.read_text(encoding='utf-8'))
            except Exception:
                continue
            posts = []
            for m in data if isinstance(data, list) else data.get('messages', []):
                nombre = m.get('file_name') or ''
                ext = nombre.rsplit('.', 1)[-1].lower() if '.' in nombre else ''
                tipo = 'video' if ext in ('mp4', 'mov', 'mkv', 'avi') else ('documento' if ext == 'pdf' else ('foto' if ext in ('jpg', 'png', 'jpeg') else 'texto'))
                limpio = re.sub(r'\.(pdf|mp4|mov|mkv|jpg|png|jpeg)$', '', nombre, flags=re.I)
                limpio = re.sub(r'[_\-]+', ' ', limpio)
                limpio = re.sub(r'\s+', ' ', limpio).strip()
                posts.append({
                    'id': m.get('id'), 'postId': '%s/%s' % (CANAL, m.get('id')),
                    'url': 'https://t.me/%s/%s' % (CANAL, m.get('id')),
                    'fecha': m.get('date') or m.get('fecha'),
                    'titulo': limpio[:180], 'texto': (m.get('caption') or '')[:1200],
                    'nombreArchivo': nombre, 'peso': (str(m.get('size_mb')) + ' MB') if m.get('size_mb') else None,
                    'tipo': tipo, 'vistas': None, 'contenidoBloqueado': False, 'fuente': str(f.relative_to(BASE)),
                })
            posts = [p for p in posts if p['id']]
            posts.sort(key=lambda p: p['id'])
            return posts
    return []


def es_cuestionario_nombre(nombre):
    n = norm(nombre)
    return any(k in n for k in ['quiz', 'cuestionario', 'preguntas', 'alternativas', 'solucionario', 'banco', 'test', 'examen', 'ensayo', 'eunacom 20', 'forma a', 'reconstruccion'])


# palabras clave que identifican una sola especialidad cuando aparecen en el NOMBRE del archivo
KEYWORD_SECCION = {
    'hemograma': 'hemato', 'hemogramas': 'hemato', 'hemato': 'hemato', 'hematologia': 'hemato',
    'ekg': 'cardio', 'electrocardiograma': 'cardio', 'ecg': 'cardio',
    'tomografia': 'neuro', 'craneo': 'neuro',
    'gastroenterologia': 'gastro', 'gastro': 'gastro',
    'nefrologia': 'nefro', 'nefro': 'nefro',
    'reumatologia': 'reuma', 'reuma': 'reuma',
    'endocrinologia': 'endocrino', 'endocrino': 'endocrino',
    'infectologia': 'infecto', 'infecto': 'infecto',
    'neurologia': 'neuro', 'neuro': 'neuro',
    'cardiologia': 'cardio', 'cardio': 'cardio', 'cardiaca': 'cardio', 'cardiovascular': 'cardio',
    'respiratorio': 'respiratorio', 'bronquial': 'respiratorio',
    'urologia': 'uro',
    'otorrinolaringologia': 'otorrino', 'otorrino': 'otorrino',
    'dermatologia': 'dermato', 'dermato': 'dermato',
    'oftalmologia': 'oftalmo', 'oftalmo': 'oftalmo',
    'psiquiatria': 'psiquiatria', 'geriatria': 'geriatria', 'diabetes': 'diabetes',
    'pediatria': 'pediatria', 'obstetricia': 'obstetricia', 'ginecologia': 'ginecologia',
}


def clave_seccion(nombre, arbol):
    """Si el NOMBRE del archivo nombra una especialidad (o un sinónimo inequívoco), devuelve su id.
    Sirve para «3. GASTROENTEROLOGIA RESPUESTAS Lia.pdf», «Hemato-Oncología 2020.pdf», «EKG resumen.pdf»…"""
    nf = norm(nombre or '')
    if not nf:
        return None
    # 1) palabras clave de una sola especialidad (se prueban de la más larga a la más corta)
    for clave, sid in sorted(KEYWORD_SECCION.items(), key=lambda kv: -len(kv[0])):
        if re.search(r'\b' + re.escape(clave) + r'\b', nf):
            return sid
    # 2) nombre de la especialidad o sus sinónimos (gana el alias más largo = más específico)
    candidatos = []
    for sec in arbol:
        clave = norm(sec['id']).replace(' ', '')
        for a in SINONIMOS.get(clave, []) + [norm(sec['nombre'])]:
            if a and len(a) >= 6 and re.search(r'\b' + re.escape(a) + r'\b', nf):
                candidatos.append((len(a), sec['id']))
    if not candidatos:
        return None
    candidatos.sort(reverse=True)
    return candidatos[0][1]


def clasificar_nombre(post, arbol, umbral_seccion=0.5):
    """Variante para nombres de archivo temáticos ('04. Local and Regional Anesthesia-Quiz.pdf')."""
    base = post.get('nombreArchivo') or post.get('titulo') or ''
    limpio = re.sub(r'\.(pdf|mp4|mov)$', '', base, flags=re.I)
    limpio = re.sub(r'^\s*\d{1,3}[\.\)\-\s]+', '', limpio)          # "04. "
    limpio = re.sub(r'[-_](quiz|fullsize|resumen|slides|v\d+)\b', ' ', limpio, flags=re.I)
    limpio = re.sub(r'[_\-]+', ' ', limpio)
    limpio = re.sub(r'\s+', ' ', limpio).strip()
    texto = ' '.join(filter(None, [limpio, post.get('texto')]))
    nt = norm(texto)
    # destino
    destino = 'tema'
    if any(k in nt for k in DESTINO_ENSAYO) or re.search(r'\bquiz\b', nt):
        destino = 'ensayo' if re.search(r'examen|ensayo|forma a|eunacom 20|reconstruccion', nt) else 'tema'
    if re.search(r'\bquiz\b', nt) or 'cuestionario' in nt:
        destino = 'ensayo'
    if any(k in nt for k in DESTINO_REPASO):
        destino = 'repaso'
    # sección: sinónimos + similitud con nombres y capítulos
    mejor, mejor_sc = None, 0.0
    # 0) si el NOMBRE del archivo nombra la especialidad, esa manda (el caption no la puede desplazar)
    sid = clave_seccion(base, arbol)
    if sid:
        for sec in arbol:
            if norm(sec['id']).replace(' ', '') == norm(sid).replace(' ', ''):
                mejor, mejor_sc = sec, 0.85
                break
    for sec in arbol:
        if mejor is not None:
            break
        sc = 0.0
        clave = norm(sec['id']).replace(' ', '')
        for sin in SINONIMOS.get(clave, []) + [norm(sec['nombre'])]:
            if sin and len(sin) > 4 and sin in nt:
                sc += 0.6
        sc += ratio(limpio, sec['nombre']) * 0.7
        for c in sec['capitulos']:
            r = ratio(limpio, c['nombre'])
            if r > 0.5:
                sc += r * 0.4
        if sc > mejor_sc:
            mejor, mejor_sc = sec, sc
    if not mejor or mejor_sc < umbral_seccion:
        return {'destino': 'general', 'seccionId': None, 'seccionNombre': None,
                'capituloId': 'complementario', 'capituloNombre': 'Material complementario',
                'temaId': None, 'confianza': round(mejor_sc, 3),
                'posibleCuestionario': es_cuestionario_nombre(base)}
    cap, cap_r = None, 0.0
    for c in mejor['capitulos']:
        r = max(ratio(limpio, c['nombre']), max([ratio(limpio, t['titulo']) for t in c['temas']] or [0]) * 0.9)
        if r > cap_r:
            cap, cap_r = c, r
    if not cap or cap_r < 0.6:
        cap_id, cap_nombre, tema_id = 'complementario', 'Material complementario', None
    else:
        cap_id, cap_nombre = cap['id'], cap['nombre']
        tema, tema_r = None, 0.0
        for t in cap['temas']:
            r = ratio(limpio, t['titulo'])
            if r > tema_r:
                tema, tema_r = t, r
        tema_id = tema['id'] if (tema and tema_r >= 0.7) else None
    return {'destino': destino, 'seccionId': mejor['id'], 'seccionNombre': mejor['nombre'],
            'capituloId': cap_id, 'capituloNombre': cap_nombre, 'temaId': tema_id,
            'confianza': round(mejor_sc, 3), 'confianzaCapitulo': round(cap_r, 3),
            'seccionFija': bool(sid), 'posibleCuestionario': es_cuestionario_nombre(base)}
def es_cuestionario(post):
    txt = norm(' '.join(filter(None, [post.get('titulo'), post.get('nombreArchivo'), post.get('texto')])))
    if post.get('tipo') == 'documento' and any(k in txt for k in PATRON_CUESTIONARIO):
        return True
    if re.search(r'\ba\)\s|\bb\)\s|\bc\)\s|\bd\)\s|\be\)\s', post.get('texto', '')):
        return True
    return False


def clasificar(post, arbol, umbral_seccion=0.55, umbral_capitulo=0.62, umbral_tema=0.68):
    texto = ' '.join(filter(None, [post.get('titulo'), post.get('texto'), post.get('nombreArchivo')]))
    nt = norm(texto)
    destino = 'tema'
    if any(k in nt for k in DESTINO_ENSAYO):
        destino = 'ensayo'
    elif any(k in nt for k in DESTINO_REPASO):
        destino = 'repaso'
    mejor, mejor_sc = None, 0.0
    for sec in arbol:
        sc = score_seccion(texto, sec)
        if sc > mejor_sc:
            mejor, mejor_sc = sec, sc
    if not mejor or mejor_sc < umbral_seccion:
        return {'destino': 'general', 'seccionId': None, 'seccionNombre': None,
                'capituloId': 'complementario', 'capituloNombre': 'Material complementario',
                'temaId': None, 'confianza': round(mejor_sc, 3),
                'posibleCuestionario': es_cuestionario(post)}
    cap, cap_r = None, 0.0
    for c in mejor['capitulos']:
        r_tema = max([ratio(texto, t['titulo']) for t in c['temas']] or [0]) * 0.9
        r = max(ratio(texto, c['nombre']), r_tema)
        if r > cap_r:
            cap, cap_r = c, r
    if not cap or cap_r < umbral_capitulo:
        cap_id, cap_nombre, tema_id = 'complementario', 'Material complementario', None
    else:
        cap_id, cap_nombre = cap['id'], cap['nombre']
        tema, tema_r = None, 0.0
        for t in cap['temas']:
            r = ratio(texto, t['titulo'])
            if r > tema_r:
                tema, tema_r = t, r
        tema_id = tema['id'] if (tema and tema_r >= umbral_tema) else None
    return {'destino': destino, 'seccionId': mejor['id'], 'seccionNombre': mejor['nombre'],
            'capituloId': cap_id, 'capituloNombre': cap_nombre, 'temaId': tema_id,
            'confianza': round(mejor_sc, 3), 'confianzaCapitulo': round(cap_r, 3),
            'posibleCuestionario': es_cuestionario(post)}


# ── 4a. PURGA ESTRICTA: Famed · idioma español · solo archivos reales (Files) ──
RX_FAMED = re.compile(r'famed\s*(test\s*)?prep|famedtestprep|famed', re.I)
# Aportes de la marca: se INCLUYEN (con etiqueta neutralizada) salvo los vídeos .mp4
EXT_FUERA_MARCA = ('.mp4',)
ETIQUETA_NEUTRA = 'Preparación externa'

# extensiones de archivos reales (pestaña Files de Telegram)
EXT_ARCHIVO = ('.pdf', '.docx', '.doc', '.pptx', '.ppt', '.xlsx', '.xls', '.epub', '.mp4', '.mov', '.mkv',
               '.mp3', '.ogg', '.m4a', '.wav', '.zip', '.rar', '.csv', '.txt')

# términos inequívocamente ingleses (científicos/médicos y de plantilla)
EN_DURO = set("""
dna rna gene genes genetic genome protein proteins enzyme enzymes cell cells cellular molecular biology
biochemistry histology embryology physiology pathology pharmacology microbiology immunology anatomy
replication transcription translation mutation mutations mitosis meiosis cytoskeleton cytoplasm membrane
receptor receptors signaling pathway pathways metabolism metabolic glycolysis gluconeogenesis glycogen
vitamins vitamin folate necrosis apoptosis neoplasia neoplastic carcinogenesis inflammation platelet
platelets coagulation anemia leukemias leukocyte hemoglobin diuresis electrolytes acidosis alkalosis
cardiac pulmonary respiratory renal hepatic cerebral coronary valvular arrhythmia arrhythmias ischemia
infarction hypertension diabetes insulin thyroid adrenal pituitary hormone hormones treatment treatments
management diagnosis guideline guidelines quiz questions question review reviews chapter chapters summary
summaries overview approach clinical lecture lectures notes note slides slide slidebook deck cards
practice update board boards usmle step steps prep test tests exam exams imaging surgery surgical
anesthesia fracture fractures injury biliary pancreas colon stomach esophagus lungs lung heart kidney
kidneys liver brain spinal cord nerve nerves muscle muscles bone bones joint joints skin breast ovary
uterus pregnancy pediatric neonatal infancy infant child children infections infection sepsis antibiotics
antibiotic vaccine vaccines bacteria virus viral fungal tumors tumor cancer oncology chemotherapy
radiotherapy transplant transplantation dialysis screening epidemiology biostatistics ethics quality
safety patients disorders disorder disease diseases syndrome syndromes symptoms findings therapy drugs
drug dosing dose adverse effects mechanisms
""".split())

ES_FUNC = set('el la los las un una unos unas de del y o u en con para por al se su sus que sin sobre entre '
              'este esta estos estas como mas menos segun desde hasta durante caso casos tema temas guia '
              'resumen apuntes clase clases capitulo capitulos parte general otras otros'.split())
EN_FUNC = set('the of and or with for from in on at by to is are as an be this that these those '
              'general other others part parts chapter chapters guide summary notes slides class classes'.split())
ES_SUF = ('cion', 'ciones', 'dad', 'dades', 'ico', 'ica', 'icos', 'icas', 'amiento', 'imiento', 'encia',
          'ancia', 'ologia', 'ografia')
EN_SUF = ('tion', 'tions', 'ing', 'ity', 'ment', 'ness', 'ology', 'ography', 'emia', 'itis', 'osis')


def texto_del_post(p):
    """Todo el texto visible del post, incluyendo campos de autor/reenvío."""
    partes = [p.get('titulo') or '', p.get('nombreArchivo') or '', p.get('texto') or '',
              p.get('autor') or '', p.get('remitente') or '', p.get('forwarded') or '',
              p.get('canalOrigen') or '', p.get('descripcion') or '']
    return ' '.join(str(x) for x in partes if x)


def es_famed(p):
    """Bloqueo total de «Famed Test Prep» en cualquier campo del post."""
    return bool(RX_FAMED.search(texto_del_post(p)))


def es_archivo_real(p):
    """Solo publicaciones con archivo/documento descargable (Files): sin chat ni service message."""
    nom = (p.get('nombreArchivo') or '').strip()
    if not nom or not nom.lower().endswith(EXT_ARCHIVO):
        return False
    txt = texto_del_post(p).lower()
    if 'service message' in txt or 'mensaje de servicio' in txt:
        return False
    tipo = (p.get('tipo') or '').lower()
    if tipo and tipo not in ('documento', 'video', 'audio', 'foto'):
        return False
    return True


def idioma_es(nombre, titulo='', texto=''):
    """Detección de idioma (español vs inglés). Devuelve (es_espanol, motivo)."""
    bruto = unicodedata.normalize('NFC', ' '.join([str(nombre or ''), str(titulo or ''), str(texto or '')]))
    tildes = any(c in bruto for c in 'áéíóúÁÉÍÓÚñÑ¿¡')
    tokens = [t for t in re.split(r'[^0-9a-zA-ZáéíóúÁÉÍÓÚñÑ]+', norm(bruto)) if t]
    if not tokens:
        return (False, 'sin texto')
    en_duro = [t for t in tokens if t in EN_DURO]
    # plurales: «pediatrics», «vitamins», «slides»… se comparan también sin la -s final
    plurales = [t for t in tokens if t not in EN_DURO and t.endswith('s') and t[:-1] in EN_DURO]
    if plurales:
        en_duro = en_duro + plurales
    # términos que se escriben igual en español (no son evidencia de inglés)
    IDENTICAS = {'diabetes', 'diabetes', 'anemia', 'anemias', 'trauma', 'traumas', 'sepsis',
                 'bacteria', 'bacterias', 'virus', 'candida', 'quiz', 'test'}
    en_duro = [t for t in en_duro if t not in IDENTICAS]
    es_func = sum(1 for t in tokens if t in ES_FUNC)
    en_func = sum(1 for t in tokens if t in EN_FUNC)
    es_suf = sum(1 for t in tokens if t.endswith(ES_SUF))
    en_suf = sum(1 for t in tokens if t.endswith(EN_SUF))
    # «01. DNA Replication.pdf»: sin palabras función, pero con término inglés inequívoco
    if en_duro and not tildes:
        return (False, 'términos en inglés: ' + ', '.join(en_duro[:3]))
    if tildes and es_func >= en_func:
        return (True, 'español (tildes)')
    punt_es = es_func + es_suf + (2 if tildes else 0)
    punt_en = en_func + en_suf + len(en_duro)
    if punt_en > punt_es:
        return (False, 'predomina el inglés')
    # política conservadora: sin evidencia de inglés, se CONSERVA
    # (evita descartar «Manual EKG.pdf», «EUNACOM 2021.pdf», «EXAMEN 2018 RESUELTO»… que son españoles)
    return (True, 'sin términos ingleses')


def limpiar_marca(p):
    """Aporte de la marca comercial que SÍ se conserva: se neutraliza su etiqueta visible
    (remitente/título/caption) y se deja constancia técnica de la procedencia en `marcaOrigen`."""
    for campo in ('remitente', 'autor', 'titulo', 'texto', 'forwarded', 'canalOrigen', 'descripcion'):
        v = p.get(campo)
        if isinstance(v, str) and RX_FAMED.search(v):
            p[campo] = re.sub(r'\s{2,}', ' ', RX_FAMED.sub(' ', v)).strip()
    if not (p.get('remitente') or '').strip():
        p['remitente'] = ETIQUETA_NEUTRA
    p['marcaOrigen'] = True
    return p


def purgar(posts, incluir_marca=True, solo_espanol=True):
    """Filtros: solo archivos reales (Files) · solo español · sin duplicados.
    Con `incluir_marca=True` se CONSERVAN los aportes de la marca comercial **salvo los vídeos .mp4**
    (se neutraliza su etiqueta visible); con `incluir_marca=False` se descartan por completo."""
    limpios, info = [], {'famed': [], 'ingles': [], 'sinArchivo': [], 'duplicados': [],
                         'marcaIncluida': [], 'marcaVideo': []}
    vistos = set()
    for p in posts:
        nom = p.get('nombreArchivo') or ''
        if es_famed(p):
            if not incluir_marca:
                info['famed'].append(nom or p.get('titulo') or ('msg %s' % p.get('id')))
                continue
            if (nom or '').lower().endswith(EXT_FUERA_MARCA):
                info['marcaVideo'].append(nom or ('msg %s' % p.get('id')))
                continue
            limpiar_marca(p)
            info['marcaIncluida'].append(nom or p.get('titulo') or ('msg %s' % p.get('id')))
        if not es_archivo_real(p):
            info['sinArchivo'].append(nom or p.get('titulo') or ('msg %s' % p.get('id')))
            continue
        if solo_espanol:
            ok, motivo = idioma_es(nom, p.get('titulo'), p.get('texto'))
            if not ok:
                info['ingles'].append({'nombre': nom or p.get('titulo'), 'motivo': motivo})
                continue
        clave = norm(nom or p.get('titulo'))           # deduplica «reconstruccion julio 2025 (1).pdf»
        if clave and clave in vistos:
            info['duplicados'].append(nom)
            continue
        vistos.add(clave)
        limpios.append(p)
    return limpios, info

def construir_recursos(posts, arbol):
    recursos = []
    for p in posts:
        tiene_nombre = bool(p.get('nombreArchivo'))
        if tiene_nombre:
            cl = clasificar_nombre(p, arbol)
        elif (p.get('texto') or p.get('titulo')):
            cl = clasificar(p, arbol)
        else:
            cl = {'destino': 'general', 'seccionId': None, 'seccionNombre': None,
                  'capituloId': 'complementario', 'capituloNombre': 'Material complementario',
                  'temaId': None, 'confianza': 0.0, 'posibleCuestionario': False}
        recursos.append({
            'id': '%s-%s' % (CANAL, p['id']),
            'postId': p.get('postId'), 'msgId': p['id'], 'url': p.get('linkDirecto') or p.get('url'),
            'linkDirecto': p.get('linkDirecto') or p.get('url'),
            'fecha': p.get('fecha'), 'titulo': p.get('titulo') or ('Mensaje %s' % p['id']),
            'nombreArchivo': p.get('nombreArchivo'), 'peso': p.get('peso'),
            'extension': p.get('extension') or '',
            'remitente': p.get('remitente') or '',
            'tipo': p.get('tipo'), 'vistas': p.get('vistas'), 'texto': (p.get('texto') or '')[:400],
            'destino': cl['destino'], 'seccionId': cl['seccionId'], 'seccionNombre': cl['seccionNombre'],
            'capituloId': cl['capituloId'], 'capituloNombre': cl.get('capituloNombre'),
            'temaId': cl['temaId'], 'confianza': cl['confianza'],
            'seccionFija': bool(cl.get('seccionFija')),
            'posibleCuestionario': cl['posibleCuestionario'],
            'contenidoBloqueado': bool(p.get('contenidoBloqueado')),
            'marcaOrigen': bool(p.get('marcaOrigen')),
            'origen': 'Telegram · grupo',
            'widget': p.get('widget') or ('https://t.me/%s/%s?embed=1&mode=tme' % (CANAL, p['id'])),
        })
        # ETIQUETA FINAL: el material global (ensayos oficiales, reconstrucciones, banco de preguntas)
        # NUNCA debe caer en una especialidad, aunque el nombre despiste al clasificador.
        rec = recursos[-1]
        bajo = norm(p.get('nombreArchivo') or p.get('titulo') or '')
        if re.search(r'ensayo|reconstruccion|examen|prueba final|eunacom.*(19|20)\d\d', bajo):
            rec['destino'] = 'ensayo'
            rec['seccionId'], rec['seccionNombre'] = None, None
            rec['capituloId'], rec['capituloNombre'] = 'complementario', 'Ensayos y reconstrucciones oficiales'
        elif re.search(r'banco de preguntas|tomo', bajo):
            rec['destino'] = 'banco'
            rec['seccionId'], rec['seccionNombre'] = None, None
            rec['capituloId'], rec['capituloNombre'] = 'complementario', 'Banco de preguntas (cuestionarios)'
        elif not cl.get('seccionId'):
            rec['destino'] = 'general'
            rec['capituloNombre'] = 'Material complementario'
    return recursos


def guardar(recursos, arbol, canal_info=None, modo='feed', purga=None):
    resumen = {'porDestino': {}, 'porSeccion': {}, 'generales': 0, 'posiblesCuestionarios': 0,
               'documentos': 0, 'bloqueados': 0, 'modo': modo}
    if purga:
        resumen['purga'] = purga
    for r in recursos:
        resumen['porDestino'][r['destino']] = resumen['porDestino'].get(r['destino'], 0) + 1
        clave = r['seccionId'] or 'general'
        resumen['porSeccion'][clave] = resumen['porSeccion'].get(clave, 0) + 1
        if r['destino'] == 'general':
            resumen['generales'] += 1
        if r['posibleCuestionario']:
            resumen['posiblesCuestionarios'] += 1
        if r['tipo'] == 'documento':
            resumen['documentos'] += 1
        if r['contenidoBloqueado']:
            resumen['bloqueados'] += 1
    payload = {'canal': CANAL, 'canalInfo': canal_info or {}, 'generado': time.strftime('%Y-%m-%dT%H:%M:%S'),
               'total': len(recursos), 'resumen': resumen, 'recursos': recursos}
    for destino in ('data', 'eunacom_web/assets/data'):
        d = BASE / destino
        d.mkdir(parents=True, exist_ok=True)
        (d / 'telegram_eunacom2026.json').write_text(json.dumps(payload, ensure_ascii=False, indent=1), encoding='utf-8')
    (BASE / 'data' / 'telegram_eunacom2026.js').write_text(
        '// Generado por scripts/sync_telegram.py — no editar a mano\nwindow.TELEGRAM_DATA = ' +
        json.dumps(payload, ensure_ascii=False) + ';\n', encoding='utf-8')
    print('\n── RESUMEN DE LA SINCRONIZACIÓN (' + modo + ') ──')
    print('recursos:', payload['total'], '· documentos:', resumen['documentos'],
          '· posibles cuestionarios:', resumen['posiblesCuestionarios'],
          '· contenido bloqueado:', resumen['bloqueados'],
          '· sin especialidad:', resumen['generales'])
    print('por destino:', json.dumps(resumen['porDestino'], ensure_ascii=False))
    print('\nrecursos por especialidad:')
    for sec in arbol:
        n = resumen['porSeccion'].get(sec['id'], 0)
        if n:
            caps = {}
            for r in recursos:
                if r['seccionId'] == sec['id']:
                    caps[r['capituloId']] = caps.get(r['capituloId'], 0) + 1
            print('   %-24s %3d  →  %s' % (sec['nombre'], n, ', '.join('%s:%d' % kv for kv in list(caps.items())[:4])))
    print('\n· salida: data/telegram_eunacom2026.json (+ .js y copia en eunacom_web/assets/data)')
    return payload


def main():
    api_id, api_hash, phone, grupo, grupo_id_env = credenciales()
    modo_check = '--check' in sys.argv
    modo_diag = '--diagnostico' in sys.argv
    if '--grupo' in sys.argv:
        i = sys.argv.index('--grupo')
        grupo = sys.argv[i + 1] if i + 1 < len(sys.argv) else grupo
    grupo_id = grupo_id_env or None
    if '--grupo-id' in sys.argv:
        i = sys.argv.index('--grupo-id')
        grupo_id = sys.argv[i + 1] if i + 1 < len(sys.argv) else grupo_id
    if '--sin-grupo-id' in sys.argv:
        grupo_id = None

    print('══ SINCRONIZACIÓN DEL GRUPO DE TELEGRAM (modo Telethon) ══')
    # ── dependencias ──
    try:
        from telethon.sync import TelegramClient
    except ImportError:
        print('· Falta Telethon →  python3 -m pip install telethon'); return
    if not api_id or not api_hash:
        instrucciones_credenciales(); return
    print('· credenciales: api_id %s… · teléfono %s · grupo objetivo «%s»'
          % (str(api_id)[:4], phone or '(lo pedirá Telegram)', grupo))
    if not phone:
        print('  (aviso: define TELEGRAM_PHONE en .env para que no te lo pregunte)')
    if modo_check:
        print('· todo listo para conectar. Ejecuta sin --check para extraer, o --diagnostico para listar tus grupos.')
        return

    # ── conexión con sesión local ──
    print('· sesión local: %s.session (ignorada por git)' % SESION)
    cliente = TelegramClient(str(SESION), int(api_id), api_hash)
    try:
        cliente.connect()          # siempre conectar primero
        if not cliente.is_user_authorized():
            print('· primera vez: Telegram pedirá el CÓDIGO de inicio de sesión…')
            import getpass
            codigo_env = os.environ.get('TELEGRAM_CODE')          # p.ej. TELEGRAM_CODE=12345 python3 …
            pw_env = os.environ.get('TELEGRAM_2FA')               # contraseña de verificación en dos pasos
            cliente.start(
                phone=phone or None,
                code_callback=(lambda: codigo_env) if codigo_env else None,
                password=(lambda: pw_env) if pw_env else
                         (lambda: getpass.getpass('Contraseña de verificación en dos pasos (si la tienes): ')))
        yo = cliente.get_me()
        print('· conectado como %s (@%s)' % (getattr(yo, 'first_name', ''), getattr(yo, 'username', '') or 'sin usuario'))

        ent = buscar_grupo(cliente, grupo, grupo_id, solo_listar=modo_diag)
        if modo_diag:
            return
        if not ent:
            return

        posts = extraer_documentos(cliente, ent)
        if not posts:
            print('· no se encontraron documentos en la pestaña Files.')
            return
    finally:
        cliente.disconnect()

    # ── purga (marca incluida salvo .mp4 · solo español · solo Files) ──
    incluir_marca = '--sin-famed' not in sys.argv          # la marca viene INCLUIDA por defecto
    solo_espanol = '--incluir-ingles' not in sys.argv
    limpios, info_purga = purgar(posts, incluir_marca=incluir_marca, solo_espanol=solo_espanol)
    print('· PURGA → marca incluida: %d (vídeos .mp4 de la marca descartados: %d)%s'
          % (len(info_purga['marcaIncluida']), len(info_purga['marcaVideo']),
             '' if incluir_marca else ' · marca bloqueada: %d' % len(info_purga['famed'])))
    print('        · sin archivo real: %d · en inglés: %d · duplicados: %d · CONSERVADOS: %d'
          % (len(info_purga['sinArchivo']), len(info_purga['ingles']),
             len(info_purga.get('duplicados', [])), len(limpios)))
    for ej in info_purga['marcaIncluida'][:3]:
        print('   ✔ aporte de la marca incluido:', str(ej)[:58])
    for ej in info_purga['marcaVideo'][:3]:
        print('   ⛔ vídeo .mp4 de la marca:', str(ej)[:58])
    for ej in info_purga['famed'][:3]:
        print('   ⛔ marca bloqueada (--sin-famed):', str(ej)[:58])
    for ej in info_purga['ingles'][:6]:
        print('   ✗ inglés:', str(ej['nombre'])[:62], '→', ej['motivo'])

    arbol = cargar_arbol()
    info = {'titulo': getattr(ent, 'title', grupo), 'miembros': None}
    payload = guardar(construir_recursos(limpios, arbol), arbol, info, 'telethon (Files)',
                      purga={'marcaIncluida': len(info_purga['marcaIncluida']),
                             'marcaVideoDescartado': len(info_purga['marcaVideo']),
                             'marcaBloqueada': len(info_purga['famed']),
                             'sinArchivoReal': len(info_purga['sinArchivo']),
                             'enIngles': len(info_purga['ingles']), 'duplicados': len(info_purga.get('duplicados', [])),
                             'conservados': len(limpios),
                             'ejemplosDescartados': [e['nombre'] for e in info_purga['ingles'][:10]]})
    (BASE / 'data' / 'telegram_descartados_purga.json').write_text(json.dumps({
        'generado': time.strftime('%Y-%m-%dT%H:%M:%S'),
        'reglas': ['solo archivos reales (Files)', 'solo español', 'sin duplicados',
                   'marca comercial incluida con etiqueta neutralizada, salvo vídeos .mp4'],
        'marcaBloqueada': info_purga['famed'], 'sinArchivoReal': info_purga['sinArchivo'],
        'marcaVideoDescartado': info_purga['marcaVideo'], 'enIngles': info_purga['ingles'],
    }, ensure_ascii=False, indent=1), encoding='utf-8')
    print('· descartados guardados en data/telegram_descartados_purga.json')

    # ── reclasificación contra libro_eunacom_v3 + aplicación a la web ──
    if '--sin-reclasificar' not in sys.argv:
        import subprocess
        print('\n· reclasificando contra libro_eunacom_v3…')
        try:
            subprocess.run([sys.executable, str(BASE / 'scripts' / 'reclasificar_v3.py')], check=False)
            subprocess.run(['node', str(BASE / 'tools' / 'aplicar_v3.cjs')], check=False,
                           cwd=str(BASE), stdout=subprocess.DEVNULL)
            print('· clasificación V3 aplicada a la web')
        except Exception as e:
            print('  (aviso: no se pudo ejecutar la reclasificación:', type(e).__name__, ')')
    print('\n✔ listo: %d aportes en español · %s' % (payload['total'], OUT_JSON.name))


if __name__ == '__main__':
    main()

