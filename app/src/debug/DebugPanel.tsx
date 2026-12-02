import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { isWorkerConfigured } from '../api/workerClient';
import { describeFrenchVoices } from '../audio/audioPlayback';
import { useDebugLog } from './debugLog';

/** Spike-only panel: raw JSON, latency, mode and errors of every attempt. */
export function DebugPanel() {
  const { debugLogEntries } = useDebugLog();
  const [isExpanded, setIsExpanded] = useState(false);
  const [frenchVoiceSummary, setFrenchVoiceSummary] = useState('…');

  useEffect(() => {
    describeFrenchVoices().then(setFrenchVoiceSummary, (voiceError) => setFrenchVoiceSummary(String(voiceError)));
  }, []);

  return (
    <View style={debugStyles.panel}>
      <Pressable onPress={() => setIsExpanded((wasExpanded) => !wasExpanded)} accessibilityRole="button">
        <Text style={debugStyles.header}>
          {isExpanded ? '▼' : '▶'} Debug ({debugLogEntries.length})
        </Text>
      </Pressable>
      {isExpanded ? (
        <View style={debugStyles.body}>
          <Text style={debugStyles.monospace}>
            Worker configured: {String(isWorkerConfigured())}
            {'\n'}TTS: {frenchVoiceSummary}
          </Text>
          {debugLogEntries.map((debugLogEntry) => (
            <View key={debugLogEntry.entryId} style={debugStyles.entry}>
              <Text style={[debugStyles.monospace, debugStyles.entryTitle]}>
                {debugLogEntry.timestamp} · {debugLogEntry.cardName} · {debugLogEntry.usedMode} · {debugLogEntry.latencyMilliseconds} ms ·{' '}
                {debugLogEntry.succeeded ? 'OK' : 'FAILED'}
              </Text>
              {debugLogEntry.errorText ? <Text style={debugStyles.monospace}>error: {debugLogEntry.errorText}</Text> : null}
              {debugLogEntry.additionalInfo ? (
                <Text style={debugStyles.monospace}>{JSON.stringify(debugLogEntry.additionalInfo, null, 2)}</Text>
              ) : null}
              <Text selectable style={debugStyles.monospace}>
                {JSON.stringify(debugLogEntry.rawResponseBody, null, 2)}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const debugStyles = StyleSheet.create({
  panel: { backgroundColor: '#1F2933', borderRadius: 12, padding: 12, marginBottom: 40 },
  header: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
  body: { marginTop: 10, gap: 10 },
  entry: { borderTopWidth: 1, borderTopColor: '#3E4C59', paddingTop: 8 },
  entryTitle: { color: '#FBD38D' },
  monospace: { color: '#E4E7EB', fontFamily: 'monospace', fontSize: 11 },
});
