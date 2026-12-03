# Französisch entdecken — spike de práctica oral

Prototipo desechable que responde a una pregunta: **¿funciona de forma fiable y rápida en un Android real la evaluación de la práctica oral, tanto con frases guiadas como con respuestas libres?**

```
/app      React Native + TypeScript + Expo SDK 58 (development build, sin Expo Go)
/worker   Cloudflare Worker en TypeScript (proxy hacia Azure Speech y Gemini)
```

## Arquitectura en una línea por pieza

| Pieza | Qué hace |
|---|---|
| Tarjeta 1 · Nachsprechen | Graba un WAV (PCM 16 kHz mono 16 bit) → `POST /assess-scripted` → Azure Pronunciation Assessment → palabras en verde / naranja suave + plantilla de feedback en alemán |
| Tarjeta 2 · Nachsprechen offline | Reconocimiento de voz del móvil (`expo-speech-recognition`, en el dispositivo si se puede) → comparación palabra a palabra en la app |
| Tarjeta 3 · Freie Antwort | WAV → `POST /assess-open` → transcripción con Azure → Gemini (JSON estricto, validado) → elogio + como máximo una corrección. Sin conexión: reconocimiento del móvil y elogio genérico |
| Panel Debug | JSON crudo, latencia en ms, modo online u offline, errores, formato real del WAV |

### Librerías y por qué

| Necesidad | Librería | Motivo |
|---|---|---|
| Grabar WAV PCM 16 kHz mono | `@siteed/audio-studio` (el nuevo nombre de `expo-audio-studio`) | En Android, `expo-audio` usa `MediaRecorder`, que **no puede generar WAV/PCM**. audio-studio usa `AudioRecord` y escribe una cabecera WAV real. Es un módulo de Expo mantenido. |
| Reproducir la grabación | `expo-audio` | Librería oficial; solo se usa para reproducir |
| TTS | `expo-speech` | fr-FR, velocidad 1.0 y 0.8 |
| Reconocimiento del dispositivo | `expo-speech-recognition` | Detecta si hay reconocimiento en el dispositivo y si el paquete de francés está instalado, y puede lanzar su descarga |
| Normalización y comparación | código propio | Sin dependencias: NFD, apóstrofos, ligaduras y alineación LCS |
| Worker | sin framework, sin zod | 3 rutas y un esquema de 5 campos; validación escrita a mano |

### Estructura

```
app/
  App.tsx                      una pantalla: 3 tarjetas + DebugPanel
  src/cards/                   ScriptedOnlineCard, ScriptedOfflineCard, OpenAnswerCard
  src/scoring/                 textNormalization, wordComparison, feedbackThresholds, resultMapping
  src/feedback/                feedbackTemplates, feedbackMessageBuilder, useAttemptTracker
  src/api/workerClient.ts      multipart + X-App-Token + latencia
  src/audio/                   useWavRecorder, useDeviceSpeechRecognition, audioPlayback, microphonePermission
  src/debug/                   registro y panel de depuración
  src/ui/                      componentes visuales
  src/__tests__/               Jest
worker/
  src/index.ts                 router, token, límite diario
  src/azureSpeech.ts           REST de audio corto + Pronunciation-Assessment
  src/wavFormat.ts             comprueba que el WAV es 16 kHz/mono/16 bit (y lo devuelve en el debug)
  src/languageModel/           interfaz FeedbackLanguageModel, Gemini, prompt, validación
  test/                        Vitest
```

Para calibrar sin tocar el código: los umbrales están en `app/src/scoring/feedbackThresholds.ts` y los textos en `app/src/feedback/feedbackTemplates.ts`.

---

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

## 2. Clave de Gemini API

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

```powershell
npx wrangler secret put GEMINI_API_KEY
```

```powershell
npx wrangler secret put APP_SHARED_TOKEN
```

Despliega y comprueba:

```powershell
npx wrangler deploy
```

```powershell
curl.exe https://franzoesisch-entdecken-spike.<tu-subdominio>.workers.dev/health
```

Debe responder `{"status":"ok"}`. El límite diario está en `vars.DAILY_REQUEST_LIMIT` (300 por defecto); al superarlo, el Worker devuelve HTTP 429.
Tests y comprobación de tipos: `npm test` y `npm run typecheck`. Para desarrollo local: copia `.dev.vars.example` a `.dev.vars` y ejecuta `npm run dev`.

**Seguridad:** las claves solo existen como secretos del Worker. El audio se procesa en memoria y **nunca se guarda**. Sin la cabecera `X-App-Token` correcta, el Worker devuelve 401.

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
cd app; npx expo run:android --device
```

La primera compilación tarda varios minutos. Instala la app en el móvil y arranca Metro. Los cambios en JS/TS se recargan al instante; solo hay que recompilar si cambian dependencias nativas o `app.json`. Si cambias `.env`, reinicia Metro.

### APK independiente (para dárselo a la persona, sin PC)

```powershell
cd app; npx expo prebuild -p android
```

```powershell
cd app/android; .\gradlew assembleRelease
```

El APK queda en `app/android/app/build/outputs/apk/release/app-release.apk`. La plantilla lo firma con la clave de depuración, lo que basta para instalarlo de forma privada:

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
