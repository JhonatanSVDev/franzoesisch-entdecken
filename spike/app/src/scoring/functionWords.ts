import { normalizeFrenchText } from './textNormalization';

/**
 * Function words (articles, pronouns, particles) do not lower the result and are shown in neutral
 * grey (PRD 4.5). The list comes from the remote config; comparison is on normalized text, so
 * "à" in the list also matches "a", and "l'" written in a sentence is matched as "l".
 */
export function buildFunctionWordSet(functionWords: readonly string[]): ReadonlySet<string> {
  return new Set(functionWords.map((functionWord) => normalizeFrenchText(functionWord).replace(/ /g, '')).filter(Boolean));
}

export function isFunctionWord(wordText: string, functionWordSet: ReadonlySet<string>): boolean {
  return functionWordSet.has(normalizeFrenchText(wordText).replace(/ /g, ''));
}
