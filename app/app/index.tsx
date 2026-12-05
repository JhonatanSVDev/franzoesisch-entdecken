/**
 * Home: the episode as an expedition (progress, lessons as numbered stations) and the tiles for
 * review, «Mein Wortschatz», «Meine Grammatik», «Mit KI üben» and settings (one big button per row). Status is always text + symbol, never colour alone.
 */
import { useRouter } from 'expo-router';
import { View } from 'react-native';
import { AppUpdateNoticeCard } from '../src/content/AppUpdateNoticeCard';
import { useContent, useContentLibrary } from '../src/content/ContentContext';
import { DebugPanel } from '../src/debug/DebugPanel';
import { describeEpisodeCompletion } from '../src/episode/episodeClosing';
import { germanTexts } from '../src/i18n/de';
import { useLessonProgress } from '../src/lesson/LessonProgressContext';
import { describeLessonStatus, type LessonDisplayStatus } from '../src/lesson/lessonSteps';
import { useTodayReviewCount } from '../src/review/useTodayReviewCount';
import { ActionButton } from '../src/ui/ActionButton';
import { ActionTile } from '../src/ui/ActionTile';
import { AppIcon, type AppIconName } from '../src/ui/AppIcon';
import { Text } from '../src/ui/AppText';
import { Card, Eyebrow, Heading, HeroCard, NoticeText, ProgressBar, Screen } from '../src/ui/Screen';
import { appFonts } from '../src/ui/theme';
import { createThemedStyles, useAppColors } from '../src/ui/ThemeContext';

const text = germanTexts.home;

const STATUS_TEXT: Record<LessonDisplayStatus, string> = {
  notStarted: text.lessonNotStarted,
  inProgress: text.lessonInProgress,
  completed: text.lessonCompleted,
  skipped: text.lessonSkipped,
};
/** Never colour alone: every status also has its own icon and a text. */
const STATUS_ICON: Record<LessonDisplayStatus, AppIconName> = {
  notStarted: 'ellipse-outline',
  inProgress: 'time-outline',
  completed: 'checkmark-circle',
  skipped: 'checkmark-done-circle',
};
const BUTTON_ICON: Record<LessonDisplayStatus, AppIconName> = {
  notStarted: 'play',
  inProgress: 'play-forward',
  completed: 'refresh',
  skipped: 'refresh',
};

function lessonButtonLabel(displayStatus: LessonDisplayStatus): string {
  if (displayStatus === 'inProgress') return text.continueLesson;
  return displayStatus === 'completed' || displayStatus === 'skipped' ? text.repeatLesson : text.startLesson;
}

/** Round "station" with the lesson number; a finished lesson shows a check instead. */
function LessonMedallion({ lessonOrder, isFinished }: { lessonOrder: number; isFinished: boolean }) {
  const homeStyles = useHomeStyles();
  const appColors = useAppColors();
  return (
    <View style={[homeStyles.medallion, isFinished && homeStyles.finishedMedallion]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {isFinished ? (
        <AppIcon iconName="checkmark" iconSize={26} iconColor={appColors.onAccentText} />
      ) : (
        <Text style={homeStyles.medallionNumber}>{String(lessonOrder)}</Text>
      )}
    </View>
  );
}

export default function HomeScreen() {
  const homeStyles = useHomeStyles();
  const appColors = useAppColors();
  const router = useRouter();
  const contentLibrary = useContentLibrary();
  const { progressByLessonId } = useLessonProgress();
  const todayReviewCount = useTodayReviewCount();
  const { appUpdateNotice, hasFreshContentNotice, dismissFreshContentNotice } = useContent();

  return (
    <Screen>
      <AppUpdateNoticeCard appUpdateNotice={appUpdateNotice} />
      {hasFreshContentNotice ? (
        <View style={homeStyles.freshContent} accessibilityLiveRegion="polite">
          <NoticeText>{`ⓘ  ${germanTexts.content.freshContentNotice}`}</NoticeText>
          <ActionButton buttonLabel={germanTexts.content.closeNotice} iconName="close" onPress={dismissFreshContentNotice} />
        </View>
      ) : null}

      {contentLibrary.episodes.map(({ episode, lessons }) => {
        const episodeCompletion = describeEpisodeCompletion(episode.lessonIds, progressByLessonId);
        return (
          <View key={episode.id} style={homeStyles.episode}>
            <HeroCard>
              <Eyebrow iconName="compass">{text.episodeLabel(episode.order)}</Eyebrow>
              <Text accessibilityRole="header" accessibilityLanguage="fr-FR" style={homeStyles.episodeTitle}>
                {episode.titleFrench}
              </Text>
              <Text style={homeStyles.episodeSubtitle}>{episode.titleGerman}</Text>
              <ProgressBar progressFraction={episodeCompletion.finishedLessonCount / Math.max(1, episodeCompletion.lessonCount)} />
              <Text style={homeStyles.episodeProgress}>{text.episodeProgress(episodeCompletion.finishedLessonCount, episodeCompletion.lessonCount)}</Text>
              {episodeCompletion.isComplete ? (
                <>
                  <View style={homeStyles.completedRow}>
                    <AppIcon iconName="trophy" iconSize={24} iconColor={appColors.primary} />
                    <Text style={homeStyles.episodeCompleted}>{text.episodeCompleted}</Text>
                  </View>
                  <ActionButton
                    buttonLabel={text.showEpisodeClosing}
                    iconName="ribbon"
                    onPress={() => router.push({ pathname: '/episode/[episodeId]', params: { episodeId: episode.id } })}
                  />
                </>
              ) : null}
            </HeroCard>

            {lessons.map((lesson) => {
              const lessonProgress = progressByLessonId.get(lesson.id);
              const displayStatus = describeLessonStatus(lessonProgress?.status, lessonProgress?.resumeStepKey);
              const isFinished = displayStatus === 'completed' || displayStatus === 'skipped';
              return (
                <Card key={lesson.id}>
                  <View style={homeStyles.lessonHeader}>
                    <LessonMedallion lessonOrder={lesson.order} isFinished={isFinished} />
                    <View style={homeStyles.lessonTexts}>
                      <Text style={homeStyles.lessonLabel}>{text.lessonLabel(lesson.order).toUpperCase()}</Text>
                      <Text style={homeStyles.lessonTitle}>{lesson.titleGerman}</Text>
                    </View>
                  </View>
                  <View style={homeStyles.statusRow}>
                    <AppIcon iconName={STATUS_ICON[displayStatus]} iconSize={18} iconColor={isFinished ? appColors.goodWordText : appColors.mutedText} />
                    <Text style={[homeStyles.status, isFinished && homeStyles.finishedStatus]}>{STATUS_TEXT[displayStatus]}</Text>
                  </View>
                  <ActionButton
                    buttonSize={isFinished ? 'normal' : 'big'}
                    buttonLabel={lessonButtonLabel(displayStatus)}
                    iconName={BUTTON_ICON[displayStatus]}
                    accessibilityLabel={text.lessonButtonAccessibility(lessonButtonLabel(displayStatus), lesson.titleGerman)}
                    onPress={() => router.push({ pathname: '/lesson/[lessonId]', params: { lessonId: lesson.id } })}
                  />
                </Card>
              );
            })}
          </View>
        );
      })}

      <Heading>{text.toolsTitle}</Heading>
      <View style={homeStyles.tiles}>
        <ActionTile tileLabel={germanTexts.review.homeButton(todayReviewCount)} iconName="repeat" onPress={() => router.push('/review')} />
        <ActionTile tileLabel={germanTexts.library.homeVocabularyButton} iconName="book-outline" onPress={() => router.push('/vocabulary')} />
        <ActionTile tileLabel={germanTexts.library.homeGrammarButton} iconName="school-outline" onPress={() => router.push('/grammar')} />
        <ActionTile tileLabel={text.aiPracticeButton} iconName="sparkles" onPress={() => router.push('/ai-practice')} />
        <ActionTile tileLabel={text.settingsButton} iconName="settings-outline" onPress={() => router.push('/settings')} />
      </View>
      <DebugPanel extraLines={[`contentVersion ${contentLibrary.contentVersion}`]} />
    </Screen>
  );
}

const useHomeStyles = createThemedStyles((appColors) => ({
  episode: { gap: 14 },
  freshContent: { gap: 8 },
  episodeTitle: { fontFamily: appFonts.display, fontSize: 30, lineHeight: 38, color: appColors.titleText },
  episodeSubtitle: { fontSize: 18, color: appColors.mutedText, marginTop: -4 },
  episodeProgress: { fontSize: 18, color: appColors.mutedText },
  completedRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  episodeCompleted: { fontSize: 20, fontWeight: '700', color: appColors.goodWordText },
  lessonHeader: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  lessonTexts: { flex: 1, gap: 2 },
  medallion: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: appColors.heroBackground,
    borderWidth: 2,
    borderColor: appColors.primary,
  },
  finishedMedallion: { backgroundColor: appColors.primary },
  medallionNumber: { fontFamily: appFonts.display, fontSize: 22, color: appColors.titleText },
  lessonLabel: { fontSize: 16, fontWeight: '800', letterSpacing: 1.2, color: appColors.primary },
  lessonTitle: { fontSize: 21, fontWeight: '700', color: appColors.text },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  status: { fontSize: 18, color: appColors.mutedText, flexShrink: 1 },
  finishedStatus: { color: appColors.goodWordText, fontWeight: '600' },
  tiles: { gap: 12 },
}));
