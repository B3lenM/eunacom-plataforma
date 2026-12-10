#!/usr/bin/env python3
"""Clasifica cada PDF: con capa de texto (preguntas extraídas) o escaneado (requiere OCR)."""
import json, subprocess, shutil
from pathlib import Path

BASE = Path(__file__).resolve().parent.parent
T = BASE / 'tools'
parsed = json.loads((T / 'parsed_pdfs.json').read_text(encoding='utf-8'))
filas = []
for raiz in [BASE / 'pruebas_pdf_drive', BASE / 'eunacom-app-v2' / 'testmodule one']:
    for pdf in sorted(raiz.glob('*.pdf')):
        if shutil.which('pdftotext'):
            r = subprocess.run(['pdftotext', '-layout', str(pdf), '-'], capture_output=True, timeout=120)
            txt = r.stdout.decode('utf-8', 'ignore')
        else:
            txt = ''
        p = parsed.get(pdf.name, {})
        q = p.get('preguntas', 0)
        filas.append({
            'archivo': str(pdf.relative_to(BASE)), 'nombre': pdf.name,
            'bytes': pdf.stat().st_size, 'caracteresTexto': len(txt),
            'preguntas': q, 'conCorrecta': p.get('conCorrecta', 0), 'conExplicacion': p.get('conExplicacion', 0),
            'conImagen': p.get('conImagen', 0),
            'categoria': ('cuestionario' if q >= 5 else 'material_o_escaneado' if len(txt) < 3000 else 'material_lectura'),
            'requiereOCR': q < 5 and len(txt) < 3000,
        })
(T / 'clasificacion_pdfs.json').write_text(json.dumps(filas, ensure_ascii=False, indent=1), encoding='utf-8')
ocr = [f for f in filas if f['requiereOCR']]
print('PDFs analizados:', len(filas))
print('  · cuestionarios con preguntas:', sum(1 for f in filas if f['categoria'] == 'cuestionario'), '| preguntas:', sum(f['preguntas'] for f in filas))
print('  · material de lectura:', sum(1 for f in filas if f['categoria'] == 'material_lectura'))
print('  · requieren OCR (escaneados):', len(ocr))
for f in ocr:
    print('     -', f['nombre'][:70], '·', f['bytes'] // 1024, 'KB · texto:', f['caracteresTexto'])