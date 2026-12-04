import { feedbackTemplates } from './feedback/feedbackTemplates';
import { countSpokenWords } from './scoring/textNormalization';

export interface EncouragementTemplate {
  templateNumber: number;
  message: string;
}

/** Picks a reviewed category-4 template ("encourage after the third attempt"), never the same twice in a row. */
export function pickEncouragementTemplate(lastTemplateNumber: number | null, randomNumberGenerator: () => number = Math.random): EncouragementTemplate {
  const candidates = feedbackTemplates.filter(
    (template) => template.subtype === 'encourageAfterThirdAttempt' && template.templateNumber !== lastTemplateNumber,
  );
  const chosen = candidates[Math.floor(randomNumberGenerator() * candidates.length)] ?? candidates[0];
  return { templateNumber: chosen?.templateNumber ?? 0, message: chosen?.text ?? '' };
}

export type OfflineOpenAnswerVerdict = 'enoughWords' | 'tooShort' | 'missingRequiredWords';

/** PRD 4.5: offline, at least two French words count as an answer (detailed feedback needs internet). */
export function judgeOfflineOpenAnswer(transcript: string, minimumWords: number, missingRequiredWords: readonly string[]): OfflineOpenAnswerVerdict {
  if (countSpokenWords(transcript) < minimumWords) return 'tooShort';
  if (missingRequiredWords.length > 0) return 'missingRequiredWords';
  return 'enoughWords';
}
