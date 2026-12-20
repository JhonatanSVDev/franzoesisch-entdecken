import { Pressable, Share, View } from 'react-native';
import { Text } from '../ui/AppText';
import { isWorkerConfigured, secretsHiddenFromDebug } from '../api/workerClient';
import { IS_RELEASE_BUILD } from '../buildVariant';
import { useIsDebugMode } from '../settings/SettingsContext';
import { useDebugLog } from './debugLog';
import { debugPanelLabels as labels } from './debugPanelLabels';
import { isDebugPanelShown, type DebugPanelLocation } from './debugVisibility';
import { redactSecretsForDebug } from './redactSecrets';
import { buildSharedDebugEntryText } from './sharedDebugEntry';
import { createThemedStyles } from '../ui/ThemeContext';

const SHOWN_RESPONSE_CHARACTERS = 700;

/**
 * Last requests with latency and raw response — only in test mode. In the release APK only in the
 * settings (debugVisibility). Tokens and keys are never shown (redactSecrets).
 */
export function DebugPanel({ location, extraLines = [] }: { location: DebugPanelLocation; extraLines?: readonly string[] }) {
  const debugPanelStyles = useDebugPanelStyles();
  const isDebugMode = useIsDebugMode();
  const { debugLogEntries } = useDebugLog();
  if (!isDebugPanelShown(location, isDebugMode, IS_RELEASE_BUILD)) return null;
  const knownSecrets = secretsHiddenFromDebug();
  return (
    <View style={debugPanelStyles.panel}>
      <Text style={debugPanelStyles.title}>{labels.panelTitle}</Text>
      <Text style={debugPanelStyles.entry}>{`${labels.workerConfigured}: ${isWorkerConfigured() ? labels.yes : labels.no}`}</Text>
      {extraLines.map((extraLine, lineIndex) => (
        <Text key={lineIndex} style={debugPanelStyles.entry}>
          {extraLine}
        </Text>
      ))}
      {debugLogEntries.length === 0 ? <Text style={debugPanelStyles.entry}>{labels.noEntries}</Text> : null}
      {debugLogEntries.slice(0, 6).map((debugEntry) => (
        <View key={debugEntry.entryId} style={debugPanelStyles.entryBlock}>
          <Text style={debugPanelStyles.entry} selectable>
            {`${debugEntry.timestamp} · ${debugEntry.cardName} · ${labels.mode} ${debugEntry.usedMode} · ${labels.latency} ${debugEntry.latencyMilliseconds} ms${
              debugEntry.succeeded ? '' : ` · ${labels.failed} ${String(redactSecretsForDebug(debugEntry.errorText ?? '', knownSecrets))}`
            }\n${JSON.stringify(redactSecretsForDebug({ ...debugEntry.additionalInfo, response: debugEntry.rawResponseBody }, knownSecrets)).slice(0, SHOWN_RESPONSE_CHARACTERS)}`}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={labels.shareFullJson}
            onPress={() => void Share.share({ message: buildSharedDebugEntryText(debugEntry, knownSecrets) }).catch(() => undefined)}
            style={debugPanelStyles.shareButton}
          >
            <Text style={debugPanelStyles.shareButtonText}>{labels.shareFullJson}</Text>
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
