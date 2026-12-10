#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Trae a la plataforma el contenido de los aportes del grupo de Telegram
para que se vean DENTRO de la web, sin ninguna redirección externa.

- Descarga cada documento de Files a  eunacom_web/assets/aportes/<msgId>__<nombre>
- .docx/.pptx/.xlsx → además extrae el texto plano a un .txt (se muestra en la plataforma)
- .zip             → se extrae: cada PDF/imagen/audio/video interno se registra como aporte propio
- Actualiza data/telegram_eunacom2026.json (+ copia web y .js) con `rutaLocal`
  y ELIMINA url/linkDirecto/widget (los enlaces a t.me)

Uso:
    python3 scripts/descargar_aportes.py            # descarga lo que falte
    python3 scripts/descargar_aportes.py --rehacer  # vuelve a descargar todo
    python3 scripts/descargar_aportes.py --listar   # solo muestra el plan (no descarga)
"""
import json
import os
import re
import sys
import time
import unicodedata
import zipfile
from pathlib import Path

BASE = Path(__file__).resolve().parent.parent
ASSETS = BASE / 'eunacom_web' / 'assets' / 'aportes'
sys.path.insert(0, str(BASE / 'scripts'))

from sync_telegram import credenciales, buscar_grupo, _entidad_por_id

RENDERIZABLES = ('.pdf', '.png', '.jpg', '.jpeg', '.webp', '.gif', '.mp3', '.m4a', '.ogg', '.wav',
                 '.mp4', '.mov', '.mkv', '.webm')
TEXTO_EXTRAIBLE = ('.docx', '.pptx', '.xlsx')


def slug(nombre, msg_id=None):
    s = unicodedata.normalize('NFD', str(nombre or 'archivo'))
    s = ''.join(c for c in s if unicodedata.category(c) != 'Mn')
    s = re.sub(r'[^A-Za-z0-9._-]+', '_', s).strip('_')
    s = re.sub(r'_{2,}', '_', s)
    if len(s) > 70:
        base, ext = os.path.splitext(s)
        s = base[:64] + (ext[:6] if ext else '')
    return ('%s__%s' % (msg_id, s)) if msg_id else s


def ruta_rel(p):
    """Ruta relativa a eunacom_web/ (lo que usa la web)."""
    return str(Path(p).resolve().relative_to((BASE / 'eunacom_web').resolve())).replace('\\', '/')


def texto_de_ofimatica(archivo, destino_txt):
    """Extrae texto plano de .docx/.pptx/.xlsx (son ZIP+XML) usando solo la librería estándar."""
    partes = []
    try:
        with zipfile.ZipFile(archivo) as z:
            for n in z.namelist():
                if not re.search(r'\.xml$', n):
                    continue
                if not re.search(r'(document|slide\d+|sharedStrings|sheet\d+|notesSlide\d+)\.xml$', n):
                    continue
                xml = z.read(n).decode('utf-8', 'ignore')
                xml = re.sub(r'</(w:p|a:p|row|c)>', '\n', xml)
                txt = re.sub(r'<[^>]+>', '', xml)
                txt = (txt.replace('&amp;', '&').replace('&lt;', '<').replace('&gt;', '>')
                          .replace('&quot;', '"').replace('&apos;', "'"))
                txt = re.sub(r'[ \t]{2,}', ' ', txt)
                txt = re.sub(r'\n{3,}', '\n\n', txt).strip()
                if txt:
                    etiqueta = 'Documento' if 'document' in n else ('Diapositiva' if 'slide' in n else 'Hoja')
                    partes.append('%s\n%s' % (etiqueta, txt))
    except Exception as e:
        partes.append('(no se pudo extraer el texto: %s)' % e)
    texto = '\n\n'.join(partes)
    if texto.strip():
        Path(destino_txt).write_text(texto, encoding='utf-8')
        return True
    return False


def indice_zip(archivo, destino_txt):
    """Lista el contenido de un .zip (se muestra dentro de la plataforma)."""
    lineas = []
    try:
        with zipfile.ZipFile(archivo) as z:
            for info in sorted(z.infolist(), key=lambda i: i.filename):
                if info.is_dir():
                    continue
                lineas.append('%-68s %9.1f KB' % (info.filename, (info.file_size or 0) / 1024.0))
    except Exception as e:
        lineas.append('(no se pudo leer el zip: %s)' % e)
    Path(destino_txt).write_text('Contenido del archivo comprimido:\n\n' + '\n'.join(lineas), encoding='utf-8')
    return lineas



def extraer_zip(archivo, carpeta):
    """Extrae el zip y devuelve los archivos internos que se pueden mostrar dentro de la plataforma."""
    salida = []
    try:
        with zipfile.ZipFile(archivo) as z:
            k = 0
            for info in z.infolist():
                if info.is_dir():
                    continue
                nombre = os.path.basename(str(info.filename).replace('\\', '/'))   # zips creados en Windows
                ext = os.path.splitext(nombre.lower())[1]
                if ext not in RENDERIZABLES:
                    continue
                k += 1
                destino = carpeta / slug('%02d_%s' % (k, nombre))
                destino.parent.mkdir(parents=True, exist_ok=True)
                with z.open(info) as f, open(destino, 'wb') as out:
                    out.write(f.read())
                salida.append({'nombre': nombre, 'ruta': destino,
                               'peso': '%.2f MB' % (destino.stat().st_size / 1048576.0)})
    except Exception as e:
        print('   (aviso: no se pudo extraer el zip: %s)' % e)
    return salida


def nuevo_desde_zip(padre, f, k):
    """Registra un archivo extraído de un .zip como aporte propio (visible en la plataforma)."""
    ext = os.path.splitext(f['nombre'])[1].lower()
    tipo = 'video' if ext in ('.mp4', '.mov', '.mkv', '.webm') else (
        'audio' if ext in ('.mp3', '.m4a', '.ogg', '.wav') else 'documento')
    return {
        'id': '%s-z%02d' % (padre['id'], k), 'msgId': padre.get('msgId'), 'postId': padre.get('postId'),
        'fecha': padre.get('fecha'),
        'titulo': '%s (dentro de %s)' % (f['nombre'], padre.get('nombreArchivo')),
        'nombreArchivo': f['nombre'], 'extension': ext, 'peso': f['peso'],
        'rutaLocal': ruta_rel(f['ruta']), 'remitente': padre.get('remitente'), 'tipo': tipo,
        'texto': '', 'destino': padre.get('destino'), 'seccionId': padre.get('seccionId'),
        'seccionNombre': padre.get('seccionNombre'), 'capituloId': padre.get('capituloId'),
        'capituloNombre': padre.get('capituloNombre'), 'temaId': padre.get('temaId'),
        'confianza': padre.get('confianza'), 'posibleCuestionario': padre.get('posibleCuestionario'),
        'contenidoBloqueado': False, 'marcaOrigen': padre.get('marcaOrigen'),
        'origen': 'Telegram · grupo (dentro de un .zip)', 'padre': padre['id'],
    }


def guardar(d):
    """Escribe el JSON en data/, la copia de la web y el .js (siempre en sincronía)."""
    d['total'] = len(d['recursos'])
    d['generado'] = time.strftime('%Y-%m-%dT%H:%M:%S')
    txt = json.dumps(d, ensure_ascii=False, indent=1)
    (BASE / 'data' / 'telegram_eunacom2026.json').write_text(txt, encoding='utf-8')
    (BASE / 'eunacom_web' / 'assets' / 'data' / 'telegram_eunacom2026.json').write_text(txt, encoding='utf-8')
    (BASE / 'eunacom_web' / 'assets' / 'data' / 'telegram_eunacom2026.js').write_text(
        'window.TELEGRAM_DATA = ' + json.dumps(d, ensure_ascii=False) + ';', encoding='utf-8')


def main():
    rehacer = '--rehacer' in sys.argv
    rehacer_zip = '--rehacer-zip' in sys.argv        # vuelve a extraer el contenido de los .zip
    solo_listar = '--listar' in sys.argv
    api_id, api_hash, phone, grupo, grupo_id = credenciales()
    data_path = BASE / 'data' / 'telegram_eunacom2026.json'
    d = json.loads(data_path.read_text(encoding='utf-8'))
    if rehacer_zip:                                   # idempotente: los aportes del zip se regeneran
        d['recursos'] = [r for r in d['recursos'] if not r.get('padre')]
    ASSETS.mkdir(parents=True, exist_ok=True)

    print('══ DESCARGANDO LOS APORTES A LA PLATAFORMA ══')
    print('· grupo : %s' % (d.get('canal') or grupo))
    print('· destino: %s' % ruta_rel(ASSETS))
    print('· aportes: %d' % len(d['recursos']))

    pendientes = [r for r in d['recursos'] if rehacer or rehacer_zip or not r.get('rutaLocal')]
    print('· a descargar: %d' % len(pendientes))
    if solo_listar:
        for r in pendientes:
            print('   %-58s %s' % (str(r.get('nombreArchivo'))[:57], r.get('peso')))
        return

    from telethon.sync import TelegramClient
    cliente = TelegramClient(str(BASE / 'telegram_session'), int(api_id), api_hash)
    cliente.connect()
    if not cliente.is_user_authorized():
        print('✗ sesión no autorizada: ejecuta antes  python3 scripts/sync_telegram.py --diagnostico')
        return
    ent = buscar_grupo(cliente, grupo, grupo_id) or _entidad_por_id(cliente, grupo_id)
    if not ent:
        print('✗ no encontré el grupo')
        return

    ok, fallos, nuevos = 0, [], []
    for i, r in enumerate(pendientes, 1):
        msg_id = r.get('msgId') or int(str(r['id']).split('-')[-1])
        try:
            res = cliente.get_messages(ent, ids=msg_id)
            m = res[0] if isinstance(res, list) else res
            if not m or not getattr(m, 'document', None):
                fallos.append((r.get('nombreArchivo'), 'sin documento'))
                continue
            nombre_local = slug(r.get('nombreArchivo') or ('archivo-%s' % msg_id), msg_id)
            destino = ASSETS / nombre_local
            if rehacer or not destino.exists():
                m.download_media(file=str(destino))
            if not destino.exists():
                fallos.append((r.get('nombreArchivo'), 'no se descargó'))
                continue
            for k in ('url', 'linkDirecto', 'widget', 'enlaceTg'):
                r.pop(k, None)                      # CERO redirecciones al canal
            r['rutaLocal'] = ruta_rel(destino)
            r['peso'] = '%.2f MB' % (destino.stat().st_size / 1048576.0)
            ext = os.path.splitext(nombre_local)[1].lower()
            if ext in TEXTO_EXTRAIBLE:
                txt = destino.with_suffix(destino.suffix + '.txt')
                if texto_de_ofimatica(destino, txt):
                    r['textoLocal'] = ruta_rel(txt)
                    if not (r.get('texto') or '').strip():
                        r['texto'] = 'Documento incorporado a la plataforma y convertido a texto.'
            elif ext == '.zip':
                txt = destino.with_suffix(destino.suffix + '.txt')
                indice_zip(destino, txt)
                r['textoLocal'] = ruta_rel(txt)
                for k, f in enumerate(extraer_zip(destino, ASSETS / (nombre_local + '_contenido')), 1):
                    nuevos.append(nuevo_desde_zip(r, f, k))
            ok += 1
            print('  %3d/%d  ✔ %-50s %s' % (i, len(pendientes), str(r.get('nombreArchivo'))[:49], r['peso']))
            if i % 10 == 0:
                guardar(d)
        except Exception as e:
            fallos.append((r.get('nombreArchivo'), '%s: %s' % (type(e).__name__, e)))
            print('  %3d/%d  ✗ %-50s %s' % (i, len(pendientes), str(r.get('nombreArchivo'))[:49], type(e).__name__))

    if nuevos:
        d['recursos'] = d['recursos'] + nuevos
    d.setdefault('resumen', {})['local'] = {
        'aportesConArchivo': len([r for r in d['recursos'] if r.get('rutaLocal')]),
        'desdeZip': len(nuevos), 'descargadosAhora': ok, 'fallos': len(fallos)}
    guardar(d)
    cliente.disconnect()

    print('\n── RESUMEN ──')
    print('descargados: %d · con archivo local: %d · nuevos desde .zip: %d · fallos: %d'
          % (ok, len([r for r in d['recursos'] if r.get('rutaLocal')]), len(nuevos), len(fallos)))
    for n, m in fallos[:10]:
        print('   ✗', str(n)[:60], '→', m)
    print('· JSON + copia web + .js actualizados, sin url/linkDirecto/widget (cero redirecciones)')


if __name__ == '__main__':
    main()
