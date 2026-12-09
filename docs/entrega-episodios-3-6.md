# Entrega: Episodios 3–6 (temporada 1) y app 1.2.0

Todo en `main`. Los Episodios 3–6 están en borrador (`status: draft`): se ven solo en la build de desarrollo, con la etiqueta «Entwurf», y no tienen audio publicado. La APK release 1.2.0 los muestra como «Bald verfügbar» hasta que se publiquen tras la revisión nativa; entonces llegan **sin APK nueva** (el contenido se descarga solo).

| Qué | Dónde |
|---|---|
| Contenido (16 lecciones) | `content/episodes/ep03` … `ep06` |
| Preguntas para el revisor | `content/episodes/ep0X/REVIEW.md` y los comentarios «REVISAR» de los YAML |
| Informe de marcado para el revisor | `content/markup-report.md` (`npm run content:markup-report`) |
| Formato del contenido | `content/README.md` |

Coste: 0 €. Nada de esto usa el bucket `bodyli-backups`; el contenido va solo a `francais-entdecken-content`. Ningún secreto en el repositorio ni en la APK (salvo el token compartido de `app/.env`, como hasta ahora).

---

## A. Pasos manuales (en este orden, desde la raíz del repositorio)

### 1. Redesplegar el Worker

Hace falta por `/content/v3` (lo lee la app 1.2.0), `writingCriteria` (correo formal del Ep. 6 L4) y el recorte de 200 + 100 caracteres en `/assess-writing`. No hay secretos nuevos.

```powershell
cd worker; npm test
```

```powershell
cd worker; npx wrangler deploy
```

### 2. Compilar el contenido

```powershell
npm run content:compile
```

```powershell
npm run content:build
```

Los Episodios 1–2 ya están en la caché: `content:build` no gasta Azure. Los borradores salen en `content/build/drafts` sin audio (salvo los 12 audios de prueba de «Double V» del Ep. 6 L1).

### 3. Build de desarrollo 1.2.0

`app.json` cambió (versión 1.2.0, versionCode 3): hay que regenerar la carpeta nativa y recompilar una vez. Móvil conectado (USB o depuración inalámbrica, ver más abajo):

```powershell
cd app; npx expo prebuild -p android
```

```powershell
cd app; npx expo run:android --device
```

Comprobar la versión nativa (debe decir `versionCode 3` y `versionName "1.2.0"`):

```powershell
Select-String -Path app/android/app/build.gradle -Pattern "versionCode|versionName"
```

### 4. APK release 1.2.0

Con `app/.env` completo y la keystore en `%USERPROFILE%\.gradle\gradle.properties` (README, «APK release firmado»):

```powershell
cd app/android; .\gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a
```

El APK queda en `app/android/app/build/outputs/apk/release/app-release.apk`. Instalación sin cable: pásalo por Drive o WhatsApp y ábrelo en el móvil («instalar apps desconocidas»). Con cable:

```powershell
adb install -r app/android/app/build/outputs/apk/release/app-release.apk
```

Se instala encima de la 1.1.0 (misma firma, versionCode mayor) y conserva el progreso.

### 5. Publicar Episodios 1–2 en `content/v3`

La app 1.2.0 lee `content/v3/`: sin este paso, una instalación nueva de la 1.2.0 no encuentra contenido. Hazlo cuando la APK 1.2.0 esté lista para entregar: a la vez, las APK 1.1.x (que siguen leyendo `content/v2/` y funcionan igual) muestran el aviso «neue Version 1.2.0». Si alojas el APK en un enlace `https://`, ponlo antes en `content/release.json` (`apkDownloadUrl`) y repite el paso 2.

```powershell
npm run content:publish -- --dry-run
```

```powershell
npm run content:publish
```

`content:publish` se niega a subir cualquier episodio en borrador.

### Depuración inalámbrica (sin cable, Android 11 o superior)

Móvil y PC en la misma wifi. En el móvil: Opciones de desarrollador → Depuración inalámbrica → «Vincular dispositivo con código».

```powershell
adb pair IP:PUERTO_DE_VINCULACION
```

```powershell
adb connect IP:PUERTO
```

Después funcionan igual `adb reverse`, `adb install` y `npx expo run:android --device`.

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

Modo debug: Einstellungen → tocar la versión 7 veces. Dificultad: Einstellungen.

- [ ] Los **Episodios 3–6** aparecen con la etiqueta **«Entwurf»**; los Episodios 1–2, sin ella.
- [ ] **Una lección de cada episodio en Normal** y **otra en Herausfordernd**: en Herausfordernd, «Hör zuerst» tiene **una pregunta más**.
- [ ] Los documentos de Lesen (palabras tocables) y los formularios de Schreiben se ven bien:

  | | L1 | L2 | L3 | L4 |
  |---|---|---|---|---|
  | Ep. 3 | Tablón de salidas Part-Dieu | — | Folleto «Tour du lac» | Formulario web |
  | Ep. 4 | Caja de pastillas | — | Consejos del Dr Morel | — |
  | Ep. 5 | Formulario web (reserva) | Menú de Chez Paulette | Cuenta de la mesa 7 | Reseña con estrellas |
  | Ep. 6 | SMS del Salon Rose | — | Programa de la Fête des Lumières | Correo formal |

- [ ] Mini-juegos nuevos: **Reihenfolge** (Ep. 3 L4, Ep. 6 L3), **Kategorisieren** (Ep. 4 L3, Ep. 5 L2/L4, Ep. 6 L4).
- [ ] **«Hör und tipp!»** (Ep. 6 L1): escribir los 4 nombres deletreados (Lyon, Claire, Weber, Genève; sin importar mayúsculas, acentos ni espacios: «geneve» vale). En Herausfordernd, además el teléfono dictado por pares, «04 78 12 34 56» (solo cuentan las cifras: «04.78.12.34.56» vale).
- [ ] **Katrins Satz «Weber»** (Ep. 6 L1), con wifi, 3 intentos: bien («Double V, E, B, E, R»), una letra mal («… E, P, E, R») y mal («Weber» como palabra). Tras cada uno: panel de depuración → «Compartir JSON completo» → enviar el JSON con lo dicho y el resultado. En modo avión debe dar Perfekt / Fast / Nochmal zusammen por letras.
- [ ] **Correo formal** (Ep. 6 L4, con el Worker redesplegado): contador «… von 500 Zeichen».
  - Completo («Monsieur, … Cordialement, Katrin») → Perfekt.
  - **Sin «Cordialement»** → la única corrección es la despedida.
  - Sin «Monsieur» → la única corrección es el saludo.
  - Un correo de más de 300 caracteres con «Cordialement» al final no debe decir que falta la despedida.
- [ ] Katrins Satz normales: cualquier variante del guion da Perfekt (p. ej. Ep. 4 L3: «Je peux sortir ?» y «Est-ce que je peux sortir ?»).
- [ ] Al terminar las 4 lecciones del Ep. 6: el **epílogo** (correo de Monsieur Garnier) y la **pantalla de fin de temporada** con la animación; con «Animationen entfernen» activado en Android, sin animación.
- [ ] «Mein Wortschatz» y «Meine Grammatik» indican la lección de origen de cada entrada.
- [ ] Tema claro y oscuro legibles en todos los documentos.

En la **build de release 1.2.0**:

- [ ] Los **Episodios 3–6 aparecen como «Bald verfügbar»** y no se pueden abrir; los Episodios 1–2 funcionan como siempre.
- [ ] Einstellungen muestra la versión 1.2.0; no aparece el aviso de versión nueva.
- [ ] En un móvil con la 1.1.0 (si lo hay), tras el paso A5: aviso «neue Version 1.2.0» que se puede ocultar con «Später».

---

## C. Después de la revisión nativa (por episodio)

1. **Aplicar las correcciones** en los YAML: respuestas de `REVIEW.md`, comentarios «REVISAR» (quitarlos al resolverlos) e inconsistencias y avisos de `content/markup-report.md` (p. ej. `c'es[t]` / `n'e[st]`, `rendez-vou[s]` / `rende[z]-vou[s]`, `sorti[r]`). Volver a generar el informe hasta que solo quede lo que el revisor dé por bueno:

   ```powershell
   npm run content:markup-report
   ```

   ```powershell
   npm run content:compile
   ```

2. **Comprobar las voces** (gratis, no genera audio):

   ```powershell
   npm run content:check-voices
   ```

3. **Generar el audio todavía en borrador**, para escucharlo antes de publicar. Genera las 3 velocidades (normal, lenta, natural), el deletreo, el efecto de teléfono (necesita `ffmpeg` en el PATH) y la calibración de los Nachsprechen y de «Weber». Solo en `content/build/drafts`, nunca se publica:

   ```powershell
   npm run content:build -- --allow-draft
   ```

   Los cuatro episodios juntos son unos 57 000 caracteres de TTS y 17 calibraciones (≈ 12 % de los 500 000 caracteres gratuitos al mes de Azure F0). El audio va por contenido: lo ya generado no se vuelve a pagar.

4. **Escuchar en la build de desarrollo** (sección B, con `content:serve-drafts`) y decidir:
   - las **liaisons opcionales** que el guion deja sin marcar: Ep. 5 («C'était un peu», «tu as aimé», «pas aimé»), Ep. 6 L3 («les meilleurs endroits», «Tu viendras avec»), Ep. 6 L4 («Tu as écrit», «Pas encore»). Si se quiere la liaison, añadir `‿` en el YAML;
   - las horas (Ep. 3: «9 h 34» debe sonar «neuf heures trente-quatre»), el anuncio de la estación, el contestador con efecto de teléfono (Ep. 6 L2) y el deletreo;
   - las voces: si una no convence, poner su `alternativeVoiceName` como `voiceName` en `content/characters.json`.

   Tras cada cambio, repetir el paso 3: solo se regeneran las frases cambiadas.

5. **Pasar el episodio a publicado**: en `content/episodes/ep0X/episode.yaml`, `status: draft` → `status: published`. Los tests que fijan los Episodios 3–6 como borrador (`tools/content-compiler/test/seasonOneDrafts.test.ts`, `episodeStatus.test.ts`) se actualizan en ese momento (pídemelo).

   ```powershell
   npm run test:content
   ```

6. **Build final**: reutiliza el audio y la calibración del paso 3 (no gasta Azure) y escribe el manifiesto con el episodio publicado.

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

   La APK 1.2.0 descarga el episodio en el siguiente arranque con conexión (o solo por wifi, si está activado «Nur über WLAN herunterladen»): sin APK nueva y sin cable.
