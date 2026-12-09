/**
 * The difficulty chosen for the current lesson, and the recorder for its first-try score. Outside a
 * lesson (review, challenges, level test) there is no provider: everything behaves like «Normal» and
 * nothing is scored.
 */
import { createContext, useContext, type ReactNode } from 'react';
import { behaviorOf, type DifficultyBehavior, type DifficultyMode } from './difficultyRules';

const LessonDifficultyContext = createContext<DifficultyMode | null>(null);

export type ScoredItemRecorder = (itemId: string, wasFirstTryCorrect: boolean) => void;
const ScoredItemRecorderContext = createContext<ScoredItemRecorder | null>(null);

const ignoreScoredItem: ScoredItemRecorder = () => undefined;

export function LessonDifficultyProvider({
  difficultyMode,
  onScoredItem,
  children,
}: {
  difficultyMode: DifficultyMode;
  onScoredItem: ScoredItemRecorder;
  children: ReactNode;
}) {
  return (
    <LessonDifficultyContext.Provider value={difficultyMode}>
      <ScoredItemRecorderContext.Provider value={onScoredItem}>{children}</ScoredItemRecorderContext.Provider>
    </LessonDifficultyContext.Provider>
  );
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
