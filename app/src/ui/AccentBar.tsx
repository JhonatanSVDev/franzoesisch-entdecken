import { Pressable, View } from 'react-native';
import { germanTexts } from '../i18n/de';
import { WRITING_ACCENT_CHARACTERS } from '../lesson/writingInput';
import { Text } from './AppText';
import { MINIMUM_TOUCH_SIZE } from './theme';
import { createThemedStyles } from './ThemeContext';

/** é è ê à ç ù « » above the keyboard (a German keyboard makes them hard to type): Schreiben and the review. */
export function AccentBar({ onCharacterPress }: { onCharacterPress: (accentCharacter: string) => void }) {
  const barStyles = useBarStyles();
  return (
    <View style={barStyles.accentBar} accessibilityLabel={germanTexts.lesson.accentBarLabel}>
      {WRITING_ACCENT_CHARACTERS.map((accentCharacter) => (
        <Pressable
          key={accentCharacter}
          accessibilityRole="button"
          accessibilityLabel={germanTexts.lesson.insertCharacter(accentCharacter)}
          onPress={() => onCharacterPress(accentCharacter)}
          style={({ pressed }) => [barStyles.accentKey, pressed && barStyles.keyPressed]}
        >
          <Text style={barStyles.accentKeyText}>{accentCharacter}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const useBarStyles = createThemedStyles((appColors) => ({
  accentBar: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  accentKey: {
    minWidth: MINIMUM_TOUCH_SIZE,
    minHeight: MINIMUM_TOUCH_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: appColors.controlBorder,
    backgroundColor: appColors.feedbackBackground,
  },
  keyPressed: { backgroundColor: appColors.selectedBackground },
  accentKeyText: { fontSize: 22, fontWeight: '700', color: appColors.text },
}));
