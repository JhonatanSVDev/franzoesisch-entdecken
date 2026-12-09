/**
 * Katrins Satz (PRD 4.5): the learner says Katrin's line from a German hint. What counts is the
 * CONTENT, not the pronunciation: the transcript (Azure online, device recogniser offline) is
 * compared with every accepted answer and the closest one decides Perfekt / Fast / Nochmal.
 * Open exercises (openEvaluation) accept any sentence with the required words: online the language
 * model judges it, offline the required words are enough.
 * A spelling answer («Double V, E, B, E, R.») is compared letter by letter (spelledLetters.ts).
 */
import { mapWordComparisonToResult, type GuidedSentenceResult } from './scoring/resultMapping';
import { lettersInTranscript, spelledLettersOf, toSpelledLetterText } from './scoring/spelledLetters';
import { normalizeFrenchText } from './scoring/textNormalization';
import { compareTranscriptWithReference } from './scoring/wordComparison';

export interface ClosestAnswerResult {
  acceptedAnswer: string;
  guidedResult: GuidedSentenceResult;
}

const RESULT_RANK: Record<GuidedSentenceResult['resultType'], number> = { perfekt: 0, fast: 1, nochmalZusammen: 2 };

/** Every letter counts: none of them is a function word ("a", "y"). */
const NO_FUNCTION_WORDS: ReadonlySet<string> = new Set();

/**
 * One accepted answer against the transcript. A spelling is compared as letters (exactly: one
 * wrong letter is a wrong letter); any other sentence word by word with the recogniser tolerance.
 */
export function evaluateAgainstAcceptedAnswer(
  transcript: string,
  acceptedAnswer: string,
  functionWordSet: ReadonlySet<string>,
  maximumEditDistance: number,
): GuidedSentenceResult {
  const expectedLetters = spelledLettersOf(acceptedAnswer);
  if (expectedLetters) {
    const letterComparison = compareTranscriptWithReference(toSpelledLetterText(expectedLetters), toSpelledLetterText(lettersInTranscript(transcript)), 0);
    return mapWordComparisonToResult(letterComparison, NO_FUNCTION_WORDS);
  }
  return mapWordComparisonToResult(compareTranscriptWithReference(acceptedAnswer, transcript, maximumEditDistance), functionWordSet);
}

export function evaluateAgainstAcceptedAnswers(
  transcript: string,
  acceptedAnswers: readonly string[],
  functionWordSet: ReadonlySet<string>,
  maximumEditDistance: number,
): ClosestAnswerResult {
  let bestResult: ClosestAnswerResult | null = null;
  for (const acceptedAnswer of acceptedAnswers) {
    const guidedResult = evaluateAgainstAcceptedAnswer(transcript, acceptedAnswer, functionWordSet, maximumEditDistance);
    const isBetter =
      !bestResult ||
      RESULT_RANK[guidedResult.resultType] < RESULT_RANK[bestResult.guidedResult.resultType] ||
      (RESULT_RANK[guidedResult.resultType] === RESULT_RANK[bestResult.guidedResult.resultType] &&
        guidedResult.flaggedContentWordCount < bestResult.guidedResult.flaggedContentWordCount);
    if (isBetter) bestResult = { acceptedAnswer, guidedResult };
  }
  if (!bestResult) throw new Error('Katrins Satz needs at least one accepted answer');
  return bestResult;
}

/** "parce que" is found in "Je suis là parce que…" and in "parce qu'il…" (normalised, apostrophes removed). */
export function findMissingRequiredWords(transcript: string, requiredWords: readonly string[]): string[] {
  const normalizedTranscript = ` ${normalizeFrenchText(transcript)} `;
  return requiredWords.filter((requiredWord) => {
    const normalizedRequiredWord = normalizeFrenchText(requiredWord);
    if (normalizedRequiredWord === '') return false;
    const elidedForm = normalizedRequiredWord.replace(/e$/, ''); // "que" → "qu" before a vowel
    return !normalizedTranscript.includes(` ${normalizedRequiredWord} `) && !normalizedTranscript.includes(` ${elidedForm}`);
  });
}

/** Text for the language model when an open Katrins Satz is judged online: the task, every example of the script and the required words. */
export function buildNoteForOpenKatrinsSatz(instructionGerman: string, requiredWords: readonly string[], acceptedAnswers: readonly string[] = []): string {
  const examplesPart = acceptedAnswers.length > 0 ? ` Examples (only ideas): ${acceptedAnswers.map((acceptedAnswer) => `"${acceptedAnswer}"`).join(' | ')}.` : '';
  const requiredPart = requiredWords.length > 0 ? ` The sentence must use: ${requiredWords.map((requiredWord) => `"${requiredWord}"`).join(', ')}.` : '';
  return `Task given to the learner in German: "${instructionGerman}". Any meaningful French sentence that fulfils the task is correct.${requiredPart}${examplesPart}`;
}
