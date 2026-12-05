/**
 * The modular lesson engine (PRD v6 4.1): a lesson becomes a list of steps in a stable order —
 * 1 Hören zuerst → 2 Neue Wörter → 3 Dialog → 4 Kurz erklärt (+ Kurz geübt) → 5 Sprechen (one
 * screen per exercise) → 6 Lesen or Schreiben → 7 mini game. A component without content is left
 * out. Without «Hören zuerst» (older content) the scene gets its own first step.
 * Step keys are built from content ids, so the resume position survives a corrected script (an id
 * that disappears simply starts the lesson over).
 */
import type { Lesson, MiniGame, SpeakingExercise } from '@franzoesisch/content-schema';

export type LessonStep =
  | { stepKey: string; kind: 'scene' }
  | { stepKey: string; kind: 'hoerenZuerst' }
  | { stepKey: string; kind: 'vocabulary' }
  | { stepKey: string; kind: 'dialogue' }
  | { stepKey: string; kind: 'explanation' }
  | { stepKey: string; kind: 'speaking'; exercise: SpeakingExercise }
  | { stepKey: string; kind: 'lesen' }
  | { stepKey: string; kind: 'schreiben' }
  | { stepKey: string; kind: 'miniGame'; miniGame: MiniGame };

export type LessonStepKind = LessonStep['kind'];

export function buildLessonSteps(lesson: Lesson): LessonStep[] {
  const lessonSteps: LessonStep[] = [lesson.hoerenZuerst ? { stepKey: 'hoerenZuerst', kind: 'hoerenZuerst' } : { stepKey: 'scene', kind: 'scene' }];
  if (lesson.vocabulary.length > 0) lessonSteps.push({ stepKey: 'vocabulary', kind: 'vocabulary' });
  if (lesson.dialogue.length > 0) lessonSteps.push({ stepKey: 'dialogue', kind: 'dialogue' });
  lessonSteps.push({ stepKey: 'explanation', kind: 'explanation' });
  for (const exercise of lesson.speaking) lessonSteps.push({ stepKey: `speaking:${exercise.id}`, kind: 'speaking', exercise });
  if (lesson.lesen) lessonSteps.push({ stepKey: 'lesen', kind: 'lesen' });
  else if (lesson.schreiben) lessonSteps.push({ stepKey: `schreiben:${lesson.schreiben.id}`, kind: 'schreiben' });
  lessonSteps.push({ stepKey: `miniGame:${lesson.miniGame.id}`, kind: 'miniGame', miniGame: lesson.miniGame });
  return lessonSteps;
}

export interface StepPosition {
  /** 1-based number among the named steps (the speaking exercises count as one step). */
  stepNumber: number;
  stepCount: number;
  stepKind: LessonStepKind;
  /** Inside «Sprechen»: exercise n of m. */
  exerciseNumber?: number;
  exerciseCount?: number;
}

/** «Schritt 5 von 7 · Übung 2 von 3»: the learner sees the seven steps of PRD 4.1, not every screen. */
export function describeStepPosition(lessonSteps: readonly LessonStep[], stepIndex: number): StepPosition {
  const groupStartIndexes = lessonSteps.flatMap((lessonStep, index) => (index === 0 || lessonStep.kind !== lessonSteps[index - 1]?.kind ? [index] : []));
  const currentStep = lessonSteps[stepIndex];
  const groupNumber = groupStartIndexes.filter((groupStart) => groupStart <= stepIndex).length;
  const stepPosition: StepPosition = { stepNumber: Math.max(1, groupNumber), stepCount: groupStartIndexes.length, stepKind: currentStep?.kind ?? 'scene' };
  if (currentStep?.kind === 'speaking') {
    const speakingIndexes = lessonSteps.flatMap((lessonStep, index) => (lessonStep.kind === 'speaking' ? [index] : []));
    if (speakingIndexes.length > 1) {
      stepPosition.exerciseNumber = speakingIndexes.indexOf(stepIndex) + 1;
      stepPosition.exerciseCount = speakingIndexes.length;
    }
  }
  return stepPosition;
}

/**
 * «Weiter» after going back with «Zurück»: a step the learner already passed is not saved again,
 * so the resume position never moves backwards.
 */
export function isFirstVisitOfStep(stepIndex: number, furthestReachedStepIndex: number): boolean {
  return stepIndex >= furthestReachedStepIndex;
}

/** Index to open the lesson at: the saved step if it still exists, otherwise the start. */
export function findResumeStepIndex(lessonSteps: readonly LessonStep[], resumeStepKey: string | null): number {
  if (!resumeStepKey) return 0;
  const savedStepIndex = lessonSteps.findIndex((lessonStep) => lessonStep.stepKey === resumeStepKey);
  return savedStepIndex === -1 ? 0 : savedStepIndex;
}

/** Key saved after finishing the step at finishedStepIndex; null when the lesson is complete. */
export function nextResumeStepKey(lessonSteps: readonly LessonStep[], finishedStepIndex: number): string | null {
  return lessonSteps[finishedStepIndex + 1]?.stepKey ?? null;
}

/** «Das kann ich schon» (PRD 3.3): passed only if every item was solved without help. */
export function isChallengePassed(itemResults: readonly boolean[], itemCount: number): boolean {
  return itemCount > 0 && itemResults.length === itemCount && itemResults.every(Boolean);
}

export type LessonDisplayStatus = 'notStarted' | 'inProgress' | 'completed' | 'skipped';

export function describeLessonStatus(progressStatus: 'inProgress' | 'completed' | 'skipped' | undefined, resumeStepKey: string | null | undefined): LessonDisplayStatus {
  if (progressStatus === 'completed' || progressStatus === 'skipped') return progressStatus;
  if (progressStatus === 'inProgress' && resumeStepKey) return 'inProgress';
  return 'notStarted';
}

export type CardMove = { kind: 'showCard'; cardIndex: number } | { kind: 'leaveStep' };

/**
 * One way to move (PRD 9): «Weiter» shows the next card and, after the last one, goes to the next
 * step; «Zurück» does the opposite. Swiping the cards changes cardIndex directly.
 */
export function moveThroughCards(cardIndex: number, cardCount: number, direction: 'forward' | 'back'): CardMove {
  const nextCardIndex = direction === 'forward' ? cardIndex + 1 : cardIndex - 1;
  return nextCardIndex >= 0 && nextCardIndex < cardCount ? { kind: 'showCard', cardIndex: nextCardIndex } : { kind: 'leaveStep' };
}
