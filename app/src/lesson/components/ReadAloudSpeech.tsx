/**
 * «Lies deine Rede vor!» (Ep. 12): after the written check of her speech she may read it aloud. Up to
 * 30 s (only here); online /assess-open judges it with her own text as reference, offline the phone's
 * recogniser counts French words. Optional: the lesson goes on without it. Nothing is stored.
 */
import { useMemo } from 'react';
import { playAudioFile } from '../../audio/audioPlayback';
import { READ_ALOUD_MAXIMUM_RECORDING_MILLISECONDS } from '../../audio/recordingLimits';
import { germanTexts } from '../../i18n/de';
import { SpeakArea } from '../../practice/components/ExerciseParts';
import { OpenFeedbackView } from '../../practice/components/OpenFeedbackView';
import { useOpenAnswerAttempt } from '../../practice/useOpenAnswerAttempt';
import { ActionButton, ButtonRow } from '../../ui/ActionButton';
import { Text } from '../../ui/AppText';
import { BodyText, Card, SectionHeader } from '../../ui/Screen';
import { createThemedStyles } from '../../ui/ThemeContext';
import { buildReadAloudRequest } from '../readAloud';

const text = germanTexts.lesson;

export function ReadAloudSpeech({ schreibenId, writtenSpeech }: { schreibenId: string; writtenSpeech: string }) {
  const readAloudStyles = useReadAloudStyles();
  const openAnswerRequest = useMemo(() => buildReadAloudRequest(writtenSpeech), [writtenSpeech]);
  const { speechAttempt, shownFeedback } = useOpenAnswerAttempt(
    `Lies deine Rede vor ${schreibenId}`,
    openAnswerRequest,
    [],
    { exerciseId: `${schreibenId}/vorlesen`, exerciseType: 'redeVorlesen' },
    { maximumRecordingMilliseconds: READ_ALOUD_MAXIMUM_RECORDING_MILLISECONDS },
  );

  return (
    <Card>
      <SectionHeader iconName="megaphone-outline">{text.readAloudTitle}</SectionHeader>
      <BodyText>{text.readAloudIntro}</BodyText>
      <Text style={readAloudStyles.speechText} accessibilityLanguage="fr-FR">
        {writtenSpeech}
      </Text>
      <SpeakArea speechAttempt={speechAttempt} buttonLabel={text.readAloudButton} />
      {/* The lesson's own «Weiter» goes on; no second continue button here. */}
      {shownFeedback ? <OpenFeedbackView shownFeedback={{ ...shownFeedback, showContinueButton: false }} suggestedAnswer={openAnswerRequest.suggestedAnswer} onContinue={() => undefined} /> : null}
      {speechAttempt.lastRecordingUri && !speechAttempt.isCapturing ? (
        <ButtonRow>
          <ActionButton buttonLabel={germanTexts.speaking.myRecording} iconName="person-circle-outline" onPress={() => void playAudioFile(speechAttempt.lastRecordingUri ?? '')} />
        </ButtonRow>
      ) : null}
    </Card>
  );
}

const useReadAloudStyles = createThemedStyles((appColors) => ({
  speechText: { fontSize: 21, lineHeight: 31, color: appColors.text },
}));
