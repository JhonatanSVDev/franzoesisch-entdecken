# Episodio 6 — Revisión antes de publicar

Estado: `status: draft`. No se genera audio ni se publica hasta que la revisión esté hecha.
En los YAML, «REVISAR» marca lo que el guion no trae y se añadió.

## Preguntas para el revisor nativo

- [ ] Peluquería: ¿naturales «Le plus tôt possible», «ça vous va ?» y «Vous pouvez épeler ?»? ¿Se deletrea la W como «double vé»? ¿Suena real el SMS (RDV, «En cas d'empêchement»)?
- [ ] Contestador: ¿naturales «Vous êtes bien chez…» y «Laissez-moi un message après le bip»? Para un alquiler de corta duración, ¿«location» o «bail»?
- [ ] Fête des Lumières: ¿correcta la descripción de los lumignons del 8 de diciembre? ¿Programa verosímil?
- [ ] Correo: con un casero conocido, ¿«Monsieur,» o «Bonjour Monsieur Garnier,»? ¿Natural el asunto «Prolongation de ma location»?
- [ ] Marcado: unificar en todo el guion «c'es\[t\]» frente a «n'e\[st\]» / «qu'e\[st\]», según la convención acordada en los Episodios 1–2 (ver `content/markup-report.md`).
- [ ] Historia: la hija de Katrin no tiene nombre en estos episodios. ¿Se le dio uno en los Episodios 1–2?
- [ ] Alemán: ¿naturales «Mietverhältnis», «Signalton», «Auf Wiederhören» y «willkommen zu Hause»?

## Notas de producción

- L1: los días coinciden con diciembre de 2026 (jueves 3, viernes 4, sábado 5). Los teléfonos son ficticios. En el deletreo el TTS debe leer letra por letra: revisar el audio («Double V, E, B, E, R.» del diálogo y el mini-juego «Hör und tipp!»).
- L2: los mensajes de voz llevan el efecto de teléfono (`audioEffect: phone`: filtro suave y bip antes y después); las frases de Katrin, sin filtro. Monsieur Garnier solo aparece por voz y por correo.
- L3: Part-Dieu enlaza con el Episodio 3. Liaisons opcionales sin marcar («les meilleurs endroits», «Tu viendras avec»). El programa es inventado; los lugares son reales. Comprobar el formato del año antes de publicar.
- L4: en «un mois de plus» la s de *plus* se pronuncia; no se marca. Liaisons opcionales sin marcar («Tu as écrit», «Pas encore»).
- L4, Schreiben: para `/assess-writing`, valorar además el registro (*vous*, sin «Salut» ni «Bisous»). Si falta el saludo o la despedida, esa es la única corrección (Hito 4: `writingCriteria`).

## Añadidos y cambios respecto al guion (REVISAR)

- L1, Kurz geübt: el guion trae dos preguntas, no frases con hueco. La pregunta va como instrucción y la frase con hueco es nueva: «W, en français, c'est « ___ ».» y «Dans un numéro de téléphone, 34, c'est « ___ ».».
- L1, «Hör und tipp!»: el número de teléfono de Herausfordernd es el del salón (04 78 12 34 56).
- L1, «Genève»: el guion lo deletrea G, E, N, E, V, E; comprobar cómo lee el TTS la «è».
- L2, Freie Antwort: saludo del contestador de Claire inventado.
- Epílogo: título, asunto «RE: Prolongation de ma location» y palabras tocables.
- Objetivos, situaciones, introducciones, traducciones de Nachsprechen, ejemplos de Freie Antwort y consejo de «Mit KI üben».
