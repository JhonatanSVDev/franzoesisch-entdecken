import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../../ui/AppText';
import { DebugTranslation } from '../../debug/DebugTranslation';
import { germanTexts } from '../../i18n/de';
import { ActionButton } from '../../ui/ActionButton';
import { FeedbackPanel } from '../../ui/FeedbackPanel';
import { Heading, NoticeText } from '../../ui/Screen';
import { appColors } from '../../ui/theme';
import { WordHighlightRow } from '../../ui/WordHighlightRow';
import type { GuidedSentenceResult } from '../scoring/resultMapping';
import type { useSpeechAttempt } from '../useSpeechAttempt';

export function ExerciseHeader({ exerciseTitle, instructionGerman }: { exerciseTitle: string; instructionGerman: string }) {
  return (
    <View style={partStyles.header}>
      <Text style={partStyles.exerciseType}>{exerciseTitle}</Text>
      <Heading>{instructionGerman}</Heading>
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
  return (
    <Text style={partStyles.transcriptLabel}>
      {labelText}
      <Text style={partStyles.transcript}>{transcript}</Text>
    </Text>
  );
}

export function HintBox({ children }: { children: ReactNode }) {
  return <View style={partStyles.hintBox}>{children}</View>;
}

const partStyles = StyleSheet.create({
  header: { gap: 4 },
  exerciseType: { fontSize: 15, fontWeight: '600', color: appColors.mutedText, textTransform: 'uppercase', letterSpacing: 0.5 },
  transcriptLabel: { fontSize: 16, color: appColors.mutedText },
  transcript: { color: appColors.text, fontStyle: 'italic' },
  hintBox: { gap: 8, backgroundColor: appColors.noticeBackground, borderRadius: 12, padding: 12 },
});
