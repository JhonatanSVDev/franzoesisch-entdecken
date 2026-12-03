import { areWordsCloseEnough } from './levenshtein';
import { splitSentenceIntoWords, type SentenceWord } from './textNormalization';

export interface ComparedReferenceWord extends SentenceWord {
  wasSpoken: boolean;
}

export interface WordComparisonResult {
  referenceWords: ComparedReferenceWord[];
  /** Words the learner said that are not in the reference sentence. */
  extraSpokenWords: string[];
}

/**
 * Aligns the transcript with the reference sentence word by word (longest common subsequence),
 * so a missing or extra word does not shift every following word into "not spoken".
 * maximumEditDistance > 0 tolerates small spelling differences of the recogniser
 * ("et"/"est", "parc"/"parce"), compared after normalization.
 */
export function compareTranscriptWithReference(referenceSentence: string, transcript: string, maximumEditDistance = 0): WordComparisonResult {
  const referenceWords = splitSentenceIntoWords(referenceSentence);
  const spokenWords = splitSentenceIntoWords(transcript);
  const wordsMatch = (referenceWord: SentenceWord, spokenWord: SentenceWord): boolean =>
    areWordsCloseEnough(referenceWord.normalizedWord, spokenWord.normalizedWord, maximumEditDistance);

  // commonLengthTable[referenceIndex][spokenIndex] = LCS length of the remaining suffixes
  const commonLengthTable: number[][] = Array.from({ length: referenceWords.length + 1 }, () =>
    new Array<number>(spokenWords.length + 1).fill(0),
  );
  const tableValue = (referenceIndex: number, spokenIndex: number): number =>
    commonLengthTable[referenceIndex]?.[spokenIndex] ?? 0;

  for (let referenceIndex = referenceWords.length - 1; referenceIndex >= 0; referenceIndex--) {
    const tableRow = commonLengthTable[referenceIndex]!;
    for (let spokenIndex = spokenWords.length - 1; spokenIndex >= 0; spokenIndex--) {
      tableRow[spokenIndex] =
        wordsMatch(referenceWords[referenceIndex]!, spokenWords[spokenIndex]!)
          ? tableValue(referenceIndex + 1, spokenIndex + 1) + 1
          : Math.max(tableValue(referenceIndex + 1, spokenIndex), tableValue(referenceIndex, spokenIndex + 1));
    }
  }

  const comparedReferenceWords: ComparedReferenceWord[] = [];
  const extraSpokenWords: string[] = [];
  let referenceIndex = 0;
  let spokenIndex = 0;
  while (referenceIndex < referenceWords.length && spokenIndex < spokenWords.length) {
    const referenceWord = referenceWords[referenceIndex]!;
    const spokenWord = spokenWords[spokenIndex]!;
    if (wordsMatch(referenceWord, spokenWord)) {
      comparedReferenceWords.push({ ...referenceWord, wasSpoken: true });
      referenceIndex++;
      spokenIndex++;
    } else if (tableValue(referenceIndex + 1, spokenIndex) >= tableValue(referenceIndex, spokenIndex + 1)) {
      comparedReferenceWords.push({ ...referenceWord, wasSpoken: false });
      referenceIndex++;
    } else {
      extraSpokenWords.push(spokenWord.displayWord);
      spokenIndex++;
    }
  }
  for (; referenceIndex < referenceWords.length; referenceIndex++) {
    comparedReferenceWords.push({ ...referenceWords[referenceIndex]!, wasSpoken: false });
  }
  for (; spokenIndex < spokenWords.length; spokenIndex++) extraSpokenWords.push(spokenWords[spokenIndex]!.displayWord);

  return { referenceWords: comparedReferenceWords, extraSpokenWords };
}
