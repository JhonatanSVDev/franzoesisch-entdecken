/**
 * First-try score of one lesson visit (PRD v7 §3.3 auto-adjust): comprehension questions, Kurz geübt,
 * the mini-game and judged speaking attempts. Only the FIRST answer of an item counts; «Zurück» and
 * repeating an exercise change nothing.
 */
export interface LessonScoreSummary {
  scoredItemCount: number;
  firstTryCorrectCount: number;
}

export class LessonScoreSheet {
  private readonly firstTryResultByItemId = new Map<string, boolean>();

  recordFirstTry(itemId: string, wasFirstTryCorrect: boolean): void {
    if (!this.firstTryResultByItemId.has(itemId)) this.firstTryResultByItemId.set(itemId, wasFirstTryCorrect);
  }

  summarize(): LessonScoreSummary {
    const firstTryResults = [...this.firstTryResultByItemId.values()];
    return { scoredItemCount: firstTryResults.length, firstTryCorrectCount: firstTryResults.filter(Boolean).length };
  }
}

/**
 * Speaking result → first-try score: perfekt/fast (and enough words offline) solved; «nochmal
 * zusammen», too short or missing required words not solved; null (no model could judge, recording
 * only) is not scored at all.
 */
export function speakingScoreOf(resultType: string | null): boolean | null {
  if (resultType === 'perfekt' || resultType === 'fast' || resultType === 'enoughWords') return true;
  if (resultType === 'nochmalZusammen' || resultType === 'tooShort' || resultType === 'missingRequiredWords') return false;
  return null;
}
