# Französisch entdecken — spike de práctica oral

> **App real en construcción.** El spike está congelado en `spike/app` (tag `spike-final`). El contenido de las lecciones vive en `content/` (ver `content/README.md`). El Worker se llama ahora **`franzoesisch-entdecken`** (antes `franzoesisch-entdecken-spike`) y además sirve `GET /content/…` desde R2. Las claves para generar contenido van en `tools/.env.local` (ignorado por git).

Prototipo desechable que responde a una pregunta: **¿funciona de forma fiable y rápida en un Android real la evaluación de la práctica oral, tanto con frases guiadas como con respuestas libres?**

```
/app      React Native + TypeScript + Expo SDK 58 (development build, sin Expo Go)
/worker   Cloudflare Worker en TypeScript (proxy hacia Azure Speech/TTS, Workers AI y, opcionalmente, Claude o Gemini)
```

## Arquitectura en una línea por pieza

| Pieza | Qué hace |
|---|---|
| Tarjeta 1 · Nachsprechen | Graba un WAV (PCM 16 kHz mono 16 bit) → `POST /assess-scripted` → Azure Pronunciation Assessment (puntuación por palabra, sílaba y fonema) → palabras de contenido en verde / naranja suave, palabras funcionales en gris + plantilla revisada en alemán (traducción al español solo para pruebas). Panel de calibración: «Evaluar referencia» y «Exportar calibración» (comparte un archivo `.json` con `expo-sharing`) |
| Tarjeta 2 · Nachsprechen offline | Reconocimiento de voz del móvil (`expo-speech-recognition`, en el dispositivo si se puede; «Jetzt sprechen» + vibración cuando el micro está listo) → comparación palabra a palabra con tolerancia Levenshtein ≤ 1 |
| Tarjeta 3 · Freie Antwort | WAV → `POST /assess-open` → transcripción con Azure → cadena de modelos (Workers AI → Claude Haiku opcional → Gemini opcional → respuesta neutral) → elogio + como máximo una corrección. Sin conexión: reconocimiento del móvil y elogio genérico |
| Audio modelo | `POST /tts` → Azure Neural TTS (SSML −10 % / −30 %), MP3 cacheado en R2 y en el móvil. `expo-speech` solo si no hay conexión |
| Panel Debug | JSON crudo, latencia en ms, proveedor de IA usado y fallos, modo online u offline, errores, formato real del WAV |

### Librerías y por qué

| Necesidad | Librería | Motivo |
|---|---|---|
| Grabar WAV PCM 16 kHz mono | `@siteed/audio-studio` (el nuevo nombre de `expo-audio-studio`) | En Android, `expo-audio` usa `MediaRecorder`, que **no puede generar WAV/PCM**. audio-studio usa `AudioRecord` y escribe una cabecera WAV real. Es un módulo de Expo mantenido. |
| Reproducir la grabación | `expo-audio` | Librería oficial; solo se usa para reproducir |
| TTS | Azure Neural TTS vía Worker; `expo-speech` de respaldo | Voz natural por personaje; sin conexión, voz del móvil a 0.85 / 0.65 |
| Compartir calibración | `Share` de React Native | Menú de compartir de Android sin dependencia nativa nueva (no hace falta recompilar) |
| Reconocimiento del dispositivo | `expo-speech-recognition` | Detecta si hay reconocimiento en el dispositivo y si el paquete de francés está instalado, y puede lanzar su descarga |
| Normalización y comparación | código propio | Sin dependencias: NFD, apóstrofos, ligaduras y alineación LCS |
| Worker | sin framework, sin zod; `@anthropic-ai/sdk` solo para Claude | Pocas rutas; validación escrita a mano |

### Estructura

```
app/
  App.tsx                      una pantalla: 3 tarjetas + DebugPanel
  src/cards/                   ScriptedOnlineCard, ScriptedOfflineCard, OpenAnswerCard
  src/config/                  appConfig (umbrales y palabras funcionales por defecto) + AppConfigContext (GET /config con caché)
  src/scoring/                 textNormalization, levenshtein, functionWords, wordComparison, attemptHistory (regla de consistencia), referenceCalibration, resultMapping
  src/feedback/                feedbackTemplates (plantillas revisadas, sin cambios), traducción de debug, guidedFeedback, sentencePracticeStore (intentos por frase)
  src/calibration/             almacenamiento y exportación JSON de la calibración
  src/api/workerClient.ts      multipart + X-App-Token + latencia
  src/audio/                   useWavRecorder, useDeviceSpeechRecognition, audioPlayback, microphonePermission
  src/debug/                   registro y panel de depuración
  src/ui/                      componentes visuales
  src/__tests__/               Jest
worker/
  src/index.ts                 router, token, límite diario
  src/azureSpeech.ts           REST de audio corto + Pronunciation-Assessment
  src/wavFormat.ts             comprueba que el WAV es 16 kHz/mono/16 bit (y lo devuelve en el debug)
  src/azureTextToSpeech.ts     SSML, voces y síntesis (MP3 para reproducir, WAV para calibrar)
  src/remoteAppConfig.ts       configuración que sirve GET /config
  src/providerUsage.ts         contador diario por proveedor en KV (límites propios)
  src/languageModels/          Workers AI, Claude, Gemini, cadena con timeout y reintento, prompt, validación
  scripts/evalPrompt.mjs       npm run eval:prompt [-- --model=@cf/…] (9 casos contra el proveedor real)
  test/                        Vitest
```

Para calibrar sin compilar: los umbrales y las palabras funcionales llegan por `GET /config`. Se cambian con la variable `APP_CONFIG_OVERRIDES` del Worker (JSON, p. ej. `{"thresholds":{"weakWordAccuracy":55}}`) y la app los guarda en caché. Los valores por defecto están en `app/src/config/appConfig.ts` y `worker/src/remoteAppConfig.ts`. Las plantillas están en `app/src/feedback/feedbackTemplates.ts`.

### Rutas del Worker

Todas, salvo `/health`, exigen la cabecera `X-App-Token`.

| Ruta | Para qué |
|---|---|
| `GET /health` | comprobación |
| `POST /assess-scripted` | evaluación de pronunciación (puntuaciones por fonema sin nombre; campo opcional `includeRawAzure=1` devuelve la respuesta cruda de Azure para depurar) |
| `POST /assess-open` | respuesta libre: Azure STT + cadena de modelos; devuelve `languageModelProvider`, `languageModelMs` y `providerFailures`. Con «Lies deine Rede vor!» (pregunta fija de la app o `readAloud=1`) compara por sonido y, por debajo de `READ_ALOUD_MINIMUM_SIMILARITY`, responde «Ich habe dich nicht gut verstanden – versuch es noch einmal.» sin modelo |
| `POST /tts` | `{text, voice: "claire"|"narrator", speed: "normal"|"slow", format: "mp3"|"wav"}` → audio; caché en R2 (`X-Cache: HIT/MISS`) |
| `GET /config` | umbrales, palabras funcionales y voces |
| `GET /usage?days=7` | llamadas por día y proveedor (Workers AI, Claude, Gemini, TTS) |
| `GET /tts-voices` | voces fr-FR disponibles en tu región de Azure |
| `POST /eval-prompt?provider=` | ejecuta los 9 casos de evaluación del prompt (`&model=@cf/…` para probar otro modelo de Workers AI) (lo usa `npm run eval:prompt`) |

---

## App real (`app/`)

```
app/
  app/                 pantallas (expo-router): index (inicio), lesson/[lessonId], challenge/[lessonId], review, settings, ai-practice
  src/content/         sincronización (manifiesto, SHA-256, activación todo o nada) y carga de lecciones
  src/navigation/      barra inferior y aspecto de la barra de título
  src/lesson/          motor de lección: pasos, progreso, pantallas de cada componente
  src/practice/        práctica oral: scoring y plantillas del spike, Nachsprechen, Katrins Satz, Freie Antwort
  src/miniGames/       Satz bauen, Multiple Choice, Zuordnen, Hören und wählen
  src/audio/           grabación WAV, reconocimiento del móvil (del spike, sin cambios), reproducción
  src/persistence/     SQLite con migraciones (progreso, ajustes)
  src/i18n/de.ts       TODOS los textos de la interfaz (solo alemán)
  src/dictionary/      diccionario francés → alemán (tocar una palabra), ejemplos y «Meine gemerkten Wörter»
  src/debug/           modo debug oculto en español (7 toques en la versión, en Einstellungen)
```

- `app/.env` (no se sube): `EXPO_PUBLIC_WORKER_URL` y `EXPO_PUBLIC_APP_SHARED_TOKEN` (ver `app/.env.example`).
- Contenido: la app lo descarga del Worker (`/content/…`) en el primer arranque y después funciona offline. Los archivos se guardan por hash; una versión nueva solo se activa cuando todo está descargado y verificado.
- Tests: `npm run test:app` y `npm run typecheck:app` desde la raíz.
- Compilar e instalar (móvil conectado por USB): `cd app` y `npx expo run:android --device`. La app nueva (`com.franzoesischentdecken.app`) convive con la del spike.
- ⚠️ Las dos apps de desarrollo (la nueva y la del spike) se conectan al **mismo Metro** (puerto 8081). Si abres la del spike con Metro de `app/` en marcha, carga el código nuevo sin sus módulos nativos y aparece `Cannot find native module 'ExpoApplication'` / `'ExpoClipboard'` (y avisos «missing the required default export»). Solución: abre «Französisch entdecken», no la del spike; si ya no la necesitas en el móvil: `adb uninstall com.franzoesischentdecken.spike`.
- `react-native-reanimated` y `react-native-gesture-handler` están excluidos del autolinking (`expo.autolinking.exclude` en `app/package.json`): expo-router los instala como dependencias opcionales, la app no los usa (solo usa la pila nativa) y su código C++ alarga las rutas de compilación.

### Windows: rutas de más de 260 caracteres (una sola vez)

El código C++ generado por React Native (safe-area-context, screens, svg) produce rutas de más de 260 caracteres. El `ninja` 1.10 de la CMake 3.22.1 del SDK no las admite. Hace falta:

1. Activar las rutas largas de Windows (PowerShell **como administrador**, y reiniciar después):
   ```powershell
   New-ItemProperty -Path "HKLM:\SYSTEM\CurrentControlSet\Control\FileSystem" -Name "LongPathsEnabled" -Value 1 -PropertyType DWORD -Force
   ```
2. Instalar una CMake más nueva: Android Studio → *Settings* → *Languages & Frameworks* → *Android SDK* → pestaña *SDK Tools* → marca *Show Package Details* → en *CMake*, la versión 3.31.x o superior → *Apply*.
3. Indicar esa CMake en `app/android/local.properties` (archivo local, no se sube), con la versión que hayas instalado:
   ```
   sdk.dir=C:/Users/<usuario>/AppData/Local/Android/Sdk
   cmake.dir=C:/Users/<usuario>/AppData/Local/Android/Sdk/cmake/4.1.2
   ```

### Repaso, ajustes y copia de seguridad (Hito 4)

- **Leitner de 4 cajas** (`app/src/review/leitner.ts`, lógica pura con tests): intervalos 1 / 3 / 7 / 21–30 días; correcta sin ayuda sube, con pista se queda, incorrecta baja (mínimo 1). A la caja 4 solo se llega **diciéndolo** (PRD 3.3). Los elementos entran al terminar una lección (caja 1, primer repaso al día siguiente) o al superar «Das kann ich schon» (caja 2).
- **Repaso diario** (resumen en `app/app/(tabs)/review.tsx`, tarjetas en `app/app/review-session.tsx`): cuatro tipos que se alternan (significado, elegir el francés, decirlo desde el alemán, escuchar y repetir); tope diario según el ritmo (entspannt 12, zügig 20 — nunca más de 20); después de días sin usar, primero la caja 1 y lo que más ha esperado.
- **«Weiter» bloqueado** (`app/src/lesson/lessonSteps.ts`): hasta responder las preguntas o hacer el ejercicio del paso, con el motivo escrito encima del botón. No se bloquean la escena, las palabras, el diálogo ni los pasos ya superados; si el micrófono o el reconocimiento fallan, el paso se abre. «Das kann ich schon» sigue siendo la salida voluntaria.
- **Diccionario** (`app/src/dictionary/`): al tocar una palabra francesa se abre una ficha con su significado, hasta dos ejemplos de las lecciones, «Anhören», «Wort merken» y copiar. Funciona sin internet. Cada palabra de `content/` debe estar en `frenchGermanWords.json`; lo comprueba `tools/content-compiler/test/dictionaryCoverage.test.ts`.
- **«Meine gemerkten Wörter»**: las palabras guardadas aparecen arriba en «Mein Wortschatz» (tabla `saved_word`, SQLite v4). Son una lista; no entran en el repaso diario.
- **Navegación**: barra fija abajo con «Lernen», «Wiederholen», «Wörter» y «Mehr» (`app/app/(tabs)/`, dibujada en `app/src/navigation/AppTabBar.tsx`). «Mehr» lleva a «Meine Grammatik», «Mit KI üben» (una página por episodio) y «Einstellungen»; «Alle Episoden» (`app/app/episodes.tsx`, una temporada a la vez) se abre desde «Lernen». Las lecciones y el repaso se abren sin la barra. Atrás vuelve primero a «Lernen».
- **SQLite v2** (`app/src/persistence/migrations.ts`): pasos completados, elementos Leitner e historial de repasos, intentos de habla (sin audio ni transcripción) y registro de errores (últimos 300).
- **Ajustes**: tamaño de letra (Sehr klein / Klein / Normal / Groß / Sehr groß, encima de la escala del sistema), Hörtempo, traducción, ritmo, recordatorio diario (desactivado por defecto, notificación local), «Fehlerbericht senden» (texto por el menú de compartir de Android). Debug: fecha de prueba «+1 Tag» para probar el repaso del día siguiente.
- **Auto Backup**: `app/plugins/withAndroidBackupRules.js` incluye la base SQLite y excluye `files/content/` (se puede volver a descargar y no gasta los 25 MB de cuota). Las grabaciones van a la caché (`recordings/`), que nunca entra en la copia.
- Probar la restauración (con el móvil por USB): `adb shell bmgr backupnow com.franzoesischentdecken.app`, desinstalar, reinstalar y abrir: el progreso vuelve.
- ⚠️ `npx expo prebuild` vuelve a crear `app/android/` y borra `local.properties`: después hay que volver a poner `sdk.dir` y `cmake.dir` (ver «Windows: rutas de más de 260 caracteres» arriba).

### Contenido offline, «Nur über WLAN» y aviso de APK nuevo (Hito 5)

- **Primer arranque**: con conexión, la app descarga el manifiesto y todos los archivos del Episodio 1 (~5,5 MB), comprueba el SHA-256 de cada uno y solo entonces activa la versión (todo o nada; si algo falla, se queda la anterior). Después todo funciona sin internet, salvo la evaluación detallada (Azure) y el modelo de lenguaje, que caen al modo offline del Hito 3.
- **«Nur über WLAN herunterladen»** (Einstellungen → Über die App, desactivado por defecto): sin WLAN, las lecciones nuevas esperan; la pantalla inicial y los ajustes muestran el tamaño pendiente y el botón «Trotzdem jetzt laden».
- **Aviso de APK nuevo**: cada manifiesto lleva `latestAppVersion`, `minAppVersion` y `apkDownloadUrl` (de `content/release.json`). App < `latestAppVersion` → aviso amable en la pantalla de inicio que se puede ocultar con «Später» (por versión). App < `minAppVersion` → el contenido nuevo **no se activa**, las lecciones que ya están en el móvil siguen funcionando y aparece un aviso fijo con instrucciones paso a paso en alemán. El enlace solo se ofrece si empieza por `https://`; sin enlace, el aviso dice que pregunte a quien le instaló la app.
- La app guarda la última información de versión vista (`files/content/release-info.json`), así el aviso también aparece sin conexión.
- Una lección o un repaso en curso no cambian si se activan lecciones nuevas en segundo plano (`ContentSnapshotProvider`); al volver al inicio aparece «Neue Lektionen sind da».

### APK release firmado (Hito 5)

El APK para la persona se firma con **tu propia clave** (no con la de depuración). La clave y las contraseñas **no** van al repositorio: `app/plugins/withReleaseSigning.js` las lee de las propiedades de Gradle. Sin ellas, `assembleRelease` se detiene con un mensaje claro.

**1. Crear la keystore (una sola vez)**, fuera del repositorio (`keytool` viene con el JDK 17):

```powershell
New-Item -ItemType Directory -Force "$env:USERPROFILE\franzoesisch-keystore"
```

```powershell
keytool -genkeypair -v -storetype PKCS12 -keystore "$env:USERPROFILE\franzoesisch-keystore\franzoesisch-release.jks" -alias franzoesisch -keyalg RSA -keysize 4096 -validity 36500
```

Pide una contraseña (en PKCS12, la de la clave es la misma) y unos datos (nombre, etc.; puedes poner solo tu nombre).

⚠️ **Haz dos copias de seguridad** del archivo `.jks` y de la contraseña, en dos sitios distintos (por ejemplo, un USB y tu gestor de contraseñas o una nube cifrada). Si se pierde, **ningún APK nuevo podrá actualizar la app instalada**: habría que desinstalarla, y el progreso solo volvería si Auto Backup lo tenía guardado.

**2. Decirle a Gradle dónde está**: añade estas líneas a `%USERPROFILE%\.gradle\gradle.properties` (créalo si no existe; está fuera del repositorio). Usa barras `/` en la ruta:

```
FRANZ_RELEASE_STORE_FILE=C:/Users/<usuario>/franzoesisch-keystore/franzoesisch-release.jks
FRANZ_RELEASE_STORE_PASSWORD=<contraseña>
FRANZ_RELEASE_KEY_ALIAS=franzoesisch
FRANZ_RELEASE_KEY_PASSWORD=<contraseña>
```

**3. Compilar el APK release** (con `app/.env` completo: la URL del Worker y el token se incrustan al compilar):

```powershell
cd app/android; .\gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a
```

El APK queda en `app/android/app/build/outputs/apk/release/app-release.apk`. Para comprobar con qué clave está firmado:

```powershell
& "$env:LOCALAPPDATA\Android\Sdk\build-tools\<versión>\apksigner.bat" verify --print-certs app/android/app/build/outputs/apk/release/app-release.apk
```

**4. Instalarlo** (móvil por USB):

```powershell
adb install -r app/android/app/build/outputs/apk/release/app-release.apk
```

Si en ese móvil está instalada la build de desarrollo (firmada con la clave de depuración), Android rechaza la actualización (`INSTALL_FAILED_UPDATE_INCOMPATIBLE`). Hay que desinstalarla antes, y **se pierde el progreso de ese móvil**: hazlo antes de que la persona empiece de verdad, y a partir de ahí dale solo APKs release.

```powershell
adb uninstall com.franzoesischentdecken.app
```

Sin PC: copia el APK al móvil (por ejemplo por Drive o por cable), ábrelo y permite «instalar apps desconocidas» para esa app.

**5. Publicar una versión nueva de la app**

1. En `app/app.json`, sube `expo.version` (por ejemplo `1.0.0` → `1.1.0`) y `expo.android.versionCode` (+1; Android no instala un `versionCode` menor o igual).
2. Compila el APK (paso 3) y súbelo a un enlace `https://` de descarga directa que la persona pueda abrir.
3. En `content/release.json`: `latestAppVersion` = la versión nueva y `apkDownloadUrl` = el enlace. Sube `minAppVersion` **solo** si el contenido nuevo necesita la app nueva (por ejemplo, un tipo de ejercicio nuevo): las apps más antiguas no activarán ese contenido.
4. Publica (también sube el manifiesto aunque solo haya cambiado `release.json`):

```powershell
npm run content:build
```

```powershell
npm run content:publish
```

En el siguiente arranque con conexión, la app muestra el aviso.

### Accesibilidad, cierre del episodio y «Mit KI üben» (Hito 6)

- **Toques**: todo lo que se puede tocar mide al menos 48 × 48 dp (`MINIMUM_TOUCH_SIZE`). Los botones y opciones llevan contorno (`controlBorder`, ≥ 3:1), no solo un fondo pálido.
- **Contraste**: `app/src/__tests__/accessibility.test.ts` comprueba con la fórmula WCAG cada color de texto sobre cada fondo en el que aparece (≥ 4,5:1, también el gris de las letras mudas) y los contornos y el arco de liaison (≥ 3:1). Si se cambia un color de `theme.ts` y baja del mínimo, el test falla.
- **Nunca solo el color**: palabras bien dichas con ✓, palabras a mejorar en negrita y subrayadas (con leyenda), letras mudas en gris **y cursiva**, género con (m.)/(f.), respuestas con ✓/✗, opción elegida con ✓.
- **TalkBack (etiquetas en alemán)**: los símbolos decorativos no se leen en voz alta (`accessibilityText.ts`); los botones de lección dicen también el título («Lektion starten: Ankunft in Lyon»); los interruptores dicen qué cambian («Tägliche Erinnerung: An»); las palabras del resultado dicen su estado («Bonjour: gut»); el francés se marca `fr-FR` para que TalkBack lo pronuncie en francés.
- **Cierre del episodio** (`app/app/episode/[episodeId].tsx`): al terminar (o saltar con «Das kann ich schon») la última lección abierta, «Weiter» lleva a «Episode 1 geschafft!» con «Du kannst jetzt: …» (de `closingCanDoGerman` del contenido), y botones para el repaso y «Mit KI üben». En la pantalla de inicio: «x von y Lektionen geschafft» y, al terminar, «Rückblick ansehen».
- **«Mit KI üben»**: pasos en alemán, el texto del episodio (seleccionable), «Text kopieren» (con aviso para TalkBack y mensaje si falla) y «Text teilen» (menú de compartir de Android, para enviarlo directamente a la app de IA). La app no envía nada a ninguna IA.

## Checklist final de prueba en el móvil

Prepara: contenido publicado (`npm run content:publish`), la app nueva instalada (no la del spike) y, para la prueba del día siguiente, el modo debug (7 toques en la versión, en Einstellungen).

1. **Episodio 1 entero online**: con WLAN, haz todas las lecciones en orden. Al terminar la última, «Weiter» → «Episode 1 geschafft!» con «Du kannst jetzt: …». Prueba «Mit KI üben» → «Text kopieren» y pégalo en una app; «Text teilen» abre el menú de Android.
2. **Repetir una lección en modo avión**: activa el modo avión, abre una lección ya hecha («Noch einmal»): audio, imágenes, minijuegos y práctica oral funcionan (la evaluación usa el reconocimiento del móvil, sin el detalle de Azure).
3. **Cerrar a mitad de lección y retomar**: en el paso 3–4 de una lección, cierra la app desde «Recientes». Al abrirla, la lección dice «Angefangen – hier geht es weiter» y «Weitermachen» vuelve al paso siguiente al último terminado.
4. **Repaso del día siguiente**: Einstellungen → modo debug → «Testdatum +1 Tag». En el inicio aparece «Wiederholen (n)»; haz el repaso. Después, «Heute» para volver a la fecha real.
5. **Tamaño de letra**: Einstellungen → Schriftgröße «Sehr groß»: los textos crecen, nada se corta y los botones siguen siendo cómodos. Prueba también con «Schriftgröße» y «Anzeigegröße» de Android al máximo (320 dp de ancho, letra × 1,3): así lo usa la alumna.
6. **TalkBack (opcional)**: activa TalkBack y recorre el inicio y una lección: todo se lee en alemán (el francés, con voz francesa) y no se leen símbolos sueltos.

## 1. Azure Speech, recurso gratuito (F0)

1. Entra en <https://portal.azure.com> (una cuenta gratuita sirve).
2. **Create a resource**, busca **Speech** (Azure AI services → *Speech service*) y pulsa **Create**.
3. Rellena:
   - *Resource group*: crea uno, por ejemplo `franzoesisch-spike`.
   - *Region*: **West Europe** (o la más cercana). Pronunciation Assessment está disponible para `fr-FR`.
   - *Name*: por ejemplo `franzoesisch-speech`.
   - *Pricing tier*: **Free F0** (5 horas de audio al mes).
4. Cuando termine de crearse, ve a **Keys and Endpoint** y copia **KEY 1** y **Location/Region** (por ejemplo `westeurope`).
5. Opcional: si tu recurso tiene un subdominio propio (`https://<nombre>.cognitiveservices.azure.com`), puedes guardarlo como secreto `AZURE_SPEECH_ENDPOINT`. El Worker lo usará en lugar del host regional `https://<region>.stt.speech.microsoft.com`.

> La documentación actual de la API REST de audio corto está en <https://learn.microsoft.com/azure/ai-services/speech-service/rest-speech-to-text-short>. Límites: 60 s de audio, y 30 s con evaluación de pronunciación. La app corta a los 15 s.

## 2. Modelos de lenguaje (coste 0 € por defecto)

**Workers AI (principal, sin clave):** usa el binding `AI` del Worker. Modelo en `vars.WORKERS_AI_MODEL` (por defecto `@cf/meta/llama-3.3-70b-instruct-fp8-fast`: 9/9 en la evaluación, ≈24 Neurons por respuesta; Mistral Small 3.1 sacó 7/9 y gpt-oss-120b 6/9 con timeouts porque es un modelo de razonamiento). En el plan **Workers Free**, si se agota la asignación gratuita diaria, Workers AI devuelve error y la cadena pasa al siguiente proveedor o a la respuesta neutral: no se cobra nada. ⚠️ En el plan **Workers Paid**, el exceso sí se factura; además el Worker tiene su propio tope `WORKERS_AI_DAILY_REQUEST_LIMIT` (200/día).

**Orden de la cadena:** `vars.LANGUAGE_MODEL_CHAIN`, p. ej. `"workersAi"` (por defecto) o `"workersAi,claude,gemini"`. Un proveedor sin clave se salta. Cada uno tiene ~4 s y un reintento si responde 429/503. Si todos fallan, la app recibe un resultado `neutral` y no muestra etiqueta.

**Claude Haiku (opcional, desactivado):** solo con crédito prepago en la Anthropic Console, **sin recarga automática**. Protecciones: `max_tokens` 300, transcripción recortada a 500 caracteres y tope propio `CLAUDE_DAILY_REQUEST_LIMIT` (100/día). Para activarlo: `npx wrangler secret put ANTHROPIC_API_KEY` y añade `claude` a `LANGUAGE_MODEL_CHAIN`.

**Gemini (opcional):** sigue disponible como antes (abajo).

**Idioma y criterio del feedback (tarjeta 3):** el prompt de sistema está en inglés; `praiseGerman` y `correctionGerman` van solo en alemán (francés solo en `correctedSentence` y en el ejemplo citado). El Worker comprueba que no haya español (`germanLanguageCheck.ts`), reintenta una vez y, si vuelve a fallar, usa un elogio neutro fijo. Tres casos: fuera de tema o repetir la pregunta → `isMeaningfulAnswer:false`; en tema con un error → `fast` + corrección; en tema y correcto → `perfekt` (en la duda entre 1 y 2, gana 2). La traducción al español del panel Debug la hace la app (`openAnswerSpanishDebug.ts`) solo para los textos fijos; el texto libre del modelo se marca como tal.

**Comparar modelos:** `npm run eval:prompt -- --model=@cf/openai/gpt-oss-120b` imprime aciertos, tokens y una estimación de Neurons (asignación gratuita: 10.000 Neurons/día).

### Clave de Gemini API (opcional)

1. Entra en <https://aistudio.google.com> e inicia sesión con una cuenta de Google.
2. Ve a **Get API key**, pulsa **Create API key** y cópiala.
3. El modelo por defecto es **`gemini-3.5-flash-lite`**: es Flash estable, del nivel gratuito, y razona lo mínimo, así que tiene baja latencia. Se cambia en `worker/wrangler.jsonc` → `vars.GEMINI_MODEL` (por ejemplo `gemini-3.8-flash`), sin tocar el código. Consulta los modelos actuales en <https://aistudio.google.com/docs/models>.

> ⚠️ **Privacidad:** en el nivel gratuito, Google puede usar el contenido para mejorar sus productos. Solo se envía **la transcripción de texto**, nunca el audio. Si eso no es aceptable, activa la facturación (plan de pago) o cambia de proveedor.

## 3. Desplegar el Worker con wrangler

Desde `worker/`:

```powershell
npm install
npx wrangler login
```

Crea el espacio de nombres KV para el límite diario:

```powershell
npx wrangler kv namespace create RATE_LIMIT_KV
```

Copia el `id` que imprime y pégalo en `worker/wrangler.jsonc`, en lugar de `REPLACE_WITH_YOUR_KV_NAMESPACE_ID`.

**`APP_SHARED_TOKEN`** es una contraseña que te inventas tú. La app la envía en cada petición y el Worker la compara con la suya; así nadie más puede usar tu Worker (y gastar tu cuota de Azure o Gemini) aunque encuentre la URL. No viene de Azure ni de Google: la generas tú, una vez, con este comando de PowerShell, que la imprime y la copia al portapapeles:

```powershell
$tokenBytes = New-Object byte[] 32; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($tokenBytes); $appToken = [Convert]::ToBase64String($tokenBytes); $appToken; $appToken | Set-Clipboard
```

Guárdala en un sitio seguro (por ejemplo tu gestor de contraseñas): la usarás dos veces, en `wrangler secret put APP_SHARED_TOKEN` y en `app/.env` (paso 4).

Guarda los secretos. Cada comando te pide el valor:

```powershell
npx wrangler secret put AZURE_SPEECH_KEY
```

```powershell
npx wrangler secret put AZURE_SPEECH_REGION
```

Opcionales (solo si los añades a `LANGUAGE_MODEL_CHAIN`):

```powershell
npx wrangler secret put GEMINI_API_KEY
```

```powershell
npx wrangler secret put ANTHROPIC_API_KEY
```

Crea el bucket R2 para la caché de TTS (solo guarda los MP3/WAV generados por Azure TTS, nunca audio del usuario):

```powershell
npx wrangler r2 bucket create francais-entdecken-content
```

```powershell
npx wrangler secret put APP_SHARED_TOKEN
```

Despliega y comprueba:

```powershell
npx wrangler deploy
```

```powershell
curl.exe https://franzoesisch-entdecken.<tu-subdominio>.workers.dev/health
```

Debe responder `{"status":"ok"}`. El límite diario está en `vars.DAILY_REQUEST_LIMIT` (300 por defecto); al superarlo, el Worker devuelve HTTP 429.
Comprueba el gasto con `GET /usage` y evalúa el prompt contra el proveedor real con `npm run eval:prompt` (lee `WORKER_URL` y `APP_SHARED_TOKEN` de `tools/.env.local` o, si no, de `spike/app/.env`).
Tests y comprobación de tipos: `npm test` y `npm run typecheck`. Para desarrollo local: copia `.dev.vars.example` a `.dev.vars` y ejecuta `npm run dev`.

**Seguridad:** las claves solo existen como secretos del Worker. El audio del usuario se procesa en memoria y **nunca se guarda**; en R2 solo hay audio generado por TTS. Sin la cabecera `X-App-Token` correcta, el Worker devuelve 401.

## 4. Configurar la app

```powershell
Copy-Item app/.env.example app/.env
```

Edita `app/.env`:

```
EXPO_PUBLIC_WORKER_URL=https://franzoesisch-entdecken-spike.<tu-subdominio>.workers.dev
EXPO_PUBLIC_APP_SHARED_TOKEN=<el mismo valor que APP_SHARED_TOKEN>
```

`.env` está en `.gitignore`. Nota: las variables `EXPO_PUBLIC_*` quedan **dentro del APK**, así que alguien con el APK podría extraer el token. Para una app privada es aceptable, porque el límite diario acota el daño. Si el token se filtra, cámbialo con `wrangler secret put` y recompila.

## 5. Compilar e instalar en un Android físico (local, Windows)

### Preparación (una sola vez)

1. Instala **Android Studio** (<https://developer.android.com/studio>). En *SDK Manager*, instala el SDK Platform más reciente, *Android SDK Build-Tools*, *Platform-Tools* y *Command-line Tools*.
2. Instala un **JDK 17** (por ejemplo Eclipse Temurin 17). El JDK 26 que tienes ahora es demasiado nuevo para Gradle y React Native. Comprueba en la guía de Expo qué versión pide el SDK 58: <https://docs.expo.dev/get-started/set-up-your-environment/?platform=android&device=physical&mode=development-build&buildEnv=local>.
3. Configura las variables de entorno de usuario y abre una terminal nueva:

```powershell
[Environment]::SetEnvironmentVariable('ANDROID_HOME', "$env:LOCALAPPDATA\Android\Sdk", 'User')
```

```powershell
[Environment]::SetEnvironmentVariable('JAVA_HOME', 'C:\Program Files\Eclipse Adoptium\jdk-17.0.x-hotspot', 'User')
```

   Añade `%LOCALAPPDATA%\Android\Sdk\platform-tools` al `Path` de usuario.

4. En el móvil: *Ajustes → Información del teléfono →* toca 7 veces *Número de compilación*. Luego, en *Opciones de desarrollador*, activa la **Depuración USB**. Conéctalo por USB y acepta la huella del PC.

```powershell
adb devices
```

### Development build (para iterar)

```powershell
cd app; npx expo run:android --device --app-id com.franzoesischentdecken.app.dev
```

La build de desarrollo se instala como otra app, «Französisch (Dev)» (`com.franzoesischentdecken.app.dev`, plugin `withDevelopmentApplicationId`), junto a la APK release, sin desinstalar nada; por eso lleva `--app-id`. En Windows, `prebuild` vuelve a crear `android/local.properties` con la CMake más nueva del SDK (plugin `withWindowsCMake`). La primera compilación tarda varios minutos. Instala la app en el móvil y arranca Metro. Los cambios en JS/TS se recargan al instante; solo hay que recompilar si cambian dependencias nativas o `app.json`. Si cambias `.env`, reinicia Metro.

**Episodios en borrador** (solo en esta build, con la etiqueta «Entwurf»): `npm run content:build`, luego `npm run content:serve-drafts` y `adb reverse tcp:8790 tcp:8790`. Detalles en `content/README.md`, «Episodios en borrador». Opcional en `app/.env`: `EXPO_PUBLIC_DRAFT_CONTENT_URL` (por defecto `http://localhost:8790`).

### APK independiente (para dárselo a la persona, sin PC)

```powershell
cd app; npx expo prebuild -p android
```

```powershell
cd app/android; .\gradlew assembleRelease
```

El APK queda en `app/android/app/build/outputs/apk/release/app-release.apk`. Desde el Hito 5, `assembleRelease` exige la keystore propia (ver «APK release firmado (Hito 5)»); sin ella, la compilación se detiene con un mensaje claro. Instalación:

```powershell
adb install -r app/android/app/build/outputs/apk/release/app-release.apk
```

También puedes copiar el APK al móvil y abrirlo, permitiendo «instalar apps desconocidas». Los valores de `.env` se incrustan en el momento de compilar.

## 6. Probar el modo offline

1. Con conexión, abre la **Tarjeta 2**. La línea «Erkennung:» indica si el reconocimiento se hace **en el dispositivo** o **en la nube (Google)**.
2. Si dice «Cloud», pulsa **«Französisch offline laden»** (Android 13+). En Android 13 se abre un diálogo; en Android 14+ la descarga se programa sola. También se puede descargar en *Ajustes → Google → … → Reconocimiento de voz en el dispositivo → Añadir idioma → Français (France)*. El nombre del menú varía según el fabricante.
3. Pulsa **«Erkennung prüfen»** hasta que ponga «auf dem Gerät ✓».
4. Activa el **modo avión**:
   - **Tarjeta 1**: muestra un mensaje amable («Die Online-Prüfung ist gerade nicht erreichbar…»), y el Debug muestra `network`.
   - **Tarjeta 2**: funciona igual si el paquete de francés está instalado. Si no, muestra «Die Spracherkennung braucht hier Internet…».
   - **Tarjeta 3**: el primer intento falla por red y la tarjeta cambia sola a modo offline («Keine Internetverbindung…»). Al repetir, transcribe en el móvil, elogia si hay al menos 2 palabras y muestra la respuesta de ejemplo.
5. Requisitos del reconocimiento en el dispositivo: Android 13+ y un servicio de Google (`com.google.android.tts` o `com.google.android.as`). Algunos Samsung o Xiaomi usan otro servicio por defecto; el panel Debug muestra cuál se usa.
6. **Panel Debug del reconocimiento:** cada intento muestra `recognitionEvents` (start, speechstart, speechend, result interim/final, nomatch, error, end con milisegundos), `transcriptSource` (`final`, `interim` o `none`), `peakVolume` y la latencia de `speechend` al resultado. Si el reconocedor termina con `nomatch` pero hubo resultados parciales, se usa el último parcial.
7. **Experimentos de reconocimiento:** la configuración base es mínima (`fr-FR`, en el dispositivo, resultados parciales, sin extras de silencio ni vibración). Para volver a probar mejoras **de una en una**, cambia a `true` una sola clave de `RECOGNITION_EXPERIMENTS` en `app/src/audio/useDeviceSpeechRecognition.ts` (`sendSilenceExtras`, `vibrateWhenReady`) y compara el log de eventos. El valor activo aparece en el Debug (`usedExperiments`).

### Limitación: fonemas en fr-FR
Azure solo devuelve **nombres** de fonema (IPA/SAPI), sílabas por fonema y `NBestPhonemes` para **en-US** (SAPI también zh-CN). En fr-FR el campo `Phoneme` llega vacío; solo hay puntuación, posición y duración. Por eso la exportación de calibración guarda por palabra `phonemes: {positionInWord, accuracyScore}[]` y `syllables: {grapheme, accuracyScore}[]` (las sílabas sí traen el grafema, p. ej. «vou», «drais»).

---

## 7. Checklist de prueba manual del spike

Anota los resultados en el móvil real, con Wi-Fi, con 4G y en modo avión. La latencia aparece en el panel Debug (`… ms`), junto con `serverTimings` (Azure y LLM) en el JSON.

### Latencia (objetivo < 3 s, medida del final de la grabación a la respuesta)
- [ ] Tarjeta 1 con Wi-Fi: 5 intentos → latencia ____ / ____ / ____ / ____ / ____ ms
- [ ] Tarjeta 1 con 4G: 5 intentos → ____ ms de media
- [ ] Tarjeta 3 con Wi-Fi (Azure + Gemini): 5 intentos → ____ ms de media (`azureMs` ____, `languageModelMs` ____)
- [ ] Tarjeta 2 (dispositivo): ____ ms desde que termina de hablar
- [ ] El Debug muestra `audioFormat` = 16000 Hz / 1 canal / 16 bit en cada envío

### ¿Coincide el resultado con lo que oye un humano?
- [ ] Frase dicha bien, despacio → `perfekt`, y el oyente está de acuerdo
- [ ] «voudrais» pronunciado como «voudré» o «vudré» → `fast`, y la palabra a mejorar es «voudrais»
- [ ] Omitir «une» → `fast`, y «une» aparece en naranja
- [ ] Decir solo «une baguette» → `nochmalZusammen`
- [ ] 10 intentos de la persona real: ¿en cuántos coincide la etiqueta con la opinión del oyente? ____ / 10
- [ ] Si Azure es demasiado estricto o demasiado blando, ajusta `minimumGoodWordAccuracy` (80) y repite

### Respuestas libres alternativas (todas deben aceptarse)
- [ ] «Ce soir, je mange du riz avec un œuf.» → perfekt
- [ ] «Je ne mange rien, je n'ai pas faim.» → aceptada
- [ ] «Des pâtes !» → aceptada (sin pedir un verbo)
- [ ] «Je ne sais pas encore.» → aceptada
- [ ] Algo sin relación («Il fait beau.») → `nochmalZusammen`, con un mensaje amable

### Un error claro se detecta con amabilidad
- [ ] «Ce soir, je manger du riz» → `fast`; la corrección menciona «mange»; `correctedSentence` es SU frase corregida, no la de ejemplo
- [ ] «Ce soir je mange de la riz» → como mucho una corrección («du riz»)
- [ ] Nunca aparecen «falsch», notas ni porcentajes
- [ ] El primer mensaje siempre elogia algo concreto
- [ ] Tras 3 intentos en la misma tarjeta aparece «Weiter» con un elogio

### Modo avión
- [ ] Tarjeta 1: un mensaje amable, sin bloqueos ni errores técnicos
- [ ] Tarjeta 2: funciona con el paquete offline; sin él, un mensaje claro
- [ ] Tarjeta 3: cambia a offline y da un elogio genérico + el ejemplo + la línea de aviso de que hace falta internet
- [ ] El TTS («Anhören») funciona offline (mira «TTS» en el Debug)

### Acento alemán
- [ ] La «r» alemana o gutural en «voudrais» y «baguette»: ¿Azure la penaliza demasiado?
- [ ] «u» frente a «ou» (une/vous): ¿se detecta la diferencia?
- [ ] La «s» final pronunciada («vous plaîtS»): ¿cómo lo trata Azure?
- [ ] El reconocimiento del dispositivo con acento fuerte: ¿transcribe «s'il vous plaît» correctamente?
- [ ] Una persona germanoparlante real de unos 55 años: ¿el feedback le resulta motivador? ¿Entiende los botones?

---

## Riesgos conocidos y decisiones

- **Formato de la respuesta de Azure:** la documentación REST muestra las puntuaciones directamente en cada palabra; los ejemplos del SDK las anidan en `PronunciationAssessment`. El Worker acepta ambas formas (está cubierto por tests).
- **Gemini `responseJsonSchema`:** se envía un JSON Schema estándar. Si la API lo rechaza (HTTP 400), el Worker reintenta una vez solo con `responseMimeType: application/json`. Si aun así falla o el JSON no es válido, la usuaria recibe un elogio genérico con `resultType: "fast"`, nunca un error. El motivo aparece en `languageModelProblem`, en el panel Debug.
- **Límite con KV:** KV no tiene incremento atómico, así que el límite de 300 al día es aproximado. Para el spike basta.
- **Permiso de micrófono:** Android no permite traducir su diálogo del sistema; la app muestra antes una explicación en alemán.
- **Añadir otro LLM:** implementa `FeedbackLanguageModel` (`worker/src/languageModel/feedbackLanguageModel.ts`) y selecciónalo en `createFeedbackLanguageModel.ts`. La validación y el feedback de respaldo son comunes a todos los proveedores.
