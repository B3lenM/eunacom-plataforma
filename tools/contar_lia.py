#!/usr/bin/env python3
"""Estima cuántas preguntas tienen los cuestionarios ESCANEADOS ('Lia') contando
las alternativas correctas marcadas en rojo en el PDF de RESPUESTAS (1 franja roja ≈ 1 pregunta)."""
import json, subprocess, sys, tempfile, re
from pathlib import Path

BASE = Path(__file__).resolve().parent.parent
T = BASE / 'eunacom-app-v2' / 'testmodule one'
TMP = Path(tempfile.gettempdir()) / 'lia_rojo'
TMP.mkdir(exist_ok=True)

from PIL import Image


def contar_rojo(pdf, dpi=110):
    """Rasteriza el PDF y cuenta franjas verticales con texto rojo (correctas)."""
    out = TMP / (pdf.stem[:24] + '_pg')
    for f in TMP.glob(pdf.stem[:24] + '_pg*'):
        f.unlink()
    try:
        subprocess.run(['pdftoppm', '-r', str(dpi), '-png', str(pdf), str(out)], check=True, capture_output=True, timeout=600)
    except Exception as e:
        return None, 'error_render'
    paginas = sorted(TMP.glob(pdf.stem[:24] + '_pg*.png'))
    total, por_pagina = 0, []
    for p in paginas:
        try:
            im = Image.open(p).convert('RGB')
        except Exception:
            continue
        W, H = im.size
        px = im.load()
        paso_x, paso_y = max(1, W // 220), max(1, H // 500)
        filas = []
        for y in range(0, H, paso_y):
            n = 0
            for x in range(int(W * 0.45), W, paso_x):
                r, g, b = px[x, y]
                if r > 110 and g < 105 and b < 105 and (r - g) > 35:
                    n += 1
            filas.append(n)
        franjas, ini, ult = 0, None, -99
        for i, n in enumerate(filas):
            if n >= 3:
                if ini is None:
                    ini = i
            else:
                if ini is not None:
                    if i - ini >= 1:
                        franjas += 1
                    ini = None
        total += franjas
        por_pagina.append(franjas)
        p.unlink()
    return {'paginas': len(paginas), 'franjas': total, 'porPagina': por_pagina}, None


def main():
    resp = sorted([p for p in T.glob('*RESPUESTAS*.pdf')] + [p for p in T.glob('*CUESTIONARIO*.pdf') if 'RESPUESTAS' not in p.name])
    out = {}
    for pdf in resp:
        r, err = contar_rojo(pdf)
        nombre = pdf.name
        if err:
            out[nombre] = {'error': err}
            print('! %-46s %s' % (nombre[:46], err))
        else:
            out[nombre] = r
            print('%-46s páginas=%-3d franjas_rojas=%-4d porPágina=%s' % (nombre[:46], r['paginas'], r['franjas'], r['porPagina'][:12]))
    (BASE / 'tools' / 'lia_rojo.json').write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding='utf-8')
    tot = sum(v.get('franjas', 0) for v in out.values())
    print('\nTotal estimado de preguntas en los escaneos "Lia":', tot, '-> tools/lia_rojo.json')


if __name__ == '__main__':
    main()