/**
 * «Meine Grammatik» (PRD v6): every «Kurz erklärt» the learner has read, grouped by situation
 * («Bestellen», «Sich vorstellen»), never by grammar terms. «Üben» repeats the two «Kurz geübt»
 * items right there (practice only: the Leitner review is not touched).
 */
import { useState } from 'react';
import { GapChoiceExercise } from '../src/lesson/components/GapChoiceExercise';
import { ExplanationCard } from '../src/lesson/components/ExplanationCard';
import { buildGrammarGroups, type LessonSource } from '../src/library/learnerLibrary';
import { useLearnerLibrary } from '../src/library/useLearnerLibrary';
import { germanTexts } from '../src/i18n/de';
import { ActionButton } from '../src/ui/ActionButton';
import { CollapsibleSection } from '../src/ui/CollapsibleSection';
import { BodyText, Screen } from '../src/ui/Screen';
import type { Lesson } from '@franzoesisch/content-schema';

const text = germanTexts.library;

export default function GrammarScreen() {
  const { lessonsInOrder, milestonesByLessonId, sourceByLessonId, isLoaded } = useLearnerLibrary();
  const grammarGroups = buildGrammarGroups(lessonsInOrder, milestonesByLessonId);
  return (
    <Screen>
      {!isLoaded ? null : grammarGroups.length === 0 ? (
        <BodyText>{text.grammarEmpty}</BodyText>
      ) : (
        <>
          <BodyText isMuted>{text.grammarIntro}</BodyText>
          {grammarGroups.map((grammarGroup) => (
            <GrammarGroupSection
              key={grammarGroup.situationGerman}
              situationGerman={grammarGroup.situationGerman}
              lessons={grammarGroup.entries.map((entry) => entry.lesson)}
              sourceByLessonId={sourceByLessonId}
              isInitiallyOpen={grammarGroups.length === 1}
            />
          ))}
        </>
      )}
    </Screen>
  );
}

function GrammarGroupSection({
  situationGerman,
  lessons,
  sourceByLessonId,
  isInitiallyOpen,
}: {
  situationGerman: string;
  lessons: readonly Lesson[];
  sourceByLessonId: ReadonlyMap<string, LessonSource>;
  isInitiallyOpen: boolean;
}) {
  return (
    <CollapsibleSection title={situationGerman} detailText={text.explanationCount(lessons.length)} isInitiallyOpen={isInitiallyOpen}>
      {lessons.map((lesson) => (
        <GrammarCard key={lesson.id} lesson={lesson} lessonSource={sourceByLessonId.get(lesson.id)} />
      ))}
    </CollapsibleSection>
  );
}

function GrammarCard({ lesson, lessonSource }: { lesson: Lesson; lessonSource: LessonSource | undefined }) {
  const [practiceRound, setPracticeRound] = useState(0);
  const [isPracticing, setIsPracticing] = useState(false);
  return (
    <>
      <ExplanationCard microExplanation={lesson.microExplanation}>
        {lessonSource ? <BodyText isMuted>{text.sourceLabel(lessonSource.episodeOrder, lessonSource.lessonOrder)}</BodyText> : null}
        {lesson.kurzGeuebt.length > 0 ? (
          <ActionButton
            buttonLabel={isPracticing ? text.practiceDone : text.practiceButton}
            iconName={isPracticing ? 'checkmark' : 'create-outline'}
            isHighlighted={!isPracticing}
            onPress={() => {
              if (!isPracticing) setPracticeRound((round) => round + 1);
              setIsPracticing((wasPracticing) => !wasPracticing);
            }}
          />
        ) : null}
      </ExplanationCard>
      {isPracticing
        ? lesson.kurzGeuebt.map((gapExercise) => <GapChoiceExercise key={`${gapExercise.id}-${practiceRound}`} gapExercise={gapExercise} />)
        : null}
    </>
  );
}
