/**
 * «Was heißt das?»: a tap on a French word opens a sheet at the bottom with its meaning, up to two
 * examples from the lessons, the pronunciation, «Wort merken» (the word goes to «Mein Wortschatz») and
 * buttons to copy the word or the whole sentence.
 */
import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { speakFrench } from '../audio/audioPlayback';
import { useContent } from '../content/ContentContext';
import { germanTexts } from '../i18n/de';
import { useAppConfig } from '../practice/AppConfigContext';
import { ActionButton, ButtonRow } from '../ui/ActionButton';
import { Text } from '../ui/AppText';
import { CopyTextButton } from '../ui/CopyTextButton';
import { createThemedStyles } from '../ui/ThemeContext';
import { collectExampleSentences, findExampleSentences, type ExampleSentence } from './exampleSentences';
import { lookUpFrenchWord, normalizeFrenchWord } from './frenchDictionary';
import { useSavedWords } from './SavedWordsContext';
import { WordLookupContext } from './WordLookupContext';

const text = germanTexts.dictionary;

interface LookedUpWord {
  tappedWord: string;
  sentenceOnScreen: string;
}

export function DictionaryProvider({ children }: { children: ReactNode }) {
  const { loadState } = useContent();
  const [lookedUpWord, setLookedUpWord] = useState<LookedUpWord | null>(null);
  const openWord = useCallback((tappedWord: string, sentenceOnScreen: string) => setLookedUpWord({ tappedWord, sentenceOnScreen }), []);
  const closeSheet = () => setLookedUpWord(null);
  const isSheetOpen = lookedUpWord !== null;
  const loadedEpisodes = loadState.status === 'ready' ? loadState.library.episodes : null;
  // Only collected once a word is tapped: the start of the app does not wait for it.
  const exampleSentences = useMemo<ExampleSentence[]>(
    () => (isSheetOpen && loadedEpisodes ? collectExampleSentences(loadedEpisodes) : []),
    [isSheetOpen, loadedEpisodes],
  );
  const dictionaryStyles = useDictionaryStyles();
  return (
    <WordLookupContext.Provider value={openWord}>
      {children}
      <Modal visible={isSheetOpen} transparent animationType="slide" navigationBarTranslucent statusBarTranslucent onRequestClose={closeSheet}>
        <View style={dictionaryStyles.backdrop}>
          <Pressable style={dictionaryStyles.dismissArea} accessibilityRole="button" accessibilityLabel={text.close} onPress={closeSheet} />
          <SafeAreaView edges={['bottom']} style={dictionaryStyles.sheet}>
            {lookedUpWord ? <WordMeaningCard lookedUpWord={lookedUpWord} exampleSentences={exampleSentences} onClose={closeSheet} /> : null}
          </SafeAreaView>
        </View>
      </Modal>
    </WordLookupContext.Provider>
  );
}

function WordMeaningCard({ lookedUpWord, exampleSentences, onClose }: { lookedUpWord: LookedUpWord; exampleSentences: readonly ExampleSentence[]; onClose: () => void }) {
  const dictionaryStyles = useDictionaryStyles();
  const { appConfig } = useAppConfig();
  const { sentenceOnScreen } = lookedUpWord;
  const shownWord = normalizeFrenchWord(lookedUpWord.tappedWord);
  const dictionaryEntries = lookUpFrenchWord(shownWord);
  const isEveryPartUnknown = dictionaryEntries.every((dictionaryEntry) => dictionaryEntry.german === null);
  // «l'eau»: examples for «eau», the word that carries the meaning.
  const mainWord = dictionaryEntries.reduce((longestWord, { frenchWord }) => (frenchWord.length > longestWord.length ? frenchWord : longestWord), '');
  const mainGerman = dictionaryEntries.find((dictionaryEntry) => dictionaryEntry.frenchWord === mainWord)?.german ?? null;
  const { savedWords, saveWord, removeWord } = useSavedWords();
  const isWordSaved = savedWords.some((savedWord) => savedWord.frenchWord === mainWord);
  const shownExamples = findExampleSentences(exampleSentences, mainWord, sentenceOnScreen);
  return (
    <View style={dictionaryStyles.card} accessibilityLiveRegion="polite">
      <ScrollView style={dictionaryStyles.scrollArea} contentContainerStyle={dictionaryStyles.scrollContent}>
        <Text selectable style={dictionaryStyles.frenchWord} accessibilityLanguage="fr-FR">
          {shownWord}
        </Text>
        {isEveryPartUnknown ? (
          <Text style={dictionaryStyles.meaning}>{text.unknownWord}</Text>
        ) : dictionaryEntries.length === 1 ? (
          <Text selectable style={dictionaryStyles.meaning}>
            {dictionaryEntries[0]?.german}
          </Text>
        ) : (
          dictionaryEntries.map((dictionaryEntry, entryIndex) => (
            <Text key={entryIndex} selectable style={dictionaryStyles.meaning}>
              <Text style={dictionaryStyles.wordPart}>{dictionaryEntry.frenchWord}</Text>
              {`  ${dictionaryEntry.german ?? '–'}`}
            </Text>
          ))
        )}
        <ButtonRow>
          <ActionButton buttonLabel={text.listen} iconName="volume-high" onPress={() => void speakFrench(shownWord, 'normal', appConfig.voices.claire)} />
          <ActionButton
            buttonLabel={isWordSaved ? text.savedWord : text.saveWord}
            iconName={isWordSaved ? 'bookmark' : 'bookmark-outline'}
            isHighlighted={!isWordSaved}
            isSelected={isWordSaved}
            accessibilityLabel={isWordSaved ? text.removeWordAccessibility(mainWord) : text.saveWordAccessibility(mainWord)}
            onPress={() => (isWordSaved ? removeWord(mainWord) : saveWord({ frenchWord: mainWord, german: mainGerman, foundInSentence: sentenceOnScreen }))}
          />
        </ButtonRow>
        {shownExamples.length > 0 ? (
          <View style={dictionaryStyles.examples}>
            <Text style={dictionaryStyles.examplesTitle}>{text.examplesTitle(shownExamples.length)}</Text>
            {shownExamples.map((exampleSentence) => (
              <View key={exampleSentence.french}>
                <Text selectable style={dictionaryStyles.exampleFrench} accessibilityLanguage="fr-FR">
                  {exampleSentence.french}
                </Text>
                <Text selectable style={dictionaryStyles.exampleGerman}>
                  {exampleSentence.german}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
        <ButtonRow>
          <CopyTextButton buttonLabel={text.copyWord} copiedText={shownWord} />
          <CopyTextButton buttonLabel={text.copySentence} copiedText={sentenceOnScreen} />
        </ButtonRow>
      </ScrollView>
      {/* Outside the scroll area: with large text the rest scrolls, the way out stays. */}
      <ActionButton buttonLabel={text.close} iconName="close" onPress={onClose} />
    </View>
  );
}

const useDictionaryStyles = createThemedStyles((appColors) => ({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0, 0, 0, 0.12)' },
  dismissArea: { flex: 1, minHeight: 60 },
  sheet: { flexShrink: 1, paddingHorizontal: 12, paddingTop: 4, paddingBottom: 12 },
  card: { flexShrink: 1, backgroundColor: appColors.cardBackground, borderRadius: 14, borderWidth: 2, borderColor: appColors.primary, padding: 14, gap: 12 },
  scrollArea: { flexGrow: 0, flexShrink: 1 },
  scrollContent: { gap: 8 },
  frenchWord: { fontSize: 24, fontWeight: '700', color: appColors.text },
  meaning: { fontSize: 19, lineHeight: 27, color: appColors.text },
  wordPart: { fontWeight: '700', color: appColors.primary },
  examples: { gap: 8, borderTopWidth: 1, borderTopColor: appColors.border, paddingTop: 10 },
  examplesTitle: { fontSize: 16, fontWeight: '700', color: appColors.mutedText },
  exampleFrench: { fontSize: 18, lineHeight: 25, color: appColors.text },
  exampleGerman: { fontSize: 17, lineHeight: 24, fontStyle: 'italic', color: appColors.mutedText },
}));
