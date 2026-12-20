# Episodio 9 — Revisión antes de publicar

Estado: `status: draft`. Revisión nativa hecha y aplicada (ver abajo). Falta escuchar el audio de prueba antes de publicar; no se genera audio ni se publica hasta entonces (solo pruebas locales con `--allow-draft`).
En los YAML, «REVISAR» marca lo que el guion no trae y se añadió (traducciones, ejemplos, instrucciones).
Fechas: sábado 26 – domingo 27 de diciembre de 2026.

## Preguntas para el revisor nativo

- [x] Pérouges: ¿correctos los datos del panel (tejido de lino y cáñamo en el siglo XV, éxodo en el XIX, restauración) y el tilleul de la Liberté de 1792? ¿La galette se sirve con crema?
- [x] Trayecto: ¿natural «un train pour Meximieux»? ¿Se compra en el distributeur un «aller-retour» para un TER?
- [x] Humor: ¿natural «je ne rentrerai plus dans mon pantalon»? Alternativa: «dans mes vêtements».
- [x] Previsión del tiempo: ¿suena a una previsión real de la radio o la prensa local?
- [x] Condicional: ¿naturales «Si j'étais plus jeune, je m'installerais à Lyon sans hésiter» y «Lyon t'attend !»?
- [x] Postal: ¿natural «on jouerait à cache-cache dans les ruelles»?
- [x] Alemán: ¿naturales «Küsschen!» para «Bisous», «getroffen!» para «touché» y «Wie in einem Film!»?
- [x] Marcado: comprobar en `content/markup-report.md` las formas «★ nueva» que aparecen por primera vez en este episodio: 57 con letras mudas, 11 liaisons y 5 grupos con género (columna «Episodios»: empieza por 9). Las formas de los Episodios 1–6 ya están aprobadas. Sin inconsistencias ni avisos.

## Resultado de la revisión nativa (20 de diciembre de 2026)

- Cambiado: E9-L1-T23 «Risque de verglas le matin…»; E9-L3-D9 «à la boulangerie de la place» (la galette de Pérouges no es una crêpe); E9-L4-T18 la tercera variante pasa a «Je suivrais des cours de cuisine et je ferais du vélo».
- Marcado: péroug[es], bonn[es]; se quitan achète-les‿au y y‿en (ahora «il y en‿a»); liaison très‿heureuse (E9-L3-D12).
- Sin cambios: datos de Pérouges, trayecto TER Meximieux, «rentrer dans mon pantalon», condicional, postal y alemán, confirmados. El margen de 7 min en Part-Dieu (E9-L2-T32) se acepta.
- En todos los episodios: las réplicas de diálogo marcan ahora «c'est‿un / c'est‿une», como en los Episodios 1–6.

## Notas de producción

- L1: la place du Tilleul existe en Pérouges. «et» nunca hace liaison («au sucre et au beurre»). Liaisons opcionales sin marcar («C'est un village», «bien y aller», «Tu viens avec»). Pérouges está en el Ain, junto a la Dombes; la previsión (tipo nuevo `weatherForecast`) es inventada.
- L2: llamada de teléfono: las réplicas de Claire llevan `audioEffect: phone`; las de Katrin, sin filtro. La estación de Meximieux-Pérouges existe en la línea Lyon–Ambérieu; los horarios son inventados. Ante *onze* no hay liaison ni elisión («avant onze heures», «de onze heures»). Liaisons opcionales sin marcar («je vais être», «partiront à»).
- L2, «Welcher Zug?»: `hoerenUndWaehlen`; la app dice a qué hora llega Claire y se elige el tren (11:02 o 12:02). Con `optionStyle: trainDeparture` las opciones se ven como filas de un panel de salidas (APK 1.3.0).
- L3: Bernadette es una voz nueva (femenina madura). El tilo de la Liberté (1792), la place du Tilleul y la rue des Rondes existen: confirmar con el revisor. «cet arbre» lleva encadenamiento, no liaison. Liaisons opcionales sin marcar («films ont», «j'habitais ici», «j'avais une», «très heureuse»). El panel (tipo nuevo `infoPanel`) adelanta el imperfecto frente al passé composé, tema del Episodio 10; aquí solo se entiende.
- L4: la conversación abre una pregunta que se retoma en el Episodio 12 (¿volverá Katrin a Lyon?). *Je ne le savais pas* va como bloque fijo. Liaisons opcionales sin marcar («reviendrais au», «restais en», «installerais à», «pas un», «vais y»); «soixante ans» lleva encadenamiento. La postal usa la forma nueva `card` (`postcard`).

## Añadidos que no trae el guion (REVISAR)

- Objetivos de lección en alemán, situaciones de «Mein Wortschatz» / «Meine Grammatik», introducciones de los Lesen y traducciones de algunos Nachsprechen.
- Palabras tocables de los Lesen (el guion no las trae).
- Instrucciones de los mini-juegos, `noteForModel` de las Schreiben y `writingCriteria` del SMS de la L2.
- Consejo de «Mit KI üben».
