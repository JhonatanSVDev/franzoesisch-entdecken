/**
 * «Mein Wortschatz» (PRD v6): every word from the lessons the learner has done, grouped by situation,
 * with audio (normal and slow), a friendly progress label from the Leitner box («neu», «wird
 * sicherer», «sitzt» — text and icon, never colour alone) and a search in French or German. On top,
 * the words she noted herself from the dictionary sheet.
 */
import type { SpokenSentence } from '@franzoesisch/content-schema';
import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { speakFrench } from '../../src/audio/audioPlayback';
import { useSpokenSentencePlayer } from '../../src/audio/useSpokenSentencePlayer';
import { useSavedWords } from '../../src/dictionary/SavedWordsContext';
import { germanTexts } from '../../src/i18n/de';
import { buildVocabularyGroups, countVocabularyEntries, filterSavedWords, type LessonSource, type VocabularyEntry, type WordProgressLabel } from '../../src/library/learnerLibrary';
import { useLearnerLibrary } from '../../src/library/useLearnerLibrary';
import type { SavedWord } from '../../src/persistence/savedWordRepository';
import { useAppConfig } from '../../src/practice/AppConfigContext';
import { useFontScale } from '../../src/settings/SettingsContext';
import { AppIcon, type AppIconName } from '../../src/ui/AppIcon';
import { Text } from '../../src/ui/AppText';
import { CollapsibleSection } from '../../src/ui/CollapsibleSection';
import { MarkedSentenceView } from '../../src/ui/MarkedSentenceView';
import { BodyText, Screen } from '../../src/ui/Screen';
import { MINIMUM_TOUCH_SIZE } from '../../src/ui/theme';
import { createThemedStyles, useAppColors } from '../../src/ui/ThemeContext';

const text = germanTexts.library;

const PROGRESS_ICON: Record<WordProgressLabel, AppIconName> = {
  neu: 'sparkles-outline',
  wirdSicherer: 'trending-up',
  sitzt: 'checkmark-circle',
};

export default function VocabularyScreen() {
  const screenStyles = useScreenStyles();
  const appColors = useAppColors();
  const fontScale = useFontScale();
  const { lessonsInOrder, milestonesByLessonId, boxByItemId, sourceByLessonId, isLoaded } = useLearnerLibrary();
  const { savedWords, removeWord } = useSavedWords();
  const [searchText, setSearchText] = useState('');
  const allGroups = buildVocabularyGroups(lessonsInOrder, milestonesByLessonId, boxByItemId, '');
  const isSearching = searchText.trim() !== '';
  const shownGroups = !isSearching ? allGroups : buildVocabularyGroups(lessonsInOrder, milestonesByLessonId, boxByItemId, searchText);

  if (!isLoaded) return <Screen isAboveTabBar>{null}</Screen>;
  if (allGroups.length === 0 && savedWords.length === 0) {
    return (
      <Screen isAboveTabBar>
        <BodyText>{text.vocabularyEmpty}</BodyText>
        <BodyText isMuted>{text.savedWordsEmpty}</BodyText>
      </Screen>
    );
  }
  const shownSavedWords = filterSavedWords(savedWords, searchText);
  return (
    <Screen isAboveTabBar>
      <BodyText isMuted>{`${text.vocabularyIntro} ${text.wordCount(countVocabularyEntries(allGroups))}.`}</BodyText>
      <View style={screenStyles.searchRow}>
        <AppIcon iconName="search" iconSize={22} iconColor={appColors.mutedText} />
        <TextInput
          value={searchText}
          onChangeText={setSearchText}
          placeholder={text.searchPlaceholder}
          placeholderTextColor={appColors.mutedText}
          accessibilityLabel={text.searchLabel}
          autoCorrect={false}
          autoCapitalize="none"
          style={[screenStyles.searchInput, { fontSize: 18 * fontScale }]}
        />
      </View>
      {isSearching && shownGroups.length === 0 && shownSavedWords.length === 0 ? <BodyText>{text.noSearchResults(searchText.trim())}</BodyText> : null}
      {savedWords.length === 0 ? <BodyText isMuted>{text.savedWordsEmpty}</BodyText> : null}
      {shownSavedWords.length > 0 ? (
        <CollapsibleSection key={`savedWords-${isSearching}`} title={text.savedWordsTitle} detailText={text.wordCount(shownSavedWords.length)} isInitiallyOpen>
          {shownSavedWords.map((savedWord) => (
            <SavedWordRow key={savedWord.frenchWord} savedWord={savedWord} onRemove={() => removeWord(savedWord.frenchWord)} />
          ))}
        </CollapsibleSection>
      ) : null}
      {shownGroups.map((vocabularyGroup) => (
        // While searching, every group with a match is open.
        <CollapsibleSection
          key={`${vocabularyGroup.situationGerman}-${isSearching}`}
          title={vocabularyGroup.situationGerman}
          detailText={text.wordCount(vocabularyGroup.entries.length)}
          isInitiallyOpen={isSearching || allGroups.length === 1}
        >
          {vocabularyGroup.entries.map((vocabularyEntry) => (
            <WordRow key={vocabularyEntry.vocabularyCard.id} vocabularyEntry={vocabularyEntry} lessonSource={sourceByLessonId.get(vocabularyEntry.lessonId)} />
          ))}
        </CollapsibleSection>
      ))}
    </Screen>
  );
}

/** A word she noted: its meaning, the sentence where she met it, listen and remove. */
function SavedWordRow({ savedWord, onRemove }: { savedWord: SavedWord; onRemove: () => void }) {
  const screenStyles = useScreenStyles();
  const appColors = useAppColors();
  const { appConfig } = useAppConfig();
  const { frenchWord, german, foundInSentence } = savedWord;
  return (
    <View style={screenStyles.wordRow}>
      <View style={screenStyles.wordTexts}>
        <Text selectable style={screenStyles.savedWord} accessibilityLanguage="fr-FR">
          {frenchWord}
        </Text>
        <Text selectable style={screenStyles.german}>
          {german ?? '–'}
        </Text>
        <Text selectable style={screenStyles.foundInSentence} accessibilityLanguage="fr-FR">
          {foundInSentence}
        </Text>
      </View>
      <View style={screenStyles.audioButtons}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={text.listenWord(frenchWord)}
          onPress={() => void speakFrench(frenchWord, 'normal', appConfig.voices.claire)}
          style={({ pressed }) => [screenStyles.audioButton, pressed && screenStyles.audioButtonPressed]}
        >
          <AppIcon iconName="volume-high" iconSize={22} iconColor={appColors.primary} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={germanTexts.dictionary.removeWordAccessibility(frenchWord)}
          onPress={onRemove}
          style={({ pressed }) => [screenStyles.audioButton, pressed && screenStyles.audioButtonPressed]}
        >
          <AppIcon iconName="trash-outline" iconSize={22} iconColor={appColors.primary} />
        </Pressable>
      </View>
    </View>
  );
}

function WordRow({ vocabularyEntry, lessonSource }: { vocabularyEntry: VocabularyEntry; lessonSource: LessonSource | undefined }) {
  const screenStyles = useScreenStyles();
  const appColors = useAppColors();
  const { vocabularyCard, progressLabel } = vocabularyEntry;
  const labelColor = progressLabel === 'sitzt' ? appColors.goodWordText : progressLabel === 'wirdSicherer' ? appColors.primary : appColors.mutedText;
  return (
    <View style={screenStyles.wordRow}>
      <View style={screenStyles.wordTexts}>
        <MarkedSentenceView sentence={vocabularyCard.term.sentence} />
        <Text selectable style={screenStyles.german}>{vocabularyCard.german}</Text>
        <View style={screenStyles.labelRow}>
          <AppIcon iconName={PROGRESS_ICON[progressLabel]} iconSize={18} iconColor={labelColor} />
          <Text style={[screenStyles.progressLabel, { color: labelColor }]}>{text.progressLabels[progressLabel]}</Text>
        </View>
        {lessonSource ? <Text style={screenStyles.sourceLabel}>{text.sourceLabel(lessonSource.episodeOrder, lessonSource.lessonOrder)}</Text> : null}
      </View>
      <View style={screenStyles.audioButtons}>
        <AudioIconButton spokenSentence={vocabularyCard.term} speed="normal" />
        <AudioIconButton spokenSentence={vocabularyCard.term} speed="slow" />
      </View>
    </View>
  );
}

function AudioIconButton({ spokenSentence, speed }: { spokenSentence: SpokenSentence; speed: 'normal' | 'slow' }) {
  const screenStyles = useScreenStyles();
  const appColors = useAppColors();
  const playSpokenSentence = useSpokenSentencePlayer();
  const frenchWord = spokenSentence.sentence.cleanText;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={speed === 'slow' ? text.listenWordSlowly(frenchWord) : text.listenWord(frenchWord)}
      onPress={() => void playSpokenSentence(spokenSentence, speed)}
      style={({ pressed }) => [screenStyles.audioButton, pressed && screenStyles.audioButtonPressed]}
    >
      <AppIcon iconName={speed === 'slow' ? 'hourglass-outline' : 'volume-high'} iconSize={22} iconColor={appColors.primary} />
    </Pressable>
  );
}

const useScreenStyles = createThemedStyles((appColors) => ({
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 2,
    borderColor: appColors.controlBorder,
    borderRadius: 14,
    paddingHorizontal: 12,
    backgroundColor: appColors.cardBackground,
  },
  searchInput: { flex: 1, minHeight: MINIMUM_TOUCH_SIZE, color: appColors.text },
  wordRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: appColors.cardBackground,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: appColors.border,
    padding: 12,
  },
  wordTexts: { flex: 1, gap: 4 },
  german: { fontSize: 18, color: appColors.mutedText },
  savedWord: { fontSize: 19, fontWeight: '700', color: appColors.text },
  foundInSentence: { fontSize: 17, fontStyle: 'italic', color: appColors.mutedText },
  sourceLabel: { fontSize: 17, color: appColors.mutedText },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  progressLabel: { fontSize: 16, fontWeight: '700' },
  audioButtons: { gap: 8 },
  audioButton: {
    width: MINIMUM_TOUCH_SIZE,
    height: MINIMUM_TOUCH_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: appColors.controlBorder,
    backgroundColor: appColors.feedbackBackground,
  },
  audioButtonPressed: { backgroundColor: appColors.selectedBackground },
}));
