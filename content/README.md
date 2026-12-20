# Contenido de Französisch entdecken

Las lecciones se escriben aquí, en YAML con el marcado del guion, y se compilan a JSON para la app. Cambiar el contenido no requiere tocar código.

```
content/
  characters.json            personaje → voz Azure (fr-FR-…Neural); "narrator" es obligatorio;
                             alternativeVoiceName (opcional): segunda voz comprobada, por si la
                             primera no convence al escucharla; voicePitch (opcional, p. ej. "+8%"):
                             tono propio sobre una voz (Noah = Eloise, un poco más grave)
  seasons.yaml               temporadas y sus 12 episodios (orden, títulos, nivel A2 / A2+ / B1);
                             un episodio sin carpeta en episodes/ sale en la app como «Bald verfügbar»
  episodes/ep01/episode.yaml título, lista de lecciones, cierre «Du kannst jetzt…», prompt «Mit KI üben»,
                             status (draft | published, obligatorio), isWarmUp (calentamiento saltable)
                             y markupStyle (full | light);
                             el prompt lleva «[dein Niveau]», que la app rellena con el nivel de la alumna;
                             nextEpisodeTeaserGerman (opcional) es el avance en la pantalla de cierre
  episodes/ep01/lesson-*.yaml una lección por archivo
  placement.yaml             test de nivel «Wo stehst du?» (opcional): 3 ítems por nivel A2 / A2+ / B1,
                             tipos hoeren, lesen, luecke y sprechen (nachsprechen o freieAntwort)
  illustrations/<lección>.png|webp|jpg  ilustración final (opcional; si falta se genera un marcador)
  release.json               versión de APK más reciente / mínima y URL de descarga
  build/                     salida generada (no se sube al repositorio)
```

## Voces

```powershell
npm run content:check-voices
```

Compara `characters.json` con la lista de voces del recurso de Azure (gratis: no genera audio ni gasta caracteres) y comprueba la voz y la alternativa de cada personaje. Reglas que el compilador también vigila:

- Ningún personaje secundario (ni su alternativa) usa la voz de un personaje que vuelve en todas las temporadas: Katrin, Claire, Monsieur Garnier, el narrador o los anuncios (`MAIN_CHARACTER_IDS`). Desde la temporada 2 se reutilizan las voces de personajes de la temporada 1 que no vuelven (Laurent, Roux, Thomas…). Nunca voces HD ni MAI.
- Dos personajes que hablan en el mismo episodio nunca comparten voz, ni con distinto `voicePitch`. Las voces secundarias sí se repiten entre episodios (p. ej. Sophie y la secretaria, o Léa y Noah).
- `voicePitch` entra en el SSML (`<prosody pitch>`) y en el nombre del audio solo cuando existe: los demás audios no cambian.

Para cambiar de voz tras escucharla, pon la alternativa en `voiceName`: el audio de ese personaje se regenera solo en el siguiente `content:build`.

## Informe de marcado para el revisor nativo

```powershell
npm run content:markup-report
```

Lee los YAML de todos los episodios (sin cambiar nada) y genera `content/markup-report.md`:

1. Cada forma marcada una sola vez (letras mudas, liaisons como pares de palabras, grupos con género), con apariciones y episodios. Con `content/markup-approved-forms.json` (las formas de los episodios publicados, ya revisadas), las formas que no están en esa lista se marcan «★ nueva» y van primero: solo esas hay que revisar.
2. Inconsistencias: la misma palabra marcada de formas distintas (`c'es[t]` frente a `n'e[st]`). Se listan, no se corrigen. Una parte sin marcar que se enlaza con la vocal siguiente (`peut-êtr[e]`) no cuenta como inconsistencia con `peu[t]`.
3. Avisos heurísticos: corchetes sin cerrar, `‿` delante de consonante, `[r]` final en palabras en -ir, `‿` después de «et», n/m de una vocal nasal marcada como muda y, desde la temporada 2: `tou[s]` pronombre (sin determinante detrás: «Bonjour à tous !»), `plu[s]` con sentido de «más» («plus de», «en plus», al final de la frase; no en «ne … plus» ni en «plus grand»), `mar[s]`, `bu[s]`, `foo[t]`, `week-en[d]` y `‿` delante de «onze».
4. Hablantes que no están en `characters.json`.

Los campos en alemán (`…German`, `german`) se ignoran. Vuelve a generarlo después de cada corrección.

Cuando se aplique la revisión nativa de nuevos episodios y estos pasen a `status: published`, actualiza la lista de formas aprobadas (un test comprueba que coincide con los episodios publicados):

```powershell
npm run content:markup-report -- --approve-published
```

## Guiones para el revisor nativo

```powershell
npm run content:review-scripts
```

Escribe `docs/guiones-revision-epXX-YY.md` con todo el texto en francés de los episodios en borrador (o de los indicados: `npm run content:review-scripts -- ep07 ep08`), sin marcas de pronunciación y con un código por frase para citarla (`E9-L2-D5` = diálogo, `E9-L2-T12` = otro texto, `E12-EP1` = epílogo). Los textos en alemán no salen, salvo la traducción del diálogo. Regenéralo después de cada corrección antes de una nueva ronda.

## Compilar

```powershell
npm run content:compile
```

Si hay errores, se listan todos con `archivo:línea:columna — mensaje` y no se genera nada.

## Generar audio, imágenes y manifiesto

Requiere `tools/.env.local` (no se sube al repositorio) con la clave de Azure Speech:

```
AZURE_SPEECH_KEY=...
AZURE_SPEECH_REGION=westeurope
WORKER_URL=https://franzoesisch-entdecken.<subdominio>.workers.dev
APP_SHARED_TOKEN=...
```

```powershell
npm run content:build
```

- Compila las lecciones; si hay errores, para.
- Genera con Azure TTS un MP3 por frase y velocidad (normal −10 %, lenta −30 %) con la voz de cada personaje. El nombre es el hash de voz+velocidad+texto: **solo se sintetiza lo nuevo o cambiado** (caché en `.content-cache/`, no la borres).
- Calibra cada frase de Nachsprechen con la voz de referencia: las palabras con < 85 se guardan en la lección (`referenceUnreliableWords`) y la app no las marca como error.
- Una palabra deletreada («Hör und tipp!») se genera con SSML `say-as interpret-as="characters"`; si Azure lo rechaza, letra a letra con pausas.
- Una línea con `audioEffect: phone` pasa por **ffmpeg** (tiene que estar en el PATH): banda de teléfono 300–3400 Hz y un bip antes y después. Sin ffmpeg, el build para con un mensaje claro.
- Usa la ilustración de `content/illustrations/` si existe; si no, crea un marcador PNG con el título y la descripción de la escena.
- Escribe todo en `content/build/publish/` con `manifest.json` (SHA-256 y tamaño de cada archivo).
- Los episodios con `status: draft` van aparte, a `content/build/drafts/` (ver «Episodios en borrador»), sin audio.

La primera vez tarda ~15 min (el nivel gratuito F0 de Azure admite ~20 peticiones/min); después, segundos.

## Publicar

```powershell
npm run content:publish -- --dry-run
```

```powershell
npm run content:publish
```

Sube a R2 (bucket `francais-entdecken-content`, prefijo `content/v4/`; el script rechaza cualquier otro bucket) solo los archivos cuyo SHA-256 cambió y, al final, `manifest.json`. No borra archivos antiguos. La app (1.3.0 o posterior) los descarga a través del Worker: `GET /content/v4/manifest.json` y `GET /content/v4/<archivo>` (con `X-App-Token`). La primera publicación en `content/v4/` sube todo de nuevo (carpeta vacía), y el Worker tiene que estar redesplegado para servir `v4`.

Los APK antiguos leen carpetas antiguas, que no se vuelven a subir: 1.0.x lee `content/v1/` (esquema 2), 1.1.x lee `content/v2/` (esquema 3, Episodios 1–2) y 1.2.x lee `content/v3/` (esquema 4, temporada 1). El script solo copia `latestAppVersion`, `minAppVersion` y `apkDownloadUrl` de `release.json` a sus `manifest.json`, para que esos móviles muestren el aviso de nueva versión.

Nunca publica borradores: se niega si el manifiesto es el de `content/build/drafts` o si algún episodio tiene `status: draft`, antes de subir nada.

## Episodios en borrador (`status: draft`)

Un guion que todavía no ha revisado un hablante nativo entra con `status: draft` en su `episode.yaml`.

| | Build de desarrollo | APK de entrega (release) |
| --- | --- | --- |
| Se ve | Sí, con la etiqueta «Entwurf» | No: «Bald verfügbar» |
| Audio | Voz del móvil (o el generado con `--allow-draft`) | — |
| En R2 | Nunca | Nunca |

- `npm run content:build` compila y valida los borradores igual que el resto, pero **no genera su audio** y los escribe en `content/build/drafts/` (manifiesto con `isDraftPreview`), nunca en `content/build/publish/`.
- Para que la build de desarrollo los vea, con el móvil por USB:

  ```powershell
  npm run content:serve-drafts
  ```

  ```powershell
  adb reverse tcp:8790 tcp:8790
  ```

  El servidor solo escucha en `127.0.0.1:8790` y solo sirve los archivos del manifiesto de borradores. La app los carga al arrancar y con «Nach neuen Inhalten suchen»; los guarda aparte (`files/draft-content/`), así que siguen ahí aunque el PC esté apagado. La APK release no los pide nunca y, si alguno llegara con el contenido publicado, lo descarta.
- **Pruebas de audio locales**: `npm run content:build -- --allow-draft` genera también el audio de los borradores (gasta caracteres de Azure F0), y `--only "<texto>"` lo limita a las frases de borrador que contienen ese texto. Ese audio solo va a `content/build/drafts/`; `content:publish` nunca lo sube.
- **Al publicar** tras la revisión nativa: corrige el YAML, cambia a `status: published`, `npm run content:build` (genera audio y calibración) y `npm run content:publish`.

## Marcado ligero (`markupStyle: light`, desde el Episodio 2)

En los diálogos solo se marcan las liaisons `‿`. Las letras mudas `[…]` y el género `{m:…}`/`{f:…}` siguen en las tarjetas de vocabulario y en las frases de Nachsprechen. Si un diálogo de un episodio ligero lleva `[…]` o `{m:…}`, el compilador avisa (no detiene la compilación).

## Marcado en los textos franceses

| Marca | Significado | Ejemplo |
| --- | --- | --- |
| `[…]` | Letras mudas (gris en la app) | `vou[s]`, `êt[es]` |
| `‿` | Liaison, sustituye al espacio | `vous‿êt[es]`, `dans‿{m:un bouchon}` |
| `{m:…}` / `{f:…}` | Grupo nominal masculino / femenino | `{f:la voisin[e]}` |
| `@personaje:` | Solo al principio de una línea de diálogo | `@claire: Bonjour !` |

Un texto sin marcas también es válido. Las letras mudas se conservan en el texto limpio (`vous êtes`), que es lo que lee el TTS y lo que evalúa Azure.

## Estructura de una lección

La app muestra siempre los 7 pasos de la PRD 4.1, en este orden: Hören zuerst → Neue Wörter → Dialog → Kurz erklärt (+ Kurz geübt) → Sprechen → Lesen **o** Schreiben → mini-juego.

**En todas las preguntas nuevas la respuesta correcta va primero** (`options: ["correcta", "otra", "otra"]`); la app baraja las opciones.

- `id`, `order`, `titleGerman`, `goalGerman` y `skippableWithChallenge` (que requiere `canDoChallenge`).
- `scene`: `illustration` (id del placeholder) y `description` (para quien ilustre). Se muestra arriba de «Hören zuerst».
- `hoerenZuerst` (paso 1): `instructionGerman` opcional y `questions` (`id`, `questionGerman`, `options`). Reproduce el diálogo sin texto; no necesita audio propio.
- `vocabularySituationGerman`: situación para agrupar en «Mein Wortschatz» («Bäckerei», «Nachbarn»).
- `vocabulary`: `id`, `french`, `german` y `example`.
- `dialogue`: `line` (`"@personaje: …"`), `german` y `audioEffect: phone` opcional (mensaje de voz: filtro de teléfono y bip antes y después; el audio lleva su propio nombre de archivo).
- `microExplanation`: `titleGerman`, `situationGerman` (para «Meine Grammatik»: «Bestellen», nunca términos gramaticales) y `bodyGerman` (párrafos, `**negrita**`, `*cursiva*` —también anidadas: `*ich **bin** gegangen*`—, líneas de lista `- …` / `1. …` y tablas `| a | b |` con una línea `| --- | --- |` bajo la cabecera; en el móvil cada fila se lee «a → b»).
- `kurzGeuebt` (paso 4, se recomiendan 2): `id`, `instructionGerman` opcional, `sentence` con un único hueco `___` y `options`. La frase completa se genera con audio y entra en el repaso como gramática.
- `speaking`:
  - `nachsprechen`: `sentence`, `german` opcional y `speaker` (por defecto `katrin`).
  - `katrinsSatz`: `acceptedAnswers` (todas las variantes del guion: cuenta la más parecida), `requiredWords` opcional, `openEvaluation` opcional (el LLM recibe también todas las variantes como ejemplos) y `evaluation: reference` opcional.
    - `evaluation: reference`: se evalúa como un Nachsprechen contra la única respuesta (p. ej. deletrear «Double V, E, B, E, R.», porque el reconocedor transcribe mal las letras sueltas). Online, Azure puntúa cada palabra de esa frase; offline, la transcripción se convierte en letras («double v e b e r», «W E B E R», «Weber» → W E B E R) y una letra distinta cuenta como fallo. `content:build` la calibra como un Nachsprechen. No se combina con `openEvaluation` y lleva exactamente una respuesta.
  - `freieAntwort`: `speaker`, `question`, `suggestedAnswer`, `validExamples` y `noteForModel` opcional.
- **Exactamente uno** de `lesen` o `schreiben` (paso 6; se alternan por lección):
  - `lesen`: `titleGerman`, `introGerman`, `documentType`, `document` (bloque `|`, tal cual, línea a línea), `glossary` (`id`, `french`, `german`: palabras tocables con audio; deben aparecer en el documento), `questions`, `noteGerman` opcional (nota corta bajo el documento) y `culturalNoteGerman` opcional (tarjeta «Gut zu wissen» tras las preguntas, con markdown ligero).
    - `documentType`: `notice` (aviso), `chalkboard` (pizarra), `message` (SMS; necesita `senderName`), `email` (necesita `senderName`; `subject` opcional, solo aquí), `departureBoard` (panel de salidas), `medicinePackage` (envase), `doctorAdvice` (hoja del médico), `menu` (carta), `receipt` (cuenta) y `eventProgram` (programa). El panel y la cuenta van en letra de ancho fijo: alinea las columnas con espacios.
    - Temporada 2 (APK 1.3.0): `recipe` (receta: «1. …» = paso con número, «Astuce : …» = consejo enmarcado), `weatherForecast` (previsión: una línea sin «Etiqueta : » es subtítulo, «Attention : …» va resaltada), `infoPanel` (panel turístico: la línea bajo el título es el subtítulo), `handwrittenCard` (tarjeta o postal a mano: «Lugar, le 18 juillet 1978» y la firma van a la derecha), `newspaperClipping` (recorte: primera línea = cabecera, línea en mayúsculas = titular), `priceTable` y `inventoryReport` (columnas separadas por 2+ espacios: 3 o más columnas seguidas forman una tabla cuya primera línea es la cabecera; 2 columnas quedan lado a lado; «✓ …» = incluido) y `groupChat` (necesita `groupChat` con `groupName`, `memberCount` y `messages` con `sender`/`text`, en lugar de `document`). En todos, «Etiqueta : texto» pone la etiqueta en negrita.
    - Un tipo que la app instalada no conoce (contenido más nuevo que la APK) se muestra como `notice` en lugar de bloquear la actualización.
  - `schreiben`: `id`, `titleGerman`, `introGerman` opcional, `receivedMessage` opcional (`from`: personaje, `text`: con audio en su voz), `taskGerman`, `tipGerman` opcional (consejo con markdown ligero), `modelAnswers` (sin conexión y como referencia del LLM), `helpBlocks` opcional, `noteForModel` opcional, `writingCriteria` opcional y `form` opcional:
    - `writingCriteria` (máx. 400 caracteres): lo que el LLM debe comprobar además de la gramática, p. ej. el registro formal (Ep. 6 L4). Si falta el saludo o la despedida formal, esa es la única corrección.
    - Límite de texto: 300 caracteres; en `formalEmail`, `card`, `diary`, `groupChat` y `speech`, 500. El Worker solo pasa al modelo 300: los 200 primeros y los 100 últimos (así llegan el saludo y la despedida).
    - `kind: webForm`: `formTitle`, `fixedFields` (`label`, `value`: campos ya rellenos) y `textFieldLabel`.
    - `kind: review`: `formTitle`, `starCount` (1–5), `titleFieldLabel` y `textFieldLabel`. La app envía «Titre : …» delante del texto.
    - `kind: formalEmail`: `recipientName` y `subjectFieldLabel`. La app envía «Objet : …» delante del texto.
    - Temporada 2: `kind: groupChat` (`groupName`, `memberCount`), `kind: card` (`cardStyle`: `greetingCard` o `postcard`), `kind: diary` y `kind: speech` (`readAloud: true` ofrece «Lies deine Rede vor!» tras la corrección: graba hasta 30 s, solo aquí, y `/assess-open` lo evalúa con su propio texto, sin emojis, como referencia flexible; el Worker corta la referencia a 600 caracteres).
    - Un `form` que la app instalada no conoce se trata como un mensaje normal.
- `miniGame` y `canDoChallenge`:
  - `satzBauen`: `blocks` y `solution`. Los bloques deben formar la solución exacta.
  - `multipleChoice`: `items` con `prompt`, `options` y `correctOption` (se cuenta desde 0).
  - `zuordnen`: `pairs` con `left` y `right`.
  - `hoerenUndWaehlen`: `speaker` y `items` con `audioText`, `options` y `correctOption`. `optionStyle: trainDeparture` opcional («Welcher Zug?», Ep. 9): las opciones son horas («11:02») y se muestran como filas de un panel de salidas, en el orden del guion.
  - `kategorisieren`: `categories` (al menos 2) e `items` con `text` y `category` (el nombre de una de las categorías; todas deben usarse).
  - `reihenfolge`: `sentencesInOrder` (al menos 3, en el orden correcto; la app las baraja).
  - `hoerUndTipp`: `speaker` opcional e `items` con `answer`, `kind` (`spelling`, por defecto: solo letras, la voz lo deletrea; o `phoneNumber`: cifras y espacios, con `audioText` = cómo se dice, en pares) y `challengeOnly` opcional (solo en «Herausfordernd»; al menos un elemento sin él).
  - `sprechen`: solo en `canDoChallenge`; `suggestedAnswer` y `requiredWords`.

En `episode.yaml`, el último episodio de una temporada puede llevar `epilogue` (un documento como el de `lesen`, sin `questions`: p. ej. un correo) y `seasonFinaleGerman` (el texto de fin de temporada). Ambos salen en la pantalla de cierre, tras «Episode geschafft»; un `epilogue` sin `seasonFinaleGerman` es un error.

Las preguntas para el revisor nativo y las notas de producción de cada episodio van en `episodes/epXX/REVIEW.md` o como comentario `#` en el YAML, nunca en la app.

Los `id` son cortos y locales a la lección: el compilador los convierte en `ep01-l1/la-voisine`. **No cambies un `id` después de publicar**: el progreso y el repaso Leitner dependen de él. Si cambias el texto, el audio se regenera solo.

El compilador **avisa** (sin detenerse) si falta `hoerenZuerst`, si `kurzGeuebt` no tiene 2 ítems o si hay menos de 3 ejercicios de habla; **falla** si no hay exactamente uno de `lesen`/`schreiben`.

Las líneas marcadas `# REVISAR` son añadidos que el guion no traía (títulos de mini-juego, traducciones y opciones) o correcciones de errores del guion.
