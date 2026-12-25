import { View } from 'react-native';
import { Text } from './AppText';
import { ActionButton } from './ActionButton';
import { createThemedStyles } from './ThemeContext';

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
  const panelStyles = usePanelStyles();
  return (
    <View style={panelStyles.panel}>
      <Text selectable style={panelStyles.message}>{feedbackMessage}</Text>
      {debugTranslation ? <Text style={panelStyles.debugTranslation}>{debugTranslation}</Text> : null}
      {correctionMessage ? <Text selectable style={panelStyles.correction}>{correctionMessage}</Text> : null}
      {correctedSentence ? <Text selectable style={panelStyles.correctedSentence}>{`„${correctedSentence}“`}</Text> : null}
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

const usePanelStyles = createThemedStyles((appColors) => ({
  panel: {
    backgroundColor: appColors.feedbackBackground,
    borderRadius: 16,
    padding: 16,
    gap: 8,
    borderLeftWidth: 4,
    borderLeftColor: appColors.primary,
  },
  message: { fontSize: 18, color: appColors.text, lineHeight: 26 },
  debugTranslation: { fontSize: 18, color: appColors.mutedText, fontStyle: 'italic' },
  correction: { fontSize: 18, color: appColors.text, lineHeight: 26 },
  correctedSentence: { fontSize: 18, fontStyle: 'italic', color: appColors.primary },
  continueBox: { marginTop: 6, gap: 8 },
  continueText: { fontSize: 18, color: appColors.goodWordText },
}));
