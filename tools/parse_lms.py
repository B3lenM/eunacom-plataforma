#!/usr/bin/env python3
"""
Extrae preguntas desde PDFs con capa de texto (exports de cuestionario digital:
"Pregunta N … a-e … La respuesta correcta es: …").
Cubre: correcta en la misma línea o en la siguiente; explicación antes/después.
Salida: tools/parsed_pdfs.json
"""
import json, re, sys, unicodedata
from pathlib import Path
from pypdf import PdfReader

BASE = Path(__file__).resolve().parent.parent
OUT = BASE / 'tools' / 'parsed_pdfs.json'

RX_SPLIT = re.compile(r'(?im)^[ \t]*pregunta[ \t]+(\d{1,3})[ \t]*(.*)$')
RX_META = re.compile(r'(?i)^(sin contestar|punt[uú]a como|comenzado el|estado\b|finalizado en|tiempo empleado|puntos\b|calificaci[oó]n|en contestar|puntaje hasta|marcar pregunta|com_|cuestionario|repaso|p[aá]gina siguiente|finalizar|seleccione una)')
RX_META_COLA = re.compile(r'(?i)^\s*(sin contestar|punt[uú]a como|puntaje hasta|en contestar|marcar pregunta|comenzado el|finalizado en|tiempo empleado|puntos|calificaci[oó]n|estado)\s{2,}(.+)$')
RX_FEEDBACK = re.compile(r'(?i)^(respuesta\s+(in)?correcta|correcta|parcialmente correcta|incorrecta|respuesta guardada|sin puntos)\b')
RX_ALT = re.compile(r'^\s*\(?([a-eA-E])\)?\s*[\.\)\-–:]?\s+(.+)$')
RX_CORRECTA = re.compile(r'(?is)la\s+respuesta\s+correcta\s+es\s*:?\s*(.{2,400})')
RX_IMG = re.compile(r'(?i)(se muestra a continuaci[oó]n|figura|imagen|gr[aá]fico|ecg\b|electrocardiograma|radiograf[ií]a|tomograf[ií]a|fuente:|fotograf[ií]a|imagen adjunta)')
RX_NUM_SUELTO = re.compile(r'^[\d.,]+$')


def normaliza(s):
    s = unicodedata.normalize('NFD', s or '')
    s = ''.join(c for c in s if unicodedata.category(c) != 'Mn')
    s = re.sub(r'[^a-z0-9 ]+', ' ', s.lower())
    return re.sub(r'\s+', ' ', s).strip()


def limpiar(s):
    s = re.sub(r'[\u00ad\x00]', '', s or '')
    s = re.sub(r'[ \t]+', ' ', s)
    s = re.sub(r'\s*\n\s*', ' ', s)
    return s.strip()


def elegir_correcta(alternativas, correcta_txt):
    if not correcta_txt:
        return None
    raw = correcta_txt.strip()
    m = re.match(r'^\s*\(?([a-eA-E])\)?\s*[\.\)\-–:]?\s+\S', raw)
    if m and any(a['letra'] == m.group(1).lower() for a in alternativas):
        return m.group(1).lower()
    ct = normaliza(raw)
    if not ct:
        return None
    for a in alternativas:
        at = normaliza(a['texto'])
        if at and (at == ct or (len(at) > 12 and (at in ct or ct in at))):
            return a['letra']
    from difflib import SequenceMatcher
    mejor, score = None, 0.0
    for a in alternativas:
        at = normaliza(a['texto'])
        if at:
            r = SequenceMatcher(None, at, ct).ratio()
            if r > score:
                mejor, score = a['letra'], r
    if score >= 0.62:
        return mejor
    pals = [w for w in ct.split() if len(w) >= 5]
    if pals:
        mejor, hits = None, 0
        for a in alternativas:
            at = normaliza(a['texto'])
            n = sum(1 for w in pals if w in at)
            if n > hits:
                mejor, hits = a['letra'], n
        if hits >= max(2, len(pals) // 3):
            return mejor


def texto_pdf(pdf, max_pag=300):
    """Usa pdftotext -layout (poppler) si está disponible: conserva ligaduras (fi/fl) y columnas."""
    import subprocess, shutil
    if shutil.which('pdftotext'):
        try:
            r = subprocess.run(['pdftotext', '-layout', '-enc', 'UTF-8', str(pdf), '-'],
                               capture_output=True, timeout=300)
            if r.returncode == 0 and r.stdout:
                return r.stdout.decode('utf-8', 'ignore'), 0, None
        except Exception:
            pass
    try:
        rd = PdfReader(str(pdf))
    except Exception as e:
        return '', 0, 'error:' + type(e).__name__
    partes = []
    n = len(rd.pages)
    for p in rd.pages[:max_pag]:
        try:
            t = p.extract_text() or ''
        except Exception:
            t = ''
        partes.append('\n' + t + '\n')
    return ''.join(partes), n, None


def parse_pdf(pdf):
    txt, npag, err = texto_pdf(pdf)
    if err:
        return [], err
    marcas = list(RX_SPLIT.finditer(txt))
    preguntas = []
    for i, m in enumerate(marcas):
        ini = m.end()
        fin = marcas[i + 1].start() if i + 1 < len(marcas) else len(txt)
        bloque = (m.group(2) or '') + '\n' + txt[ini:fin]
        num = int(m.group(1))
        # respuesta correcta (misma línea o la siguiente)
        correcta_txt = None
        entre_alts_y_correcta = ''
        mc = RX_CORRECTA.search(bloque)
        if mc:
            correcta_txt = limpiar(mc.group(1))
            entre_alts_y_correcta = bloque[:mc.start()]
        enunciado, alts, cola = [], [], []
        fase = 0
        for ln in [l.strip() for l in bloque.split('\n')]:
            if not ln or RX_NUM_SUELTO.match(ln):
                continue
            mcola = RX_META_COLA.match(ln)   # en modo -layout el enunciado arranca tras los metadatos
            if mcola:
                ln = mcola.group(2).strip()
                if not ln:
                    continue
            if RX_META.match(ln):
                continue
            if RX_FEEDBACK.match(ln):
                fase = 2
                continue
            ma = RX_ALT.match(ln)
            if ma and fase <= 1 and 1 < len(ma.group(2)) < 400:
                alts.append({'letra': ma.group(1).lower(), 'texto': limpiar(ma.group(2))})
                fase = 1
                continue
            if fase == 0:
                enunciado.append(ln)
            elif fase == 2:
                cola.append(ln)
        if len(alts) < 2:
            continue
        enun = limpiar(' '.join(enunciado))
        expl = limpiar(' '.join(cola))
        if not expl and entre_alts_y_correcta:
            # explicación = lo que queda tras la última alternativa
            partes = re.split(r'(?m)^\s*\(?[a-eA-E]\)?\s*[\.\)\-–:]?\s+', entre_alts_y_correcta)
            cand = limpiar(partes[-1]) if len(partes) > 1 else ''
            if len(cand) > 40:
                expl = cand
        preguntas.append({
            'n': num, 'pagina': None, 'enunciado': enun, 'alternativas': alts,
            'correcta': elegir_correcta(alts, correcta_txt), 'correctaTxt': correcta_txt,
            'explicacion': expl, 'tieneImagen': bool(RX_IMG.search(enun)),
        })
    return preguntas, None


def main():
    out = {}
    raices = [BASE / 'pruebas_pdf_drive', BASE / 'eunacom-app-v2' / 'testmodule one']
    for raiz in raices:
        if not raiz.exists():
            continue
        for pdf in sorted(raiz.glob('*.pdf')):
            qs, err = parse_pdf(pdf)
            if err:
                print('! %-50s %s' % (pdf.name[:50], err))
                continue
            conResp = sum(1 for q in qs if q['correcta'])
            conExpl = sum(1 for q in qs if len(q['explicacion']) > 30)
            conImg = sum(1 for q in qs if q['tieneImagen'])
            out[pdf.name] = {'archivo': str(pdf.relative_to(BASE)), 'preguntas': len(qs),
                             'conCorrecta': conResp, 'conExplicacion': conExpl, 'conImagen': conImg, 'detalle': qs}
            print('%-50s preg=%-4d correcta=%-4d explic=%-4d img=%-3d' % (pdf.name[:50], len(qs), conResp, conExpl, conImg))
    OUT.write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding='utf-8')
    tot = sum(v['preguntas'] for v in out.values())
    print('\nPDFs con preguntas: %d | preguntas: %d | con correcta: %d | con explicación: %d | con imagen: %d'
          % (sum(1 for v in out.values() if v['preguntas']), tot,
             sum(v['conCorrecta'] for v in out.values()), sum(v['conExplicacion'] for v in out.values()),
             sum(v['conImagen'] for v in out.values())))
    print('->', OUT)


if __name__ == '__main__':
    main()