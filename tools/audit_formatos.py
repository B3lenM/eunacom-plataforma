#!/usr/bin/env python3
"""
Paso 1 · Auditoría de formatos reales de los aportes del canal @Eunacom2026
y enriquecimiento del JSON para el Visor Universal de Aportes.

Añade a cada recurso:
  formato : 'video' | 'pdf'
  subtipo : 'video' | 'quiz' | 'slides' | 'apuntes' | 'libro' | 'checklist'
            | 'esquema' | 'examen' | 'otro'
  icono   : nombre de icono Lucide sugerido para la UI
Salida: data/telegram_eunacom2026.json (enriquecido) + copia en eunacom_web/assets/data
        + informe por consola
"""
import json, re, collections
from pathlib import Path

BASE = Path(__file__).resolve().parent.parent
ORIGEN = BASE / 'data' / 'telegram_eunacom2026.json'
COPIA = BASE / 'eunacom_web' / 'assets' / 'data' / 'telegram_eunacom2026.json'

REGLAS = [
    ('video',     ['video', '.mp4', '.mov', '.mkv'],                              'play-circle'),
    ('quiz',      ['quiz', '-respuestas', 'respuestas'],                          'clipboard-list'),
    ('checklist', ['checklist', 'check list'],                                    'list-checks'),
    ('slides',    ['slide', 'lecture', 'deck', 'presentacion'],                   'presentation'),
    ('apuntes',   ['notes', 'note ', 'apunte'],                                   'notebook-pen'),
    ('libro',     ['book', 'companion', 'first aid', 'atlas', 'textbook', 'capitulo'], 'book-open'),
    ('esquema',   ['algorithm', 'algoritmo', 'resumen', 'summary', 'tabla', 'esquema', 'infografia'], 'git-branch'),
    ('examen',    ['eunacom', 'exam', 'ensayo', 'reconstruccion', 'prueba'],      'file-badge'),
]


def clasificar(x):
    txt = ((x.get('nombreArchivo') or '') + ' ' + (x.get('titulo') or '')).lower()
    if x.get('tipo') == 'video' or re.search(r'\.(mp4|mov|mkv)$', txt.strip()):
        return 'video', 'video', 'play-circle'
    for nombre, claves, icono in REGLAS:
        for k in claves:
            if k in txt:
                return 'pdf', nombre, icono
    return 'pdf', 'otro', 'file-text'


def main():
    d = json.loads(ORIGEN.read_text(encoding='utf-8'))
    rec = d['recursos']
    for x in rec:
        formato, subtipo, icono = clasificar(x)
        x['formato'] = formato
        x['subtipo'] = subtipo
        x['icono'] = icono
        x['enlaceTg'] = x.get('url') or ('https://t.me/' + str(x.get('postId', '')))
    subt = collections.Counter(x['subtipo'] for x in rec)
    fmt = collections.Counter(x['formato'] for x in rec)
    d['resumen']['porFormato'] = dict(fmt)
    d['resumen']['porSubtipo'] = dict(subt)
    d['resumen']['conTexto'] = sum(1 for x in rec if (x.get('texto') or '').strip())
    d['resumen']['enlacesYoutube'] = sum(1 for x in rec if 'youtu' in json.dumps(x).lower())
    d['resumen']['enlacesDrive'] = sum(1 for x in rec if 'drive.google' in json.dumps(x).lower())
    ORIGEN.write_text(json.dumps(d, ensure_ascii=False), encoding='utf-8')
    COPIA.write_text(json.dumps(d, ensure_ascii=False), encoding='utf-8')

    print('PASO 1 · FORMATOS REALES DE LOS APORTES  (canal @%s)' % d.get('canal'))
    print('  total: %d' % len(rec))
    print('  por formato:', json.dumps(dict(fmt), ensure_ascii=False))
    print('  por subtipo (según el nombre real del archivo):')
    for k, v in subt.most_common():
        icono = next((r[2] for r in REGLAS if r[0] == k), 'file-text')
        print('     %-10s %4d   icono: %s' % (k, v, icono))
    print('  con texto/caption:', d['resumen']['conTexto'],
          '· enlaces YouTube:', d['resumen']['enlacesYoutube'],
          '· enlaces Drive:', d['resumen']['enlacesDrive'])
    print('  destino: tema %d · complementario %d' % (
        sum(1 for x in rec if x['destino'] == 'tema'),
        sum(1 for x in rec if x['destino'] == 'general')))
    print('   posibles cuestionarios:', sum(1 for x in rec if x.get('posibleCuestionario')))
    print('OK -> %s (+copia en la web)' % ORIGEN)


if __name__ == '__main__':
    main()
