#!/usr/bin/env python3
"""Inspección de bytes de practica_inline.js: busca caracteres raros que expliquen por qué
el navegador sólo define las primeras funciones."""
import sys, hashlib
from pathlib import Path

p = Path(__file__).resolve().parent.parent / 'eunacom_web' / 'assets' / 'js' / 'practica_inline.js'
b = p.read_bytes()
print('bytes:', len(b), '· md5:', hashlib.md5(b).hexdigest())
try:
    t = b.decode('utf-8')
    print('utf-8: OK')
except UnicodeDecodeError as e:
    print('utf-8: FALLA ->', e)
    t = b.decode('utf-8', 'replace')

malos = [(i, repr(c)) for i, c in enumerate(t) if ord(c) < 9 or (13 < ord(c) < 32) or ord(c) == 127]
print('control chars:', malos[:10], '· total', len(malos))
raros = sorted(set(c for c in t if ord(c) > 126))
print('no ASCII:', [c for c in raros][:40])
# cuenta globales declarados
import re
print('declaraciones function:', len(re.findall(r'^function ', t, re.M)))
# ¿algún `</script>` o secuencia problemática?
for pat in ['</script', '<!--', '-->', '\u2028', '\u2029', '\\u']:
    n = t.count(pat)
    if n:
        print('aparece %r: %d veces' % (pat, n))
lineas = t.split('\n')
print('lineas:', len(lineas))
for i in (37, 38, 39, 40):
    if i < len(lineas):
        print('%3d| %s' % (i + 1, lineas[i][:120]))
