/** Freie Antwort (PRD 4.5): a character asks an open question; any meaningful answer is right. */
import type { FreieAntwortExercise as FreieAntwortContent } from '@franzoesisch/content-schema';
import { useMemo, useState } from 'react';
import { Text } from '../../ui/AppText';
import { playAudioFile } from '../../audio/audioPlayback';
import { useDifficultyBehavior } from '../../difficulty/LessonDifficultyContext';
import { germanTexts } from '../../i18n/de';
import { ActionButton, ButtonRow } from '../../ui/ActionButton';
import { ListenButtons } from '../../ui/ListenButtons';
import { MarkedSentenceView } from '../../ui/MarkedSentenceView';
import { Card } from '../../ui/Screen';
import { useOpenAnswerAttempt } from '../useOpenAnswerAttempt';
import { ExerciseHeader, HintBox, SpeakArea } from './ExerciseParts';
import { OpenFeedbackView } from './OpenFeedbackView';
import { useAppColors } from '../../ui/ThemeContext';

const text = germanTexts.speaking;

export function FreieAntwortExercise({ exercise, speakerName, onContinue }: { exercise: FreieAntwortContent; speakerName: string; onContinue: () => void }) {
  const appColors = useAppColors();
  const difficultyBehavior = useDifficultyBehavior();
  // Entspannt: the example is open; Herausfordernd: no example (PRD v7 §3.3).
  const [isExampleVisible, setIsExampleVisible] = useState(difficultyBehavior.areHintsOpenByDefault);
  const openAnswerRequest = useMemo(
    () => ({ question: exercise.question.sentence.cleanText, suggestedAnswer: exercise.suggestedAnswer.sentence.cleanText, noteForModel: exercise.noteForModel }),
    [exercise],
  );
  const { speechAttempt, shownFeedback } = useOpenAnswerAttempt(`Freie Antwort ${exercise.id}`, openAnswerRequest, [], {
    exerciseId: exercise.id,
    exerciseType: 'freieAntwort',
  });

  return (
    <>
      <ExerciseHeader exerciseTitle={text.exerciseTitles.freieAntwort} instructionGerman={exercise.instructionGerman} />
      <Card>
        <Text style={{ fontSize: 18, fontWeight: '700', color: appColors.mutedText }}>{speakerName}</Text>
        <MarkedSentenceView sentence={exercise.question.sentence} textSize="large" />
        <ListenButtons spokenSentence={exercise.question} normalLabel={text.listenToQuestion} />
      </Card>
      {difficultyBehavior.areSuggestedAnswersHidden ? null : (
        <ButtonRow>
          <ActionButton buttonLabel={isExampleVisible ? text.hideExample : text.showExample} iconName="eye-outline" onPress={() => setIsExampleVisible((wasVisible) => !wasVisible)} />
        </ButtonRow>
      )}
      {isExampleVisible && !difficultyBehavior.areSuggestedAnswersHidden ? (
        <HintBox>
          <MarkedSentenceView sentence={exercise.suggestedAnswer.sentence} />
          <ListenButtons spokenSentence={exercise.suggestedAnswer} />
        </HintBox>
      ) : null}
      <SpeakArea speechAttempt={speechAttempt} buttonLabel={text.answer} />
      {shownFeedback ? <OpenFeedbackView shownFeedback={shownFeedback} suggestedAnswer={exercise.suggestedAnswer.sentence.cleanText} onContinue={onContinue} /> : null}
      {speechAttempt.lastRecordingUri && !speechAttempt.isCapturing ? (
        <ButtonRow>
          <ActionButton buttonLabel={text.myRecording} iconName="person-circle-outline" onPress={() => void playAudioFile(speechAttempt.lastRecordingUri ?? '')} />
        </ButtonRow>
      ) : null}
    </>
  );
}
