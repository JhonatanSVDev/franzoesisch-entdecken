# Episodio 10 — Revisión antes de publicar

Estado: `status: draft`. Revisión nativa hecha y aplicada (ver abajo). Falta escuchar el audio de prueba antes de publicar; no se genera audio ni se publica hasta entonces (solo pruebas locales con `--allow-draft`).
En los YAML, «REVISAR» marca lo que el guion no trae y se añadió (traducciones, ejemplos, instrucciones).
Fechas: martes 29 de diciembre de 2026 – viernes 1 de enero de 2027 (según el documento de los Episodios 10–12).

## Preguntas para el revisor nativo

- [x] Recuerdos: ¿son verosímiles el bal du quartier en la Nochevieja de 1962, la colonie de vacances en Saint-Jean-de-Luz en 1978 y el padre impresor en la Croix-Rousse?
- [x] Postal: ¿natural para una chica de quince años en 1978 («la colo», «une nouvelle copine», «Tu me manques beaucoup… et ta cuisine aussi»)?
- [x] Metro de Lyon: ¿se inauguró el 28 de abril de 1978 con las líneas A y B? ¿Correctas las estaciones citadas y los neumáticos? Si la fecha no es segura, quitarla del encabezado.
- [x] Nochevieja: ¿naturales «Bonne année et bonne santé !», «minuit moins une» y «On n'a pas vu minuit depuis dix ans»?
- [x] Fourvière: ¿se ven los Alpes desde la explanada en un día despejado? ¿Natural «Il fait un froid de canard»?
- [x] Felicitación: ¿natural «Je vous présente mes meilleurs vœux pour cette nouvelle année» para un casero?
- [x] Continuidad: ¿encaja «tu étais un peu timide, les premiers jours» con cómo se conocieron Claire y Katrin en el Episodio 1?
- [x] Alemán: ¿naturales «Berliner mit Marmelade», «eine Entenkälte» (nota literal) y «Kulisse oder Handlung?»?
- [x] Marcado: comprobar en `content/markup-report.md` las formas «★ nueva» que aparecen por primera vez en este episodio: 61 con letras mudas, 15 liaisons y 7 grupos con género (columna «Episodios»: empieza por 10). Las formas de los Episodios 1–6 ya están aprobadas. Sin inconsistencias ni avisos.

## Resultado de la revisión nativa (20 de diciembre de 2026)

- Cambiado: E10-L2-D10 «Il me marchait sur les pieds»; E10-L3-T23 recorte fechado «LYON — 3 mai 1978» (apertura al público el 2 de mayo) y «Les nouvelles lignes A et B» (la C ya existía desde 1974).
- Marcado: pie[ds], sain[t]-sylvestr[e], bonn[es]; liaison un‿orchestre (E10-L2-D6).
- Sin cambios: recuerdos, postal de 1978, Nochevieja, Fourvière, felicitación a Garnier, continuidad con el Ep. 1 y alemán, confirmados. «Je continuerai le français» se acepta.
- En todos los episodios: las réplicas de diálogo marcan ahora «c'est‿un / c'est‿une», como en los Episodios 1–6.

## Notas de producción

- L1: Claire nació hacia 1963 (siete años hacia 1970, quince en 1978, sesenta y tres hoy), coherente con «j'ai appris l'italien à soixante ans» del Episodio 9. «se[p]t ans» lleva encadenamiento, no liaison. Liaisons opcionales sin marcar («toujours au», «m'embêtaient aussi», «pendant une»). La postal (tipo nuevo `handwrittenCard`) está en presente y passé composé porque se escribió en el momento; *Tu me manques* es palabra tocable con «Ich vermisse dich».
- L2: el recuerdo de Katrin es genérico a propósito (no fija una ciudad de origen); comprobar que no contradice el Episodio 1. «me marchait sur les pieds» usa el imperfecto de repetición. Liaisons opcionales sin marcar («Il y avait un», «C'était en», «portais une», «toujours ensemble», «J'écris un»). La Schreiben usa la forma nueva `diary`.
- L3: el periódico (tipo nuevo `newspaperClipping`) enlaza con el padre impresor de Claire (L1). En la cuenta atrás, efectos de sonido de fiesta (hoy no hay efecto para eso). Liaisons opcionales sin marcar («C'était un», «pendant une», «peut être»); «quinze ans» y «cette année» llevan encadenamiento. Artículo inventado sobre un hecho real; el texto mezcla imperfecto y passé composé.
- L4: la lección repasa todos los tiempos de las dos temporadas. *Il fait un froid de canard* lleva en la tarjeta la nota «wörtlich: eine Entenkälte» (la pide el guion). Liaisons opcionales sin marcar («suis arrivée», «Surtout avec», «reviendrai à», «viendrais en»). La felicitación usa la forma nueva `card` (`greetingCard`).

## Adaptaciones a la app

- L1, tarjeta «Ils m'embêtaient»: el ejemplo del guion marca «temp[s]»; se usa «tem[ps]», la forma aprobada por el revisor en los Episodios 1–3.
- L4, «Nota cultural en la app» sobre los *vœux*: la tarjeta «Gut zu wissen» solo existe en los Lesen; aquí va como introducción de la Schreiben.

## Añadidos que no trae el guion (REVISAR)

- Objetivos de lección en alemán, situaciones de «Mein Wortschatz» / «Meine Grammatik», introducciones de los Lesen y traducciones de algunos Nachsprechen.
- Palabras tocables de los Lesen, salvo *Tu me manques* (el guion no las trae).
- Instrucciones de los mini-juegos y `noteForModel` de las Schreiben.
- Consejo de «Mit KI üben».
