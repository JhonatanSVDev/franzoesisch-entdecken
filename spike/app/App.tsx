import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { practiceSentences } from './src/content/spikeContent';
import { SentencePicker } from './src/ui/SentencePicker';
import { OpenAnswerCard } from './src/cards/OpenAnswerCard';
import { ScriptedOfflineCard } from './src/cards/ScriptedOfflineCard';
import { ScriptedOnlineCard } from './src/cards/ScriptedOnlineCard';
import { AppConfigProvider } from './src/config/AppConfigContext';
import { DebugLogProvider } from './src/debug/debugLog';
import { SentencePracticeProvider } from './src/feedback/sentencePracticeStore';
import { DebugPanel } from './src/debug/DebugPanel';
import { UiLanguageProvider, useUiLanguage } from './src/i18n/UiLanguageContext';
import { ActionButton } from './src/ui/ActionButton';
import { appColors } from './src/ui/theme';

function SpikeScreen() {
  const { text, toggleUiLanguage } = useUiLanguage();
  const [selectedSentenceIndex, setSelectedSentenceIndex] = useState(0);
  const selectedSentence = practiceSentences[selectedSentenceIndex] ?? practiceSentences[0]!;
  return (
    <View style={appStyles.screen}>
      <StatusBar style="dark" />
      <ScrollView contentContainerStyle={appStyles.scrollContent} keyboardShouldPersistTaps="handled">
        <Text style={appStyles.appTitle}>Französisch entdecken</Text>
        <Text style={appStyles.appSubtitle}>{text.appSubtitle}</Text>
        <View style={appStyles.languageSwitch}>
          <ActionButton buttonLabel={`🌐 ${text.languageSwitchLabel}`} onPress={toggleUiLanguage} />
        </View>
        <SentencePicker
          selectedSentenceIndex={selectedSentenceIndex}
          onSelectSentence={setSelectedSentenceIndex}
          sentenceLabel={text.sentenceLabel}
        />
        {/* key = sentence index: changing the sentence resets attempt counters, history and feedback */}
        <SentencePracticeProvider key={`sentence-${selectedSentenceIndex}`}>
          <ScriptedOnlineCard practiceSentence={selectedSentence} />
          <ScriptedOfflineCard practiceSentence={selectedSentence} />
        </SentencePracticeProvider>
        <OpenAnswerCard />
        <DebugPanel />
      </ScrollView>
    </View>
  );
}

/** Spike: one screen, three test cards and a collapsible debug panel. */
export default function App() {
  return (
    <UiLanguageProvider>
      <AppConfigProvider>
        <DebugLogProvider>
          <SpikeScreen />
        </DebugLogProvider>
      </AppConfigProvider>
    </UiLanguageProvider>
  );
}

const appStyles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: appColors.background },
  scrollContent: { padding: 16, paddingTop: 48 },
  appTitle: { fontSize: 28, fontWeight: '800', color: appColors.text },
  appSubtitle: { fontSize: 16, color: appColors.mutedText, marginBottom: 10 },
  languageSwitch: { alignItems: 'flex-start', marginBottom: 18 },
});
