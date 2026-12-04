import type { ChallengeItem } from '@franzoesisch/content-schema';
import { useEffect, useMemo, useRef } from 'react';
import { germanTexts } from '../../i18n/de';
import { Heading } from '../../ui/Screen';
import { useOpenAnswerAttempt } from '../useOpenAnswerAttempt';
import { SpeakArea } from './ExerciseParts';
import { OpenFeedbackView } from './OpenFeedbackView';

type SprechenItem = Extract<ChallengeItem, { type: 'sprechen' }>;

/** A short spoken item of «Das kann ich schon», judged like a free answer. */
export function SprechenChallengeItem({ challengeItem, onFinished }: { challengeItem: SprechenItem; onFinished: (solvedWithoutHelp: boolean) => void }) {
  const openAnswerRequest = useMemo(
    () => ({
      question: challengeItem.instructionGerman,
      suggestedAnswer: challengeItem.suggestedAnswer.sentence.cleanText,
      noteForModel: `Task given to the learner in German: "${challengeItem.instructionGerman}". Any meaningful French sentence that fulfils the task is correct.`,
    }),
    [challengeItem],
  );
  const { speechAttempt, shownFeedback } = useOpenAnswerAttempt(`Challenge ${challengeItem.id}`, openAnswerRequest, challengeItem.requiredWords, {
    exerciseId: challengeItem.id,
    exerciseType: 'sprechen',
  });
  const reportedRef = useRef(false);

  useEffect(() => {
    if (!shownFeedback || reportedRef.current) return;
    // The first judged answer decides; the learner can still try again for practice.
    reportedRef.current = true;
    onFinished(shownFeedback.isAcceptableAnswer);
  }, [onFinished, shownFeedback]);

  return (
    <>
      <Heading>{challengeItem.instructionGerman}</Heading>
      <SpeakArea speechAttempt={speechAttempt} buttonLabel={germanTexts.speaking.answer} />
      {shownFeedback ? (
        <OpenFeedbackView shownFeedback={{ ...shownFeedback, showContinueButton: false, encouragement: null }} suggestedAnswer={challengeItem.suggestedAnswer.sentence.cleanText} onContinue={() => undefined} />
      ) : null}
    </>
  );
}
