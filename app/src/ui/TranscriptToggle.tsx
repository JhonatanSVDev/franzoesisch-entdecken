import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { germanTexts } from '../i18n/de';
import { ActionButton } from './ActionButton';
import { createThemedStyles } from './ThemeContext';

/**
 * «Text zeigen» under a listening exercise: the transcript of the audio on request, and always once
 * the question is answered correctly (isRevealedAutomatically) so the learner can check what she heard.
 */
export function TranscriptToggle({ isRevealedAutomatically, children }: { isRevealedAutomatically: boolean; children: ReactNode }) {
  const toggleStyles = useToggleStyles();
  const [isShownOnRequest, setIsShownOnRequest] = useState(false);
  const isVisible = isRevealedAutomatically || isShownOnRequest;
  return (
    <>
      {!isRevealedAutomatically ? (
        <ActionButton
          buttonLabel={isShownOnRequest ? germanTexts.audio.hideTranscript : germanTexts.audio.showTranscript}
          iconName={isShownOnRequest ? 'eye-off-outline' : 'document-text-outline'}
          onPress={() => setIsShownOnRequest((wasShown) => !wasShown)}
        />
      ) : null}
      {isVisible ? (
        <View style={toggleStyles.transcript} accessibilityLiveRegion="polite">
          {children}
        </View>
      ) : null}
    </>
  );
}

const useToggleStyles = createThemedStyles((appColors) => ({
  transcript: { backgroundColor: appColors.cardBackground, borderRadius: 14, borderWidth: 1, borderColor: appColors.border, padding: 14, gap: 10 },
}));
