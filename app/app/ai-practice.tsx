/**
 * «Mit KI üben» (PRD 4.7): content, not an integration. The episode's prompt to copy or to share
 * with the Android share menu (straight into ChatGPT, Gemini or Claude). Nothing is sent by the app.
 * First she chooses the episode, then its text opens (?episodeId=…; the closing screen goes there directly).
 */
import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { AccessibilityInfo, Pressable, Share, View } from 'react-native';
import { useContentLibrary } from '../src/content/ContentContext';
import type { LoadedEpisode } from '../src/content/contentLibrary';
import { AI_PRACTICE_LEVELS, fillLevelPlaceholder, hasLevelPlaceholder, initialPromptLevel } from '../src/episode/aiPracticePrompt';
import { SeasonPicker } from '../src/episode/components/SeasonPicker';
import { buildSeasonOverviews, findSeasonOfEpisode, selectCurrentEpisodeId } from '../src/episode/seasonOverview';
import { germanTexts } from '../src/i18n/de';
import { useLessonProgress } from '../src/lesson/LessonProgressContext';
import { recordAppError } from '../src/persistence/errorLogRepository';
import type { LearnerLevel } from '../src/persistence/settingsRepository';
import { useSettings } from '../src/settings/SettingsContext';
import { ActionButton, ButtonRow } from '../src/ui/ActionButton';
import { AppIcon } from '../src/ui/AppIcon';
import { Text } from '../src/ui/AppText';
import { BodyText, Card, Eyebrow, HeroCard, NoticeText, Screen, SectionHeader } from '../src/ui/Screen';
import { appFonts } from '../src/ui/theme';
import { createThemedStyles, useAppColors } from '../src/ui/ThemeContext';

const text = germanTexts.aiPractice;
/** The text is only copied, not read: a few lines are enough until she asks for more. */
const PREVIEW_LINE_COUNT = 5;

function EpisodePromptCard({ loadedEpisode }: { loadedEpisode: LoadedEpisode }) {
  const aiStyles = useAiStyles();
  const { episode } = loadedEpisode;
  const [isWholePromptShown, setIsWholePromptShown] = useState(false);
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const episodeTitle = `${episode.titleFrench} – ${episode.titleGerman}`;
  const { appSettings } = useSettings();
  const isLevelFromPlacement = appSettings.learnerLevel !== '';
  const [promptLevel, setPromptLevel] = useState<LearnerLevel>(() => initialPromptLevel(appSettings.learnerLevel, episode.level));
  const promptGerman = fillLevelPlaceholder(episode.aiPractice.promptGerman, germanTexts.levelLabels[promptLevel]);

  function choosePromptLevel(chosenLevel: LearnerLevel) {
    setPromptLevel(chosenLevel);
    setCopyState('idle');
  }

  async function copyPrompt() {
    try {
      await Clipboard.setStringAsync(promptGerman);
      setCopyState('copied');
      AccessibilityInfo.announceForAccessibility(text.copiedAnnouncement);
    } catch (copyError) {
      recordAppError('aiPractice.copy', copyError);
      setCopyState('failed');
    }
  }

  async function sharePrompt() {
    try {
      await Share.share({ message: promptGerman, title: text.shareTitle(episodeTitle) }, { dialogTitle: text.shareTitle(episodeTitle) });
    } catch (shareError) {
      recordAppError('aiPractice.share', shareError);
    }
  }

  return (
    <Card>
      <SectionHeader iconName="compass">{text.episodeHeading(episode.order, episodeTitle)}</SectionHeader>
      {hasLevelPlaceholder(episode.aiPractice.promptGerman) ? (
        <View style={aiStyles.levelBox}>
          <Text style={aiStyles.promptLabel}>{text.levelLabel}</Text>
          <ButtonRow>
            {AI_PRACTICE_LEVELS.map((levelOption) => (
              <ActionButton
                key={levelOption}
                buttonLabel={germanTexts.levelLabels[levelOption]}
                accessibilityLabel={text.levelChoiceAccessibility(germanTexts.levelLabels[levelOption])}
                isSelected={levelOption === promptLevel}
                isHighlighted={levelOption === promptLevel}
                onPress={() => choosePromptLevel(levelOption)}
              />
            ))}
          </ButtonRow>
          <BodyText isMuted>{isLevelFromPlacement ? text.levelFromPlacement : text.levelFromEpisode}</BodyText>
        </View>
      ) : null}
      <Text style={aiStyles.promptLabel}>{text.promptLabel}</Text>
      <View style={aiStyles.promptBox}>
        <Text selectable={isWholePromptShown} numberOfLines={isWholePromptShown ? undefined : PREVIEW_LINE_COUNT} style={aiStyles.prompt}>
          {promptGerman}
        </Text>
      </View>
      <ButtonRow>
        <ActionButton
          buttonLabel={isWholePromptShown ? text.showLessOfPrompt : text.showWholePrompt}
          iconName={isWholePromptShown ? 'chevron-up' : 'chevron-down'}
          onPress={() => setIsWholePromptShown((wasShown) => !wasShown)}
        />
      </ButtonRow>
      <ButtonRow>
        <ActionButton buttonLabel={copyState === 'copied' ? text.copied : text.copyPrompt} iconName="copy-outline" isHighlighted={copyState !== 'copied'} isSelected={copyState === 'copied'} onPress={() => void copyPrompt()} />
        <ActionButton buttonLabel={text.sharePrompt} iconName="share-social" onPress={() => void sharePrompt()} />
      </ButtonRow>
      {copyState === 'failed' ? <NoticeText>{text.copyFailed}</NoticeText> : null}
      <Text accessibilityRole="header" style={aiStyles.tipTitle}>
        {text.tipTitle}
      </Text>
      <BodyText>{episode.aiPractice.tipGerman}</BodyText>
    </Card>
  );
}

/** Without an episode: choose one. Each episode opens its own page instead of twelve long texts in a row. */
export default function AiPracticeScreen() {
  const { episodeId } = useLocalSearchParams<{ episodeId?: string }>();
  const contentLibrary = useContentLibrary();
  const chosenEpisode = contentLibrary.episodes.find(({ episode }) => episode.id === episodeId);
  return chosenEpisode ? <EpisodePromptPage loadedEpisode={chosenEpisode} /> : <EpisodeChoicePage />;
}

function EpisodePromptPage({ loadedEpisode }: { loadedEpisode: LoadedEpisode }) {
  const aiStyles = useAiStyles();
  return (
    <Screen>
      <EpisodePromptCard loadedEpisode={loadedEpisode} />
      <Card>
        <Text accessibilityRole="header" style={aiStyles.stepsTitle}>
          {text.stepsTitle}
        </Text>
        {text.steps.map((stepText) => (
          <BodyText key={stepText}>{stepText}</BodyText>
        ))}
      </Card>
      <BodyText isMuted>{text.privacyNote}</BodyText>
    </Screen>
  );
}

function EpisodeChoicePage() {
  const aiStyles = useAiStyles();
  const appColors = useAppColors();
  const router = useRouter();
  const contentLibrary = useContentLibrary();
  const { progressByLessonId } = useLessonProgress();
  const { appSettings } = useSettings();
  const seasonOverviews = useMemo(
    () => buildSeasonOverviews(contentLibrary.manifest.seasons, contentLibrary.episodes, progressByLessonId),
    [contentLibrary, progressByLessonId],
  );
  const [chosenSeasonId, setChosenSeasonId] = useState<string | null>(null);
  const shownSeason =
    seasonOverviews.find(({ season }) => season.id === chosenSeasonId) ??
    findSeasonOfEpisode(seasonOverviews, selectCurrentEpisodeId(seasonOverviews, appSettings.startEpisodeId || null));
  const shownEpisodes = shownSeason?.episodes.filter(({ status }) => status !== 'comingSoon') ?? [];
  return (
    <Screen>
      <HeroCard>
        <Eyebrow iconName="sparkles">{text.title}</Eyebrow>
        <BodyText>{text.intro}</BodyText>
      </HeroCard>
      {shownSeason ? (
        <SeasonPicker seasons={seasonOverviews.map(({ season }) => season)} chosenSeasonId={shownSeason.season.id} onChoose={setChosenSeasonId} />
      ) : null}
      <Card>
        {shownEpisodes.map(({ seasonEpisode }) => (
          <Pressable
            key={seasonEpisode.episodeId}
            accessibilityRole="button"
            accessibilityLabel={text.episodeHeading(seasonEpisode.order, seasonEpisode.titleGerman)}
            onPress={() => router.push({ pathname: '/ai-practice', params: { episodeId: seasonEpisode.episodeId } })}
            style={({ pressed }) => [aiStyles.episodeRow, pressed && aiStyles.pressedRow]}
          >
            <Text style={aiStyles.episodeNumber}>{String(seasonEpisode.order)}</Text>
            <Text style={aiStyles.episodeTitle}>{seasonEpisode.titleGerman}</Text>
            <AppIcon iconName="chevron-forward" iconSize={22} iconColor={appColors.mutedText} />
          </Pressable>
        ))}
      </Card>
    </Screen>
  );
}

const useAiStyles = createThemedStyles((appColors) => ({
  episodeRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingVertical: 8, paddingHorizontal: 4, borderRadius: 12 },
  pressedRow: { backgroundColor: appColors.heroBackground },
  episodeNumber: { fontFamily: appFonts.display, fontSize: 22, width: 32, textAlign: 'center', color: appColors.titleText },
  episodeTitle: { flex: 1, fontSize: 19, fontWeight: '700', color: appColors.text },
  levelBox: { gap: 8 },
  stepsTitle: { fontSize: 18, fontWeight: '700', color: appColors.text },
  promptLabel: { fontSize: 18, fontWeight: '700', color: appColors.mutedText },
  prompt: {
    fontSize: 18,
    lineHeight: 26,
    color: appColors.text,
  },
  promptBox: {
    backgroundColor: appColors.noticeBackground,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: appColors.controlBorder,
  },
  tipTitle: { fontSize: 18, fontWeight: '700', color: appColors.mutedText },
}));
