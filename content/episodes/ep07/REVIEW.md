# Episodio 7 — Revisión antes de publicar

Estado: `status: draft`. Revisión nativa hecha y aplicada (ver abajo). Falta escuchar el audio de prueba antes de publicar; no se genera audio ni se publica hasta entonces (solo pruebas locales con `--allow-draft`).
En los YAML, «REVISAR» marca lo que el guion no trae y se añadió (traducciones, ejemplos, instrucciones).
Fechas: miércoles 16 – viernes 18 de diciembre de 2026.

## Preguntas para el revisor nativo

- [x] Avería: ¿naturales «la chaudière est dans le placard de la cuisine», «Il n'y a plus de pression dans le circuit» e «Il manque de l'eau, si vous voulez» para una caldera de gas individual?
- [x] Karim: ¿natural «Un café bien chaud, par ce froid, ça ne se refuse pas !»? ¿Resulta forzado el guiño «très lyonnais» (fútbol y cuscús)? Alternativa: «c'est bien toi !».
- [x] Madame Martin: ¿naturales «il fait meilleur ici que dans l'escalier» y «La dame allemande !»? ¿Suena bien «je voulais vous demander» como fórmula de cortesía en A2+?
- [x] Aviso del portal: ¿realista el texto de un syndic o régie lionesa (vocabulario, «Pensez à vos voisins âgés»)?
- [x] Grupo de vecinos: ¿natural el tono del mensaje modelo?
- [x] Alemán: ¿naturales «Therme», «Kostenvoranschlag», «Da sagt man nicht nein!» y «lyonerisch»?
- [x] Marcado: comprobar en `content/markup-report.md` las formas «★ nueva» que aparecen por primera vez en este episodio: 54 con letras mudas, 6 liaisons y 8 grupos con género (columna «Episodios»: empieza por 7). Las formas de los Episodios 1–6 ya están aprobadas. Sin inconsistencias ni avisos.

## Resultado de la revisión nativa (20 de diciembre de 2026)

- Cambiado: E7-L1-D14 «Je vais le chercher tout de suite» (antes «Je le cherche», calco de «Ich hole ihn»); el ejemplo de la gramática pasa a «Je **le** branche».
- Cambiado: E7-L4-D7 «Ha ha, c'est bien toi !» / «Haha, typisch du!» (se va «lyonerisch»).
- Marcado: dit[es]-lui (antes dite[s]-lui).
- Sin cambios: avería, Karim, Madame Martin, aviso de la Régie y mensaje al grupo, confirmados. E7-L4-D8 «sont tièdes» se acepta en A2+. «E03» = «E zéro trois» confirmado.
- En todos los episodios: las réplicas de diálogo marcan ahora «c'est‿un / c'est‿une», como en los Episodios 1–6.

## Notas de producción

- L1: entre la réplica 10 y la 11 pasa un rato; suena un tono de llamada. Las réplicas de Garnier llevan `audioEffect: phone`; las de Katrin, sin filtro. La concordancia del participio en *je l'ai regardée* se ve escrita, pero no se explica en este episodio. El código del portal es inventado.
- L2: «E03» se lee «E zéro trois» (comprobar al generar el audio). *Je vais en remettre* reutiliza el *en* del Episodio 2. «Vous pouvez le dire plus simplement ?» es una estrategia útil que se repite en la temporada.
- L3: Madame Martin es un personaje nuevo (voz femenina mayor, cálida); su marido solo se menciona. *Je voulais vous demander* va como bloque de cortesía; el imperfecto llega en el Episodio 10. Entre la réplica 10 y la 11, Katrin llama a Karim (no se oye). La empresa y el teléfono del syndic son ficticios. En la historia, el Lesen va antes del diálogo; como el orden de los 7 pasos lo impide, la introducción lo presenta como algo que Katrin leyó al subir.
- L4: «très lyonnais» es un guiño; si el revisor lo ve forzado, cambiar por «Ha ha, c'est bien toi !». Liaisons opcionales sin marcar («tu as eu», «doit être», «je vais écrire»). Dirección y teléfono ficticios. Registro neutro: *vous* de plural, sin fórmulas de correo formal.

## Adaptaciones a la app

- L3, mini-juego «Wohin mit dem Pronomen?»: el guion pide ordenar palabras, pero el tipo `satzBauen` exige que los bloques sean las palabras de la solución separadas por espacios, y *Appelez-le !* lleva guion. Se convierte en `multipleChoice`: se elige el orden correcto entre dos (la opción incorrecta es un añadido).
- L4, Schreiben: forma nueva `groupChat` (grupo «Immeuble 12 rue Mercière», 14 miembros). La app la muestra con la barra del grupo y el número de miembros (APK 1.3.0).

## Añadidos que no trae el guion (REVISAR)

- Objetivos de lección en alemán, situaciones de «Mein Wortschatz» / «Meine Grammatik», introducciones de los Lesen y traducciones de los Nachsprechen.
- Palabras tocables de los Lesen (el guion no las trae).
- Instrucciones de los mini-juegos (el guion solo da el título) y la `noteForModel` de las Schreiben.
- Consejo de «Mit KI üben».
