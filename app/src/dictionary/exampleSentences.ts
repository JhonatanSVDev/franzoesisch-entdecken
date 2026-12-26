/** Up to two example sentences for a looked-up word, taken from the lessons on the phone. Pure logic. */
import type { LoadedEpisode } from '../content/contentLibrary';
import { normalizeFrenchWord, splitFrenchText } from './frenchDictionary';

export interface ExampleSentence {
  french: string;
  german: string;
}

export const MAXIMUM_EXAMPLE_COUNT = 2;
/** Short sentences only: the sheet must stay readable on a small phone. */
const MAXIMUM_EXAMPLE_CHARACTERS = 90;

/** Every short sentence with its translation, in the order of the lessons (early lessons = easier). */
export function collectExampleSentences(loadedEpisodes: readonly LoadedEpisode[]): ExampleSentence[] {
  const exampleByFrench = new Map<string, ExampleSentence>();
  const addExample = (french: string, german: string | undefined) => {
    if (german && french.length <= MAXIMUM_EXAMPLE_CHARACTERS && !exampleByFrench.has(french)) exampleByFrench.set(french, { french, german });
  };
  for (const { lessons } of loadedEpisodes) {
    for (const lesson of lessons) {
      for (const dialogueLine of lesson.dialogue) addExample(dialogueLine.spoken.sentence.cleanText, dialogueLine.german);
      for (const exercise of lesson.speaking) {
        if (exercise.type === 'nachsprechen') addExample(exercise.model.sentence.cleanText, exercise.german);
      }
      for (const reviewItem of lesson.reviewItems) {
        // «Sag, dass …» is an instruction, not a translation.
        if (!reviewItem.germanIsInstruction) addExample(reviewItem.french.sentence.cleanText, reviewItem.german);
      }
    }
  }
  return [...exampleByFrench.values()];
}

function containsWord(frenchSentence: string, normalizedWord: string): boolean {
  return splitFrenchText(frenchSentence).some((textPiece) => {
    if (!textPiece.isWord) return false;
    const sentenceWord = normalizeFrenchWord(textPiece.text);
    return sentenceWord === normalizedWord || sentenceWord.split(/(?<=')|-/).includes(normalizedWord);
  });
}

export function findExampleSentences(
  exampleSentences: readonly ExampleSentence[],
  frenchWord: string,
  /** The sentence she is reading: seeing it again would not help. */
  sentenceOnScreen: string,
): ExampleSentence[] {
  const normalizedWord = normalizeFrenchWord(frenchWord);
  const isOnScreen = (french: string) => sentenceOnScreen !== '' && (french.includes(sentenceOnScreen) || sentenceOnScreen.includes(french));
  // A single word is a vocabulary card, not an example.
  const isUsefulExample = ({ french }: ExampleSentence) => french.trim().includes(' ') && !isOnScreen(french) && containsWord(french, normalizedWord);
  const foundExamples: ExampleSentence[] = [];
  for (const exampleSentence of exampleSentences) {
    if (isUsefulExample(exampleSentence)) foundExamples.push(exampleSentence);
    if (foundExamples.length === MAXIMUM_EXAMPLE_COUNT) break;
  }
  return foundExamples;
}
