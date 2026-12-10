#!/usr/bin/env python3
"""Test local del flujo de sync_telegram.py (sin credenciales): filtros + construcción + guardado."""
import importlib.util, json, sys
from pathlib import Path
BASE = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location('st', BASE / 'scripts' / 'sync_telegram.py')
st = importlib.util.module_from_spec(spec)
spec.loader.exec_module(st)

posts = [
    {'id': 1, 'nombreArchivo': 'Resumen de neumonía adquirida en la comunidad.pdf', 'extension': '.pdf',
     'titulo': 'Resumen NAC', 'texto': 'Apunte con el manejo de la neumonía en el adulto.', 'remitente': 'María P.',
     'peso': '2.10 MB', 'tipo': 'documento', 'linkDirecto': 'https://t.me/c/1234567890/1', 'fecha': '2026-03-01T10:00:00'},
    {'id': 2, 'nombreArchivo': 'Clase de insuficiencia cardiaca.pdf', 'extension': '.pdf',
     'titulo': 'Clase ICC', 'texto': 'Clase del grupo sobre insuficiencia cardíaca.', 'remitente': 'Famed Test Prep',
     'peso': '3.00 MB', 'tipo': 'documento', 'fecha': '2026-03-02T10:00:00'},
    {'id': 3, 'nombreArchivo': '01. DNA Replication-Quiz.pdf', 'extension': '.pdf',
     'titulo': '', 'texto': '', 'remitente': 'Anon', 'peso': '1.20 MB', 'tipo': 'documento', 'fecha': None},
    {'id': 4, 'nombreArchivo': 'Apunte de anticoagulación oral.docx', 'extension': '.docx',
     'titulo': 'Anticoagulación', 'texto': 'Apunte del grupo con las indicaciones.', 'remitente': 'Pedro S.',
     'peso': '0.40 MB', 'tipo': 'documento', 'linkDirecto': 'https://t.me/c/1234567890/4', 'fecha': '2026-03-03T10:00:00'},
    {'id': 5, 'nombreArchivo': None, 'titulo': 'Hola a todos, bienvenidos', 'texto': 'Hola', 'remitente': 'Admin',
     'tipo': 'texto'},                                       # chat (sin archivo) → fuera
    {'id': 6, 'nombreArchivo': 'Service message.txt', 'extension': '.txt', 'titulo': 'Service message',
     'texto': 'Service message', 'remitente': 'Telegram', 'tipo': 'documento'},   # servicio → fuera
]

limpios, info = st.purgar(posts)
print('══ TEST DE FILTROS ══')
print('  entrada:', len(posts))
print('  ☠ marca bloqueada   :', info['famed'])
print('  ✗ sin archivo real  :', info['sinArchivo'])
print('  ✗ en inglés         :', [e['nombre'] + ' (' + e['motivo'] + ')' for e in info['ingles']])
print('  ✔ conservados       :', [p['nombreArchivo'] for p in limpios])
assert len(info['famed']) == 1, 'debe bloquear el post con la marca'
assert len(info['sinArchivo']) == 2, 'debe descartar el chat y el mensaje de servicio'
assert len(info['ingles']) == 1, 'debe descartar el material en inglés'
assert len(limpios) == 2, 'deben quedar 2 documentos en español'

arbol = st.cargar_arbol()
recursos = st.construir_recursos(limpios, arbol)
print('\n══ RECURSOS CONSTRUIDOS ══')
for r in recursos:
    print('  ·', r['nombreArchivo'], '|', r['seccionNombre'], '>', r['capituloNombre'],
          '| ext:', r['extension'], '| remitente:', r['remitente'], '| link:', r['linkDirecto'])
assert all(r['extension'] for r in recursos), 'la extensión debe conservarse'
assert all(r['linkDirecto'] for r in recursos), 'el link directo debe existir'
print('\n✔ OK: filtros (marca · sin archivo · inglés) y campos nuevos correctos')
