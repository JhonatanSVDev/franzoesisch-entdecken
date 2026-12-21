/**
 * «Lies deine Rede vor!» (Ep. 12): the learner reads aloud the speech she has just written. The
 * reference is her own text, so the reading is judged by how it SOUNDS, never by spelling:
 * - endings that sound the same (-é/-ée/-és/-ées/-er/-ez, -ais/-ait/-aient) are one sound, and a
 *   correction that does not change the sound is dropped («arrivé» ↔ «arrivée»);
 * - when the transcript hardly resembles her text (noise, another language, a different text), the
 *   model is not asked at all: a fixed «not understood» answer invites her to try again;
 * - corrections are worded «Achte auf …», never «Du sollst …».
 */
import type { OpenAnswerFeedback, OpenAnswerFeedbackRequest } from './feedbackLanguageModel';
import { homophoneKeyOf, splitIntoNormalizedWords } from './openAnswerSafetyRules';

/** The question the app sends with «Lies deine Rede vor!» (app/src/lesson/readAloud.ts, READ_ALOUD_QUESTION). */
export const READ_ALOUD_QUESTION = 'Un discours ! Allez, Katrin, lis-nous ton discours !';

/**
 * A whole speech (reference up to 600 characters plus a long transcript) takes Workers AI about 4 s, so
 * the usual 4 s limit cut every few readings off with the neutral answer (21 dic. 2026). 6 s keeps the
 * whole request (Azure for up to 30 s of audio plus the model) under the app's 12 s timeout.
 */
export const READ_ALOUD_PROVIDER_TIMEOUT_MILLISECONDS = 6000;

/** Default share of matching words below which the reading is not evaluated (READ_ALOUD_MINIMUM_SIMILARITY). */
export const DEFAULT_READ_ALOUD_MINIMUM_SIMILARITY = 0.35;

export const READ_ALOUD_NOT_UNDERSTOOD_PRAISE = 'Ich habe dich nicht gut verstanden – versuch es noch einmal.';

export const READ_ALOUD_NOT_UNDERSTOOD_FEEDBACK: OpenAnswerFeedback = {
  isMeaningfulAnswer: false,
  praiseGerman: READ_ALOUD_NOT_UNDERSTOOD_PRAISE,
  correctionGerman: null,
  correctedSentence: null,
  resultType: 'nochmalZusammen',
  exampleSuggestion: null,
};

/** Told to the model on top of the lesson note when she reads aloud. */
export const READ_ALOUD_MODEL_RULE =
  'She reads her text aloud: compare by SOUND, not spelling. Never correct endings that sound the same ' +
  '(-é/-ée/-és/-ées, -ais/-ait/-aient, -er/-ez), e.g. never „arrivée" for „arrivé". ' +
  'If you correct something, start correctionGerman with „Achte auf …", never „Du sollst …".';

/** Recognised by the fixed question of the app (also from APKs that send no extra field). */
export function isReadAloudRequest(textFields: { question?: string; readAloud?: string }): boolean {
  return textFields.readAloud === '1' || textFields.question?.trim() === READ_ALOUD_QUESTION;
}

/** "0.35" → 0.35; missing or out of range → the default. */
export function parseMinimumSimilarity(configuredValue: string | undefined): number {
  const parsedValue = Number(configuredValue);
  return configuredValue !== undefined && configuredValue.trim() !== '' && Number.isFinite(parsedValue) && parsedValue >= 0 && parsedValue <= 1
    ? parsedValue
    : DEFAULT_READ_ALOUD_MINIMUM_SIMILARITY;
}

/** Endings that sound alike end up as the same marker: -é family → «1», -ais family → «2». */
function soundKeyOfWord(lowerCaseWord: string): string {
  const [normalizedWord = ''] = splitIntoNormalizedWords(lowerCaseWord);
  const homophoneKey = homophoneKeyOf(normalizedWord);
  if (homophoneKey) return homophoneKey;
  const soundWord = lowerCaseWord
    .replace(/(ées|ée|és|é)$/u, '1')
    // -er/-ez only on longer words: «parler», «chez» sound like -é, «mer», «fer» do not.
    .replace(/^(.{3,})(?:er|ez)$/u, (_wholeWord, wordStem: string) => `${wordStem}1`)
    .replace(/(aient|ais|ait)$/u, '2');
  return splitIntoNormalizedWords(soundWord).join('');
}

/** The words of a French text as they sound (case, accents, punctuation and silent endings ignored). */
export function toSoundWords(frenchText: string): string[] {
  return frenchText
    .toLocaleLowerCase('fr-FR')
    .normalize('NFC')
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .map(soundKeyOfWord)
    .filter(Boolean);
}

function longestCommonSubsequenceLength(firstWords: readonly string[], secondWords: readonly string[]): number {
  let previousRow = new Array<number>(secondWords.length + 1).fill(0);
  for (const firstWord of firstWords) {
    const currentRow = [0];
    secondWords.forEach((secondWord, secondIndex) => {
      currentRow.push(firstWord === secondWord ? (previousRow[secondIndex] ?? 0) + 1 : Math.max(previousRow[secondIndex + 1] ?? 0, currentRow[secondIndex] ?? 0));
    });
    previousRow = currentRow;
  }
  return previousRow[secondWords.length] ?? 0;
}

/** 0 … 1: how much the transcript and her text share, word by word in order, by sound (Dice on the LCS). */
export function readingSimilarity(learnerTranscript: string, referenceText: string): number {
  const transcriptWords = toSoundWords(learnerTranscript);
  const referenceWords = toSoundWords(referenceText);
  if (transcriptWords.length === 0 || referenceWords.length === 0) return 0;
  return (2 * longestCommonSubsequenceLength(transcriptWords, referenceWords)) / (transcriptWords.length + referenceWords.length);
}

const QUOTED_PAIR_PATTERN = /[„"'‚«‘“]\s*([^„"'‚«»‘’“”]+?)\s*[“”"'‘’»]\s*(?:statt|anstatt|anstelle von)\s*[„"'‚«‘“]\s*([^„"'‚«»‘’“”]+?)\s*[“”"'‘’»]/u;

/**
 * True if the correction would not change what she says: the corrected sentence sounds exactly like a
 * part of her reading, or the correction only swaps two forms that sound alike („arrivée" statt „arrivé").
 */
export function correctionOnlyChangesSpelling(learnerTranscript: string, correctedSentence: string | null, correctionGerman: string | null): boolean {
  const transcriptKey = ` ${toSoundWords(learnerTranscript).join(' ')} `;
  const correctedKey = correctedSentence ? toSoundWords(correctedSentence).join(' ') : '';
  if (correctedKey !== '' && transcriptKey.includes(` ${correctedKey} `)) return true;
  const quotedPair = correctionGerman ? QUOTED_PAIR_PATTERN.exec(correctionGerman) : null;
  return quotedPair !== null && toSoundWords(quotedPair[1] ?? '').join(' ') === toSoundWords(quotedPair[2] ?? '').join(' ');
}

/** „Du sollst „X“ sagen.“ → „Achte auf „X“.“ (the prompt asks for it; small models do not always listen). */
export function rephraseAsAchteAuf(correctionGerman: string): string {
  const trimmedCorrection = correctionGerman.trim();
  const shouldSayMatch = /^Du\s+(?:sollst|solltest|musst|müsstest)\s+(.+?)\s+(?:sagen|aussprechen|lesen|verwenden|benutzen|nehmen)\s*[.!]?$/u.exec(trimmedCorrection);
  return shouldSayMatch?.[1] ? `Achte auf ${shouldSayMatch[1]}.` : trimmedCorrection;
}

/** Applied to the model's feedback for a reading: drop spelling-only corrections, word the rest «Achte auf …». */
export function applyReadAloudRules(feedback: OpenAnswerFeedback, feedbackRequest: OpenAnswerFeedbackRequest): OpenAnswerFeedback {
  if (!feedback.correctionGerman && !feedback.correctedSentence) return feedback;
  if (correctionOnlyChangesSpelling(feedbackRequest.learnerTranscript, feedback.correctedSentence, feedback.correctionGerman)) {
    return { ...feedback, correctionGerman: null, correctedSentence: null, resultType: feedback.isMeaningfulAnswer ? 'perfekt' : feedback.resultType };
  }
  return feedback.correctionGerman ? { ...feedback, correctionGerman: rephraseAsAchteAuf(feedback.correctionGerman) } : feedback;
}
