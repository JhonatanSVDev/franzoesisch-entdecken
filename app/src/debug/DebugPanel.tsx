import { Pressable, Share, View } from 'react-native';
import { Text } from '../ui/AppText';
import { isWorkerConfigured } from '../api/workerClient';
import { useIsDebugMode } from '../settings/SettingsContext';
import { useDebugLog } from './debugLog';
import { buildSharedDebugEntryText } from './sharedDebugEntry';
import { spanishDebugLabels } from './spanishDebugTexts';
import { createThemedStyles } from '../ui/ThemeContext';

const SHOWN_RESPONSE_CHARACTERS = 700;

/** Last requests with latency and raw response — only in debug mode. */
export function DebugPanel({ extraLines = [] }: { extraLines?: readonly string[] }) {
  const debugPanelStyles = useDebugPanelStyles();
  const isDebugMode = useIsDebugMode();
  const { debugLogEntries } = useDebugLog();
  if (!isDebugMode) return null;
  return (
    <View style={debugPanelStyles.panel}>
      <Text style={debugPanelStyles.title}>{spanishDebugLabels.panelTitle}</Text>
      <Text style={debugPanelStyles.entry}>{`${spanishDebugLabels.workerConfigured}: ${isWorkerConfigured() ? 'sí' : 'no'}`}</Text>
      {extraLines.map((extraLine, lineIndex) => (
        <Text key={lineIndex} style={debugPanelStyles.entry}>
          {extraLine}
        </Text>
      ))}
      {debugLogEntries.length === 0 ? <Text style={debugPanelStyles.entry}>{spanishDebugLabels.noEntries}</Text> : null}
      {debugLogEntries.slice(0, 6).map((debugEntry) => (
        <View key={debugEntry.entryId} style={debugPanelStyles.entryBlock}>
          <Text style={debugPanelStyles.entry} selectable>
            {`${debugEntry.timestamp} · ${debugEntry.cardName} · ${spanishDebugLabels.mode} ${debugEntry.usedMode} · ${spanishDebugLabels.latency} ${debugEntry.latencyMilliseconds} ms${
              debugEntry.succeeded ? '' : ` · ${spanishDebugLabels.failed} ${debugEntry.errorText ?? ''}`
            }\n${JSON.stringify({ ...debugEntry.additionalInfo, response: debugEntry.rawResponseBody }).slice(0, SHOWN_RESPONSE_CHARACTERS)}`}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={spanishDebugLabels.shareFullJson}
            onPress={() => void Share.share({ message: buildSharedDebugEntryText(debugEntry) }).catch(() => undefined)}
            style={debugPanelStyles.shareButton}
          >
            <Text style={debugPanelStyles.shareButtonText}>{spanishDebugLabels.shareFullJson}</Text>
          </Pressable>
        </View>
      ))}
    </View>
  );
}

const useDebugPanelStyles = createThemedStyles((appColors) => ({
  panel: { borderWidth: 1, borderColor: appColors.border, borderStyle: 'dashed', borderRadius: 10, padding: 10, gap: 6 },
  title: { fontSize: 14, fontWeight: '700', color: appColors.mutedText },
  entry: { fontSize: 11, color: appColors.mutedText, fontFamily: 'monospace' },
  entryBlock: { gap: 4 },
  shareButton: {
    alignSelf: 'flex-start',
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: appColors.border,
    borderRadius: 8,
  },
  shareButtonText: { fontSize: 14, color: appColors.mutedText },
}));
