# Instructivo para la revisión nativa — «Französisch entdecken», Episodios 1–6

Gracias por ayudar. La app enseña francés a una persona **germanohablante de unos 55–60 años, nivel A2**, a través de la historia de Katrin, una alemana que pasa un mes en Lyon. Los Episodios 3–6 están en borrador: no llegan a la alumna hasta que tú los revises.

No hace falta saber nada de programación. Recibes estos archivos:

| Archivo | Qué es | Tiempo aproximado |
|---|---|---|
| `markup-report.md` | Lista de todas las palabras con su pronunciación marcada (Episodios 1–6) | 1–2 horas |
| `ep03/REVIEW.md` … `ep06/REVIEW.md` | Preguntas concretas sobre cada episodio | 15–20 min cada uno |

---

## Parte 1. La pronunciación marcada (`markup-report.md`)

La app muestra en gris las letras que **no se pronuncian** y dibuja un arco en las **liaisons**, para que la alumna lea en voz alta sin errores. Esas marcas las hizo una IA: necesitamos que una persona nativa las confirme.

### Cómo leer las marcas

| Marca | Significa | Ejemplo | Cómo se ve en la app |
|---|---|---|---|
| `[ ]` | letras mudas | `vou[s]`, `c'e[st]`, `prendr[e]` | vou**s** con la s en gris |
| `‿` | liaison obligatoria (se une con la palabra siguiente) | `vous‿êtes`, `les‿enfants` | un arco entre las dos palabras |
| m. / f. | género del grupo nominal | `ma voisin[e]` → f. | color del género |

Ten en cuenta:
- Se marca la pronunciación **estándar, en habla cuidada pero natural**, la de un audio de curso de idiomas. Ni la más formal ni la más relajada.
- La **e muda final** se marca siempre como muda (`prendr[e]`, `semain[es]`), aunque en el sur o en la poesía se pronuncie.
- **Solo se marcan las liaisons obligatorias.** Las opcionales («tu as‿aimé», «pas‿encore») se dejan sin marcar a propósito. Si crees que alguna sin marcar es obligatoria, dilo.
- No se marca la **elisión** (`j'ai`, `c'est`); ya está escrita.

### Qué hacer

1. Recorre las tres tablas: **1a. Letras mudas**, **1b. Liaisons** y **1c. Género**. Cada palabra aparece **una sola vez**, aunque salga muchas veces en las lecciones, así que basta con comprobarla una vez.
2. Si la forma es correcta, cambia `☐` por `☑` (o pon una `x`).
3. Si **no** es correcta, deja `☐` y escribe al lado la forma buena, con las mismas marcas. Por ejemplo:
   - `| ☐ | `fil[s]` | … |` → *«fils (hijo): la s se pronuncia → fils»*
   - `| ☐ | `vingt[s]` | … |` → *«en "vingt-deux" se pronuncia la t → vingt-deux»*
4. Las secciones **2 (Inconsistencias)**, **3 (Avisos)** y **4 (Hablantes)** están vacías: ya se corrigieron. No hace falta hacer nada con ellas.

Si algo depende del contexto (por ejemplo, «plus» se pronuncia distinto según la frase), escríbelo con la frase y lo miramos juntos.

---

## Parte 2. Las preguntas de cada episodio (`REVIEW.md`)

Cada episodio tiene un `REVIEW.md` con:

- **Preguntas para el revisor nativo** (casillas `- [ ]`): lo que más necesitamos. ¿Es natural esta frase? ¿Es real este precio o este lugar de Lyon? ¿Es adecuado el «tu» o el «vous»? Responde debajo de cada pregunta. Un «sí, está bien» también vale.
- **Notas de producción** y **Añadidos que no trae el guion**: son para nosotros. Léelos solo si tienes tiempo; si algo te chirría, dilo.

Lo que más nos importa, por orden:

1. **Errores de francés**: gramática, ortografía, acentos.
2. **Frases poco naturales**: correctas, pero que un francés no diría así. Propón cómo lo diría.
3. **Datos reales**: precios, horarios, lugares, costumbres de Lyon o de Francia.
4. **Registro**: «tu» o «vous», saludos y despedidas, sobre todo en el correo formal del Episodio 6.

Las **traducciones al alemán** las revisa otra persona. Solo coméntalas si ves algo claramente mal.

---

## Cómo devolver la revisión

Lo más cómodo:

- Devuelve los mismos archivos con tus marcas y comentarios. Escribe donde quieras; no hace falta respetar el formato.
- O manda una lista simple, por ejemplo:

  ```
  markup: fil[s] → fils
  markup: plu[s] en «un mois de plus» → plus (la s se pronuncia)
  ep04 L3: «Ça vous fait mal ?» → mejor «Vous avez mal ?»
  ep05 pregunta 2: sí, el precio es realista
  ```

No corrijas los archivos de las lecciones directamente; las correcciones las aplicamos nosotros. Después generaremos el audio y te podremos pedir que escuches algunas frases (horas, números, el deletreo, las liaisons opcionales).

¡Merci beaucoup !
