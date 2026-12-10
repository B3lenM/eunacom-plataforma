#!/usr/bin/env python3
"""
Práctica por tema/video: asigna ≥20 preguntas REALES a cada clase (Sección → Capítulo → Tema V3)
usando el pool del proyecto (reconstrucciones, pruebas por especialidad, ensayos, bancos y Forms).

Cero preguntas inventadas · deduplicación >85 % · completado con el mismo capítulo
(badge «Mismo capítulo») · informe de cobertura honesto.

Uso
  python3 scripts/mapear_preguntas_por_clase.py --inventario     # Paso 1: cuántas preguntas únicas hay
  python3 scripts/mapear_preguntas_por_clase.py                  # Paso 2: mapeo + cobertura
"""
import json, re, sys, unicodedata, collections
from pathlib import Path

BASE = Path(__file__).resolve().parent.parent
DATA = BASE / 'data'
OUT_TEMAS = DATA / 'preguntas_por_tema.json'
OUT_JS = DATA / 'preguntas_por_tema.js'
OUT_COB = DATA / 'cobertura_preguntas_tema.json'
MIN_POR_TEMA = 20
MAX_PROPIAS = 60          # tope de preguntas propias por tema (el resto se reparte en el capítulo)
UMBRAL_PROPIA = 0.45      # relevancia mínima pregunta↔título del tema
UMBRAL_DUP = 0.85
# alias de sección → sección del hub (para que «Geriatría» complete con su especialidad madre)
ALIAS_SEC = {
    'geriatria': 'neuro', 'geriatriaygerontologia': 'neuro', 'gerontologia': 'neuro',
    'cirugiageneralyanestesia': 'cxyanestesia', 'cirugia': 'cxyanestesia',
    'neumologia': 'respiratorio', 'oftalmologia': 'oftalmo', 'otorrinolaringologia': 'otorrino',
    'traumatologia': 'trauma', 'urologia': 'uro', 'cardiologia': 'cardio', 'gastroenterologia': 'gastro',
    'hematologia': 'hemato', 'nefrologia': 'nefro', 'reumatologia': 'reuma', 'infectologia': 'infecto',
    'endocrinologia': 'endocrino', 'dermatologia': 'dermato', 'psiquiatriageneral': 'psiquiatria',
    'neurologiaygeriatria': 'neuro', 'cuidadosintensivos': 'respiratorio', 'uci': 'respiratorio',
}


def R(p, d=None):
    try:
        return json.loads((BASE / p).read_text(encoding='utf-8'))
    except Exception:
        return d if d is not None else {}


def norm(s):
    s = unicodedata.normalize('NFD', str(s or ''))
    s = ''.join(c for c in s if unicodedata.category(c) != 'Mn').lower()
    s = re.sub(r'[^a-z0-9 ]+', ' ', s)
    return re.sub(r'\s+', ' ', s).strip()


STOP = set('the and with for from of to in on at by or de del la el los las una para con sin sobre sus su al mas '
           'menos tipo tipos caso casos parte general otras otros cual siguiente paciente anos años presenta consulta'.split())


def tk(s):
    return [w for w in norm(s).split() if len(w) > 3 and w not in STOP]


def jac(a, b):
    A, B = set(a), set(b)
    if not A or not B:
        return 0.0
    i = len(A & B)
    return i / float(len(A) + len(B) - i)



# ─────────────────── PASO 1 · pool maestro de preguntas ───────────────────
def cargar_pool(verbose=True):
    """Lista de preguntas con su origen etiquetado (sin deduplicar)."""
    pool = []

    def add(enun, alts, correcta, expl, origen, tipo_origen, seccion, cid, tiene_img=False):
        enun = re.sub(r'\s+', ' ', str(enun or '')).strip()
        if len(enun) < 25 or not alts or len(alts) < 2:
            return
        pool.append({
            'origen': origen, 'tipoOrigen': tipo_origen, 'seccionOrigen': seccion, 'cuestionario': cid,
            'enunciado': enun, '_k': norm(enun)[:80],
            'alternativas': [{'letra': (a.get('letra') if isinstance(a, dict) else 'abcde'[i]),
                              'texto': str(a.get('texto') if isinstance(a, dict) else a).strip()}
                             for i, a in enumerate(alts)],
            'correcta': (str(correcta).lower() if correcta else None),
            'explicacion': re.sub(r'\s+', ' ', str(expl or '')).strip(),
            'tieneImagen': bool(tiene_img),
        })

    # 1) cuestionarios del proyecto (reconstrucciones, ensayos, pruebas por especialidad, repasos)
    cu = R('eunacom_web/assets/data/cuestionarios.json', {'cuestionarios': []})
    for c in cu.get('cuestionarios', []):
        tipo = {'recon_repasos': 'reconstruccion', 'ensayos': 'ensayo', 'lia': 'prueba_especialidad',
                'repasos': 'repaso', 'pediatria_pruebas': 'prueba_pediatria'}.get(c.get('grupo'), 'prueba_especialidad')
        for q in c.get('preguntas', []):
            add(q.get('enunciado'), q.get('alternativas'), q.get('correcta'), q.get('explicacion'),
                c.get('nombre'), tipo, q.get('especialidad') or c.get('seccion'), c.get('id'), q.get('tieneImagen'))
    # 2) banco interactivo (questionDB)
    for b in ((cu.get('banco') or {}).get('bloques') or []):
        d = R('eunacom_web/' + b['archivo'], {})
        for q in d.get('preguntas', []):
            add(q.get('enunciado'), q.get('alternativas'), q.get('correcta'), q.get('explicacion'),
                'Banco EUNACOM · ' + str(b.get('seccionNombre')), 'banco', q.get('especialidad'), b.get('id'), False)
    # 3) Google Forms extraídos
    gf = R('data/cuestionarios_gforms.json', {'cuestionarios': []})
    for c in gf.get('cuestionarios', []):
        for q in c.get('preguntas', []):
            add(q.get('enunciado'), q.get('alternativas'), q.get('correcta'), q.get('explicacion'),
                c.get('nombre'), 'form', q.get('especialidad') or c.get('seccion'), c.get('id'), q.get('tieneImagen'))
    # 4) PDFs parseados y OCR (respaldo por si el cuestionario no los incluyó)
    for nombre, obj in (R('tools/parsed_pdfs.json', {}) or {}).items():
        for q in ((obj or {}).get('detalle') or []):
            add(q.get('enunciado'), q.get('alternativas'), q.get('correcta'), q.get('explicacion'),
                nombre, 'pdf', None, 'pdf-' + str(nombre)[:26], False)
    for clave, obj in (R('tools/ocr_lia_preguntas.json', {}) or {}).items():
        for q in ((obj or {}).get('preguntas') or []):
            add(q.get('enun') or q.get('enunciado'), q.get('alts') or q.get('alternativas'),
                q.get('correcta'), q.get('explicacion'), clave, 'prueba_especialidad', clave, 'ocr-' + str(clave)[:24], False)
    if verbose:
        print('  pool bruto:', len(pool), 'preguntas con texto suficiente')
    return pool


def dedupe(pool, umbral=UMBRAL_DUP, verbose=True):
    """Elimina casi-duplicados (>umbral) conservando la versión más completa.
    Usa buckets por palabras clave largas para no comparar 10k×10k."""
    def calidad(p):
        return (1 if len(p['explicacion']) > 40 else 0) * 2 + (1 if p['correcta'] else 0) + min(len(p['enunciado']) / 300.0, 1.0)

    def firma(tks):
        ws = sorted(set(tks), key=len, reverse=True)[:2]
        return '|'.join(sorted(ws)) or 'x'

    unicas, buckets = [], collections.defaultdict(list)
    for p in sorted(pool, key=calidad, reverse=True):
        t = set(tk(p['enunciado']))
        f = firma(t)
        if any(jac(t, t2) >= umbral for t2 in buckets.get(f, [])[:500]):
            continue
        unicas.append(p)
        buckets[f].append(t)
    if verbose:
        print('  deduplicadas: %d → %d únicas (umbral %.0f %%)' % (len(pool), len(unicas), umbral * 100))
    return unicas


# ─────────────────── PASO 2 · clases (temas con video) y asignación ───────────────────
def cargar_clases(verbose=True):
    """Unidades de práctica = temas V3 del hub (con sus videos) + videos sueltos del Excel."""
    secs = (R('eunacom_web/assets/data/secciones.json', {'secciones': []}).get('secciones') or [])
    videos = R('eunacom_web/assets/data/videos.json', {})
    vporid = {}
    for s in videos.get('especialidades', []):
        for v in s.get('videos', []):
            vporid[v['id']] = {'id': v['id'], 'titulo': v.get('titulo') or '', 'seccion': s.get('id')}
    unidades = []
    usados = set()
    for s in secs:
        for c in s.get('capitulos', []):
            for t in c.get('temas', []):
                crudos = t.get('videos') or []
                vids, titulos = [], []
                for v in crudos:
                    if isinstance(v, dict):
                        vid = v.get('id')
                        vt = v.get('titulo') or ''
                    else:
                        vid, vt = str(v), ''
                    if vid:
                        vids.append(vid)
                        usados.add(vid)
                        titulos.append(vt or (vporid.get(vid, {}) or {}).get('titulo', ''))
                unidades.append({
                    'id': t['id'], 'seccion': s['id'], 'seccionNombre': s.get('nombre'),
                    'capitulo': c['id'], 'capituloNombre': c.get('nombre'),
                    'titulo': t.get('titulo') or '', 'videos': vids,
                    # CANDADO 2 · la evidencia de tema usa SOLO el título del tema y los títulos de sus
                    # videos: incluir el nombre del capítulo o de la especialidad hacía que una pregunta
                    # de cualquier tema del capítulo «pegara» por una palabra del capítulo (ruido).
                    'texto': ' '.join([t.get('titulo') or ''] + titulos),
                })
    # videos del Excel que no cuelgan de ningún tema del hub (se descartan los que no son clases:
    # títulos de formularios, ensayos, talleres, filas vacías o de 0 caracteres útiles)
    RX_NO_CLASE = re.compile(r'(cuestionario|ensayo|formulario|taller|prueba\b|reconstrucci|autoevaluaci|'
                             r'examen|forma\s|respuestas|google\s*form|link\b|enlace|drive\.google|'
                             r'^\s*0\s*$|^\s*-\s*$|diapositiva)', re.I)
    descartadas = 0
    for vid, v in vporid.items():
        if vid in usados:
            continue
        titulo = (v.get('titulo') or '').strip()
        if len(titulo) < 4 or RX_NO_CLASE.search(titulo):
            descartadas += 1
            continue
        unidades.append({
            'id': 'v-' + vid, 'seccion': v['seccion'], 'seccionNombre': v['seccion'],
            'capitulo': None, 'capituloNombre': 'Material del canal',
            'titulo': titulo, 'videos': [vid], 'texto': titulo,
        })
    if verbose:
        con_video = sum(1 for u in unidades if u['videos'])
        print('  unidades de práctica:', len(unidades), '· con video asociado:', con_video,
              '· filas no-clase descartadas:', descartadas)
    return unidades


def cargar_clasificador():
    """Reutiliza el clasificador V3 (diccionario médico ES/EN + siglas)."""
    try:
        sys.path.insert(0, str(BASE / 'scripts'))
        import reclasificar_v3 as RV3
        return RV3
    except Exception as e:
        print('  (aviso: sin diccionario V3 —', type(e).__name__, ')')
        return None


def seccion_de_pregunta(p, RV3):
    """Sección REAL de una pregunta.

    La sección declarada por el origen (el bloque del banco, el PDF, el formulario…) se acepta solo
    si el diccionario médico la respalda al mirar **solo el enunciado**; si no, manda el diccionario.
    Así se evita que una pregunta de obstetricia o ginecología que venía en un bloque etiquetado
    «Diabetes» contamine el tema (era el caso de «causas de polihidroamnios» y «alfafetoproteína»)."""
    declarada = p.get('seccionOrigen')
    top = []
    if RV3 is not None:
        try:
            punt = RV3.score_secciones(p['enunciado'])          # solo el enunciado: sin alternativas
            if punt:
                top = [s for s, _ in punt.most_common(3)]
        except Exception:
            top = []
    if top:
        if declarada and sec_key(declarada) in [sec_key(x) for x in top]:
            return declarada                                     # la declarada tiene respaldo → se respeta
        if not declarada or declarada in (None, 'general', 'fundamentos'):
            return top[0]
        return top[0]                                            # la declarada NO tiene respaldo → manda el diccionario
    if declarada and declarada not in ('general', None, 'fundamentos'):
        return declarada
    return declarada or 'general'


def sec_key(s):
    """Clave de sección normalizada (sin tildes/espacios) y con alias a la sección del hub."""
    k = norm(str(s or '')).replace(' ', '')
    return ALIAS_SEC.get(k, k)


def score_unidad(u_titulo_tk, tkq, sec_tk=frozenset()):
    """Relevancia pregunta↔tema con tokens ESPECÍFICOS del tema.

    Se descartan los tokens que solo nombran la especialidad (p. ej. «diabetes» dentro de la sección
    Diabetes): mencionar la especialidad no es prueba de pertenecer al TEMA, y era lo que metía
    preguntas de obstetricia o ginecología en «Tipos de Diabetes».
    Devuelve (puntuación, nº de tokens específicos coincidentes)."""
    espec = set(u_titulo_tk) - set(sec_tk)
    if not espec:
        return 0.0, 0
    inter = len(espec & tkq)
    cobertura = inter / float(len(espec))
    return 0.78 * cobertura + 0.22 * jac(tkq, espec), inter


def asignar(pool, unidades, RV3, verbose=True):
    """Asigna cada pregunta SOLO al tema/video exacto que le corresponde.

    CANDADO 1 · especialidad: la sección de la pregunta la fija el diccionario médico (enunciado)
        y la pregunta solo compite entre los temas de ESA especialidad.
    CANDADO 2 · tema clínico: además de superar el umbral de relevancia, la pregunta debe coincidir
        con algún token DISCRIMINATIVO del tema (el que lo distingue de sus temas hermanos).
        Si es ambigua o no pertenece claramente al tema, se descarta (no se rellena con ella)."""
    por_sec = collections.defaultdict(list)
    for i, u in enumerate(unidades):
        u['_sec_tk'] = set(tk(u.get('seccionNombre') or '')) | set(tk(u.get('seccion') or ''))
        u['_toks'] = set(tk(u['texto']))
        u['_tit'] = u['_toks'] or u['_sec_tk']
        por_sec[sec_key(u['seccion'])].append(i)
    asignadas = collections.defaultdict(list)
    por_capitulo = collections.defaultdict(list)
    por_seccion = collections.defaultdict(list)
    propias_usadas = set()
    sin_tema = []
    # tokens DISCRIMINATIVOS por especialidad: «diabetes» en la sección Diabetes o «cardio» en
    # Cardiología aparecen en (casi) todos los temas y no distinguen ninguno; solo cuentan las
    # palabras que identifican el tema frente a sus hermanos (p. ej. «fibrilacion», «tamizaje»).
    df = collections.defaultdict(int)
    n_sec = collections.Counter()
    for u in unidades:
        n_sec[sec_key(u['seccion'])] += 1
        for t in (u['_tit'] - u['_sec_tk']):
            df[t] += 1
    for u in unidades:
        limite = max(2, int(0.25 * n_sec[sec_key(u['seccion'])]))
        propios = u['_tit'] - u['_sec_tk']
        u['_disc'] = set(t for t in propios if df[t] <= limite)
    for p in pool:
        # ── CANDADO 1 · especialidad: se oferta SOLO a temas de la especialidad real de la pregunta
        #    (la sección la valida el diccionario médico mirando únicamente el enunciado)
        sec = sec_key(seccion_de_pregunta(p, RV3))
        tkq = set(tk(p['enunciado'] + ' ' + ' '.join(a['texto'] for a in p['alternativas'])))
        mejor, mejor_s, mejor_disc = None, 0.0, 0
        for i in por_sec.get(sec, []):
            s, _inter = score_unidad(unidades[i]['_tit'], tkq, unidades[i]['_sec_tk'])
            disc = len(unidades[i]['_disc'] & tkq)
            # prioriza puntuación; a igualdad, el tema con más tokens discriminativos coincidentes
            if s > mejor_s or (s == mejor_s and disc > mejor_disc):
                mejor, mejor_s, mejor_disc = i, s, disc
        if mejor is not None and mejor_s >= UMBRAL_PROPIA and mejor_disc >= 1:
            # candado fuerte: coincide con un token que solo este tema tiene
            asignadas[mejor].append((p, mejor_s))
            propias_usadas.add(p['_k'])
        elif mejor is not None and mejor_s >= 0.60 and len((unidades[mejor]['_tit'] - unidades[mejor]['_sec_tk']) & tkq) >= 2:
            # respaldo: coinciden ≥2 palabras propias del título del tema (evidencia clara de pertenencia)
            asignadas[mejor].append((p, mejor_s))
            propias_usadas.add(p['_k'])
        else:
            sin_tema.append((p, sec))                  # ambiguo o de otro tema → NO se rellena con ella
    # tope de seguridad por tema (evita que un tema monopolice el pool). El excedente NO se
    # recoloca en otros temas: se descarta junto con las preguntas no atingentes.
    for i, lista in list(asignadas.items()):
        if len(lista) <= MAX_PROPIAS:
            continue
        lista.sort(key=lambda x: -x[1])
        for p, s in lista[MAX_PROPIAS:]:
            sin_tema.append((p, sec_key(unidades[i]['seccion'])))
        asignadas[i] = lista[:MAX_PROPIAS]
    if verbose:
        print('  preguntas atingentes a un tema:', sum(len(v) for v in asignadas.values()),
              '· descartadas (no atingentes a ningún tema):', len(sin_tema))
    return asignadas, por_capitulo, por_seccion, sin_tema, propias_usadas



# ─────────────────── armado por tema + informe de cobertura ───────────────────
def limpiar_alternativas(alts):
    """Normaliza las alternativas: letras únicas y en orden (algunas fuentes repiten las
    opciones y el corrector marcaba dos alternativas «correctas» a la vez)."""
    vistas, out = set(), []
    for a in (alts or []):
        letra = str(a.get('letra') or '').strip().lower()[:1]
        texto = a.get('texto') or ''
        if not letra or letra in vistas:
            continue
        vistas.add(letra)
        out.append({'letra': letra, 'texto': texto})
    return out


def entrada(p, sim, mismo_cap, misma_esp=False):
    alts = limpiar_alternativas(p['alternativas'])
    correcta = p['correcta'] if any(a['letra'] == p['correcta'] for a in alts) else None
    return {
        'origen': p['origen'], 'tipoOrigen': p['tipoOrigen'], 'seccionOrigen': p.get('seccionOrigen'),
        'enunciado': p['enunciado'], 'alternativas': alts, 'correcta': correcta,
        'explicacion': p['explicacion'], 'tieneImagen': p['tieneImagen'],
        'mismoCapitulo': bool(mismo_cap), 'mismaEspecialidad': bool(misma_esp), 'similitud': round(float(sim), 3),
    }


def armar(unidades, asignadas, por_capitulo, por_seccion, propias_usadas=None, verbose=True):
    """Cada tema recibe SOLO sus preguntas realmente atingentes.

    SIN RELLENO (regla de curaduría): se eliminó la cascada que completaba con preguntas
    del mismo capítulo o de la misma especialidad. Si un tema tiene 3, 8 o 15 preguntas
    propias se queda con esas; si tiene 0, queda en 0 (la web muestra un estado vacío limpio)
    en lugar de mostrar preguntas de otro tema."""
    temas = {}
    for i, u in enumerate(unidades):
        lista, vistos = [], set()

        def agregar(p, s, cap, esp):
            k = p['_k']
            if k in vistos:
                return False
            lista.append(entrada(p, s, cap, esp))
            vistos.add(k)
            return True

        for p, s in sorted(asignadas.get(i, []), key=lambda x: -x[1]):
            agregar(p, s, False, False)
        propias = len(lista)
        for n, e in enumerate(lista, 1):
            e['id'] = u['id'] + '-' + str(n)
        temas[u['id']] = {
            'id': u['id'], 'titulo': u['titulo'], 'seccion': u['seccion'], 'seccionNombre': u.get('seccionNombre'),
            'capitulo': u.get('capitulo'), 'capituloNombre': u.get('capituloNombre'), 'videos': u.get('videos') or [],
            'nPreguntas': len(lista), 'nPropias': propias,
            'nMismoCapitulo': 0, 'nMismaEspecialidad': 0,
            'preguntas': lista,
        }
    if verbose:
        con = sum(1 for t in temas.values() if t['nPreguntas'] > 0)
        print('  temas armados:', len(temas), '· con preguntas atingentes:', con,
              '· vacíos:', len(temas) - con, '· total de preguntas:', sum(t['nPreguntas'] for t in temas.values()))
    return temas


def informe_purga(unidades, pool, asignadas, sin_tema, RV3, verbose=True):
    """Reporte de la depuración: por especialidad, cuántas preguntas quedaron atingentes
    (asignadas a un tema) y cuántas se eliminaron por no corresponder a ningún tema."""
    sec_de = {}
    for i, u in enumerate(unidades):
        sec_de[i] = sec_key(u['seccion'])
    quedan = collections.Counter()
    for i, lista in asignadas.items():
        quedan[sec_de[i]] += len(lista)
    elim = collections.Counter()
    for _p, sec in sin_tema:
        elim[sec] += 1
    total = collections.Counter()
    for p in pool:
        total[sec_key(seccion_de_pregunta(p, RV3))] += 1
    filas = []
    for sec in sorted(set(list(total) + list(quedan) + list(elim))):
        filas.append({'seccion': sec, 'pool': total.get(sec, 0),
                      'atingentes': quedan.get(sec, 0), 'eliminadas': elim.get(sec, 0)})
    tot_q = sum(f['atingentes'] for f in filas)
    tot_e = sum(f['eliminadas'] for f in filas)
    if verbose:
        print('\n══ PASO 3 · PURGA GLOBAL POR ESPECIALIDAD (sin relleno) ══')
        print('   %-26s %7s %11s %11s %7s' % ('especialidad', 'pool', 'atingentes', 'eliminadas', 'tasa'))
        for f in sorted(filas, key=lambda x: -x['eliminadas']):
            pct = (100.0 * f['eliminadas'] / f['pool']) if f['pool'] else 0
            print('   %-26s %7d %11d %11d %6.1f%%' % (f['seccion'], f['pool'], f['atingentes'], f['eliminadas'], pct))
        pct = (100.0 * tot_e / (tot_q + tot_e)) if (tot_q + tot_e) else 0
        print('   %-26s %7d %11d %11d %6.1f%%' % ('TOTAL', tot_q + tot_e, tot_q, tot_e, pct))
    return {'porEspecialidad': filas, 'totalAtingentes': tot_q, 'totalEliminadas': tot_e}


def informe_cobertura(temas):
    res = {'completo': 0, 'parcial': 0, 'bajo': 0}
    detalle = []
    for t in temas.values():
        n = t['nPreguntas']
        nivel = 'completo' if n >= MIN_POR_TEMA else ('parcial' if n >= 10 else 'bajo')
        res[nivel] += 1
        detalle.append({
            'id': t['id'], 'seccion': t['seccion'], 'capitulo': t['capitulo'], 'titulo': t['titulo'],
            'n': n, 'propias': t['nPropias'], 'mismoCapitulo': t['nMismoCapitulo'],
            'mismaEspecialidad': t['nMismaEspecialidad'], 'faltan': max(0, MIN_POR_TEMA - n), 'nivel': nivel,
        })
    detalle.sort(key=lambda x: (x['n'], x['seccion']))
    return res, detalle


def main():
    verbose = '--verbose' in sys.argv
    solo_inv = '--inventario' in sys.argv

    print('══ PASO 1 · INVENTARIO DEL POOL DE PREGUNTAS ══')
    pool = cargar_pool(verbose)
    por_tipo = collections.Counter(p['tipoOrigen'] for p in pool)
    print('  por origen:')
    for k, v in por_tipo.most_common():
        print('     %-22s %5d' % (k, v))
    unicas = dedupe(pool, verbose=True)
    por_tipo_u = collections.Counter(p['tipoOrigen'] for p in unicas)
    con_clave = sum(1 for p in unicas if p['correcta'])
    con_expl = sum(1 for p in unicas if len(p['explicacion']) > 40)
    print('  únicas por origen:', json.dumps(dict(por_tipo_u.most_common()), ensure_ascii=False))
    print('  con clave:', con_clave, '(%.0f%%)' % (con_clave / max(len(unicas), 1) * 100),
          '· con explicación:', con_expl, '(%.0f%%)' % (con_expl / max(len(unicas), 1) * 100))
    (DATA / 'inventario_pool.json').write_text(json.dumps({
        'totalBruto': len(pool), 'totalUnicas': len(unicas),
        'porTipoBruto': dict(por_tipo), 'porTipoUnicas': dict(por_tipo_u),
        'conClave': con_clave, 'conExplicacion': con_expl,
    }, ensure_ascii=False, indent=1), encoding='utf-8')
    if solo_inv:
        print('OK -> data/inventario_pool.json')
        return

    print('\n══ PASO 2 · MAPEO DE PREGUNTAS POR CLASE/VIDEO ══')
    unidades = cargar_clases(verbose)
    RV3 = cargar_clasificador()
    asignadas, por_capitulo, por_seccion, sin_tema, propias_usadas = asignar(unicas, unidades, RV3, verbose)
    temas = armar(unidades, asignadas, por_capitulo, por_seccion, propias_usadas, verbose)
    purga = informe_purga(unidades, unicas, asignadas, sin_tema, RV3, verbose)
    res, detalle = informe_cobertura(temas)

    out = {
        'generado': __import__('time').strftime('%Y-%m-%dT%H:%M:%S'),
        'minPorTema': MIN_POR_TEMA, 'umbralDuplicado': UMBRAL_DUP,
        'sinRelleno': True, 'purga': purga,
        'totalTemas': len(temas), 'totalPreguntasAsignadas': sum(t['nPreguntas'] for t in temas.values()),
        'cobertura': res, 'temas': temas,
    }
    OUT_TEMAS.write_text(json.dumps(out, ensure_ascii=False), encoding='utf-8')
    OUT_JS.write_text('window.PREGUNTAS_POR_TEMA = ' + json.dumps(out, ensure_ascii=False) + ';', encoding='utf-8')
    OUT_COB.write_text(json.dumps({
        'generado': out['generado'], 'minPorTema': MIN_POR_TEMA, 'resumen': res,
        'totalTemas': len(temas), 'temas': detalle,
    }, ensure_ascii=False, indent=1), encoding='utf-8')

    print('\n── COBERTURA ──')
    print('  ≥ %d preguntas (completos): %d' % (MIN_POR_TEMA, res['completo']))
    print('  10–19 (parciales):         %d' % res['parcial'])
    print('  < 10 (bajos):              %d' % res['bajo'])
    print('\n  temas con menos preguntas (top 20):')
    for d in detalle[:20]:
        print('     %-30s %-28s %3d preg (propias %d) faltan %d' %
              (str(d['titulo'])[:29], str(d['capitulo'])[:27], d['n'], d['propias'], d['faltan']))
    print('\nOK -> data/preguntas_por_tema.json (+ .js) y data/cobertura_preguntas_tema.json')


if __name__ == '__main__':
    main()


