#!/usr/bin/env python3
"""
Extrae cuestionarios desde PDFs ESCANEADOS (imágenes) usando OCR.
- pypdf extrae la imagen de cada página
- tesseract (spa) hace OCR con coordenadas (TSV)
- reconstruye: enunciado (columna izquierda) + alternativas a-e (columna derecha)
- detecta la alternativa correcta en el PDF de RESPUESTAS por color rojo (PIL)
Salida: tools/ocr_out/<archivo>.json
"""
import json, os, re, subprocess, sys, tempfile
from pathlib import Path

BASE = Path(__file__).resolve().parent.parent
OUT = BASE / 'tools' / 'ocr_out'
OUT.mkdir(exist_ok=True)
TMP = Path(tempfile.gettempdir()) / 'ocr_pages'
TMP.mkdir(exist_ok=True)

from pypdf import PdfReader

LETRAS = ['a', 'b', 'c', 'd', 'e', 'f']
RX_ALT_TXT = re.compile(r'^\s*\(?([a-eA-E])\)?\s*[\.\)\-–:]?\s*(.+)$')


def imagenes_de_pagina(page, idx, max_ancho=1900):
    """Guarda la imagen embebida de la página (redimensionada a max_ancho) y devuelve la ruta."""
    try:
        from PIL import Image
        import io
        for im in page.images:
            raw = im.data
            try:
                img = Image.open(io.BytesIO(raw)).convert('RGB')
                if img.width > max_ancho:
                    h = int(img.height * max_ancho / img.width)
                    img = img.resize((max_ancho, h), Image.LANCZOS)
                f = TMP / ('p%03d.png' % idx)
                img.save(f, 'PNG', optimize=True)
                return f
            except Exception:
                ext = (im.name or '').split('.')[-1].lower()
                f = TMP / ('p%03d.%s' % (idx, 'png' if ext in ('jp2', 'tif', 'tiff', '') else ext))
                with open(f, 'wb') as fh:
                    fh.write(raw)
                return f
    except Exception:
        pass
    return None


def ocr_tsv(img_path, lang='spa', psm=6):
    """Devuelve lista de bloques (texto, x, y, w, h, conf) via tesseract TSV."""
    base = TMP / (img_path.stem + '_ocr')
    cmd = ['tesseract', str(img_path), str(base), '-l', lang, '--psm', str(psm), 'tsv']
    try:
        subprocess.run(cmd, check=True, capture_output=True, timeout=180)
    except Exception:
        return []
    tsv = Path(str(base) + '.tsv')
    if not tsv.exists():
        return []
    filas = []
    for line in tsv.read_text(encoding='utf-8', errors='ignore').splitlines()[1:]:
        p = line.split('\t')
        if len(p) < 12:
            continue
        txt = p[11].strip()
        if not txt or txt == '-1':
            continue
        try:
            conf = float(p[10])
        except Exception:
            conf = -1
        if conf < 30:
            continue
        filas.append({'t': txt, 'x': int(p[6]), 'y': int(p[7]), 'w': int(p[8]), 'h': int(p[9]), 'c': conf})
    return filas


def agrupar_lineas(bloques, tol=10):
    """Agrupa palabras en líneas por coordenada Y."""
    if not bloques:
        return []
    bs = sorted(bloques, key=lambda b: (b['y'], b['x']))
    lineas = []
    for b in bs:
        if lineas and abs(b['y'] - lineas[-1]['y']) <= tol:
            lineas[-1]['palabras'].append(b)
            lineas[-1]['y'] = min(lineas[-1]['y'], b['y'])
        else:
            lineas.append({'y': b['y'], 'palabras': [b]})
    for l in lineas:
        l['palabras'].sort(key=lambda p: p['x'])
        l['texto'] = ' '.join(p['t'] for p in l['palabras'])
        l['x'] = min(p['x'] for p in l['palabras'])
    return lineas


def analiza_pagina(img_path):
    """Devuelve (enunciados, alternativas) separando por la mitad del ancho."""
    from PIL import Image
    try:
        W, H = Image.open(img_path).size
    except Exception:
        return [], []
    lineas = agrupar_lineas(ocr_tsv(img_path))
    mitad = W * 0.47
    izq, der = [], []
    for l in lineas:
        (izq if l['x'] < mitad else der).append(l)
    return izq, der


def pagina_imagene_simple(cues_pdf, resp_pdf=None, max_pag=60, verbose=True):
    """Devuelve estructura por página con enunciados y alternativas."""
    rd = PdfReader(str(cues_pdf))
    rdR = PdfReader(str(resp_pdf)) if resp_pdf and Path(resp_pdf).exists() else None
    paginas = []
    for i, page in enumerate(rd.pages[:max_pag]):
        img = imagenes_de_pagina(page, i)
        if not img:
            continue
        izq, der = analiza_pagina(img)
        rojas = []
        if rdR and i < len(rdR.pages):
            imgR = imagenes_de_pagina(rdR.pages[i], 9000 + i)
            if imgR:
                rojas = franjas_rojas(imgR)
        paginas.append({'pagina': i + 1, 'img': str(img), 'enunciados': [l['texto'] for l in izq],
                        'alternativas': [l['texto'] for l in der], 'rojas': rojas,
                        'ancho': None})
        if verbose:
            print('  pag %d: %d líneas izq, %d der, rojas=%s' % (i + 1, len(izq), len(der), rojas))
    return paginas


def franjas_rojas(img_path):
    """Detecta franjas verticales (porcentaje de píxeles rojos) para ubicar la alternativa correcta."""
    from PIL import Image
    try:
        im = Image.open(img_path).convert('RGB')
    except Exception:
        return []
    W, H = im.size
    px = im.load()
    paso_x, paso_y = max(1, W // 200), max(1, H // 400)
    filas = []
    for y in range(0, H, paso_y):
        n = 0
        for x in range(int(W * 0.5), W, paso_x):
            r, g, b = px[x, y]
            if r > 120 and g < 110 and b < 110 and r - g > 40:
                n += 1
        filas.append(n)
    # franjas contiguas con presencia de rojo
    franjas, ini = [], None
    for i, n in enumerate(filas):
        if n >= 3 and ini is None:
            ini = i
        elif n < 3 and ini is not None:
            if i - ini >= 2:
                franjas.append((ini * paso_y, i * paso_y))
            ini = None
    if ini is not None:
        franjas.append((ini * paso_y, len(filas) * paso_y))
    return franjas