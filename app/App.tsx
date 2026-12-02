import { StatusBar } from 'expo-status-bar';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { OpenAnswerCard } from './src/cards/OpenAnswerCard';
import { ScriptedOfflineCard } from './src/cards/ScriptedOfflineCard';
import { ScriptedOnlineCard } from './src/cards/ScriptedOnlineCard';
import { DebugLogProvider } from './src/debug/debugLog';
import { DebugPanel } from './src/debug/DebugPanel';
import { appColors } from './src/ui/theme';

/** Spike: one screen, three test cards and a collapsible debug panel. */
export default function App() {
  return (
    <DebugLogProvider>
      <View style={appStyles.screen}>
        <StatusBar style="dark" />
        <ScrollView contentContainerStyle={appStyles.scrollContent} keyboardShouldPersistTaps="handled">
          <Text style={appStyles.appTitle}>Französisch entdecken</Text>
          <Text style={appStyles.appSubtitle}>Sprechübung · Testversion</Text>
          <ScriptedOnlineCard />
          <ScriptedOfflineCard />
          <OpenAnswerCard />
          <DebugPanel />
        </ScrollView>
      </View>
    </DebugLogProvider>
  );
}

const appStyles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: appColors.background },
  scrollContent: { padding: 16, paddingTop: 48 },
  appTitle: { fontSize: 28, fontWeight: '800', color: appColors.text },
  appSubtitle: { fontSize: 16, color: appColors.mutedText, marginBottom: 18 },
});
