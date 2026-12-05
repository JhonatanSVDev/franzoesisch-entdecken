import type { ReactNode } from 'react';
import { View } from 'react-native';
import { Text } from '../../ui/AppText';
import { DebugTranslation } from '../../debug/DebugTranslation';
import { germanTexts } from '../../i18n/de';
import { ActionButton } from '../../ui/ActionButton';
import { FeedbackPanel } from '../../ui/FeedbackPanel';
import { Eyebrow, NoticeText, QuestionText } from '../../ui/Screen';
import { WordHighlightRow } from '../../ui/WordHighlightRow';
import type { GuidedSentenceResult } from '../scoring/resultMapping';
import type { useSpeechAttempt } from '../useSpeechAttempt';
import { createThemedStyles } from '../../ui/ThemeContext';

export function ExerciseHeader({ exerciseTitle, instructionGerman }: { exerciseTitle: string; instructionGerman: string }) {
  const partStyles = usePartStyles();
  return (
    <View style={partStyles.header}>
      <Eyebrow iconName="mic-outline">{exerciseTitle}</Eyebrow>
      <QuestionText>{instructionGerman}</QuestionText>
    </View>
  );
}

/** The big «Sprechen» button and the notice under it. */
export function SpeakArea({ speechAttempt, buttonLabel }: { speechAttempt: ReturnType<typeof useSpeechAttempt>; buttonLabel?: string }) {
  const isIdle = !speechAttempt.isCapturing && !speechAttempt.isEvaluating;
  return (
    <>
      <ActionButton
        buttonSize="big"
        buttonLabel={isIdle && buttonLabel ? buttonLabel : speechAttempt.speakButtonLabel}
        iconName={speechAttempt.isCapturing ? 'stop-circle' : 'mic'}
        isHighlighted={speechAttempt.isHighlighted}
        isBusy={speechAttempt.isEvaluating}
        onPress={() => void speechAttempt.handleSpeakButton()}
      />
      {speechAttempt.noticeMessage ? (
        <>
          <NoticeText>{speechAttempt.noticeMessage}</NoticeText>
          <DebugTranslation germanMessage={speechAttempt.noticeMessage} />
        </>
      ) : null}
    </>
  );
}

export interface ShownGuidedFeedback {
  guidedResult: GuidedSentenceResult;
  message: string;
  templateNumber: number;
  showContinueButton: boolean;
  /** What the recogniser understood (offline and Katrins Satz). */
  transcript: string | null;
}

export function GuidedFeedbackView({ shownFeedback, onContinue }: { shownFeedback: ShownGuidedFeedback; onContinue: () => void }) {
  return (
    <>
      {shownFeedback.transcript ? <TranscriptLine labelText={germanTexts.speaking.understoodLabel} transcript={shownFeedback.transcript} /> : null}
      {shownFeedback.guidedResult.displayedWords.length > 0 ? <WordHighlightRow displayedWords={shownFeedback.guidedResult.displayedWords} /> : null}
      <FeedbackPanel
        feedbackMessage={shownFeedback.message}
        showContinueButton={shownFeedback.showContinueButton}
        continueButtonLabel={germanTexts.speaking.continueButton}
        onContinue={onContinue}
      />
      <DebugTranslation germanMessage={shownFeedback.message} templateNumber={shownFeedback.templateNumber} />
    </>
  );
}

export function TranscriptLine({ labelText, transcript }: { labelText: string; transcript: string }) {
  const partStyles = usePartStyles();
  return (
    <Text style={partStyles.transcriptLabel}>
      {labelText}
      <Text style={partStyles.transcript}>{transcript}</Text>
    </Text>
  );
}

export function HintBox({ children }: { children: ReactNode }) {
  const partStyles = usePartStyles();
  return <View style={partStyles.hintBox}>{children}</View>;
}

const usePartStyles = createThemedStyles((appColors) => ({
  header: { gap: 8 },
  transcriptLabel: { fontSize: 18, color: appColors.mutedText },
  transcript: { color: appColors.text, fontStyle: 'italic' },
  hintBox: { gap: 8, backgroundColor: appColors.noticeBackground, borderRadius: 14, padding: 14, borderWidth: 1, borderColor: appColors.controlBorder },
}));
