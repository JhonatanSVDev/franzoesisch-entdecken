import type { Lesson } from '@franzoesisch/content-schema';
import { useScoredItemRecorder } from '../../difficulty/LessonDifficultyContext';
import { germanTexts } from '../../i18n/de';
import { Heading, SectionHeader } from '../../ui/Screen';
import { ExplanationCard } from '../components/ExplanationCard';
import { GapChoiceExercise } from '../components/GapChoiceExercise';

/** Kurz erklärt (PRD 4.4): one idea, in German, with French examples in italics; then «Kurz geübt», two quick gap items. */
export function ExplanationStep({ lesson }: { lesson: Lesson }) {
  const recordScoredItem = useScoredItemRecorder();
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
              onAnswered={(solvedWithoutHelp) => recordScoredItem(gapExercise.id, solvedWithoutHelp)}
            />
          ))}
        </>
      ) : null}
    </>
  );
}
