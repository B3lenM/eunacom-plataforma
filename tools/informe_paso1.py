#!/usr/bin/env python3
"""Genera tools/INFORME_PASO1.md con la tabla de auditoría de los cuestionarios."""
import json
from pathlib import Path

BASE = Path(__file__).resolve().parent.parent
T = BASE / 'tools'
links = json.loads((T / 'drive_links.json').read_text(encoding='utf-8'))
audit = json.loads((T / 'drive_audit.json').read_text(encoding='utf-8')) if (T / 'drive_audit.json').exists() else []
parsed = json.loads((T / 'parsed_pdfs.json').read_text(encoding='utf-8')) if (T / 'parsed_pdfs.json').exists() else {}
locales = json.loads((T / 'local_pdfs_audit.json').read_text(encoding='utf-8')) if (T / 'local_pdfs_audit.json').exists() else []

porNombre = {a.get('nombreLocal'): a for a in audit}
filas, tot_q, tot_c, tot_e, tot_i = [], 0, 0, 0, 0
for lk in links:
    a = next((x for x in audit if x.get('fileId') == lk.get('fileId') and x.get('titulo') == lk.get('titulo')), None)
    nombre = (a or {}).get('nombreLocal') or lk.get('nombreDrive') or '—'
    p = parsed.get(nombre) or {}
    q, c, e, i = p.get('preguntas', 0), p.get('conCorrecta', 0), p.get('conExplicacion', 0), p.get('conImagen', 0)
    if q:
        tot_q += q; tot_c += c; tot_e += e; tot_i += i
    tipo = 'cuestionario' if q else ('material/lectura' if (a or {}).get('estadoArchivo') == 'descargado' else '—')
    filas.append({
        'grupo': lk['grupoNombre'], 'titulo': lk['titulo'], 'clase': lk['kind'],
        'estado': (a or {}).get('estado', 'no analizado'),
        'archivo': nombre, 'tipo': tipo, 'q': q, 'c': c, 'e': e, 'i': i,
        'sol': 'sí' if lk.get('solucionario') else ('incluida' if lk.get('solIncluye') else '—'),
        'link': lk['url'],
    })

L = []
L.append('# Paso 1 · Auditoría de cuestionarios (Google Drive + PDFs locales)')
L.append('')
L.append('Fecha de inspección: automática (tools/audit_drive.py + tools/parse_lms.py)')
L.append('')
L.append('## 1. Inventario de links')
L.append('')
L.append('| Grupo | Título | Tipo de link | Acceso | Archivo | Tipo de contenido | Preguntas | Con respuesta | Con explicación | Con imagen | Solucionario |')
L.append('|---|---|---|---|---|---|---|---|---|---|---|')
for f in filas:
    L.append('| %s | %s | %s | %s | %s | %s | %s | %s | %s | %s | %s |' % (
        f['grupo'], f['titulo'][:60].replace('|', '·'), f['clase'], f['estado'], f['archivo'][:48].replace('|', '·'),
        f['tipo'], f['q'] or '', f['c'] or '', f['e'] or '', f['i'] or '', f['sol']))
L.append('')
L.append('**Totales de preguntas extraídas de los links del Drive:** %d (con respuesta correcta: %d · con explicación: %d · con imagen: %d)' % (tot_q, tot_c, tot_e, tot_i))
L.append('')
L.append('## 2. Cuestionarios locales escaneados (testmodule one · formato “Lia”)')
L.append('')
L.append('| Archivo | Páginas | Tipo (sin OCR) | Estado |')
L.append('|---|---|---|---|')
for f in locales:
    if 'Lia' in f.get('archivo', '') or 'HOJA' in f.get('archivo', ''):
        L.append('| %s | %s | %s | requiere OCR (imagen, sin capa de texto) |' % (f['archivo'], f.get('paginas'), f.get('tipo')))
L.append('')
rest = [f for f in filas if f['estado'] in ('restringido', 'error')]
L.append('## 3. Links restringidos o con error')
L.append('')
if rest:
    for f in rest:
        L.append('- **%s** · %s · `%s`' % (f['grupo'], f['titulo'], f['link']))
else:
    L.append('Ninguno: todos los links respondieron como públicos.')
L.append('')
(T / 'INFORME_PASO1.md').write_text('\n'.join(L), encoding='utf-8')
print('\n'.join(L[:20]))
print('…')
print('-> tools/INFORME_PASO1.md  (%d filas, %d preguntas)' % (len(filas), tot_q))