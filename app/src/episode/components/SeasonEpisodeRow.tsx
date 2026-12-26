/** One episode in the list of a season: title, level and status (always text + symbol). */
import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';
import { germanTexts } from '../../i18n/de';
import { isWarmUpOffered } from '../../placement/placementRecommendation';
import { useSettings } from '../../settings/SettingsContext';
import { AppIcon, type AppIconName } from '../../ui/AppIcon';
import { Text } from '../../ui/AppText';
import { DraftBadge } from '../../ui/DraftBadge';
import { appFonts } from '../../ui/theme';
import { createThemedStyles, useAppColors } from '../../ui/ThemeContext';
import type { SeasonEpisodeOverview, SeasonEpisodeStatus } from '../seasonOverview';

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

export function SeasonEpisodeRow({ episodeOverview, isCurrent }: { episodeOverview: SeasonEpisodeOverview; isCurrent: boolean }) {
  const rowStyles = useRowStyles();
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
      style={({ pressed }) => [rowStyles.episodeRow, isCurrent && rowStyles.currentEpisodeRow, isComingSoon && rowStyles.comingSoonRow, pressed && rowStyles.pressedRow]}
    >
      <Text style={[rowStyles.episodeNumber, isComingSoon && rowStyles.comingSoonText]}>{String(seasonEpisode.order)}</Text>
      <View style={rowStyles.episodeRowTexts}>
        <Text accessibilityLanguage="fr-FR" style={[rowStyles.episodeRowTitle, isComingSoon && rowStyles.comingSoonText]}>
          {seasonEpisode.titleFrench}
        </Text>
        <Text style={rowStyles.episodeRowSubtitle}>{`${seasonEpisode.titleGerman} · ${seasonEpisode.level}`}</Text>
        <View style={rowStyles.episodeStatusRow}>
          <AppIcon iconName={EPISODE_STATUS_ICON[status]} iconSize={18} iconColor={status === 'completed' ? appColors.goodWordText : appColors.mutedText} />
          <Text style={[rowStyles.episodeStatus, status === 'completed' && rowStyles.completedStatus]}>{statusText}</Text>
          {episodeOverview.isWarmUp && isWarmUpOffered(appSettings.learnerLevel) ? <Text style={rowStyles.warmUpBadge}>{text.warmUpLabel}</Text> : null}
        </View>
        {episodeOverview.isDraft ? <DraftBadge /> : null}
      </View>
      {isComingSoon ? null : <AppIcon iconName="chevron-forward" iconSize={22} iconColor={appColors.mutedText} />}
    </Pressable>
  );
}

const useRowStyles = createThemedStyles((appColors) => ({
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
}));
