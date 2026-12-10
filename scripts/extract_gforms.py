#!/usr/bin/env python3
"""
Paso 1 · Extractor de Google Forms → esquema del motor interactivo de la web.

Qué hace
  1. Recopila TODAS las URLs de Google Forms del proyecto (código, JSON, HTML, MD y el .xlsx
     "Lista de videos guevara"), resolviendo los acortadores forms.gle.
  2. Descarga cada formulario público y extrae la variable interna FB_PUBLIC_LOAD_DATA_
     (título, descripción, secciones, imágenes, enunciados y alternativas A-E).
  3. Cruza las preguntas contra las claves ya existentes en el proyecto
     (cuestionarios.json, tools/parsed_pdfs.json, tools/ocr_lia_preguntas.json) por similitud
     de texto → autocompleta `correcta` y `explicacion`. Lo que no tenga clave queda
     "correcta": null (la web habilita "Definir clave" con autoevaluación).
  4. Los formularios cerrados / con login se marcan "requiereAcceso": true sin detener el script.

Salida
  data/cuestionarios_gforms.json  (+ data/cuestionarios_gforms.js)  con el mismo esquema
  que eunacom_web/assets/data/cuestionarios.json, conservando "linkOriginal".

Uso
  python3 scripts/extract_gforms.py [--verbose] [--solo <subcadena de url|archivo>]
"""
import json, re, sys, time, unicodedata, zipfile, collections, html
from pathlib import Path
from urllib.parse import urlparse, parse_qs

try:
    import requests
except ImportError:
    print('Falta requests:  python3 -m pip install requests')
    sys.exit(1)

BASE = Path(__file__).resolve().parent.parent
OUT_JSON = BASE / 'data' / 'cuestionarios_gforms.json'
OUT_JS = BASE / 'data' / 'cuestionarios_gforms.js'
UA = ('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 '
      '(KHTML, like Gecko) Chrome/124.0 Safari/537.36')

RX_DOCS = re.compile(r'https://docs\.google\.com/forms/[^\s"\'<>()\\]+')
RX_GLE = re.compile(r'https://forms\.gle/[A-Za-z0-9_-]{6,}')


# ─────────────────────────── utilidades ───────────────────────────
def norm(s):
    s = unicodedata.normalize('NFD', str(s or ''))
    s = ''.join(c for c in s if unicodedata.category(c) != 'Mn').lower()
    s = re.sub(r'[^a-z0-9 ]+', ' ', s)
    return re.sub(r'\s+', ' ', s).strip()


def tk(s):
    return [w for w in norm(s).split() if len(w) > 3]


def sim(a, b):
    A, B = set(tk(a)), set(tk(b))
    if not A or not B:
        return 0.0
    i = len(A & B)
    return i / float(len(A) + len(B) - i)


def log(msg, verbose=True):
    if verbose:
        print(msg, flush=True)


# ─────────────────────── 1. descubrimiento de URLs ───────────────────────
def urls_de_texto(txt):
    return RX_DOCS.findall(txt) + RX_GLE.findall(txt)


def xlsx_a_texto(path):
    """Texto legible de todas las hojas de un .xlsx (openpyxl si está; si no, XML crudo)."""
    try:
        import openpyxl
        wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
        partes = []
        for ws in wb.worksheets:
            for row in ws.iter_rows(values_only=True):
                partes.append(' | '.join('' if c is None else str(c) for c in row))
        return '\n'.join(partes)
    except Exception:
        pass
    # respaldo: XML crudo sin etiquetas
    out = []
    try:
        z = zipfile.ZipFile(path)
    except Exception:
        return ''
    for name in z.namelist():
        if name.endswith('.xml') and ('sharedStrings' in name or 'worksheets/' in name):
            try:
                crudo = z.read(name).decode('utf-8', 'ignore')
                crudo = re.sub(r'<[^>]+>', ' ', crudo)
                out.append(html.unescape(crudo))
            except Exception:
                pass
    return '\n'.join(out)


def descubrir(verbose=False):
    """Recorre el proyecto y devuelve {url_normalizada: [{archivo, contexto}]}."""
    ext = {'.js', '.json', '.html', '.cjs', '.md', '.py', '.txt', '.css', '.tsx', '.jsx', '.csv'}
    skip = {'node_modules', '.git', '.build', 'dist', '__pycache__', '.next', 'venv'}
    hallados = collections.OrderedDict()
    archivos = []
    for p in BASE.rglob('*'):
        if not p.is_file():
            continue
        if any(part in skip for part in p.parts):
            continue
        if p.suffix.lower() in ext or p.suffix.lower() in ('.xlsx', '.xls'):
            archivos.append(p)
    for p in archivos:
        try:
            txt = xlsx_a_texto(p) if p.suffix.lower() in ('.xlsx', '.xls') else p.read_text(encoding='utf-8', errors='ignore')
        except Exception:
            continue
        for u in urls_de_texto(txt):
            u = u.rstrip('.,);')
            if u not in hallados:
                hallados[u] = []
            rel = str(p.relative_to(BASE))
            # contexto: 120 caracteres alrededor de la URL (para saber a qué examen pertenece)
            i = txt.find(u)
            ctx = re.sub(r'\s+', ' ', txt[max(0, i - 90):i + 40]) if i >= 0 else ''
            hallados[u].append({'archivo': rel, 'contexto': ctx})
            log('   · ' + rel + ' → ' + u[:88], verbose)
    return hallados



# ─────────────── 2. descarga + FB_PUBLIC_LOAD_DATA_ ───────────────
def resolver(url, ses, verbose=False):
    """Resuelve forms.gle (y similares) siguiendo redirecciones."""
    if 'forms.gle' not in url:
        return url
    try:
        r = ses.get(url, allow_redirects=True, timeout=25, headers={'User-Agent': UA})
        log('     ↳ redirige a ' + r.url[:96], verbose)
        return r.url
    except Exception as e:
        log('     ↳ no se pudo resolver (' + type(e).__name__ + ')', verbose)
        return url


def descargar(url, ses):
    try:
        r = ses.get(url, timeout=30, headers={'User-Agent': UA, 'Accept-Language': 'es-CL,es;q=0.9'})
        return r.text or '', r.status_code, r.url
    except Exception as e:
        return '', 0, 'error:' + type(e).__name__


def fbld_de_html(html):
    """Extrae el array FB_PUBLIC_LOAD_DATA_ contando corchetes (más robusto que una regex)."""
    i = html.find('FB_PUBLIC_LOAD_DATA_')
    if i < 0:
        return None
    j = html.find('[', i)
    if j < 0:
        return None
    depth, k, in_str, esc = 0, j, False, False
    while k < len(html):
        c = html[k]
        if in_str:
            if esc:
                esc = False
            elif c == '\\':
                esc = True
            elif c == '"':
                in_str = False
        else:
            if c == '"':
                in_str = True
            elif c == '[':
                depth += 1
            elif c == ']':
                depth -= 1
                if depth == 0:
                    try:
                        return json.loads(html[j:k + 1])
                    except Exception:
                        return None
        k += 1
    return None


def imagenes_de_item(item):
    """URLs de imágenes asociadas a la pregunta (la estructura varía según el tipo)."""
    urls = []
    for idx in (6, 5, 0):
        nodo = item[idx] if isinstance(item, list) and len(item) > idx else None
        if isinstance(nodo, list):
            for x in nodo:
                if isinstance(x, str) and re.match(r'https?://', x) and re.search(r'(googleusercontent|/forms/|ggpht)', x):
                    urls.append(x)
                elif isinstance(x, list):
                    for y in x:
                        if isinstance(y, str) and re.match(r'https?://', y):
                            urls.append(y)
    return list(dict.fromkeys(urls))[:3]


def opciones_de_item(item):
    """Alternativas A-E de una pregunta de opción múltiple / desplegable / casillas."""
    if not isinstance(item, list) or len(item) < 5:
        return []
    nodo = item[4]
    alts = []
    if isinstance(nodo, list) and nodo:
        for bloque in nodo:
            if isinstance(bloque, list) and len(bloque) > 1 and isinstance(bloque[1], list):
                for op in bloque[1]:
                    if isinstance(op, list) and op and isinstance(op[0], str):
                        txt = op[0].strip()
                        if txt and txt.lower() not in ('otro', 'other'):
                            alts.append(txt)
                break
    return alts


def parsear_form(fbld, html=''):
    """→ {titulo, descripcion, preguntas:[{n, enunciado, alternativas, imagenes, seccion}]}
    Soporta las dos estructuras de FB_PUBLIC_LOAD_DATA_:
      antigua  [[titulo, desc, ...], [items...], ...]
      nueva    [null, [null, [items...], ...], ...]
    """
    if not isinstance(fbld, list):
        return None
    titulo = descripcion = ''
    if isinstance(fbld[0], list):
        if len(fbld[0]) > 0 and isinstance(fbld[0][0], str):
            titulo = fbld[0][0]
        if len(fbld[0]) > 1 and isinstance(fbld[0][1], str):
            descripcion = fbld[0][1]
    if not titulo and html:
        m = re.search(r'<meta property="og:title" content="([^"]*)"', html) or re.search(r'<title>(.*?)</title>', html, re.S)
        if m:
            titulo = re.sub(r'\s+', ' ', m.group(1)).strip()
    items = encontrar_items(fbld) or []
    preguntas, seccion, n = [], '', 0
    for it in items:
        if not isinstance(it, list) or len(it) < 2:
            continue
        tipo = it[3] if len(it) > 3 and isinstance(it[3], int) else None
        texto = it[1] if isinstance(it[1], str) else ''
        if tipo == 8:                       # salto de sección
            seccion = re.sub(r'\s+', ' ', texto).strip()
            continue
        alts = opciones_de_item(it)
        if not alts or len(alts) < 2:
            continue                        # no es de alternativas (texto, fecha, escala…)
        n += 1
        preguntas.append({
            'n': n, 'seccion': seccion,
            'enunciado': re.sub(r'\s+', ' ', texto).strip(),
            'alternativas': alts,
            'imagenes': imagenes_de_item(it),
        })
    return {'titulo': titulo, 'descripcion': descripcion, 'preguntas': preguntas}


def encontrar_items(nodo, prof=0):
    """Localiza la lista de ítems en cualquier estructura de FB_PUBLIC_LOAD_DATA_."""
    if not isinstance(nodo, list) or prof > 4:
        return None
    if nodo and all(isinstance(x, list) and len(x) >= 4 and isinstance(x[1], str) for x in nodo[:3]):
        if any(isinstance(x[3], int) for x in nodo[:5] if len(x) > 3):
            return nodo
    for x in nodo:
        r = encontrar_items(x, prof + 1)
        if r:
            return r
    return None


# ─────────── 3. banco de claves existente en el proyecto (para autocompletar) ───────────
def banco_de_claves():
    banco = []
    def add(enun, alts, correcta, expl, origen):
        if enun and alts and correcta:
            banco.append({'enun': norm(enun), 'alts': [norm(a) for a in alts],
                          'correcta': str(correcta).lower(), 'expl': expl or '', 'origen': origen})
    c = json.loads((BASE / 'eunacom_web' / 'assets' / 'data' / 'cuestionarios.json').read_text(encoding='utf-8'))
    for cu in c.get('cuestionarios', []):
        for q in cu.get('preguntas', []):
            add(q.get('enunciado'), [a.get('texto') for a in (q.get('alternativas') or [])], q.get('correcta'), q.get('explicacion'), 'cuestionarios')
    for b in ((c.get('banco') or {}).get('bloques') or []):
        try:
            d = json.loads((BASE / 'eunacom_web' / b['archivo'].replace('assets/data/', 'assets/data/')).read_text(encoding='utf-8'))
            for q in d.get('preguntas', []):
                add(q.get('enunciado'), [a.get('texto') for a in (q.get('alternativas') or [])], q.get('correcta'), q.get('explicacion'), 'banco')
        except Exception:
            pass
    p = BASE / 'tools' / 'parsed_pdfs.json'
    if p.exists():
        for nombre, obj in json.loads(p.read_text(encoding='utf-8')).items():
            for q in (obj.get('detalle') or []):
                add(q.get('enunciado'), [a.get('texto') for a in (q.get('alternativas') or [])], q.get('correcta'), q.get('explicacion'), 'pdf:' + nombre[:28])
    o = BASE / 'tools' / 'ocr_lia_preguntas.json'
    if o.exists():
        for clave, obj in json.loads(o.read_text(encoding='utf-8')).items():
            for q in (obj.get('preguntas') or []):
                add(q.get('enun') or q.get('enunciado'), [a.get('texto') for a in (q.get('alts') or q.get('alternativas') or [])],
                    q.get('correcta'), q.get('explicacion'), 'ocr:' + clave[:24])
    return banco


def clave_para(enun, alts, banco):
    """Busca la clave de una pregunta cruzando enunciado y alternativas."""
    n = norm(enun)
    mejor, msim = None, 0.0
    for b in banco:
        s = sim(n, b['enun'])
        if len(b['alts']) and len(alts):
            comunes = sum(1 for a in alts if norm(a) in b['alts'])
            s = max(s, comunes / float(max(len(alts), 1)) * 0.95)
        if s > msim:
            mejor, msim = b, s
    if not mejor or msim < 0.62:
        return None, '', msim
    # letra correcta en el Form = alternativa más parecida a la correcta del banco
    correcta_txt = mejor['alts'][ord(mejor['correcta']) - 97] if 'a' <= mejor['correcta'] <= 'e' and len(mejor['alts']) > ord(mejor['correcta']) - 97 else ''
    letra, ls = None, 0.0
    for i, a in enumerate(alts):
        s = sim(a, correcta_txt) if correcta_txt else 0.0
        if s > ls:
            letra, ls = 'abcde'[i], s
    return (letra if ls >= 0.5 else None), mejor['expl'], msim


# ─────────────────────────── 4. clasificación y salida ───────────────────────────
SEC_WEB = {'cardio': 'cardio', 'respiratorio': 'respiratorio', 'gastro': 'gastro', 'hemato': 'hemato', 'nefro': 'nefro',
 'reuma': 'reuma', 'neuro': 'neuro', 'endocrino': 'endocrino', 'diabetes': 'diabetes', 'infecto': 'infecto',
 'psiquiatria': 'psiquiatría', 'pediatria': 'pediatría', 'ginecologia': 'ginecologia', 'obstetricia': 'obstetricia',
 'dermato': 'dermato', 'oftalmo': 'oftalmo', 'otorrino': 'otorrino', 'trauma': 'trauma', 'cxyanestesia': 'cxyanestesia',
 'saludpublica': 'saludpública', 'uro': 'uro', 'basicas': 'fundamentos'}
SEC_NOMBRE_WEB = {'cardio': 'Cardiología', 'respiratorio': 'Respiratorio', 'gastro': 'Gastroenterología',
 'hemato': 'Hematología', 'nefro': 'Nefrología', 'reuma': 'Reumatología', 'neuro': 'Neurología',
 'endocrino': 'Endocrinología', 'diabetes': 'Diabetes', 'infecto': 'Infectología', 'psiquiatría': 'Psiquiatría',
 'pediatría': 'Pediatría', 'ginecologia': 'Ginecología', 'obstetricia': 'Obstetricia', 'dermato': 'Dermatología',
 'oftalmo': 'Oftalmología', 'otorrino': 'Otorrinolaringología', 'trauma': 'Traumatología',
 'cxyanestesia': 'Cirugía y Anestesia', 'saludpública': 'Salud Pública', 'uro': 'Urología', 'fundamentos': 'Fundamentos'}


def seccion_de(texto, RV3):
    if RV3 is None:
        return None
    try:
        p = RV3.score_secciones(texto)
        return p.most_common(1)[0][0] if p else None
    except Exception:
        return None


def Rextraer_nombre(ctx):
    """Extrae un nombre legible del contexto (título del Excel, «Examen X», etc.)."""
    for pat in (r'([A-ZÁÉÍÓÚÑ][^|\n<>{}"]{6,60}(?:2024|2025|2023|2019|2018|2017|Form|examen))',
                r'(EUNACOM[^|\n<>{}"]{0,44})', r'(Reconstrucci[oó]n[^|\n<>{}"]{0,40})',
                r'(Cuestionario[^|\n<>{}"]{0,44})', r'(Ensayo[^|\n<>{}"]{0,44})'):
        m = re.search(pat, ctx, re.I)
        if m:
            t = re.sub(r'\s+', ' ', m.group(1)).strip(' |,-')
            if 6 <= len(t) <= 70:
                return t
    return ''


def slug(s):
    return re.sub(r'-+', '-', re.sub(r'[^a-z0-9]+', '-', norm(s))).strip('-')[:58]


def main():
    verbose = '--verbose' in sys.argv
    solo = None
    if '--solo' in sys.argv:
        i = sys.argv.index('--solo')
        solo = sys.argv[i + 1] if i + 1 < len(sys.argv) else None

    print('══ PASO 1 · EXTRACTOR DE GOOGLE FORMS ══')
    hallados = descubrir(verbose)
    print('  URLs de Forms encontradas:', len(hallados))

    try:
        sys.path.insert(0, str(BASE / 'scripts'))
        import reclasificar_v3 as RV3
    except Exception as e:
        RV3 = None
        print('  (aviso: sin clasificador V3 —', type(e).__name__, ')')

    banco = banco_de_claves()
    print('  preguntas con clave disponibles para el cruce:', len(banco))

    ses = requests.Session()
    out = {'v': 1, 'generado': time.strftime('%Y-%m-%dT%H:%M:%S'), 'esquema': 'motor-cuestionarios-web',
           'fuente': 'Google Forms del proyecto (Excel Guevara + JSON/HTML)', 'cuestionarios': [], 'meta': {}}
    tabla = []

    for url, refs in hallados.items():
        if solo and solo not in url and not any(solo in r['archivo'] for r in refs):
            continue
        ctx = ' '.join([r['archivo'] + ' ' + r['contexto'] for r in refs])
        final = resolver(url, ses, verbose)
        html, status, url_final = descargar(final, ses)
        fbld = fbld_de_html(html) if html else None
        requiere, motivo = False, ''
        if not fbld:
            requiere = True
            motivo = ('HTTP ' + str(status)) if status != 200 else ('formulario no público (requiere sesión o ya no acepta respuestas)' if len(html) < 120000 else 'sin FB_PUBLIC_LOAD_DATA_')
            if status == 200 and re.search(r'(inicia sesi[oó]n|sign in|accounts\.google\.com|no acepta respuestas|Ya no acepta)', html, re.I):
                motivo = 'requiere sesión / cerrado'
        form = parsear_form(fbld, html) if fbld else None
        preguntas = []
        if form:
            for q in form['preguntas']:
                letra, expl, _s = clave_para(q['enunciado'], q['alternativas'], banco)
                secq = seccion_de(q['enunciado'] + ' ' + ctx, RV3)
                preguntas.append({
                    'id': 'gform-' + slug(form['titulo'] or url)[:40] + '-' + str(q['n']),
                    'n': q['n'], 'enunciado': q['enunciado'],
                    'alternativas': [{'letra': 'abcde'[i], 'texto': t} for i, t in enumerate(q['alternativas'])],
                    'correcta': letra, 'explicacion': expl, 'seccionForm': q.get('seccion') or '',
                    'imagenes': q.get('imagenes') or [], 'tieneImagen': bool(q.get('imagenes')),
                    'especialidad': SEC_WEB.get(secq, 'general'),
                })
        titulo = (form or {}).get('titulo') or ''
        if not titulo:
            m = re.search(r'(Examen[^|]{0,40}|EUNACOM[^|]{0,40}|Reconstrucci[oó]n[^|]{0,40})', ctx, re.I)
            base_nom = (m.group(1).strip() if m else '') or ('Formulario ' + (urlparse(url).path.split('/')[-2] if 'forms/d/e' in url else url.split('/')[-1])[:24])
            titulo = base_nom
        # saneado: si el contexto venía de JSON/XML crudo, usar un nombre legible
        if re.search(r'[{}]|"seccion"|seccionNombre|</|<si>|&quot;', titulo) or len(titulo) > 120:
            corto = Rextraer_nombre(ctx)
            titulo = corto or ('Formulario no accesible · ' + (urlparse(url).path.split('/')[-2] if 'forms/d/e' in url else url.split('/')[-1])[:18])
        sec_form = seccion_de(titulo + ' ' + ctx, RV3)
        sid = SEC_WEB.get(sec_form, 'general')
        c = {
            'id': 'gform-' + slug(titulo), 'nombre': titulo.strip()[:90],
            'grupo': 'gforms', 'grupoNombre': 'Formularios EUNACOM (interactivo)',
            'origen': 'Google Forms · ' + ', '.join(sorted({r['archivo'].split('/')[-1] for r in refs}))[:80],
            'tipo': 'examen', 'seccion': sid, 'seccionNombre': SEC_NOMBRE_WEB.get(sid, 'General'),
            'linkOriginal': url, 'linkPdfOriginal': url, 'requiereAcceso': requiere, 'motivo': motivo,
            'preguntas': preguntas, 'nPreguntas': len(preguntas),
            'nConClave': sum(1 for p in preguntas if p['correcta']),
            'nConExplicacion': sum(1 for p in preguntas if (p['explicacion'] or '').strip()),
            'nConImagen': sum(1 for p in preguntas if p['tieneImagen']),
        }
        out['cuestionarios'].append(c)
        tabla.append({'titulo': c['nombre'], 'archivos': ', '.join(sorted({r['archivo'].split('/')[-1] for r in refs}))[:44],
                      'preguntas': len(preguntas), 'clave': c['nConClave'], 'pend': len(preguntas) - c['nConClave'],
                      'acceso': requiere, 'motivo': motivo})
        log('  ✓ ' + c['nombre'][:52].ljust(54) + str(len(preguntas)).rjust(3) + ' preg · clave ' + str(c['nConClave']), True)

    tot = sum(c['nPreguntas'] for c in out['cuestionarios'])
    conClave = sum(c['nConClave'] for c in out['cuestionarios'])
    out['meta'] = {
        'totalFormularios': len(out['cuestionarios']), 'totalPreguntas': tot,
        'conClave': conClave, 'pendientesDeClave': tot - conClave,
        'requierenAcceso': sum(1 for c in out['cuestionarios'] if c['requiereAcceso']),
        'porSeccion': dict(collections.Counter(c['seccion'] for c in out['cuestionarios']).most_common()),
    }
    OUT_JSON.write_text(json.dumps(out, ensure_ascii=False), encoding='utf-8')
    OUT_JS.write_text('window.GFORMS_DATA = ' + json.dumps(out, ensure_ascii=False) + ';', encoding='utf-8')

    print('\n── TABLA · Google Forms encontrados ──')
    print('  #  ' + 'formulario'.ljust(34) + 'origen'.ljust(28) + 'preg  clave  pend  acceso')
    for i, t in enumerate(tabla, 1):
        print('  ' + str(i).rjust(2) + ' ' + t['titulo'][:33].ljust(34) + t['archivos'][:27].ljust(28) +
              str(t['preguntas']).rjust(4) + str(t['clave']).rjust(7) + str(t['pend']).rjust(6) + ('   ⚠ ' + t['motivo'] if t['acceso'] else ''))
    print('\n  formularios:', out['meta']['totalFormularios'], '· preguntas:', tot,
          '· con clave automática:', conClave, '· pendientes:', tot - conClave,
          '· requieren acceso:', out['meta']['requierenAcceso'])
    print('  por sección:', json.dumps(out['meta']['porSeccion'], ensure_ascii=False))
    print('OK -> data/cuestionarios_gforms.json + data/cuestionarios_gforms.js')


if __name__ == '__main__':
    main()

