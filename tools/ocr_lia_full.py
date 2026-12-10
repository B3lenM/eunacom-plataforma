#!/usr/bin/env python3
"""OCR de los cuestionarios escaneados "Lia" (par CUESTIONARIOS + RESPUESTAS).
Reconstruye preguntas: enunciado + alternativas a-e + letra correcta (color rojo del PDF de RESPUESTAS).
Salida: tools/ocr_lia_preguntas.json
"""
import json, re, subprocess, sys, tempfile
from pathlib import Path
from PIL import Image

BASE = Path(__file__).resolve().parent.parent
T = BASE / 'eunacom-app-v2' / 'testmodule one'
TMP = Path(tempfile.gettempdir()) / 'ocr_full'
TMP.mkdir(exist_ok=True)
OUT = BASE / 'tools' / 'ocr_lia_preguntas.json'

RX_ALT = re.compile(r'^\s*\(?([a-eA-E])\)?\s*[\.\)]?\s*(.*)$')
RX_PREG = re.compile(r'^\s*(\d{1,3})\s*[\.\)]?\s+(.{15,})$')


def tsv(img_path, lang='spa', psm=6):
    base = TMP / (img_path.stem + '_o')
    if not Path(str(base) + '.tsv').exists():
        try:
            subprocess.run(['tesseract', str(img_path), str(base), '-l', lang, '--psm', str(psm), 'tsv'],
                           check=True, capture_output=True, timeout=300)
        except Exception:
            return []
    tsvf = Path(str(base) + '.tsv')
    if not tsvf.exists():
        return []
    out = []
    for line in tsvf.read_text(encoding='utf-8', errors='ignore').splitlines()[1:]:
        p = line.split('\t')
        if len(p) < 12 or not p[11].strip():
            continue
        try:
            conf = float(p[10])
        except Exception:
            conf = -1
        if conf < 25:
            continue
        out.append({'t': p[11].strip(), 'x': int(p[6]), 'y': int(p[7]), 'w': int(p[8]), 'h': int(p[9])})
    return out


def lineas(bloques, tol=12):
    if not bloques:
        return []
    bs = sorted(bloques, key=lambda b: (b['y'], b['x']))
    L = []
    for b in bs:
        if L and abs(b['y'] - L[-1]['y']) <= tol:
            L[-1]['p'].append(b)
        else:
            L.append({'y': b['y'], 'p': [b]})
    for l in L:
        l['p'].sort(key=lambda p: p['x'])
        l['texto'] = ' '.join(x['t'] for x in l['p'])
        l['x'] = min(x['x'] for x in l['p'])
        l['y2'] = max(x['y'] + x['h'] for x in l['p'])
    return sorted(L, key=lambda l: l['y'])


def franjas_rojas(img):
    im = Image.open(img).convert('RGB')
    W, H = im.size
    px = im.load()
    paso = max(1, H // 700)
    filas = []
    for y in range(0, H, paso):
        n = 0
        for x in range(int(W * 0.5), W, max(1, W // 240)):
            r, g, b = px[x, y]
            if r > 110 and g < 105 and b < 105 and (r - g) > 35:
                n += 1
        filas.append(n)
    fr, ini = [], None
    for i, n in enumerate(filas):
        if n >= 2 and ini is None:
            ini = i
        elif n < 2 and ini is not None:
            if i - ini >= 1:
                fr.append(((ini + i) // 2) * paso)
            ini = None
    if ini is not None:
        fr.append(((ini + len(filas)) // 2) * paso)
    return fr


def render(pdf, dpi=170):
    pre = TMP / (pdf.stem[:20].replace(' ', '_'))
    for f in TMP.glob(pre.name + '-*.png'):
        f.unlink()
    subprocess.run(['pdftoppm', '-r', str(dpi), '-png', str(pdf), str(pre)], check=True, capture_output=True, timeout=900)
    return sorted(TMP.glob(pre.name + '-*.png'))


def pagina_a_preguntas(img_c, img_r):
    """Preguntas de una página: enunciados (columna izquierda) + alternativas (derecha) + correcta por color."""
    W, H = Image.open(img_c).size
    mitad = W * 0.47
    izq, der = [], []
    for l in lineas(tsv(img_c)):
        (izq if l['x'] < mitad else der).append(l)
    rojas = franjas_rojas(img_r) if img_r else []
    alts = []
    for l in der:
        m = RX_ALT.match(l['texto'])
        if m and m.group(1).lower() in list('abcde') and (len(m.group(2)) > 1 or alts):
            alts.append({'letra': m.group(1).lower(), 'y': l['y'], 'texto': [m.group(2).strip()], 'y2': l['y2']})
        elif alts and l['y'] - alts[-1]['y2'] < 34:
            alts[-1]['texto'].append(l['texto'])
            alts[-1]['y2'] = l['y2']
    pregs = []
    for l in izq:
        m = RX_PREG.match(l['texto'])
        if m and int(m.group(1)) <= 300:
            pregs.append({'n': int(m.group(1)), 'y': l['y'], 'enun': [m.group(2)]})
        elif pregs and l['y'] - pregs[-1]['y'] < 70:
            pregs[-1]['enun'].append(l['texto'])
    for i, p in enumerate(pregs):
        lim = pregs[i + 1]['y'] if i + 1 < len(pregs) else 10 ** 9
        p['alts'] = [a for a in alts if p['y'] - 40 <= a['y'] < lim]
        p['correcta'] = None
        if rojas and p['alts']:
            cand = None
            for ry in rojas:
                if p['y'] - 60 <= ry < lim:
                    for a in p['alts']:
                        d = abs(a['y'] - ry)
                        if cand is None or d < cand[0]:
                            cand = (d, a['letra'])
            p['correcta'] = cand[1] if cand else None
    return pregs


def procesar(cues, resp=None, max_pag=None):
    pc = render(cues)
    pr = render(resp) if resp else []
    if max_pag:
        pc, pr = pc[:max_pag], pr[:max_pag]
    todas = []
    for i, img in enumerate(pc):
        img_r = pr[i] if i < len(pr) else None
        try:
            for p in pagina_a_preguntas(img, img_r):
                p['pagina'] = i + 1
                todas.append(p)
            print('   · página %d ok (%d acumuladas)' % (i + 1, len(todas)), flush=True)
        except Exception as e:
            print('   ! página %d: %s' % (i + 1, type(e).__name__), flush=True)
    return todas


PARES = [
    ('1. DIABETES  CUESTIONARIOS Lia.pdf', '1. DIABETES RESPUESTAS Lia.pdf', 'diabetes'),
    ('2. RESPIRATORIO  CUESTIONARIOS Lia.pdf', '2. RESPIRATORIO RESPUESTAS Lia.pdf', 'respiratorio'),
    ('3. GASTROENTEROLOGIA CUESTIONARIOS Lia.pdf', '3. GASTROENTEROLOGIA RESPUESTAS Lia.pdf', 'gastroenterologia'),
    ('4. HEMATOLOGIA CUESTIONARIOS Lia.pdf', '4. HEMATOLOGIA RESPUESTAS Lia.pdf', 'hematologia'),
    ('5. NEFROLOGIA CUESTIONARIOS Lia.pdf', '5. NEFROLOGIA RESPUESTAS Lia.pdf', 'nefrologia'),
    ('6. REUMATOLOGIA CUESTIONARIOS Lia.pdf', '6. REUMATOLOGIA RESPUESTAS Lia.pdf', 'reumatologia'),
    ('7. ENDOCRINOLOGIA CUESTIONARIO Lia.pdf', '7. ENDOCRINOLOGIA RESPUESTAS Lia.pdf', 'endocrinologia'),
    ('8. NEUROLOGIA CUESTIONARIOS Lia.pdf', '8. NEUROLOGIA RESPUESTAS Lia.pdf', 'neurologia'),
    ('9. INFECTOLOGIA CUESTIONARIO Lia.pdf', '9. INFECTOLOGIA RESPUESTAS Lia.pdf', 'infectologia'),
    ('10. CARDIOLOGIA CUESTIONARIOS Lia.pdf', '10. CARDIOLOGIA RESPUESTAS Lia.pdf', 'cardiologia'),
]


def main():
    solo = sys.argv[1] if len(sys.argv) > 1 else None
    maxpag = int(sys.argv[2]) if len(sys.argv) > 2 else None
    out = json.loads(OUT.read_text(encoding='utf-8')) if OUT.exists() else {}
    for cues, resp, clave in PARES:
        if solo and solo != clave:
            continue
        f = T / cues
        if not f.exists():
            print('! falta', cues, flush=True)
            continue
        r = T / resp if (T / resp).exists() else None
        print('· OCR %s' % cues[:46], flush=True)
        qs = procesar(f, r, maxpag)
        out[clave] = {'archivo': cues, 'respaldo': (resp if r else None), 'preguntas': qs}
        print('   TOTAL %s: preguntas=%d con correcta=%d' % (clave, len(qs), sum(1 for q in qs if q.get('correcta'))), flush=True)
        OUT.write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding='utf-8')
    tot = sum(len(v.get('preguntas', [])) for v in out.values())
    print('\nTOTAL OCR acumulado: %d preguntas ->' % tot, OUT)


if __name__ == '__main__':
    main()