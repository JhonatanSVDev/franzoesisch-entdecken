/**
 * Test 3: the model wrote Spanish sentences into praiseGerman. Learner-facing text must be German;
 * French is allowed only inside quotation marks (and in correctedSentence, which is not checked here).
 */

/** Frequent Spanish words that are neither German nor (unquoted) common French. */
const TYPICAL_SPANISH_WORDS = new Set([
  'que', 'con', 'una', 'por', 'para', 'muy', 'pero', 'también', 'tambien', 'está', 'esta', 'estás', 'tus', 'propias',
  'palabras', 'ejemplo', 'respuesta', 'responde', 'respondiste', 'cena', 'hablas', 'has', 'dicho', 'hecho', 'puedes',
  'intenta', 'otra', 'vez', 'frase', 'bueno', 'buena', 'muy', 'cómo', 'como', 'qué', 'el', 'las', 'del', 'y', 'oído', 'oido',
]);

/** Characters that never appear in German (or French) learner text. */
const SPANISH_ONLY_CHARACTERS = /[¡¿ñáíóú]/iu;

/** Removes quoted French („…“, "…", «…», ‚…‘) so quoted examples do not count. */
function removeQuotedText(learnerFacingText: string): string {
  return learnerFacingText.replace(/„[^“”"]*[“”"]|"[^"]*"|«[^»]*»|‚[^‘’']*[‘’']|“[^”]*”/gu, ' ');
}

/**
 * Returns a short description of the non-German text found, or null if the texts look German.
 * Two Spanish words (or one Spanish-only character) are needed, so single loanwords pass.
 */
export function findNonGermanText(learnerFacingTexts: readonly string[]): string | null {
  const unquotedText = removeQuotedText(learnerFacingTexts.join(' '));
  const spanishCharacter = SPANISH_ONLY_CHARACTERS.exec(unquotedText);
  if (spanishCharacter) return `character „${spanishCharacter[0]}“`;
  const spanishWords = unquotedText
    .toLowerCase()
    .split(/[^\p{L}]+/u)
    .filter((word) => TYPICAL_SPANISH_WORDS.has(word));
  return spanishWords.length >= 2 ? `words: ${[...new Set(spanishWords)].slice(0, 4).join(', ')}` : null;
}
