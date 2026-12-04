# Contenido de Französisch entdecken

Las lecciones se escriben aquí, en YAML con el marcado del guion, y se compilan a JSON para la app. Cambiar el contenido no requiere tocar código.

```
content/
  characters.json            personaje → voz Azure (fr-FR-…Neural); "narrator" es obligatorio
  episodes/ep01/episode.yaml título, lista de lecciones, cierre «Du kannst jetzt…», prompt «Mit KI üben»
  episodes/ep01/lesson-*.yaml una lección por archivo
  illustrations/<lección>.png|webp|jpg  ilustración final (opcional; si falta se genera un marcador)
  release.json               versión de APK más reciente / mínima y URL de descarga
  build/                     salida generada (no se sube al repositorio)
```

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
- Usa la ilustración de `content/illustrations/` si existe; si no, crea un marcador PNG con el título y la descripción de la escena.
- Escribe todo en `content/build/publish/` con `manifest.json` (SHA-256 y tamaño de cada archivo).

La primera vez tarda ~15 min (el nivel gratuito F0 de Azure admite ~20 peticiones/min); después, segundos.

## Publicar

```powershell
npm run content:publish -- --dry-run
```

```powershell
npm run content:publish
```

Sube a R2 (bucket `francais-entdecken-content`, prefijo `content/v1/`; el script rechaza cualquier otro bucket) solo los archivos cuyo SHA-256 cambió y, al final, `manifest.json`. No borra archivos antiguos. La app los descarga a través del Worker: `GET /content/manifest.json` y `GET /content/<archivo>` (con `X-App-Token`).

## Marcado en los textos franceses

| Marca | Significado | Ejemplo |
| --- | --- | --- |
| `[…]` | Letras mudas (gris en la app) | `vou[s]`, `êt[es]` |
| `‿` | Liaison, sustituye al espacio | `vous‿êt[es]`, `dans‿{m:un bouchon}` |
| `{m:…}` / `{f:…}` | Grupo nominal masculino / femenino | `{f:la voisin[e]}` |
| `@personaje:` | Solo al principio de una línea de diálogo | `@claire: Bonjour !` |

Un texto sin marcas también es válido. Las letras mudas se conservan en el texto limpio (`vous êtes`), que es lo que lee el TTS y lo que evalúa Azure.

## Estructura de una lección

- `id`, `order`, `titleGerman`, `goalGerman` y `skippableWithChallenge` (que requiere `canDoChallenge`).
- `scene`: `illustration` (id del placeholder) y `description` (para quien ilustre).
- `vocabulary`: `id`, `french`, `german` y `example`.
- `dialogue`: `line` (`"@personaje: …"`) y `german`.
- `microExplanation`: `titleGerman` y `bodyGerman` (párrafos, `**negrita**`, `*cursiva*`).
- `speaking`:
  - `nachsprechen`: `sentence`, `german` opcional y `speaker` (por defecto `katrin`).
  - `katrinsSatz`: `acceptedAnswers`, `requiredWords` opcional y `openEvaluation` opcional.
  - `freieAntwort`: `speaker`, `question`, `suggestedAnswer`, `validExamples` y `noteForModel` opcional.
- `miniGame` y `canDoChallenge`:
  - `satzBauen`: `blocks` y `solution`. Los bloques deben formar la solución exacta.
  - `multipleChoice`: `items` con `prompt`, `options` y `correctOption` (se cuenta desde 0).
  - `zuordnen`: `pairs` con `left` y `right`.
  - `hoerenUndWaehlen`: `speaker` y `items` con `audioText`, `options` y `correctOption`.
  - `sprechen`: solo en `canDoChallenge`; `suggestedAnswer` y `requiredWords`.

Los `id` son cortos y locales a la lección: el compilador los convierte en `ep01-l1/la-voisine`. **No cambies un `id` después de publicar**: el progreso y el repaso Leitner dependen de él. Si cambias el texto, el audio se regenera solo.

Las líneas marcadas `# REVISAR` son añadidos que el guion no traía (títulos de mini-juego, traducciones y opciones) o correcciones de errores del guion.
