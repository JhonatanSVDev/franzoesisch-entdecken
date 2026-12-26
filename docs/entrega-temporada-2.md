# Entrega: temporada 2 «Leben in Lyon» (Episodios 7–12) y app 1.3.0 – 1.3.4

**Publicada el 21 de diciembre de 2026** en `content/v4` (versión de contenido `2375053dd3`, 5272 archivos): los Episodios 7–12 pasaron la revisión nativa, tienen audio y la APK 1.3.0 los descarga sola. La alumna recibe directamente la **APK 1.3.4** (correcciones de la demo, el mensaje de bienvenida de Navidad y la descarga que sigue en segundo plano, ver abajo; se instala encima de cualquier versión anterior y conserva el progreso). Su 1.2.1 ya muestra el aviso «neue Version 1.3.0»; tras volver a construir y publicar con `release.json` en 1.3.1 (paso A.6), el aviso dirá 1.3.1. Lo que sigue describe el camino hasta aquí.

| Qué | Dónde |
|---|---|
| Contenido (24 lecciones) | `content/episodes/ep07` … `ep12` |
| **Para el revisor** (enviar) | `docs/instructivo-revisor-nativo-temporada-2.md`, `docs/guiones-revision-ep07-12.md`, `content/markup-report.md` y los 6 `REVIEW.md` |
| Guiones con códigos por frase | `docs/guiones-revision-ep07-12.md` (`npm run content:review-scripts`) |
| Preguntas para el revisor | `content/episodes/ep07…ep12/REVIEW.md` y los comentarios «REVISAR» de los YAML |
| Informe de marcado | `content/markup-report.md` (`npm run content:markup-report`): solo hay que revisar las formas «★ nueva» |
| Formas ya aprobadas (Ep. 1–6) | `content/markup-approved-forms.json` |
| Formato del contenido | `content/README.md` |

Coste: 0 €. Nada de esto usa el bucket `bodyli-backups`; el contenido va solo a `francais-entdecken-content`. Ningún secreto nuevo en el repositorio ni en la APK. El audio sigue siendo solo el MP3 del TTS; las grabaciones (también la de «Lies deine Rede vor!») nunca se guardan en el servidor.

---

## Qué cambia

### Contenido y voces

- 6 episodios × 4 lecciones, títulos alemanes confirmados: 7 Es ist kalt! · 8 Heiligabend bei Claire · 9 Ein Tag in Pérouges · 10 Als ich jung war … · 11 Post und Bank · 12 Auf Wiedersehen, Lyon.
- Personajes nuevos con voces de Azure ya existentes (sin HD ni MAI), elegidas al escuchar las muestras: Madame Martin (Vivienne), Karim (Jérôme), Julien (Rémy), Léa (Coralie), la vendedora (Céleste), Bernadette (Joséphine), Monsieur Petit (Henri), Madame Lefèvre (Coralie) y Noah (Eloise con tono −8 %).
- Reglas que el compilador vigila: nunca una voz principal en un secundario y nunca dos personajes con la misma voz en un episodio. Las voces pueden llevar `voicePitch` (tono) en `characters.json`.

### App 1.3.0 (esquema 5, `content/v4`)

- **8 documentos de Lesen nuevos**: receta, previsión del tiempo, panel turístico, tarjeta o postal a mano, recorte de periódico, tabla de tarifas, chat de grupo y acta de état des lieux.
- **Marcos de Schreiben nuevos**: chat de grupo, tarjeta, postal, diario y discurso. Límite de 500 caracteres en estos (300 en los demás).
- **«Lies deine Rede vor!»** (Ep. 12 L2): tras corregir el discurso, Katrin lo lee en voz alta (hasta 30 s, solo aquí). `/assess-open` lo evalúa con su propio texto, sin emojis, como referencia flexible.
- **«Welcher Zug?»** (Ep. 9 L2): las opciones se ven como un panel de salidas.
- **Contenido más nuevo que la app**: un tipo de documento desconocido se muestra como aviso y un formulario desconocido como mensaje normal, en lugar de bloquear la actualización.
- La app 1.2.x sigue leyendo `content/v3` y solo recibe el aviso de versión nueva.

### App 1.5.1 (aviso de versión nueva sin cerrar la app)

- Hasta la 1.5.0, la app solo preguntaba por versiones nuevas al arrancar desde cero, y Android puede tenerla abierta varios días. Ahora pregunta también al volver a ella, si la última respuesta tiene 3 horas o más (`app/src/content/releaseInfoRefresh.ts`). Solo mira el número de versión: las lecciones no se cambian mientras la app está abierta.
- **Qué trae cada versión**: el aviso muestra «Das ist neu in Version …» con las novedades de las versiones que faltan (las 3 más nuevas como mucho), y Einstellungen → «Was ist neu?» las de las versiones ya instaladas. Los textos están en `content/release.json` (`releaseNotes`, en alemán y sin tecnicismos) y viajan con el manifiesto. **En cada versión nueva hay que añadir los suyos**: `appVersion.test.ts` falla si faltan. Las APK anteriores a la 1.5.1 no los muestran, pero siguen avisando igual. Por eso, después de actualizar, el inicio explica una vez lo nuevo («Deine App ist aktualisiert.», hasta «Alles klar»): a quien viene de la 1.3.4, la 1.4.0, la 1.5.0 y la 1.5.1; después, solo cada versión nueva. En una instalación nueva no sale.
- Versión 1.5.1 (versionCode 12).

### App 1.5.0 (notificación de versión nueva)

- **Notificación cuando hay una APK nueva**: Android despierta la app más o menos una vez al día (`expo-background-task`), consulta el manifiesto y muestra una notificación local, una sola vez por versión. Sin servicio de push ni servidor nuevo: 0 €. Al tocarla se abre el inicio con las instrucciones.
- No sale si la app está en uso, si ya se pulsó «Später» para esa versión o si no hay permiso de notificaciones. El aviso del inicio sigue siendo lo seguro: el ahorro de batería (Huawei sobre todo) puede retrasar o impedir la consulta.
- **Verla a mano**: modo de prueba → «Versionshinweis testen» y salir de la app; hace falta que en el servidor haya una versión más nueva.
- Módulos nativos nuevos: `expo-background-task` y `expo-task-manager`. La app arranca ahora desde `app/index.ts`, para que la tarea exista también sin pantalla.
- Versión 1.5.0 (versionCode 11). Quien tiene la 1.4.0 o anterior se entera por el aviso del inicio; la notificación sirve a partir de la siguiente versión.

### App 1.4.0 (barra inferior, diccionario y lista de palabras)

- **Barra fija abajo**: Lernen, Wiederholen (con el número de tarjetas de hoy), Wörter y Mehr (Grammatik, «Mit KI üben», Einstellungen). «Alle Episoden» muestra una temporada a la vez.
- **Diccionario francés → alemán sin conexión**: tocar una palabra abre su ficha con significado, ejemplos, «Anhören», «Wort merken» y copiar. ⚠️ Los significados todavía no los ha revisado una persona nativa.
- **«Meine gemerkten Wörter»** en «Mein Wortschatz» (SQLite v4, tabla nueva `saved_word`; el progreso se conserva).
- **«Weiter» bloqueado** hasta responder las preguntas o hacer el ejercicio del paso; «Das kann ich schon» sigue permitiendo saltar.
- **Cinco tamaños de letra**, y pantallas adaptadas a la letra y la visualización de Android al máximo (P20 Lite: 320 dp, × 1,3).
- Versión 1.4.0 (versionCode 10); `content/release.json` dice 1.4.0. No vuelvas a publicar el contenido hasta que el APK 1.4.0 esté en la carpeta de Drive: el aviso de versión nueva sale en cuanto se publica.

### App 1.3.4 (permiso de notificaciones al principio)

- Al abrir la app por primera vez, Android pregunta si puede mostrar notificaciones (Android 13 o superior), para que se vea el progreso de la descarga mientras se usan otras apps. La descarga empieza a la vez, sin esperar la respuesta. Se pregunta una sola vez (`hasAskedForNotificationsAtStart`), también a quien ya tenía la app; si dice que no, la descarga sigue igual, pero sin notificación visible.
- Versión 1.3.4 (versionCode 9); `content/release.json` dice 1.3.4.

### App 1.3.3 (descarga en segundo plano; bienvenida de 15 s)

- **La descarga sigue en otras apps**: mientras se bajan archivos, un servicio en primer plano de Android (tipo `dataSync`, módulo local `app/modules/download-keep-alive`) muestra la notificación «Lektionen werden geladen – 1234 von 5272 Dateien» y mantiene viva la app, su red y la CPU (wake lock, como mucho 1 h). Se quita al terminar, al fallar o sin conexión. La pantalla de carga dice «Du kannst inzwischen eine andere App benutzen – das Laden geht weiter.» Si Android rechaza el servicio, la descarga sigue como antes, mientras la app está abierta.
- **Una descarga interrumpida se reanuda**: antes, al arrancar, la sincronización borraba todo lo que no era de la versión activa, también lo ya descargado de la versión nueva, y empezaba de cero. Ahora solo borra lo que no pertenece ni a la versión activa ni a la del servidor (nada si no hay conexión), y el contador sigue donde se quedó («3120 von 5272»). Cada archivo se reintenta tras un error de red (2 s y 5 s; un 404 no se reintenta). Al volver a la app después de un fallo, la descarga continúa sola.
- El mensaje de bienvenida espera **15 segundos** («Noch 15 Sekunden …»).
- Versión 1.3.3 (versionCode 8); `content/release.json` dice 1.3.3.

### App 1.3.2 (mensaje de bienvenida de Navidad)

- Al abrir la app aparece una sola vez, a pantalla completa, «Frohe Weihnachten! 🎄» con un texto corto en alemán: para qué es la app (practicar francés, el día a día en Lyon, hablar) y dónde están las guías de «Mit KI üben»; termina con «Joyeux Noël et bon courage !». El texto está en `app/src/i18n/de.ts` (`welcome`).
- El botón cuenta «Noch 15 Sekunden …» … «Noch 1 Sekunde …» y solo después dice «Los geht’s!»; Atrás tampoco lo cierra antes. Se guarda como visto (`hasSeenWelcomeMessage`) al tocar «Los geht’s!»: si la app se cierra durante la espera, vuelve a salir. También lo ve quien ya tenía la app.
- Versión 1.3.2 (versionCode 7); `content/release.json` dice 1.3.2. El contenido no cambia.

### App 1.3.1 (correcciones tras la demo de la 1.3.0)

El contenido de `content/v4` no cambia; el Worker se redesplegó el 21 de diciembre de 2026 (versión `fd95d416`).

- **Lesen, traducción**: la tarjeta de una palabra tocada aparece fija en la parte de abajo de la pantalla (antes quedaba bajo el documento, fuera de la vista en los textos largos). Se cierra con «Schließen», tocando fuera o con Atrás.
- **Lesen, texto corrido** (`newspaperClipping`, `infoPanel`, `handwrittenCard` —tarjeta o postal— y `notice`): las líneas sueltas se unen y solo la línea en blanco separa párrafos. Mantienen su línea: el primer bloque (título y subtítulo, cabecera, lugar y fecha, saludo), titulares, listas, columnas, líneas «Etiqueta : texto», saludos, despedidas cortas («Bises,») y la firma. En los demás documentos solo se une una línea que empieza en minúscula tras una coma o una palabra en minúscula (el prospecto del Ep. 4).
- **État des lieux**: en una pantalla estrecha (menos de 170 dp por columna, contando el tamaño de letra de la app y de Android) cada habitación es una tarjeta con «État : …» y «Observations : …»; en una tablet sigue siendo una tabla. Las tablas reparten el ancho según la palabra más larga de cada columna y, si una palabra aun así no cabe, Android la corta con guion.
- **Inicio**: «1 Übungstag» / «2 Übungstage» en las tres frases de la racha.
- **Schreiben, bloques de ayuda**: un bloque que empieza con mayúscula después de un texto que acaba en palabra recibe «. » delante («… personne. Je suis tellement contente …»). Tras «. ! ? : …», coma o punto y coma no se añade nada.
- Versión 1.3.1 (versionCode 6); `content/release.json` dice 1.3.1.

### Worker (21 de diciembre de 2026, para «Lies deine Rede vor!»)

- La lectura se reconoce por la pregunta fija de la app (también desde la APK 1.3.0) o por el campo `readAloud=1`.
- Compara por cómo suena, no por la ortografía: los finales -é/-ée/-és/-ées/-er/-ez y -ais/-ait/-aient cuentan como el mismo sonido y se descarta cualquier corrección que no cambie el sonido («arrivé» ↔ «arrivée»).
- Si la transcripción se parece poco al texto (menos de `READ_ALOUD_MINIMUM_SIMILARITY`, 0,35 por defecto en `wrangler.jsonc`), no se evalúa y responde «Ich habe dich nicht gut verstanden – versuch es noch einmal.», sin llamar al modelo.
- Las correcciones se formulan «Achte auf …» (el prompt lo pide y «Du sollst … sagen» se reescribe).

### Worker (versión 1.3.0)

- Sirve `content/v4`.
- Corta a 600 caracteres la referencia de `/assess-open`.

### Informe de marcado

- Cubre los Ep. 1–12. Las formas de los Ep. 1–6, ya revisadas, figuran como «aprobada»; las que solo aparecen en la temporada 2 llevan «★ nueva»: 302 con letras mudas, 52 liaisons y 46 grupos con género.
- Avisos nuevos: `tou[s]` pronombre, `plu[s]` con el sentido de «más», `mar[s]`, `bu[s]`, `foo[t]` y `week-en[d]`, y `‿` delante de «onze». Resultado actual: 0 avisos y 0 inconsistencias.

---

## A. Pasos manuales para la versión 1.3.0 (en este orden, desde la raíz)

Se pueden hacer antes de la revisión nativa: la temporada 2 sale como «Bald verfügbar».

### 1. Redesplegar el Worker

Hace falta por las rutas de `content/v4` y el tope de 600 caracteres. No hay secretos nuevos.

```powershell
cd worker; npm test
```

```powershell
cd worker; npx wrangler deploy
```

### 2. Compilar el contenido

```powershell
npm run content:build
```

Los Episodios 1–6 ya están en la caché: no gasta Azure. Los borradores salen en `content/build/drafts`, sin audio.

### 3. Build de desarrollo 1.3.0

`app.json` cambió (versión 1.3.0, versionCode 5): hay que regenerar la carpeta nativa y recompilar una vez. No hay módulos nativos nuevos.

```powershell
cd app; npx expo prebuild -p android
```

```powershell
cd app; npx expo run:android --device --app-id com.franzoesischentdecken.app.dev
```

Comprobar la versión nativa: debe decir `versionCode 5` y `versionName "1.3.0"`.

```powershell
Select-String -Path app/android/app/build.gradle -Pattern "versionCode|versionName"
```

### 4. APK release 1.3.0 (y 1.3.1)

Con `app/.env` completo y la keystore en `%USERPROFILE%\.gradle\gradle.properties`:

```powershell
cd app/android; .\gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a
```

El APK queda en `app/android/app/build/outputs/apk/release/app-release.apk`. Se instala encima de la 1.2.1 (misma firma, versionCode mayor) y conserva el progreso. Para la 1.3.4 el comando es el mismo: `build.gradle` debe decir `versionCode 9` y `versionName "1.3.4"` (regenerar con `npx expo prebuild --platform android` si no).

```powershell
adb install -r app/android/app/build/outputs/apk/release/app-release.apk
```

### 5. Publicar en `content/v4`

Hazlo **solo cuando la APK 1.3.0 esté lista para entregar**:

- `release.json` ya dice 1.3.0, así que al publicar, las APK 1.2.x muestran el aviso «neue Version 1.3.0». Siguen funcionando con `content/v3`.
- La primera publicación en `content/v4` sube todo (unos 2530 archivos), porque la carpeta está vacía.
- `content:publish` se niega a subir episodios en borrador.

```powershell
npm run content:publish -- --dry-run
```

```powershell
npm run content:publish
```

### 6. Pasar la APK

Pásala a la persona por Drive o WhatsApp. Desde el 24 de diciembre de 2026 es la **1.3.4**. Para que las APK antiguas anuncien la 1.3.4 en vez de la 1.3.3, vuelve a construir y publicar (`npm run content:build` y después `npm run content:publish`): `release.json` se lee al construir; el audio sale de la caché (0 caracteres de Azure) y solo se suben los manifiestos, porque el contenido no cambió.

---

## B. Checklist en la build de desarrollo

Preparación (tres ventanas de PowerShell, desde la raíz):

```powershell
npm run content:serve-drafts
```

```powershell
adb reverse tcp:8790 tcp:8790; adb reverse tcp:8081 tcp:8081
```

```powershell
cd app; npm start
```

Modo debug: Einstellungen → tocar la versión 7 veces. Sin audio publicado, la app usa la voz del móvil para los borradores.

- [ ] La temporada 2 «Leben in Lyon» aparece con los Episodios 7–12 marcados **«Entwurf»**.
- [ ] Documentos de Lesen (palabras tocables, «Etiqueta : texto» en negrita) y marcos de Schreiben:

  | | L1 | L2 | L3 | L4 |
  |---|---|---|---|---|
  | Ep. 7 | SMS | — | Aviso del portal | Schreiben: chat de grupo (14 miembros) |
  | Ep. 8 | Tarjeta a mano (invitación) | — | Receta (pasos numerados, «Astuce») | Schreiben: tarjeta de felicitación |
  | Ep. 9 | Previsión del tiempo (aviso de hielo) | «Welcher Zug?» (panel de salidas) | Panel turístico de Pérouges | Schreiben: postal con sello |
  | Ep. 10 | Postal de 1978 (fecha y firma a la derecha) | Schreiben: diario | Recorte de periódico (metro de 1978) | Schreiben: tarjeta de felicitación |
  | Ep. 11 | Tarifas de La Poste (tabla, «✓») | Schreiben: formulario web del banco | SMS | Schreiben: correo formal |
  | Ep. 12 | Chat de grupo «Surprise pour Katrin» (9 miembros) | Schreiben: discurso + «Lies deine Rede vor!» | Acta de état des lieux (tablas, firmas) | Schreiben: SMS desde el tren |

- [ ] **«Welcher Zug?»** (Ep. 9 L2): filas oscuras con la hora en ámbar, en el orden del guion. Al acertar, borde y ✓; al fallar, borde discontinuo y ✗. TalkBack lee «Zug um 11:02».
- [ ] **Schreiben largos**: el contador dice «… von 500 Zeichen» en chat de grupo, tarjeta, postal, diario, discurso y correo formal.
- [ ] **«Lies deine Rede vor!»** (Ep. 12 L2, con wifi):
  - escribir el discurso y enviarlo; tras la corrección aparece la tarjeta con su texto;
  - leerlo: la grabación sigue hasta 30 s (en otros ejercicios se corta a los 15 s);
  - la valoración llega sin botón «Weiter» propio, y «Meine Aufnahme» reproduce la grabación;
  - con un emoji (👑) en el texto, no da error.
- [ ] **Cierre del Ep. 12**: el epílogo muestra los dos mensajes seguidos (Monsieur Garnier y Claire) y después la pantalla de fin de temporada. Con «Animationen entfernen» activado en Android, sin animación.
- [ ] **Tema claro y oscuro**, y **letra grande** (Einstellungen): todos los documentos y marcos se leen bien. En las tablas (tarifas, acta), el texto pasa a la línea siguiente dentro de su columna y no se sale de la tarjeta.
- [ ] Mini-juegos de la temporada: Kategorisieren (Ep. 9 L4, Ep. 10 L1–L2), Reihenfolge (Ep. 7 L4, Ep. 10 L4), Zuordnen y Multiple Choice en el resto.
- [ ] Los Episodios 1–6 funcionan como en la 1.2.1.

En la **build de release 1.3.0**:

- [ ] La temporada 2 aparece con sus 6 episodios como **«Bald verfügbar»** y no se pueden abrir.
- [ ] Einstellungen muestra la versión 1.3.0; no aparece el aviso de versión nueva.
- [ ] En un móvil con la 1.2.1, tras el paso A5: aviso «neue Version 1.3.0», que se puede ocultar con «Später».

---

## C. Después de la revisión nativa (por episodio)

1. **Aplicar las correcciones** en los YAML: respuestas de `REVIEW.md`, comentarios «REVISAR» (quitarlos al resolverlos) y las formas «★ nueva» de `content/markup-report.md` que el revisor marque como incorrectas. Volver a generar el informe:

   ```powershell
   npm run content:markup-report
   ```

   ```powershell
   npm run content:compile
   ```

   **Hecho el 20 de diciembre de 2026** para los Ep. 7–12. El resumen de lo cambiado y de lo que se mantiene está en la sección «Resultado de la revisión nativa» de cada `REVIEW.md`. Los comentarios «REVISAR» se mantienen, igual que en los Ep. 1–6.

2. **Comprobar las voces** (gratis, no genera audio):

   ```powershell
   npm run content:check-voices
   ```

3. **Generar el audio todavía en borrador**, para escucharlo antes de publicar. Va solo a `content/build/drafts` y nunca se publica. El efecto de teléfono necesita `ffmpeg` en el PATH.

   ```powershell
   npm run content:build -- --allow-draft
   ```

   Los seis episodios juntos son unos 119 000 caracteres de TTS en sus 3 velocidades (≈ 24 % de los 500 000 gratuitos al mes de Azure F0). Lo ya generado no se vuelve a pagar. Para un solo episodio o unas frases: `--only "<texto>"`.

4. **Escuchar en la build de desarrollo** (sección B) y decidir:
   - las liaisons opcionales que el guion deja sin marcar (listadas en cada `REVIEW.md`, «Notas de producción»);
   - la lectura de horas, precios y códigos («E03», «11 h 02»);
   - las réplicas con efecto de teléfono (Garnier) y la voz de Noah.

   Si una voz no convence, pon su `alternativeVoiceName` como `voiceName` en `content/characters.json`. Tras cada cambio, repite el paso 3: solo se regeneran las frases cambiadas.

5. **Pasar el episodio a publicado**: en `content/episodes/epXX/episode.yaml`, cambia `status: draft` por `status: published`. Después actualiza la lista de formas aprobadas:

   ```powershell
   npm run content:markup-report -- --approve-published
   ```

   Los tests que fijan la temporada 2 como borrador (`tools/content-compiler/test/seasonTwoDrafts.test.ts`, `episodeStatus.test.ts` y la lista de episodios publicados de `markupReport.test.ts`) se actualizan en ese momento (pídemelo).

   ```powershell
   npm run test:content
   ```

6. **Build final**: reutiliza el audio del paso 3 (no gasta Azure) y escribe el manifiesto con el episodio publicado.

   ```powershell
   npm run content:build
   ```

7. **Publicar en R2**, primero en simulación:

   ```powershell
   npm run content:publish -- --dry-run
   ```

   ```powershell
   npm run content:publish
   ```

   La APK 1.3.0 descarga el episodio en el siguiente arranque con conexión: sin APK nueva y sin cable.
