# Material del canal de Telegram @Eunacom2026 — integración nativa

## Lectura del GRUPO con Telethon (motor actual)

El material viene del **grupo** «Eunacom Teorico Diciembre 2026» (~949 miembros), no del canal web
(`t.me/s/...` no sirve). `scripts/sync_telegram.py` usa **Telethon** con tu propia cuenta y lee
**exclusivamente la pestaña Files** (`InputMessagesFilterDocument`) — **nunca el chat** ni descarga archivos.

### Paso a paso (una sola vez)

```bash
# 1) credenciales en https://my.telegram.org → «API development tools»
cp .env.example .env      # y pegar:
#   TELEGRAM_API_ID=1234567
#   TELEGRAM_API_HASH=0123456789abcdef...
#   TELEGRAM_PHONE=+56912345678
#   TELEGRAM_GRUPO_ID=-1003549072784     # grupo del temario (evita ambigüedades)

# 2) confirmar el grupo (título exacto · ID · nº de miembros)
python3 scripts/sync_telegram.py --diagnostico

# 3) extraer Files + purga + reclasificación V3 + regenerar la web
python3 scripts/sync_telegram.py
```

### Grupo de destino (fijado)

| Campo | Valor |
|---|---|
| Título | **Eunacom Teorico Diciembre 2026** |
| ID | **-1003549072784** (`TELEGRAM_GRUPO_ID` en `.env`) |
| Usuario | [@Eunacom2026](https://t.me/Eunacom2026) |
| Miembros | 949 |

### Última sincronización real

- **Files:** 665 documentos leídos (sin descargar nada en la lectura; los archivos se traen aparte).
- **Purga:** 57 aportes de la marca **incluidos** · 582 vídeos `.mp4` de la marca descartados ·
  2 sin archivo real · 0 en inglés · 19 duplicados → **62 aportes** (+ **363** extraídos del `.zip` = **425**).
- **Archivos dentro de la plataforma:** 425 (todos con `rutaLocal` y **0 enlaces a `t.me`**).
- **Reparto V3:** Cardio · Hemato · Infecto · Neuro · Diabetes · Gastro · Nefro · Reuma · Endocrino ·
  Respiratorio · Pediatría + ensayos/reconstrucciones, banco de preguntas y material global.
- **Verificado:** 0 coincidencias de la marca en `data/` y en la web (etiqueta neutralizada), 0 archivos
  en inglés y 0 redirecciones externas; la serie «N. ESPECIALIDAD … CUESTIONARIOS/RESPUESTAS Lia» quedó
  en su especialidad.

- La sesión se guarda en `telegram_session.session` (en `.gitignore`, nunca se sube).
- La primera vez Telegram pide el **código** de inicio de sesión (llega a tu app/WhatsApp).

### Filtros aplicados (en `purgar()`)

| Filtro | Alcance |
|---|---|
| **Marca comercial → incluida** | se **conservan** los aportes de la marca (remitente/reenvío/caption) **salvo los vídeos `.mp4`**, y su etiqueta visible se **neutraliza** en la tarjeta (`remitente` → «Preparación externa», `marcaOrigen: true` técnico). Con `--sin-famed` se vuelve a la purga total |
| **Solo español** | detección de idioma (lista negra inglesa + palabras función, sufijos y tildes) |
| **Solo Files** | extensión descargable real (`.pdf .docx .pptx .xlsx .epub .mp4 .mp3 …`), cero chat y cero *Service message* |
| **Sin duplicados** | mismo nombre de archivo normalizado → se conserva el primero |

Metadatos que se guardan por archivo: `id`, `fecha`, `nombreArchivo`, `extension`, `peso` (tamanoMB),
`texto` (caption), `remitente`, `linkDirecto` (`https://t.me/c/<id>/<msg>` o `https://t.me/<username>/<msg>`),
`marcaOrigen`, `destino` (`tema`/`ensayo`/`banco`/`general`) y `seccionId`/`capituloId`/`temaId` del temario V3.

Opciones útiles: `--grupo "Otro grupo"`, `--grupo-id <id>`, `--sin-grupo-id`, `--verbose`,
`--incluir-ingles`, `--sin-famed`, `--sin-reclasificar`, `--check`, `--diagnostico`.

> **Material global etiquetado aparte**: los ensayos/reconstrucciones oficiales, los tomos de banco de
> preguntas y el temario **no** se meten a la fuerza en una especialidad (irían mal clasificados);
> se marcan con `destino` = `ensayo` / `banco` / `general` y eso se ve en la web.

### Traer el contenido a la plataforma (cero redirecciones)

Los archivos se descargan **dentro de la web** para que no haga falta salir a Telegram:

```bash
python3 scripts/descargar_aportes.py            # descarga lo que falte (reanudable)
python3 scripts/descargar_aportes.py --rehacer-zip   # vuelve a extraer el contenido de los .zip
python3 scripts/descargar_aportes.py --listar   # solo muestra el plan
```

- destino: `eunacom_web/assets/aportes/` (en `.gitignore`, se regenera cuando quieras) y cada recurso
  gana `rutaLocal`; se **eliminan** `url`/`linkDirecto`/`widget` (los enlaces a `t.me`).
- `.docx/.pptx/.xlsx` → se extrae el texto con la librería estándar y se guarda `textoLocal` (se lee en la web).
- `.zip` → se **extrae su contenido** y cada PDF/imagen/video interno pasa a ser un aporte propio
  (p. ej. *Pruebas preparación EUNACOM 2016.zip* aportó **363 ensayos** que hoy se abren dentro de la plataforma).
- En la web: PDF con **visor pdf.js embebido**, video/audio con reproductores nativos, imágenes reales y
  texto extraído. Los enlaces a YouTube/Drive siguen **embebidos** (se reproducen dentro), sin botones que
  saquen al usuario de la plataforma.


> **Política actual de la purga** (`scripts/sync_telegram.py`): se descarta todo ítem que
> (1) no sea un **archivo real** con extensión descargable (pestaña *Files*: sin chat ni *Service message*),
> (2) **no esté en español**, o (3) sea un **vídeo `.mp4` de la marca comercial**.
> Los aportes de la marca en otros formatos **sí se incluyen**, con su etiqueta visible neutralizada
> («Preparación externa») para no publicitar la marca. Vuelta a la purga total de la marca: `--sin-famed`.

## Verificación de la purga

```bash
python3 scripts/sync_telegram.py     # purga + regenera JSON/JS (data y copia de la web)
python3 -c "import json;d=json.load(open('data/telegram_eunacom2026.json'));print(d['total'], d['resumen']['purga'])"
node tools/reporte_telegram.cjs      # reporte final (conteos, «famed» en /data y reparto V3)
node tools/listar_aportes.cjs        # listado de aportes con su clasificación
```

## Visualización compacta de documentos (`assets/js/telegram.js`)

- Los documentos nativos de Telegram **no** usan el widget oficial ni un contenedor punteado con altura mínima:
  se muestran como **tarjeta compacta** (`tgTarjetaDoc`):
  - icono Lucide según la extensión real (`.pdf`, `.pptx`, `.xlsx`, `.epub`…),
  - título del aporte y **nombre de archivo completo con su extensión** (nunca cortada),
  - metadatos en una sola línea: archivo · tipo · tamaño · especialidad V3 · capítulo · fecha · estado,
  - descripción/resumen **solo si existe** (sin espacios vacíos),
  - acciones: **Abrir / Descargar en Telegram** (principal), **Marcar como estudiado**, **Añadir nota personal**.
- Los botones **«Pantalla completa»** y el visor embebido aparecen **solo** cuando hay visor real
  (PDF local de `libro_eunacom_v3`, Drive `/preview` o vídeo/YouTube).
- El widget oficial se reserva a **vídeo** y **audio** (donde es el reproductor), con alturas moderadas.

```bash
node test_visor.cjs      # tarjeta compacta: extensión completa, sin widget, sin «Pantalla completa», 3 acciones, móvil
node test_telegram.cjs   # canal purgado + aportes inyectados: secciones, buscador, progreso
```


El material del canal se **inyecta dentro de la estructura existente** (Sección → Capítulo → Tema,
Cuestionarios/Ensayos, Repasos y Material complementario). **No hay pestaña "Telegram"** y
**no se descarga ningún archivo**: solo se guardan metadatos (título, tipo, fecha, URL y enlace al widget).

## Cómo actualizar el material nuevo (un comando)

```bash
python3 scripts/sync_telegram.py                 # intenta feed → inventario de IDs
python3 scripts/sync_telegram.py --verbose       # con detalle por mensaje
python3 scripts/sync_telegram.py --max-ids 1500  # rango de IDs a sondear
```

Salida:
- `data/telegram_eunacom2026.json` (fuente de verdad)
- `data/telegram_eunacom2026.js` (`window.TELEGRAM_DATA`, para abrir con `file://`)
- copia en `eunacom_web/assets/data/telegram_eunacom2026.json` (la que consume la web)

## Modo completo (títulos y nombres de archivo reales)

El canal tiene la **vista previa web protegida** (`text_not_supported_wrap`): el HTML público solo
revela ID y fecha del mensaje, no su texto ni el nombre de los archivos. Para clasificar por
**contenido** hace falta leer el canal con tu propia sesión de Telegram (solo metadatos, sin descargar archivos):

```bash
pip install telethon
export TG_API_ID=1234567        # https://my.telegram.org → API development tools
export TG_API_HASH=abcdef1234567890abcdef1234567890
python3 scripts/sync_telegram.py --telethon      # la primera vez pide tu teléfono y el código
```

La sesión queda guardada en `data/.tg_session`, así que las siguientes actualizaciones no piden login.

## Clasificación automática

`scripts/sync_telegram.py` cruza cada mensaje con `eunacom_web/assets/data/secciones.json` usando
normalización sin tildes + `difflib` (ratio) + sinónimos por especialidad y decide:

| Destino | Cuándo |
|---|---|
| `tema` | el texto/archivo coincide con el título de un tema (o de su capítulo) |
| `ensayo` | dice ensayo, examen, reconstrucción, prueba final, simulacro, EUNACOM 20xx, banco de preguntas |
| `repaso` | dice repaso, resumen general, repaso final/global |
| `general` | sin especialidad reconocible → bloque discreto "Material complementario" |

Campos por recurso: `id, postId, msgId, url, fecha, titulo, nombreArchivo, peso, tipo, vistas,
destino, seccionId, capituloId, temaId, confianza, posibleCuestionario, contenidoBloqueado,
origen, widget`. El campo `widget` es la URL del embed oficial
(`https://t.me/Eunacom2026/<id>?embed=1&mode=tme`).

## En la web

- Cada recurso aparece con `badge` rosado/lavanda **"Aporte Telegram"** junto a videos, PDFs y apuntes.
- Chip de filtro en la vista del curso: `Todos | Videos | PDFs / Libros | Imágenes / Esquemas | Apuntes | Aportes | Cuestionarios`.
- Los recursos cuentan en los **contadores y barras de progreso** (`localStorage`, checkbox "Revisado").
- El **buscador global (Fuse.js)** incluye títulos y nombres de archivo con su ruta Sección › Capítulo.

## Visor Universal de Aportes (`assets/js/telegram.js`)

Cada aporte se **renderiza en el formato que le corresponde** dentro del panel principal
(ruta `#visor|<id>`, también compatible con `#tgver|<id>`).

| Formato detectado | Render |
|---|---|
| `youtube` | portada + reproductor embebido al clic (`youtube-nocookie`) |
| `drive` | `<iframe>` con `/preview` de Drive + abrir/descargar |
| `video` | widget oficial de Telegram (vídeo) + barra "Abrir en Telegram" |
| `pdf` / `web` | documento embebido con el widget + descarga / pantalla completa |
| `imagen` | galería/lightbox con zoom y tiras de miniaturas del capítulo |
| `texto` | ficha de lectura editorial (párrafos, viñetas, enlaces, copiar) |
| `audio` | reproductor limpio del canal |

El visor incluye: migas `Sección › Capítulo › Formato`, **Anterior / Siguiente** sin salir,
**marcar visto**, **favoritos**, **nota personal** (`PROG.tgNota`), *copiar ficha*, *abrir fuente*
y una lista de "más aportes del capítulo". El widget se carga bajo demanda con
`data-color="D47A99"` para acompañar la paleta rosada.

> Los datos reales del canal son 1.086 PDFs + 46 vídeos (no hay captions ni enlaces externos
> porque el canal tiene la vista previa protegida); los demás formatos quedan implementados y
> se activan automáticamente si algún aporte los incorpora.

## Verificación

```bash
python3 tools/audit_formatos.py   # Paso 1: clasifica los aportes por formato real (y enriquece el JSON)
python3 scripts/sync_telegram.py --verbose
node test_telegram.cjs            # aportes integrados en secciones, buscador y progreso
node test_visor.cjs               # logo SVG + visor de los 6 formatos + filtros + móvil
```
