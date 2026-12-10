#!/usr/bin/env python3
"""Diagnóstico de la estructura FB_PUBLIC_LOAD_DATA_ de un Google Form concreto."""
import json, re, sys, requests

UA = ('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 '
      '(KHTML, like Gecko) Chrome/124.0 Safari/537.36')
URL = sys.argv[1] if len(sys.argv) > 1 else 'https://docs.google.com/forms/d/e/1FAIpQLSfsOvl5KrgFOiwNbz6Viq6Jl0qsblW7eBzDnx2ZHMQBYcyOiQ/viewform?usp=sf_link'


def extraer(html):
    i = html.find('FB_PUBLIC_LOAD_DATA_')
    if i < 0:
        return None
    j = html.find('[', i)
    depth, k, instr, esc = 0, j, False, False
    while k < len(html):
        c = html[k]
        if instr:
            if esc:
                esc = False
            elif c == '\\':
                esc = True
            elif c == '"':
                instr = False
        else:
            if c == '"':
                instr = True
            elif c == '[':
                depth += 1
            elif c == ']':
                depth -= 1
                if depth == 0:
                    return json.loads(html[j:k + 1])
        k += 1
    return None


def buscar_items(nodo, prof=0):
    """Devuelve la lista de ítems (listas con [id, texto, ..., tipo:int]) más profunda encontrada."""
    if not isinstance(nodo, list) or prof > 4:
        return None
    if nodo and all(isinstance(x, list) and len(x) >= 4 and isinstance(x[1], str) for x in nodo[:3]):
        if any(isinstance(x[3], int) for x in nodo[:5] if len(x) > 3):
            return (nodo, prof)
    mejor = None
    for x in nodo:
        r = buscar_items(x, prof + 1)
        if r:
            mejor = r
    return mejor


html = requests.get(URL, headers={'User-Agent': UA}, timeout=30).text
print('HTTP len:', len(html))
m = re.search(r'<title>(.*?)</title>', html, re.S)
print('TITLE:', (m.group(1)[:110] if m else '-'))
m2 = re.search(r'<meta property="og:title" content="([^"]*)"', html)
print('OG:TITLE:', (m2.group(1)[:110] if m2 else '-'))
fbld = extraer(html)
print('fbld raiz:', type(fbld).__name__, 'len', len(fbld) if isinstance(fbld, list) else '-')
print('fbld[0]:', str(fbld[0])[:90])
print('fbld[1][0]:', str(fbld[1][0])[:70] if isinstance(fbld[1], list) else '-')
r = buscar_items(fbld)
if not r:
    print('NO se encontraron ítems'); sys.exit(0)
items, prof = r
print('ítems encontrados:', len(items), '(profundidad', prof, ')')
it = items[0]
print('item campos:', len(it), [type(x).__name__ for x in it])
print('  [1] enunciado:', str(it[1])[:100])
print('  [3] tipo:', it[3])
print('  [4]:', json.dumps(it[4], ensure_ascii=False)[:400])
if len(it) > 6:
    print('  [6]:', str(it[6])[:200])
tipos = {}
for x in items:
    if isinstance(x, list) and len(x) > 3:
        tipos[x[3]] = tipos.get(x[3], 0) + 1
print('tipos de ítem:', tipos)
con_op = sum(1 for x in items if isinstance(x, list) and len(x) > 4 and isinstance(x[4], list)
             and x[4] and isinstance(x[4][0], list) and len(x[4][0]) > 1 and isinstance(x[4][0][1], list))
print('ítems con bloque de opciones [4][0][1]:', con_op)
img = [x for x in items if isinstance(x, list) and len(x) > 6 and x[6]]
print('ítems con [6] no vacío:', len(img), ('· ej: ' + str(img[0][6])[:160]) if img else '')
