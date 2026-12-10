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

## Tus pasos pendientes (resumen)

Lo que solo puedes hacer tú, en orden. El detalle de cada uno está en las secciones A–C.

**Ahora (para probar):**

1. **Instalar la build de desarrollo** como app aparte, «Französisch (Dev)», sin tocar la release ni su progreso (A3). Antes, cierra todo lo que tenga abierta la carpeta `app/android` (Android Studio, el Explorador, una terminal situada ahí); si no, `prebuild` falla con `EBUSY`. `prebuild` aplica el icono nuevo y vuelve a crear `local.properties` solo:
   `cd app; npx expo prebuild -p android --no-install`
   `cd app; npx expo run:android --device --app-id com.franzoesischentdecken.app.dev`
2. **Redesplegar el Worker** (A1): `cd worker; npx wrangler deploy`.
3. **Recorrer la checklist** de la build de desarrollo (B), con el servidor de borradores y `adb reverse`.
4. **Enviarme los 3 JSON de «Weber»** (Ep. 6 L1): bien, con una letra mal y «Weber» como palabra (panel de depuración → «Compartir JSON completo»). Con ellos ajusto los umbrales.

**Para entregar la 1.2.0 (cuando la prueba esté bien):**

5. **Compilar la APK release** y comprobar el icono nuevo y «Bald verfügbar» en los Ep. 3–6 (A4).
6. **Publicar** con `npm run content:publish` (A5). Lleva las correcciones de marcado de los Ep. 1–2 y avisa a las APK 1.1.x de la versión nueva.
7. **Pasar la APK** a la persona (Drive o WhatsApp).

**Revisión nativa (cuando puedas):**

8. ~~Enviar al revisor nativo~~ — **hecho** (informe v2 del 10 dic. 2026; correcciones aplicadas, ver «Revisión nativa aplicada» más abajo). Falta que un nativo **escuche** el audio y lea los diálogos completos (C4).
9. Cuando yo genere el audio de los borradores, **escucharlo** en la app Dev y decidir voces y liaisons opcionales (C4).
10. **Publicar** otra vez (C7). Los Ep. 3–6 llegan solos a la app, sin APK nueva ni cable.

---

## Revisión nativa aplicada (informe v2, 10 dic. 2026)

Contrastado con los YAML antes de cambiar nada. Aplicado:

| Qué | Dónde | Cambio |
|---|---|---|
| Tilde | Ep. 4 L3 | `amen[e]` → `amèn[e]` (2×) |
| «huit» ante pausa decimal | Ep. 4 L3 | `trent[e]-hui[t] cinq` → `trent[e]-huit cinq` (2×) |
| Liaison obligatoria que faltaba | Ep. 2 L2 | `di[x] euro[s]` → `di[x]‿euro[s]` (revisión propia) |
| Liaisons opcionales desmarcadas | Ep. 1, 3, 4, 5 | `suis allée`, `minutes à`, `veux un`, `connais un`, `vais essayer` (pedidas por el revisor) y `depuis hier`, `pouvez aussi`, `restez à`, `sert à` (el revisor las daba por aceptables, pero la convención marca solo las obligatorias) |
| Carta | Ep. 5 L2 (Lesen) | «Carafe d'eau offerte» → «Carafe d'eau sur demande» (palabra tocable «sur demande» = «auf Wunsch») |
| Camarera | Ep. 5 L2 | «je vous laisse regarder plus tard» → «on verra plus tard» |
| Saludo del correo | Ep. 6 L4 + epílogo | «Monsieur,» → «Bonjour Monsieur Garnier,» (diálogo, modelo, bloques de ayuda, tabla, pregunta, minijuego); respuesta: «Bonjour Madame Weber,» |
| Alemán | Ep. 6 L2 | «Mietverhältnis» → «Mietvertrag» / «die Miete, der Mietvertrag» |

Confirmado sin cambios: `c'e[st]`, `fi[l]s`, géneros (74/74), Ep. 3 completo, «Pastilles Gorge Douce» (ya con estilo de prospecto), «location» frente a «bail», fechas de la Fête des Lumières 2026. La hija de Katrin no tiene nombre en Ep. 1–2 («ma fille», 30 años): coherente.

Pendiente de oído (solo con el audio): «W» como «double vé», «Genève» deletreado (è), ausencia de liaison en «tu as aimé» / «pas aimé».

### Segunda ronda: guiones completos (10 dic. 2026)

El revisor leyó `docs/guiones-revision-ep03-06.md` y aprobó voces y pronunciación. Aplicado (los códigos son los de ese documento):

- Correcciones: «Je dois juste me reposer» (E4-L4-D4), «annuler mon rendez-vous de mercredi» (E4-L2), «Comment on va à la gare ?» como respuesta aceptada más (E3-L3), «quai Napoléon III» (E3-L3), «gare de la Part-Dieu» (E6-L3-D2).
- Naturalidad: «je rentre ce soir», «Il y a un retour à 18 h 26», «Et pour les quais, on y va par où ?» (E3-L1); «Vous pouvez parler plus lentement… ?», «Pour y aller, c'est par là» (E3-L2); «Vous savez s'il va pleuvoir… ?», «tous vos conseils» (E3-L3); «Qu'est-ce que je peux faire pour vous ?» en la farmacia (E4-L1-D1); «Si vous avez d'autres demandes…» (E5-L1-D11); Claire pide también la cervelle de canut, coherente con «2 × Menu» de la cuenta (E5-L2-D6); «rien pris au dessert» y «C'était trop bon, mais je n'avais plus faim !» (E5-L3); «couper les pointes» (E6-L1); «elle ne peut pas venir jeudi», «Je vous envoie un e-mail» (E6-L2); «c'est décidé» (E6-L4).
- Continuidad (revisión propia): el Ep. 1 dice «un appartement pour quatre semaines» y Katrin llega como tarde a mediados de noviembre, así que el alquiler del Ep. 6 termina el **15 de diciembre** (no el 31) y se prolonga hasta el **15 de enero** (mensaje de Garnier, correo, preguntas, vocabulario y epílogo).
- Sin cambios, por decisión propia: «sirop pour la toux» (igual de habitual que «contre»), «C'est pour quoi ?» de la secretaria (habitual al teléfono), la terraza en noviembre (está en vocabulario, ejercicios y correo; hay terrazas con calefacción y la escena las sienta junto a la ventana), «Ah bon ? Qu'est-ce qui ne va pas ?» de la camarera, y lo que el propio revisor da por válido en A2 (futur simple, «en plat principal», «Bon séjour»).

---

## A. Pasos manuales (en este orden, desde la raíz del repositorio)

### 1. Redesplegar el Worker

Hace falta por `/content/v3` (lo lee la app 1.2.0), `writingCriteria` (correo formal del Ep. 6 L4), el recorte de 200 + 100 caracteres en `/assess-writing` y el tiempo de espera de 9 s para Schreiben (con 4 s, 1 de cada 6 correos formales caía en la respuesta neutra). No hay secretos nuevos.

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
cd app; npx expo run:android --device --app-id com.franzoesischentdecken.app.dev
```

`expo prebuild` vuelve a escribir `app/android/local.properties` con la CMake más nueva del SDK (plugin `withWindowsCMake`), así que ya no falla con «Filename longer than 260 characters».

La build de desarrollo se instala como **otra app**, «Französisch (Dev)» (`com.franzoesischentdecken.app.dev`), junto a la release: no hace falta desinstalar nada ni se pierde el progreso. Por eso `run:android` lleva `--app-id`.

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

Después funcionan igual `adb reverse`, `adb install` y `npx expo run:android --device --app-id com.franzoesischentdecken.app.dev`.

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

1. **Aplicar las correcciones** en los YAML: respuestas de `REVIEW.md`, comentarios «REVISAR» (quitarlos al resolverlos) y las formas de `content/markup-report.md` que el revisor marque como incorrectas (las 4 inconsistencias y los 2 avisos iniciales ya están corregidos). Volver a generar el informe hasta que solo quede lo que el revisor dé por bueno:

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
