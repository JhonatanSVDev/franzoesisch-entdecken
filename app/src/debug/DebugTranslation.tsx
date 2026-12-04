import { StyleSheet } from 'react-native';
import { Text } from '../ui/AppText';
import { useIsDebugMode } from '../settings/SettingsContext';
import { appColors } from '../ui/theme';
import { SPANISH_DEBUG_PREFIX, translateMessageForDebug } from './spanishDebugTexts';

/** Small Spanish line under a German message — only in debug mode. */
export function DebugTranslation({ germanMessage, templateNumber }: { germanMessage: string | null; templateNumber?: number | null }) {
  const isDebugMode = useIsDebugMode();
  if (!isDebugMode || !germanMessage) return null;
  return <Text style={debugTranslationStyles.line}>{`${SPANISH_DEBUG_PREFIX}${translateMessageForDebug(germanMessage, templateNumber)}`}</Text>;
}

const debugTranslationStyles = StyleSheet.create({
  line: { fontSize: 13, color: appColors.mutedText, fontStyle: 'italic' },
});
