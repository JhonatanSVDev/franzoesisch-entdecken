import { StyleSheet, Text, View } from 'react-native';
import { ActionButton } from './ActionButton';
import { appColors } from './theme';

interface FeedbackPanelProps {
  feedbackMessage: string;
  correctionMessage?: string | null;
  correctedSentence?: string | null;
  continueOfferMessage?: string | null;
  continueButtonLabel?: string;
  onContinue?: () => void;
}

export function FeedbackPanel({ feedbackMessage, correctionMessage, correctedSentence, continueOfferMessage, continueButtonLabel = 'Weiter', onContinue }: FeedbackPanelProps) {
  return (
    <View style={panelStyles.panel}>
      <Text style={panelStyles.message}>{feedbackMessage}</Text>
      {correctionMessage ? <Text style={panelStyles.correction}>{correctionMessage}</Text> : null}
      {correctedSentence ? <Text style={panelStyles.correctedSentence}>{`„${correctedSentence}“`}</Text> : null}
      {continueOfferMessage && onContinue ? (
        <View style={panelStyles.continueBox}>
          <Text style={panelStyles.continueText}>{continueOfferMessage}</Text>
          <ActionButton buttonLabel={continueButtonLabel} onPress={onContinue} />
        </View>
      ) : null}
    </View>
  );
}

const panelStyles = StyleSheet.create({
  panel: { backgroundColor: appColors.feedbackBackground, borderRadius: 12, padding: 14, gap: 8 },
  message: { fontSize: 18, color: appColors.text, lineHeight: 26 },
  correction: { fontSize: 16, color: appColors.text, lineHeight: 23 },
  correctedSentence: { fontSize: 18, fontStyle: 'italic', color: appColors.primary },
  continueBox: { marginTop: 6, gap: 8 },
  continueText: { fontSize: 16, color: appColors.goodWordText },
});
