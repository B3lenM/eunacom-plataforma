#!/usr/bin/env python3
"""Prueba del pipeline OCR sobre los cuestionarios escaneados (formato 'Lia')."""
import sys, json, re
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from ocr_cuestionarios import pagina_imagene_simple, TMP

BASE = Path(__file__).resolve().parent.parent
T = BASE / 'eunacom-app-v2' / 'testmodule one'


def prueba(cues, resp=None, paginas=3):
    p = T / cues
    r = T / resp if resp else None
    print('\n=== %s ===' % cues)
    pags = pagina_imagene_simple(p, r, max_pag=paginas)
    for pg in pags:
        print('-- página %d --' % pg['pagina'])
        izq = [l for l in pg['enunciados'] if len(l) > 12]
        der = [l for l in pg['alternativas'] if len(l) > 3]
        print('  enunciados (muestra):')
        for l in izq[:4]:
            print('    · ' + l[:110])
        print('  alternativas (muestra):')
        for l in der[:8]:
            print('    - ' + l[:110])
        print('  franjas rojas (correctas):', pg['rojas'][:6])
    return pags


if __name__ == '__main__':
    n = int(sys.argv[1]) if len(sys.argv) > 1 else 2
    prueba('1. DIABETES  CUESTIONARIOS Lia.pdf', '1. DIABETES RESPUESTAS Lia.pdf', n)