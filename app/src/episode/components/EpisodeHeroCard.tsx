/** The big card of one episode: title, level, progress, «Aufwärmen» and the closing button. */
import type { Episode } from '@franzoesisch/content-schema';
import { useRouter } from 'expo-router';
import { View } from 'react-native';
import { germanTexts } from '../../i18n/de';
import { useLessonProgress } from '../../lesson/LessonProgressContext';
import { isWarmUpOffered } from '../../placement/placementRecommendation';
import { useSettings } from '../../settings/SettingsContext';
import { ActionButton } from '../../ui/ActionButton';
import { AppIcon } from '../../ui/AppIcon';
import { Text } from '../../ui/AppText';
import { DraftBadge } from '../../ui/DraftBadge';
import { Eyebrow, HeroCard, ProgressBar } from '../../ui/Screen';
import { appFonts } from '../../ui/theme';
import { createThemedStyles, useAppColors } from '../../ui/ThemeContext';
import { describeEpisodeCompletion } from '../episodeClosing';

const text = germanTexts.home;

export function EpisodeHeroCard({ episode, showsWarmUp = true }: { episode: Episode; /** false on the home screen, which stays short. */ showsWarmUp?: boolean }) {
  const heroStyles = useHeroStyles();
  const appColors = useAppColors();
  const router = useRouter();
  const { progressByLessonId } = useLessonProgress();
  const { appSettings } = useSettings();
  const isWarmUp = showsWarmUp && episode.isWarmUp && isWarmUpOffered(appSettings.learnerLevel);
  const episodeCompletion = describeEpisodeCompletion(episode.lessonIds, progressByLessonId);
  return (
    <HeroCard>
      <Eyebrow iconName="compass">{text.episodeEyebrow(episode.order, episode.level)}</Eyebrow>
      {episode.status === 'draft' ? <DraftBadge /> : null}
      <Text accessibilityRole="header" accessibilityLanguage="fr-FR" style={heroStyles.episodeTitle}>
        {episode.titleFrench}
      </Text>
      <Text style={heroStyles.episodeSubtitle}>{episode.titleGerman}</Text>
      {isWarmUp ? (
        <View style={heroStyles.warmUpRow}>
          <AppIcon iconName="sunny-outline" iconSize={20} iconColor={appColors.primary} />
          <Text style={heroStyles.warmUpText}>{text.warmUpExplanation}</Text>
        </View>
      ) : null}
      <ProgressBar progressFraction={episodeCompletion.finishedLessonCount / Math.max(1, episodeCompletion.lessonCount)} />
      <Text style={heroStyles.episodeProgress}>{text.episodeProgress(episodeCompletion.finishedLessonCount, episodeCompletion.lessonCount)}</Text>
      {episodeCompletion.isComplete ? (
        <>
          <View style={heroStyles.completedRow}>
            <AppIcon iconName="trophy" iconSize={24} iconColor={appColors.primary} />
            <Text style={heroStyles.episodeCompleted}>{text.episodeCompleted}</Text>
          </View>
          <ActionButton
            buttonLabel={text.showEpisodeClosing}
            iconName="ribbon"
            onPress={() => router.push({ pathname: '/episode-closing/[episodeId]', params: { episodeId: episode.id } })}
          />
        </>
      ) : isWarmUp ? (
        <ActionButton
          buttonLabel={text.warmUpChallengeButton}
          iconName="flash"
          accessibilityLabel={text.warmUpChallengeAccessibility}
          onPress={() => router.push({ pathname: '/episode-challenge/[episodeId]', params: { episodeId: episode.id } })}
        />
      ) : null}
    </HeroCard>
  );
}

const useHeroStyles = createThemedStyles((appColors) => ({
  episodeTitle: { fontFamily: appFonts.display, fontSize: 30, lineHeight: 38, color: appColors.titleText },
  episodeSubtitle: { fontSize: 18, color: appColors.mutedText, marginTop: -4 },
  warmUpRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  warmUpText: { fontSize: 18, color: appColors.text, flexShrink: 1 },
  episodeProgress: { fontSize: 18, color: appColors.mutedText },
  completedRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  episodeCompleted: { fontSize: 20, fontWeight: '700', color: appColors.goodWordText },
}));
