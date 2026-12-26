import type { Lesson } from '@franzoesisch/content-schema';
import { useEffect, useState } from 'react';
import { useScoredItemRecorder } from '../../difficulty/LessonDifficultyContext';
import { germanTexts } from '../../i18n/de';
import { Heading, SectionHeader } from '../../ui/Screen';
import { ExplanationCard } from '../components/ExplanationCard';
import { GapChoiceExercise } from '../components/GapChoiceExercise';

/** Kurz erklärt (PRD 4.4): one idea, in German, with French examples in italics; then «Kurz geübt», two quick gap items. */
export function ExplanationStep({ lesson, onCompleted }: { lesson: Lesson; onCompleted: () => void }) {
  const recordScoredItem = useScoredItemRecorder();
  const [solvedGapIds, setSolvedGapIds] = useState<ReadonlySet<string>>(() => new Set());
  const areAllGapsSolved = lesson.kurzGeuebt.length > 0 && lesson.kurzGeuebt.every((gapExercise) => solvedGapIds.has(gapExercise.id));
  useEffect(() => {
    if (areAllGapsSolved) onCompleted();
  }, [areAllGapsSolved, onCompleted]);
  return (
    <>
      <Heading>{germanTexts.lesson.explanationTitle}</Heading>
      <ExplanationCard microExplanation={lesson.microExplanation} />
      {lesson.kurzGeuebt.length > 0 ? (
        <>
          <SectionHeader iconName="create-outline">{germanTexts.lesson.kurzGeuebtTitle}</SectionHeader>
          {lesson.kurzGeuebt.map((gapExercise) => (
            <GapChoiceExercise
              key={gapExercise.id}
              gapExercise={gapExercise}
              onAnswered={(solvedWithoutHelp) => {
                recordScoredItem(gapExercise.id, solvedWithoutHelp);
                setSolvedGapIds((previousIds) => new Set([...previousIds, gapExercise.id]));
              }}
            />
          ))}
        </>
      ) : null}
    </>
  );
}
