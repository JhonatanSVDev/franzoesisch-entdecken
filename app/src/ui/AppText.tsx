/**
 * Text that follows the learner's «Schriftgröße» (PRD 9): every explicit fontSize (and lineHeight)
 * is multiplied by 0.8, 0.9, 1, 1.2 or 1.4. Android's own text size applies on top, as with any React Native
 * text. Nested texts without their own fontSize inherit the already scaled size, so nothing is
 * scaled twice. Import { Text } from here instead of react-native.
 * A text with decorative symbols (✓, ○, ⓘ …) gets a spoken label without them (TalkBack).
 */
import { StyleSheet, Text as NativeText, type TextProps } from 'react-native';
import { useFontScale } from '../settings/SettingsContext';
import { spokenLabelIfDifferent } from './accessibilityText';
import { scaledFontStyle } from './fontScaling';

export function Text(textProps: TextProps) {
  const learnerFontScale = useFontScale();
  const fontScale = textProps.allowFontScaling === false ? 1 : learnerFontScale;
  const extraStyle = scaledFontStyle(StyleSheet.flatten(textProps.style), fontScale);
  const accessibilityLabel = textProps.accessibilityLabel ?? spokenLabelIfDifferent(textProps.children);
  return <NativeText {...textProps} accessibilityLabel={accessibilityLabel} style={extraStyle ? [textProps.style, extraStyle] : textProps.style} />;
}
