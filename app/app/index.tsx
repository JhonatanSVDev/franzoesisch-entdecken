/**
 * Home (PRD v7), kept short: the soft streak, the current episode with only its next lesson, and the
 * menu tiles (all episodes, review, «Mein Wortschatz», «Meine Grammatik», «Mit KI üben», settings).
 * The lists live on their own screens (/episodes, /episode/[episodeId]).
 */
import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { View } from 'react-native';
import { AppUpdateNoticeCard } from '../src/content/AppUpdateNoticeCard';
import { useContent, useContentLibrary } from '../src/content/ContentContext';
import { DebugPanel } from '../src/debug/DebugPanel';
import { EpisodeHeroCard } from '../src/episode/components/EpisodeHeroCard';
import { EpisodeLessonList } from '../src/episode/components/EpisodeLessonList';
import { buildSeasonOverviews, findNextLesson, selectCurrentEpisodeId } from '../src/episode/seasonOverview';
import { germanTexts } from '../src/i18n/de';
import { useLessonProgress } from '../src/lesson/LessonProgressContext';
import { useTodayReviewCount } from '../src/review/useTodayReviewCount';
import { useSettings } from '../src/settings/SettingsContext';
import { usePracticeStreak } from '../src/streak/PracticeStreakContext';
import type { PracticeStreak } from '../src/streak/practiceStreak';
import { ActionButton, ButtonRow } from '../src/ui/ActionButton';
import { ActionTile, TileGrid } from '../src/ui/ActionTile';
import { AppIcon } from '../src/ui/AppIcon';
import { Text } from '../src/ui/AppText';
import { BodyText, Eyebrow, Heading, HeroCard, NoticeText, Screen } from '../src/ui/Screen';
import { createThemedStyles, useAppColors } from '../src/ui/ThemeContext';

const text = germanTexts.home;

function streakText(practiceStreak: PracticeStreak): string {
  if (practiceStreak.state === 'practicedToday') return text.streakPracticedToday(practiceStreak.practiceDayCount);
  if (practiceStreak.state === 'openToday') return text.streakOpenToday(practiceStreak.practiceDayCount);
  if (practiceStreak.state === 'paused') return text.streakPaused(practiceStreak.practiceDayCount);
  return text.streakNone;
}

/** Soft streak: a number and a kind sentence, never a warning. */
function StreakCard() {
  const homeStyles = useHomeStyles();
  const appColors = useAppColors();
  const { practiceStreak } = usePracticeStreak();
  return (
    <View style={homeStyles.streak} accessible accessibilityLabel={`${streakText(practiceStreak)} ${text.streakExplanation}`}>
      <AppIcon iconName={practiceStreak.state === 'practicedToday' ? 'flame' : 'flame-outline'} iconSize={30} iconColor={appColors.primary} />
      <View style={homeStyles.streakTexts}>
        <Text style={homeStyles.streakText}>{streakText(practiceStreak)}</Text>
        {practiceStreak.state !== 'none' ? <Text style={homeStyles.streakHint}>{text.streakExplanation}</Text> : null}
      </View>
    </View>
  );
}

/** First start (PRD v7 3.3): the optional level test, until she takes it or says «Nein, danke». */
function PlacementOfferCard() {
  const router = useRouter();
  const { updateSetting } = useSettings();
  return (
    <HeroCard>
      <Eyebrow iconName="compass">{germanTexts.placement.homeOfferTitle}</Eyebrow>
      <BodyText>{germanTexts.placement.homeOfferText}</BodyText>
      <ButtonRow>
        <ActionButton buttonLabel={germanTexts.placement.homeOfferDecline} iconName="close" onPress={() => updateSetting('placementOfferState', 'declined')} />
        <ActionButton buttonSize="big" buttonLabel={germanTexts.placement.homeOfferStart} iconName="play" onPress={() => router.push('/placement')} />
      </ButtonRow>
    </HeroCard>
  );
}

export default function HomeScreen() {
  const homeStyles = useHomeStyles();
  const router = useRouter();
  const contentLibrary = useContentLibrary();
  const { progressByLessonId } = useLessonProgress();
  const todayReviewCount = useTodayReviewCount();
  const { appUpdateNotice, hasFreshContentNotice, dismissFreshContentNotice } = useContent();
  const { appSettings } = useSettings();

  const seasonOverviews = useMemo(
    () => buildSeasonOverviews(contentLibrary.manifest.seasons, contentLibrary.episodes, progressByLessonId),
    [contentLibrary, progressByLessonId],
  );
  const currentEpisodeId = selectCurrentEpisodeId(seasonOverviews, appSettings.startEpisodeId || null);
  const isPlacementOffered = contentLibrary.placementTest !== null && appSettings.placementOfferState === 'open';
  const currentEpisode = contentLibrary.episodes.find(({ episode }) => episode.id === currentEpisodeId);
  const nextLesson = currentEpisode ? findNextLesson(currentEpisode.lessons, progressByLessonId) : null;

  return (
    <Screen>
      <AppUpdateNoticeCard appUpdateNotice={appUpdateNotice} />
      {hasFreshContentNotice ? (
        <View style={homeStyles.freshContent} accessibilityLiveRegion="polite">
          <NoticeText>{`ⓘ  ${germanTexts.content.freshContentNotice}`}</NoticeText>
          <ActionButton buttonLabel={germanTexts.content.closeNotice} iconName="close" onPress={dismissFreshContentNotice} />
        </View>
      ) : null}

      {isPlacementOffered ? <PlacementOfferCard /> : null}

      <StreakCard />

      {currentEpisode ? (
        <View style={homeStyles.currentEpisode}>
          <Heading>{text.currentEpisodeTitle}</Heading>
          <EpisodeHeroCard episode={currentEpisode.episode} showsWarmUp={false} />
          {nextLesson ? <EpisodeLessonList lessons={[nextLesson]} /> : null}
          <ActionButton
            buttonLabel={text.showEpisodeLessons}
            iconName="list"
            onPress={() => router.push({ pathname: '/episode/[episodeId]', params: { episodeId: currentEpisode.episode.id } })}
          />
        </View>
      ) : null}

      <Heading>{text.toolsTitle}</Heading>
      <TileGrid>
        <ActionTile tileLabel={text.allEpisodesTitle} iconName="albums-outline" onPress={() => router.push('/episodes')} />
        <ActionTile tileLabel={germanTexts.review.homeButton(todayReviewCount)} iconName="repeat" onPress={() => router.push('/review')} />
        <ActionTile tileLabel={germanTexts.library.homeVocabularyButton} iconName="book-outline" onPress={() => router.push('/vocabulary')} />
        <ActionTile tileLabel={germanTexts.library.homeGrammarButton} iconName="school-outline" onPress={() => router.push('/grammar')} />
        <ActionTile tileLabel={text.aiPracticeButton} iconName="sparkles" onPress={() => router.push('/ai-practice')} />
        <ActionTile tileLabel={text.settingsButton} iconName="settings-outline" onPress={() => router.push('/settings')} />
      </TileGrid>
      <DebugPanel location="home" extraLines={[`contentVersion ${contentLibrary.contentVersion} · current ${currentEpisodeId ?? '-'}`]} />
    </Screen>
  );
}

const useHomeStyles = createThemedStyles((appColors) => ({
  freshContent: { gap: 8 },
  streak: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 16,
    backgroundColor: appColors.heroBackground,
  },
  streakTexts: { flex: 1, gap: 2 },
  streakText: { fontSize: 19, fontWeight: '700', color: appColors.text },
  streakHint: { fontSize: 16, color: appColors.mutedText },
  currentEpisode: { gap: 14 },
}));
