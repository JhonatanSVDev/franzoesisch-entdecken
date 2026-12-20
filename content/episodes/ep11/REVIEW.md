# Episodio 11 — Revisión antes de publicar

Estado: `status: draft`. No se genera audio ni se publica hasta que la revisión esté hecha (solo pruebas locales con `--allow-draft`).
En los YAML, «REVISAR» marca lo que el guion no trae y se añadió (traducciones, ejemplos, instrucciones).
Fechas: lunes 4 – jueves 7 de enero de 2027.

## Preguntas para el revisor nativo

- [ ] La Poste: ¿naturales «c'est pour quoi ?», «c'est classique en fin de séjour» y «un numéro de suivi»? ¿Verosímiles los plazos de Colissimo y Chronopost a Alemania?
- [ ] Banco: ¿es realista el procedimiento de una «carte capturée» (recogida en la sucursal, plazo, documento de identidad)? ¿Natural «une fois par semaine»?
- [ ] Formulario: ¿se dice «Déclaration de carte capturée» o hay un término más habitual?
- [ ] Pronombres dobles: ¿naturales en el habla «Je vais le lui rendre ce soir» y «Je vous l'écris ce soir» (por «le mail»)?
- [ ] Inventario: ¿correctos «l'état des lieux», «le dépôt de garantie» y «le badge de l'immeuble» para un alquiler amueblado de dos meses?
- [ ] Correo: ¿naturales «Suite à notre conversation téléphonique» y «Je reste à votre disposition pour toute question» en un correo a un particular?
- [ ] Alemán: ¿naturales «Hauschip» para «badge», «Wohnungsübergabe mit Protokoll» y «Bezugnehmend auf unser Telefonat»?
- [ ] Marcado: comprobar en `content/markup-report.md` las formas «★ nueva» que aparecen por primera vez en este episodio: 53 con letras mudas, 6 liaisons y 11 grupos con género (columna «Episodios»: empieza por 11). Las formas de los Episodios 1–6 ya están aprobadas. Sin inconsistencias ni avisos.

## Notas de producción

- L1: Monsieur Petit es una voz nueva (masculina madura). Colissimo y Chronopost son servicios reales; precios y plazos inventados, a revisar (la tabla, tipo nuevo `priceTable`, no reproduce las tarifas reales de La Poste). *Donnez-la-moi* solo se reconoce; no se practica. Liaisons opcionales sin marcar («colis en», «classique en», «peux avoir»).
- L2: Madame Lefèvre es una voz nueva (femenina, tono profesional y tranquilizador). El procedimiento es verosímil; confirmar con el revisor. *quand la carte sera disponible* repasa *quand* + futuro del Episodio 6. Liaisons opcionales sin marcar («C'est une»). «Banque des Deux Rives» es un banco inventado.
- L3: cambio de escena entre la réplica 5 y la 6 (sonido de café). La fiesta sorpresa prepara el Episodio 12. Liaisons opcionales sin marcar («pas urgent», «c'est une», «C'est adorable»); «cinquante euros» lleva encadenamiento. «Gut zu wissen»: «Viele französische Banken haben von Dienstag bis Samstag geöffnet und machen Mittagspause.»
- L4: llamada de teléfono: las réplicas de Garnier llevan `audioEffect: phone`; las de Katrin, sin filtro. Karim vuelve fuera de escena (cambio de la pieza anunciado en el Episodio 7). *Je voulais vous en parler* va como bloque de cortesía. El plazo de devolución de la fianza es el que promete Garnier, no un dato legal. «[IBAN]» es un marcador fijo: la app no pide ni guarda datos bancarios reales.

## Adaptaciones a la app

- L2, formulario del banco: usa el tipo `webForm` que ya existe (título, campos fijos Nom / Prénom / Date et heure / Lieu y el campo «Décrivez ce qui s'est passé»).
- L1 «Person vor Sache» y L3 «Wer kommt zuerst?»: el guion pide ordenar palabras; como en el Episodio 7, se elige el orden correcto entre dos (`multipleChoice`; la opción incorrecta es un añadido).
- L3, Kurz geübt 2: el «(à Claire)» del guion pasa a la instrucción («die fünfzig Euro an Claire»), para que la frase con hueco quede limpia.

## Añadidos que no trae el guion (REVISAR)

- Objetivos de lección en alemán, situaciones de «Mein Wortschatz» / «Meine Grammatik», introducciones de los Lesen y una traducción de Nachsprechen (L4).
- Palabras tocables de los Lesen (el guion no las trae).
- Instrucciones de los mini-juegos y `noteForModel` de las Schreiben.
- Consejo de «Mit KI üben».
