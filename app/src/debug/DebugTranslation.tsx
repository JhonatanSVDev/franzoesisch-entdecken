import { Text } from '../ui/AppText';
import { useIsDebugMode } from '../settings/SettingsContext';
import { SPANISH_DEBUG_PREFIX, translateMessageForDebug } from './spanishDebugTexts';
import { createThemedStyles } from '../ui/ThemeContext';

/** Small Spanish line under a German message — only in debug mode. */
export function DebugTranslation({
  germanMessage,
  templateNumber,
  modelSpanishTranslations,
}: {
  germanMessage: string | null;
  templateNumber?: number | null;
  /** The model's own translation, sent by the Worker only in the test mode. */
  modelSpanishTranslations?: Readonly<Record<string, string>>;
}) {
  const debugTranslationStyles = useDebugTranslationStyles();
  const isDebugMode = useIsDebugMode();
  if (!isDebugMode || !germanMessage) return null;
  return (
    <Text style={debugTranslationStyles.line}>{`${SPANISH_DEBUG_PREFIX}${translateMessageForDebug(germanMessage, templateNumber, modelSpanishTranslations)}`}</Text>
  );
}

const useDebugTranslationStyles = createThemedStyles((appColors) => ({
  line: { fontSize: 13, color: appColors.mutedText, fontStyle: 'italic' },
}));
