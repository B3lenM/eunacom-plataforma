#!/usr/bin/env python3
"""Analiza los PDFs de pruebas ya presentes en disco (testmodule one, Perfils, etc.)."""
import json, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from audit_drive import analizar  # reutiliza el analizador

BASE = Path(__file__).resolve().parent.parent
CARPETAS = [
    'eunacom-app-v2/testmodule one',
    'eunacom-app-v2/Perfils',
    'eunacom-app-v2/book',
]
filas = []
for carp in CARPETAS:
    d = BASE / carp
    if not d.exists():
        continue
    for p in sorted(d.glob('*.pdf')):
        a = analizar(p)
        filas.append({'carpeta': carp, 'archivo': p.name, 'bytes': p.stat().st_size, **a})
        t = a.get('tipo')
        print('%-46s %-13s preg=%-4s alt=%-5s alt/p=%-5s claves=%-4s pag=%-4s img=%s' % (
            p.name[:46], t, a.get('preguntas_detectadas'), a.get('alternativas'),
            a.get('alt_por_pregunta'), a.get('claves_pares'), a.get('paginas'), a.get('paginas_con_imagen')))
(BASE / 'tools' / 'local_pdfs_audit.json').write_text(json.dumps(filas, ensure_ascii=False, indent=1), encoding='utf-8')
print('\narchivos:', len(filas), '-> tools/local_pdfs_audit.json')
por = {}
for f in filas:
    por[f.get('tipo')] = por.get(f.get('tipo'), 0) + 1
print('por tipo:', json.dumps(por, ensure_ascii=False))