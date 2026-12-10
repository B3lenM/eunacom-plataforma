#!/usr/bin/env python3
"""
Paso 1 · Auditoría de los cuestionarios alojados en Google Drive.
- Sondea accesibilidad de cada link (drive-file / forms / docs)
- Descarga los PDFs a ./pruebas_pdf_drive/ (reutiliza lo ya bajado)
- Clasifica cada documento: cuestionario A/B/C/D/E | solucionario | materia | otro
- Cuenta preguntas y alternativas, detecta imágenes y solucionario embebido
Salida: tools/drive_audit.json + tools/drive_audit.md
"""
import json, os, re, sys, time
from pathlib import Path

BASE = Path(__file__).resolve().parent.parent
LINKS = json.loads((BASE / 'tools' / 'drive_links.json').read_text(encoding='utf-8'))
DL = BASE / 'pruebas_pdf_drive'
DL.mkdir(exist_ok=True)
CACHE = BASE / 'tools' / '_drive_cache.json'
cache = json.loads(CACHE.read_text(encoding='utf-8')) if CACHE.exists() else {}

import requests
from requests.adapters import HTTPAdapter

sess = requests.Session()
sess.mount('https://', HTTPAdapter(max_retries=2))
UA = {'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/120 Safari/537.36'}


def slug(s, n=60):
    s = re.sub(r'[^\w\s.\-]', '', str(s or ''), flags=re.UNICODE).strip()
    s = re.sub(r'\s+', '_', s)
    return s[:n] or 'archivo'


def drive_direct(fid):
    return 'https://drive.google.com/uc?export=download&id=' + fid


def probe(fid):
    """Devuelve (estado, nombre, mime, tamaño, necesita_confirmacion)."""
    try:
        r = sess.get(drive_direct(fid), headers=UA, stream=True, timeout=25, allow_redirects=True)
        ct = (r.headers.get('Content-Type') or '').lower()
        cd = r.headers.get('Content-Disposition') or ''
        name = None
        m = re.search(r"filename\*?=(?:UTF-8'')?\"?([^\";]+)", cd)
        if m:
            name = requests.utils.unquote(m.group(1))
        size = int(r.headers.get('Content-Length') or 0)
        conf = None
        if 'text/html' in ct:
            body = r.raw.read(400000, decode_content=True) or b''
            txt = body.decode('utf-8', 'ignore')
            conf = re.search(r'confirm=([0-9A-Za-z_\-]+)', txt)
            conf = conf.group(1) if conf else None
            if 'Google Drive - Quota exceeded' in txt:
                return 'cuota_excedida', name, ct, size, None
            if 'Sign in' in txt or 'iniciar sesión' in txt.lower():
                return 'restringido', name, ct, size, None
        r.close()
        if r.status_code in (401, 403):
            return 'restringido', name, ct, size, None
        if conf and conf != 't':
            return 'ok_confirm', name or 'desconocido.pdf', ct, size, conf
        if 'application/pdf' in ct or (name or '').lower().endswith('.pdf'):
            return 'ok', name or 'desconocido.pdf', ct, size, None
        if 'application/vnd.openxmlformats' in ct or 'zip' in ct:
            return 'ok_no_pdf', name or 'desconocido', ct, size, None
        if 'application/pdf' not in ct and 'text/html' in ct:
            return 'html', name, ct, size, None
        return 'ok_desc', name or 'desconocido', ct, size, None
    except Exception as e:
        return 'error:' + type(e).__name__, None, None, 0, None


def descargar(fid, destino, conf=None):
    """Descarga el archivo a destino. True si quedó un PDF válido."""
    if destino.exists() and destino.stat().st_size > 2000:
        return True
    url = drive_direct(fid) + ('&confirm=' + conf if conf else '')
    try:
        r = sess.get(url, headers=UA, stream=True, timeout=180)
        if r.status_code != 200:
            return False
        tmp = destino.with_suffix('.part')
        with open(tmp, 'wb') as f:
            for chunk in r.iter_content(1 << 16):
                if chunk:
                    f.write(chunk)
        if tmp.stat().st_size > 2000 and open(tmp, 'rb').read(5)[:4] == b'%PDF':
            tmp.rename(destino)
            return True
        tmp.unlink(missing_ok=True)
        return False
    except Exception:
        return False

# ── análisis de contenido PDF ────────────────────────────────────────────────
RX_NUM = re.compile(r'(?m)^\s*(\d{1,3})\s*[\.\)\-–]\s*(\S)')
RX_NUM_SOLO = re.compile(r'(?m)^\s*(\d{1,3})\s*$')
RX_ALT = re.compile(r'(?m)^\s*[\*\-•·]?\s*\(?([A-Ea-e])\)?\s*[\.\)\-–:]?\s+(\S)')
RX_CLAVE_LINEA = re.compile(r'(?i)\b(respuestas?|clave|solucionario|hoja de respuestas|pauta)\b')
RX_CLAVE_PARES = re.compile(r'(?m)^\s*(\d{1,3})\s*[\.\)\-–:]?\s*([A-E])(?:\s|$)')


def texto_pdf(path, max_paginas=400):
    from pypdf import PdfReader
    try:
        rd = PdfReader(str(path))
    except Exception as e:
        return None, 0, 0, 'error_lectura:' + type(e).__name__
    npag = len(rd.pages)
    txt = []
    pimg = 0
    for p in rd.pages[:max_paginas]:
        try:
            txt.append(p.extract_text() or '')
        except Exception:
            txt.append('')
        try:
            res = p.get('/Resources') or {}
            xo = res.get('/XObject')
            if xo:
                xo = xo.get_object() if hasattr(xo, 'get_object') else xo
                for _, ref in (xo.items() if hasattr(xo, 'items') else []):
                    o = ref.get_object()
                    if o.get('/Subtype') == '/Image':
                        if int(o.get('/Width') or 0) > 120 and int(o.get('/Height') or 0) > 120:
                            pimg += 1
                            break
        except Exception:
            pass
    return '\n'.join(txt), npag, pimg, None


def analizar(path):
    txt, npag, pimg, err = texto_pdf(path)
    if err:
        return {'error': err, 'paginas': npag}
    t = re.sub(r'\r', '\n', txt)
    nums = [int(m.group(1)) for m in RX_NUM.finditer(t)] + [int(m.group(1)) for m in RX_NUM_SOLO.finditer(t)]
    s = set(nums)
    seq = 0
    while (seq + 1) in s:
        seq += 1
    alts = RX_ALT.findall(t)
    nalt = len(alts)
    letras = {}
    for l, _ in alts:
        letras[l.upper()] = letras.get(l.upper(), 0) + 1
    claves = len(RX_CLAVE_PARES.findall(t))
    tiene_clave = bool(RX_CLAVE_LINEA.search(t)) or claves >= 5
    alt_por_preg = (nalt / seq) if seq else 0
    tipo = 'otro'
    if seq >= 5 and alt_por_preg >= 2.2:
        tipo = 'cuestionario'
    elif tiene_clave and nalt < seq * 1.5:
        tipo = 'solucionario'
    elif npag >= 3 and len(t) > 3000:
        tipo = 'materia'
    return {
        'paginas': npag, 'caracteres': len(t), 'preguntas_detectadas': seq,
        'alternativas': nalt, 'alt_por_pregunta': round(alt_por_preg, 2),
        'letras': letras, 'tiene_clave': tiene_clave, 'claves_pares': claves,
        'paginas_con_imagen': pimg, 'tipo': tipo,
    }


# ── flujo principal ─────────────────────────────────────────────────────────
def main(solo_grupos=None, max_descarga_mb=45):
    filas = []
    pend = [x for x in LINKS if not solo_grupos or x['grupo'] in solo_grupos]
    print('· sondeando', len(pend), 'links…')
    for i, lk in enumerate(pend, 1):
        fid = lk.get('fileId')
        key = 'probe:' + str(fid or lk['url'])
        if key not in cache:
            if lk['kind'] == 'drive-file' and fid:
                cache[key] = probe(fid)
            elif lk['kind'] == 'forms':
                try:
                    r = sess.get(lk['url'], headers=UA, timeout=25)
                    pub = r.status_code == 200 and ('form' in r.text.lower())
                    cache[key] = ('forms_publico' if pub else 'forms_bloqueado', None, 'text/html', len(r.content), None)
                except Exception as e:
                    cache[key] = ('error:' + type(e).__name__, None, None, 0, None)
            else:
                try:
                    r = sess.head(lk['url'], headers=UA, timeout=20, allow_redirects=True)
                    cache[key] = ('web_' + str(r.status_code), None, r.headers.get('Content-Type'), 0, None)
                except Exception as e:
                    cache[key] = ('error:' + type(e).__name__, None, None, 0, None)
            CACHE.write_text(json.dumps(cache), encoding='utf-8')
        estado, nombre, mime, size, conf = cache[key]
        fila = dict(lk)
        fila.update({'estado': estado, 'nombreDrive': nombre, 'mime': mime, 'bytes': size,
                     'estadoArchivo': None, 'analisis': None, 'rutaLocal': None})
        if estado in ('ok', 'ok_confirm') and fid:
            if size and size > max_descarga_mb * 1024 * 1024:
                fila['estadoArchivo'] = 'omitido_muy_grande'
            else:
                dest = DL / (slug(lk['grupo']) + '__' + slug(lk['titulo']) + '.pdf')
                if descargar(fid, dest, conf if estado == 'ok_confirm' else None):
                    fila['estadoArchivo'] = 'descargado'
                    fila['rutaLocal'] = str(dest.relative_to(BASE))
                    fila['nombreLocal'] = dest.name
                else:
                    fila['estadoArchivo'] = 'fallo_descarga'
        elif estado == 'restringido':
            fila['estadoArchivo'] = 'requiere_permiso'
        elif estado == 'ok_no_pdf':
            fila['estadoArchivo'] = 'no_es_pdf'
        print('  [%d/%d] %-16s %-36s %-12s %s' % (i, len(pend), lk['grupo'][:16], lk['titulo'][:36], estado, fila['estadoArchivo'] or ''))
        filas.append(fila)
    print('· analizando PDFs…')
    for f in filas:
        if f.get('rutaLocal'):
            k = 'an:' + f['nombreLocal']
            if k not in cache:
                cache[k] = analizar(BASE / f['rutaLocal'])
                CACHE.write_text(json.dumps(cache), encoding='utf-8')
            f['analisis'] = cache[k]
    (BASE / 'tools' / 'drive_audit.json').write_text(json.dumps(filas, ensure_ascii=False, indent=1), encoding='utf-8')
    print('· informe JSON -> tools/drive_audit.json')
    return filas


def resumen(filas):
    def tipo(f):
        return (f.get('analisis') or {}).get('tipo')
    cue = [f for f in filas if tipo(f) == 'cuestionario']
    sol = [f for f in filas if tipo(f) == 'solucionario']
    mat = [f for f in filas if tipo(f) == 'materia']
    rest = [f for f in filas if f['estadoArchivo'] == 'requiere_permiso']
    print('\nRESUMEN · cuestionarios:', len(cue), '| solucionarios:', len(sol), '| materia:', len(mat), '| requieren permiso:', len(rest))
    print('preguntas detectadas (cuestionarios):', sum((f['analisis'] or {}).get('preguntas_detectadas', 0) for f in cue))


if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if a != '--all']
    grupos = set(args[0].split(',')) if args and ',' in args[0] else (set(args) if args else None)
    resumen(main(solo_grupos=grupos))