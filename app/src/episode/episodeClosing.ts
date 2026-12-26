/**
 * Episode closing (PRD 4.6), pure logic: when is an episode done (every lesson completed, or
 * skipped with «Das kann ich schon»), the «Du kannst jetzt: …» text, and the episode order for
 * «Mit KI üben».
 */
export type LessonFinishStatus = 'inProgress' | 'completed' | 'skipped';

export interface EpisodeCompletion {
  finishedLessonCount: number;
  lessonCount: number;
  isComplete: boolean;
}

export function describeEpisodeCompletion(
  lessonIds: readonly string[],
  statusByLessonId: ReadonlyMap<string, { status: LessonFinishStatus }>,
  justFinishedLessonId: string | null = null,
): EpisodeCompletion {
  const finishedLessonCount = lessonIds.filter((lessonId) => {
    if (lessonId === justFinishedLessonId) return true;
    const lessonStatus = statusByLessonId.get(lessonId)?.status;
    return lessonStatus === 'completed' || lessonStatus === 'skipped';
  }).length;
  return { finishedLessonCount, lessonCount: lessonIds.length, isComplete: lessonIds.length > 0 && finishedLessonCount === lessonIds.length };
}

const CAN_DO_PREFIX = /^\s*Du kannst jetzt:\s*/i;

/** The content says «Du kannst jetzt: …»; the heading already says it, so only the rest is shown below it. */
export function canDoListText(closingCanDoGerman: string): string {
  return closingCanDoGerman.replace(CAN_DO_PREFIX, '').trim();
}
