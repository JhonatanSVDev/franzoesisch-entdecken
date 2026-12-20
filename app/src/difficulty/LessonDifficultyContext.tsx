/**
 * The difficulty chosen for the current lesson, and the recorder for its first-try score. Outside a
 * lesson (review, challenges, level test) there is no provider: everything behaves like «Normal» and
 * nothing is scored.
 */
import { createContext, useContext, type ReactNode } from 'react';
import type { ListeningSpeed } from '../persistence/settingsRepository';
import { behaviorOf, type DifficultyBehavior, type DifficultyMode } from './difficultyRules';

const LessonDifficultyContext = createContext<DifficultyMode | null>(null);
/** The «Hörtempo» the lesson started with: changing the setting meanwhile only affects new lessons. */
const LessonListeningSpeedContext = createContext<ListeningSpeed | null>(null);

export type ScoredItemRecorder = (itemId: string, wasFirstTryCorrect: boolean) => void;
const ScoredItemRecorderContext = createContext<ScoredItemRecorder | null>(null);

const ignoreScoredItem: ScoredItemRecorder = () => undefined;

export function LessonDifficultyProvider({
  difficultyMode,
  lessonListeningSpeed,
  onScoredItem,
  children,
}: {
  difficultyMode: DifficultyMode;
  lessonListeningSpeed: ListeningSpeed;
  onScoredItem: ScoredItemRecorder;
  children: ReactNode;
}) {
  return (
    <LessonDifficultyContext.Provider value={difficultyMode}>
      <LessonListeningSpeedContext.Provider value={lessonListeningSpeed}>
        <ScoredItemRecorderContext.Provider value={onScoredItem}>{children}</ScoredItemRecorderContext.Provider>
      </LessonListeningSpeedContext.Provider>
    </LessonDifficultyContext.Provider>
  );
}

/** null outside a lesson (then the setting applies). */
export function useLessonListeningSpeed(): ListeningSpeed | null {
  return useContext(LessonListeningSpeedContext);
}

/** null outside a lesson. */
export function useLessonDifficultyMode(): DifficultyMode | null {
  return useContext(LessonDifficultyContext);
}

export function useDifficultyBehavior(): DifficultyBehavior {
  return behaviorOf(useContext(LessonDifficultyContext));
}

/** A no-op outside a lesson. */
export function useScoredItemRecorder(): ScoredItemRecorder {
  return useContext(ScoredItemRecorderContext) ?? ignoreScoredItem;
}
