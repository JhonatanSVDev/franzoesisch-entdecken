/**
 * «Mein Wortschatz» (PRD v6): every word from the lessons the learner has done, grouped by situation,
 * with audio (normal and slow), a friendly progress label from the Leitner box («neu», «wird
 * sicherer», «sitzt» — text and icon, never colour alone) and a search in French or German.
 */
import type { SpokenSentence } from '@franzoesisch/content-schema';
import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { useSpokenSentencePlayer } from '../src/audio/useSpokenSentencePlayer';
import { germanTexts } from '../src/i18n/de';
import { buildVocabularyGroups, countVocabularyEntries, type LessonSource, type VocabularyEntry, type WordProgressLabel } from '../src/library/learnerLibrary';
import { useLearnerLibrary } from '../src/library/useLearnerLibrary';
import { useFontScale } from '../src/settings/SettingsContext';
import { AppIcon, type AppIconName } from '../src/ui/AppIcon';
import { Text } from '../src/ui/AppText';
import { MarkedSentenceView } from '../src/ui/MarkedSentenceView';
import { BodyText, Screen, SectionHeader } from '../src/ui/Screen';
import { MINIMUM_TOUCH_SIZE } from '../src/ui/theme';
import { createThemedStyles, useAppColors } from '../src/ui/ThemeContext';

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
  const [searchText, setSearchText] = useState('');
  const allGroups = buildVocabularyGroups(lessonsInOrder, milestonesByLessonId, boxByItemId, '');
  const shownGroups = searchText.trim() === '' ? allGroups : buildVocabularyGroups(lessonsInOrder, milestonesByLessonId, boxByItemId, searchText);

  if (!isLoaded) return <Screen>{null}</Screen>;
  if (allGroups.length === 0) {
    return (
      <Screen>
        <BodyText>{text.vocabularyEmpty}</BodyText>
      </Screen>
    );
  }
  return (
    <Screen>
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
      {shownGroups.length === 0 ? <BodyText>{text.noSearchResults(searchText.trim())}</BodyText> : null}
      {shownGroups.map((vocabularyGroup) => (
        <View key={vocabularyGroup.situationGerman} style={screenStyles.group}>
          <SectionHeader iconName="bookmark-outline">{vocabularyGroup.situationGerman}</SectionHeader>
          {vocabularyGroup.entries.map((vocabularyEntry) => (
            <WordRow key={vocabularyEntry.vocabularyCard.id} vocabularyEntry={vocabularyEntry} lessonSource={sourceByLessonId.get(vocabularyEntry.lessonId)} />
          ))}
        </View>
      ))}
    </Screen>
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
        <Text style={screenStyles.german}>{vocabularyCard.german}</Text>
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
  group: { gap: 10 },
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
