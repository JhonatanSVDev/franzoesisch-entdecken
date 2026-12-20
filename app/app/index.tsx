/**
 * Home (PRD v7): the soft streak, the current episode with its lessons, every season with its
 * episodes («Bald verfügbar» for the ones still being written), and the tool tiles (review, «Mein
 * Wortschatz», «Meine Grammatik», «Mit KI üben», settings). Status is always text + symbol.
 */
import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, View } from 'react-native';
import { AppUpdateNoticeCard } from '../src/content/AppUpdateNoticeCard';
import { useContent, useContentLibrary } from '../src/content/ContentContext';
import { DebugPanel } from '../src/debug/DebugPanel';
import { EpisodeHeroCard } from '../src/episode/components/EpisodeHeroCard';
import { EpisodeLessonList } from '../src/episode/components/EpisodeLessonList';
import { buildSeasonOverviews, selectCurrentEpisodeId, type SeasonEpisodeOverview, type SeasonEpisodeStatus } from '../src/episode/seasonOverview';
import { germanTexts } from '../src/i18n/de';
import { useLessonProgress } from '../src/lesson/LessonProgressContext';
import { useTodayReviewCount } from '../src/review/useTodayReviewCount';
import { isWarmUpOffered } from '../src/placement/placementRecommendation';
import { useSettings } from '../src/settings/SettingsContext';
import { usePracticeStreak } from '../src/streak/PracticeStreakContext';
import type { PracticeStreak } from '../src/streak/practiceStreak';
import { ActionButton, ButtonRow } from '../src/ui/ActionButton';
import { ActionTile } from '../src/ui/ActionTile';
import { AppIcon, type AppIconName } from '../src/ui/AppIcon';
import { DraftBadge } from '../src/ui/DraftBadge';
import { Text } from '../src/ui/AppText';
import { BodyText, Card, Eyebrow, Heading, HeroCard, NoticeText, Screen } from '../src/ui/Screen';
import { appFonts } from '../src/ui/theme';
import { createThemedStyles, useAppColors } from '../src/ui/ThemeContext';

const text = germanTexts.home;

const EPISODE_STATUS_ICON: Record<SeasonEpisodeStatus, AppIconName> = {
  completed: 'checkmark-circle',
  inProgress: 'time-outline',
  notStarted: 'ellipse-outline',
  comingSoon: 'hourglass-outline',
};

function episodeStatusText(episodeOverview: SeasonEpisodeOverview): string {
  if (episodeOverview.status === 'completed') return text.episodeStatusCompleted;
  if (episodeOverview.status === 'inProgress') return text.episodeStatusInProgress(episodeOverview.finishedLessonCount, episodeOverview.lessonCount);
  if (episodeOverview.status === 'comingSoon') return text.episodeStatusComingSoon;
  return text.episodeStatusNotStarted;
}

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

function SeasonEpisodeRow({ episodeOverview, isCurrent }: { episodeOverview: SeasonEpisodeOverview; isCurrent: boolean }) {
  const homeStyles = useHomeStyles();
  const appColors = useAppColors();
  const router = useRouter();
  const { appSettings } = useSettings();
  const { seasonEpisode, status } = episodeOverview;
  const isComingSoon = status === 'comingSoon';
  const statusText = episodeStatusText(episodeOverview);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: isComingSoon }}
      accessibilityLabel={text.episodeRowAccessibility(seasonEpisode.order, seasonEpisode.titleGerman, statusText)}
      disabled={isComingSoon}
      onPress={() => router.push({ pathname: '/episode/[episodeId]', params: { episodeId: seasonEpisode.episodeId } })}
      style={({ pressed }) => [homeStyles.episodeRow, isCurrent && homeStyles.currentEpisodeRow, isComingSoon && homeStyles.comingSoonRow, pressed && homeStyles.pressedRow]}
    >
      <Text style={[homeStyles.episodeNumber, isComingSoon && homeStyles.comingSoonText]}>{String(seasonEpisode.order)}</Text>
      <View style={homeStyles.episodeRowTexts}>
        <Text accessibilityLanguage="fr-FR" style={[homeStyles.episodeRowTitle, isComingSoon && homeStyles.comingSoonText]}>
          {seasonEpisode.titleFrench}
        </Text>
        <Text style={homeStyles.episodeRowSubtitle}>{`${seasonEpisode.titleGerman} · ${seasonEpisode.level}`}</Text>
        <View style={homeStyles.episodeStatusRow}>
          <AppIcon iconName={EPISODE_STATUS_ICON[status]} iconSize={18} iconColor={status === 'completed' ? appColors.goodWordText : appColors.mutedText} />
          <Text style={[homeStyles.episodeStatus, status === 'completed' && homeStyles.completedStatus]}>{statusText}</Text>
          {episodeOverview.isWarmUp && isWarmUpOffered(appSettings.learnerLevel) ? <Text style={homeStyles.warmUpBadge}>{text.warmUpLabel}</Text> : null}
        </View>
        {episodeOverview.isDraft ? <DraftBadge /> : null}
      </View>
      {isComingSoon ? null : <AppIcon iconName="chevron-forward" iconSize={22} iconColor={appColors.mutedText} />}
    </Pressable>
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
          <EpisodeHeroCard episode={currentEpisode.episode} />
          <EpisodeLessonList lessons={currentEpisode.lessons} />
        </View>
      ) : null}

      <Heading>{text.allEpisodesTitle}</Heading>
      {seasonOverviews.map(({ season, episodes }) => (
        <Card key={season.id}>
          <Text accessibilityRole="header" style={homeStyles.seasonTitle}>
            {text.seasonTitle(season.order, season.titleGerman)}
          </Text>
          {episodes.map((episodeOverview) => (
            <SeasonEpisodeRow
              key={episodeOverview.seasonEpisode.episodeId}
              episodeOverview={episodeOverview}
              isCurrent={episodeOverview.seasonEpisode.episodeId === currentEpisodeId}
            />
          ))}
        </Card>
      ))}

      <Heading>{text.toolsTitle}</Heading>
      <View style={homeStyles.tiles}>
        <ActionTile tileLabel={germanTexts.review.homeButton(todayReviewCount)} iconName="repeat" onPress={() => router.push('/review')} />
        <ActionTile tileLabel={germanTexts.library.homeVocabularyButton} iconName="book-outline" onPress={() => router.push('/vocabulary')} />
        <ActionTile tileLabel={germanTexts.library.homeGrammarButton} iconName="school-outline" onPress={() => router.push('/grammar')} />
        <ActionTile tileLabel={text.aiPracticeButton} iconName="sparkles" onPress={() => router.push('/ai-practice')} />
        <ActionTile tileLabel={text.settingsButton} iconName="settings-outline" onPress={() => router.push('/settings')} />
      </View>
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
  seasonTitle: { fontFamily: appFonts.displaySemiBold, fontSize: 22, color: appColors.titleText, marginBottom: 4 },
  episodeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 64,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 12,
  },
  currentEpisodeRow: { borderWidth: 2, borderColor: appColors.primary },
  comingSoonRow: { opacity: 0.75 },
  pressedRow: { backgroundColor: appColors.heroBackground },
  episodeNumber: { fontFamily: appFonts.display, fontSize: 24, width: 32, textAlign: 'center', color: appColors.titleText },
  episodeRowTexts: { flex: 1, gap: 2 },
  episodeRowTitle: { fontSize: 20, fontWeight: '700', color: appColors.text },
  episodeRowSubtitle: { fontSize: 17, color: appColors.mutedText },
  comingSoonText: { color: appColors.mutedText },
  episodeStatusRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
  episodeStatus: { fontSize: 17, color: appColors.mutedText },
  completedStatus: { color: appColors.goodWordText, fontWeight: '600' },
  warmUpBadge: {
    fontSize: 16,
    fontWeight: '700',
    color: appColors.primary,
    borderWidth: 1,
    borderColor: appColors.primary,
    borderRadius: 8,
    paddingHorizontal: 6,
  },
  tiles: { gap: 12 },
}));
