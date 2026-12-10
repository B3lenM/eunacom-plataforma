#!/usr/bin/env python3
"""Diagnóstico de la purga: cuántas preguntas hay por especialidad en el pool y cuántas
llegan a los temas, con detalle de la puntuación para un tema concreto."""
import importlib.util, collections, sys, json
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location('m', RAIZ / 'scripts' / 'mapear_preguntas_por_clase.py')
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)

pool = m.cargar_pool(False)
unicas = m.dedupe(pool, verbose=False)
RV3 = m.cargar_clasificador()

# unidades (mismo camino que main)
unidades = None
for nombre in ('cargar_unidades', 'construir_unidades', 'unidades_del_temario', 'cargar_clases'):
    if hasattr(m, nombre):
        unidades = getattr(m, nombre)()
        print('unidades vía', nombre)
        break
if unidades is None:
    print('funciones disponibles:', [n for n in dir(m) if 'unid' in n.lower() or 'carg' in n.lower()])
    sys.exit(1)

sec_pool = collections.Counter()
for p in unicas:
    sec_pool[m.sec_key(m.seccion_de_pregunta(p, RV3))] += 1
sec_temas = collections.Counter(m.sec_key(u['seccion']) for u in unidades)

salida = json.loads((RAIZ / 'data' / 'preguntas_por_tema.json').read_text(encoding='utf-8'))
temas = salida['temas']
sec_asig = collections.Counter()
sec_temas_con = collections.Counter()
for t in temas.values():
    sec_asig[t['seccion']] += t['nPreguntas']
    if t['nPreguntas'] > 0:
        sec_temas_con[t['seccion']] += 1

print('\n%-26s %6s %6s %9s %9s' % ('especialidad', 'pool', 'temas', 'asignadas', 'temas>0'))
for s in sorted(set(list(sec_pool) + list(sec_temas)), key=lambda x: -sec_pool.get(x, 0)):
    print('%-26s %6d %6d %9d %9d' % (s, sec_pool.get(s, 0), sec_temas.get(s, 0), sec_asig.get(s, 0), sec_temas_con.get(s, 0)))

# detalle de la puntuación para un tema de cardiología y de diabetes
pedido = sys.argv[1] if len(sys.argv) > 1 else None
for u in unidades:
    if not pedido:
        if 'Fibrilación Auricular Crónica' in u['titulo'] or u['titulo'].startswith('Tipos de Diabetes'):
            pedido = u['titulo']
    if pedido and pedido in u['titulo']:
        sec = m.sec_key(u['seccion'])
        disc = sorted(u.get('_disc') or [])
        print('\n── tema:', u['titulo'], '· sección:', sec, '· tokens:', sorted(u['_tit'] - u['_sec_tk']), '· discriminativos:', disc)
        mx = []
        for p in unicas:
            if m.sec_key(m.seccion_de_pregunta(p, RV3)) != sec:
                continue
            s, inter = m.score_unidad(u['_tit'], set(m.tk(p['enunciado'])), u['_sec_tk'])
            d = len((u.get('_disc') or set()) & set(m.tk(p['enunciado'])))
            mx.append((s, d, inter, p['enunciado'][:60]))
        mx.sort(key=lambda x: -x[0])
        print('   preguntas de la sección:', len(mx), '· con s>=0.45:', sum(1 for x in mx if x[0] >= 0.45),
              '· con s>=0.45 y 1 disc:', sum(1 for x in mx if x[0] >= 0.45 and x[1] >= 1))
        for s, d, inter, e in mx[:5]:
            print('   %.3f disc=%d inter=%d · %s' % (s, d, inter, e))
        pedido = None
