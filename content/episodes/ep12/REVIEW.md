# Episodio 12 — Revisión antes de publicar

Estado: `status: draft`. Revisión nativa hecha y aplicada (ver abajo). Falta escuchar el audio de prueba antes de publicar; no se genera audio ni se publica hasta entonces (solo pruebas locales con `--allow-draft`).
En los YAML, «REVISAR» marca lo que el guion no trae y se añadió (traducciones, ejemplos, instrucciones).
Fechas: viernes 8 – viernes 15 de enero de 2027. Cierra la temporada 2.

## Preguntas para el revisor nativo

- [x] Galette des rois: ¿correcta la tradición (fève, couronne, el más pequeño bajo la mesa, «la reine offre la prochaine galette»)? ¿Se sigue celebrando a mediados de enero?
- [x] Grupo secreto: ¿naturales «Chut… c'est une surprise ! Ne lui dites rien !» y las respuestas de los vecinos?
- [x] Discurso: ¿suena natural «j'ai l'impression d'avoir une famille à Lyon»?
- [x] Inventario: ¿realista el acta de état des lieux de sortie (columnas, «non retenue», «remboursé en totalité»)?
- [x] Despedida: ¿naturales «ma belle» entre dos amigas de unos sesenta años, «Pas adieu… au revoir !» y el anuncio del TGV?
- [x] Subjuntivo: ¿son naturales en el habla «Je suis tellement contente que vous soyez tous là» y «J'aimerais que vous me préveniez»?
- [x] Alemán: ¿naturales «Dreikönigskuchen», «Kein Lebewohl … auf Wiedersehen!» y «meine Liebe» para «ma belle»?
- [x] Marcado: comprobar en `content/markup-report.md` las formas «★ nueva» que aparecen por primera vez en este episodio: 39 con letras mudas, 5 liaisons y 6 grupos con género (columna «Episodios»: empieza por 12). Las formas de los Episodios 1–6 ya están aprobadas. Sin inconsistencias ni avisos.

## Resultado de la revisión nativa (20 de diciembre de 2026)

- Cambiado: E12-L1-D6 «Il faut quand même que je fasse un petit discours ?»; E12-L3-D6 «Et vous‿allez retenir quelque chose sur le dépôt de garantie ?»; E12-L3-T23 «(sans retenue)»; E12-L4-D12 y vocabulario «Pas un‿adieu… un‿au revoir !»; E12-L4-D13 el anuncio pasa a «va partir dans quelques instants… Les voyageurs sont priés de monter en voiture».
- Marcado: se quita il‿a (es encadenamiento); liaisons très‿efficace y en‿avril.
- Sin cambios: galette des rois, grupo secreto, discurso, subjuntivo, «ma belle», epílogos y alemán, confirmados. Continuidad: el Ep. 6 ya prolonga el alquiler hasta el 15 de enero, así que no hay conflicto con la salida del 15 de enero.
- En todos los episodios: las réplicas de diálogo marcan ahora «c'est‿un / c'est‿une», como en los Episodios 1–6.

## Notas de producción

- L1: Noah es un niño del primer piso que solo se menciona aquí y habla poco en la L2. *puisque* se pronuncia con s. Liaisons opcionales sin marcar («es au courant», «peux apporter», «fasse un»); «seize heures» lleva encadenamiento. El grupo secreto usa el tipo nuevo `groupChat`; la boulangerie Laurent enlaza con el panadero de los Episodios 1 y 2, y *Ne lui dites rien* repasa el imperativo negativo con pronombre del Episodio 7.
- L2: `@noah` es voz infantil (6 años): Eloise con tono −8 % (elegida al escucharla, Hito 2). Samira y los hijos de Karim solo se mencionan. El discurso de Katrin se divide en dos réplicas para el audio. En «que vous soyez tous là», la s de *tous* se pronuncia (es pronombre). Liaisons opcionales sin marcar («suis arrivée», «d'avoir une»).
- L2, Schreiben: forma nueva `speech` con `readAloud: true`. Tras la corrección, la app ofrece «Lies deine Rede vor!»: graba hasta 30 s (solo aquí) y lo evalúa como respuesta libre (`/assess-open`) con su propio texto, sin emojis, como referencia flexible (el Worker la corta a 600 caracteres). `writingCriteria`: elogiar el subjuntivo si aparece bien; no corregir si no aparece.
- L3: primera aparición en persona de Monsieur Garnier: misma voz que en el contestador y el teléfono, sin filtro. La mancha de vino caliente enlaza con el mercado de Navidad (Episodio 8). Liaisons opcionales sin marcar («C'est une», «très efficace»). Dirección ficticia, la misma del grupo de vecinos del Episodio 7; el acta usa el tipo nuevo `inventoryReport`.
- L4: la escena cierra el círculo con el panel de salidas del Episodio 3 y la vía con letra; la última réplica es de `@annonce`. «ma belle» es un trato cariñoso entre amigas: confirmar con el revisor. Liaisons opcionales sin marcar («Pas adieu»). *vient de partir* va como bloque fijo con la tarjeta «ist gerade abgefahren» (en la app, el consejo de la Schreiben).

## Epílogo y cierre de la temporada

- Dos documentos seguidos: el mensaje de Garnier (reserva del 1 de abril al 31 de mayo) y el de Claire «À bientôt, ma reine ! 👑». La app aún no tiene la foto de Filou con la corona: la introducción la describe.
- El emoji de la corona solo se muestra en pantalla: nunca se lee en el audio ni se envía a la evaluación (lo comprueba un test).
- Cierre: «Staffel 2 geschafft! … Fortsetzung folgt!». Si no se escribe una temporada 3, cambiar a «Bis bald!». Tras el cierre, la app sugiere el repaso de las tarjetas pendientes (Wiederholen).

## Añadidos que no trae el guion (REVISAR)

- Objetivos de lección en alemán, situaciones de «Mein Wortschatz» / «Meine Grammatik», introducciones de los Lesen y títulos de los dos documentos del epílogo.
- Palabras tocables de los Lesen y del epílogo (el guion no las trae).
- Instrucciones de los mini-juegos, `noteForModel` de las Schreiben y `writingCriteria` del SMS de la L4.
- L3, Kurz geübt 1: el «(ich selbst)» del guion pasa a la instrucción.
- Consejo de «Mit KI üben».
