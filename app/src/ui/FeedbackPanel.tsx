import { StyleSheet, View } from 'react-native';
import { Text } from './AppText';
import { ActionButton } from './ActionButton';
import { appColors } from './theme';

interface FeedbackPanelProps {
  feedbackMessage: string;
  /** Spanish debug translation shown small under the German message (testing only). */
  debugTranslation?: string | null;
  correctionMessage?: string | null;
  correctedSentence?: string | null;
  continueOfferMessage?: string | null;
  /** The message itself already encourages to continue (template category 4): only show the button. */
  showContinueButton?: boolean;
  continueButtonLabel?: string;
  onContinue?: () => void;
}

export function FeedbackPanel({ feedbackMessage, debugTranslation, correctionMessage, correctedSentence, continueOfferMessage, showContinueButton = false, continueButtonLabel = 'Weiter', onContinue }: FeedbackPanelProps) {
  return (
    <View style={panelStyles.panel}>
      <Text style={panelStyles.message}>{feedbackMessage}</Text>
      {debugTranslation ? <Text style={panelStyles.debugTranslation}>{debugTranslation}</Text> : null}
      {correctionMessage ? <Text style={panelStyles.correction}>{correctionMessage}</Text> : null}
      {correctedSentence ? <Text style={panelStyles.correctedSentence}>{`„${correctedSentence}“`}</Text> : null}
      {showContinueButton && !continueOfferMessage && onContinue ? <ActionButton buttonLabel={continueButtonLabel} iconName="arrow-forward" onPress={onContinue} /> : null}
      {continueOfferMessage && onContinue ? (
        <View style={panelStyles.continueBox}>
          <Text style={panelStyles.continueText}>{continueOfferMessage}</Text>
          <ActionButton buttonLabel={continueButtonLabel} iconName="arrow-forward" onPress={onContinue} />
        </View>
      ) : null}
    </View>
  );
}

const panelStyles = StyleSheet.create({
  panel: {
    backgroundColor: appColors.feedbackBackground,
    borderRadius: 16,
    padding: 16,
    gap: 8,
    borderLeftWidth: 4,
    borderLeftColor: appColors.primary,
  },
  message: { fontSize: 18, color: appColors.text, lineHeight: 26 },
  debugTranslation: { fontSize: 14, color: appColors.mutedText, fontStyle: 'italic' },
  correction: { fontSize: 16, color: appColors.text, lineHeight: 23 },
  correctedSentence: { fontSize: 18, fontStyle: 'italic', color: appColors.primary },
  continueBox: { marginTop: 6, gap: 8 },
  continueText: { fontSize: 16, color: appColors.goodWordText },
});
