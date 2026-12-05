/**
 * «Meine Grammatik» (PRD v6): every «Kurz erklärt» the learner has read, grouped by situation
 * («Bestellen», «Sich vorstellen»), never by grammar terms. «Üben» repeats the two «Kurz geübt»
 * items right there (practice only: the Leitner review is not touched).
 */
import { useState } from 'react';
import { GapChoiceExercise } from '../src/lesson/components/GapChoiceExercise';
import { ExplanationCard } from '../src/lesson/components/ExplanationCard';
import { buildGrammarGroups } from '../src/library/learnerLibrary';
import { useLearnerLibrary } from '../src/library/useLearnerLibrary';
import { germanTexts } from '../src/i18n/de';
import { ActionButton } from '../src/ui/ActionButton';
import { BodyText, Screen, SectionHeader } from '../src/ui/Screen';
import type { Lesson } from '@franzoesisch/content-schema';

const text = germanTexts.library;

export default function GrammarScreen() {
  const { lessonsInOrder, milestonesByLessonId, isLoaded } = useLearnerLibrary();
  const grammarGroups = buildGrammarGroups(lessonsInOrder, milestonesByLessonId);
  return (
    <Screen>
      {!isLoaded ? null : grammarGroups.length === 0 ? (
        <BodyText>{text.grammarEmpty}</BodyText>
      ) : (
        <>
          <BodyText isMuted>{text.grammarIntro}</BodyText>
          {grammarGroups.map((grammarGroup) => (
            <GrammarGroupSection key={grammarGroup.situationGerman} situationGerman={grammarGroup.situationGerman} lessons={grammarGroup.entries.map((entry) => entry.lesson)} />
          ))}
        </>
      )}
    </Screen>
  );
}

function GrammarGroupSection({ situationGerman, lessons }: { situationGerman: string; lessons: readonly Lesson[] }) {
  return (
    <>
      <SectionHeader iconName="bookmark-outline">{situationGerman}</SectionHeader>
      {lessons.map((lesson) => (
        <GrammarCard key={lesson.id} lesson={lesson} />
      ))}
    </>
  );
}

function GrammarCard({ lesson }: { lesson: Lesson }) {
  const [practiceRound, setPracticeRound] = useState(0);
  const [isPracticing, setIsPracticing] = useState(false);
  return (
    <>
      <ExplanationCard microExplanation={lesson.microExplanation}>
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
