import { View } from 'react-native';
import { germanTexts } from '../i18n/de';
import { ActionButton } from './ActionButton';
import { Text } from './AppText';
import { createThemedStyles } from './ThemeContext';

/** A label with an «An» / «Aus» toggle button (settings, «Alle Übersetzungen zeigen» in the dialogue). */
export function OnOffRow({ labelText, isOn, onToggle }: { labelText: string; isOn: boolean; onToggle: () => void }) {
  const onOffStyles = useOnOffStyles();
  const onOffLabel = isOn ? germanTexts.settings.on : germanTexts.settings.off;
  return (
    <View style={onOffStyles.row}>
      <Text style={onOffStyles.label}>{labelText}</Text>
      <ActionButton
        buttonLabel={onOffLabel}
        iconName={isOn ? 'toggle' : 'toggle-outline'}
        accessibilityLabel={`${labelText}: ${onOffLabel}`}
        isHighlighted={isOn}
        isSelected={isOn}
        onPress={onToggle}
      />
    </View>
  );
}

const useOnOffStyles = createThemedStyles((appColors) => ({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  label: { fontSize: 18, color: appColors.text, flexShrink: 1 },
}));
