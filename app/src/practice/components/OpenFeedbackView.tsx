import { Text } from '../../ui/AppText';
import { DebugTranslation } from '../../debug/DebugTranslation';
import { germanTexts } from '../../i18n/de';
import { FeedbackPanel } from '../../ui/FeedbackPanel';
import { NoticeText } from '../../ui/Screen';
import type { ShownOpenFeedback } from '../useOpenAnswerAttempt';
import { TranscriptLine } from './ExerciseParts';
import { useAppColors } from '../../ui/ThemeContext';

const text = germanTexts.speaking;

export function OpenFeedbackView({ shownFeedback, suggestedAnswer, onContinue }: { shownFeedback: ShownOpenFeedback; suggestedAnswer: string; onContinue: () => void }) {
  const appColors = useAppColors();
  const shownResultType = shownFeedback.resultType && shownFeedback.resultType !== 'neutral' ? shownFeedback.resultType : null;
  return (
    <>
      <TranscriptLine labelText={text.youSaidLabel} transcript={shownFeedback.transcript} />
      {shownResultType ? <Text style={{ fontSize: 18, color: appColors.mutedText }}>{germanTexts.resultTypeLabels[shownResultType]}</Text> : null}
      <FeedbackPanel
        feedbackMessage={shownFeedback.praiseMessage}
        correctionMessage={shownFeedback.correctionMessage}
        correctedSentence={shownFeedback.correctedSentence}
        continueOfferMessage={shownFeedback.encouragement?.message ?? null}
        showContinueButton={shownFeedback.showContinueButton}
        continueButtonLabel={text.continueButton}
        onContinue={onContinue}
      />
      <DebugTranslation germanMessage={shownFeedback.praiseMessage} modelSpanishTranslations={shownFeedback.spanishDebugTranslations} />
      <DebugTranslation germanMessage={shownFeedback.correctionMessage} modelSpanishTranslations={shownFeedback.spanishDebugTranslations} />
      {shownFeedback.encouragement ? (
        <DebugTranslation germanMessage={shownFeedback.encouragement.message} templateNumber={shownFeedback.encouragement.templateNumber} />
      ) : null}
      {shownFeedback.exampleSuggestion ? <Text style={{ fontSize: 18, color: appColors.text }}>{`${text.ownWordsHint} „${shownFeedback.exampleSuggestion}“`}</Text> : null}
      {shownFeedback.showSuggestedAnswerForComparison ? (
        <Text style={{ fontSize: 18, color: appColors.text }}>{`${text.exampleLabel}${suggestedAnswer}`}</Text>
      ) : null}
      {shownFeedback.offlineNotice ? <NoticeText>{shownFeedback.offlineNotice}</NoticeText> : null}
    </>
  );
}
