/**
 * «Mit KI üben» (PRD 4.7): content, not an integration. The episode's prompt to copy or to share
 * with the Android share menu (straight into ChatGPT, Gemini or Claude). Nothing is sent by the app.
 * Opened from the closing screen with ?episodeId=…, that episode comes first.
 */
import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { AccessibilityInfo, Share, View } from 'react-native';
import { useContentLibrary } from '../src/content/ContentContext';
import type { LoadedEpisode } from '../src/content/contentLibrary';
import { AI_PRACTICE_LEVELS, fillLevelPlaceholder, hasLevelPlaceholder, initialPromptLevel } from '../src/episode/aiPracticePrompt';
import { orderEpisodesFirst } from '../src/episode/episodeClosing';
import { germanTexts } from '../src/i18n/de';
import { recordAppError } from '../src/persistence/errorLogRepository';
import type { LearnerLevel } from '../src/persistence/settingsRepository';
import { useSettings } from '../src/settings/SettingsContext';
import { ActionButton, ButtonRow } from '../src/ui/ActionButton';
import { Text } from '../src/ui/AppText';
import { BodyText, Card, Eyebrow, HeroCard, NoticeText, Screen, SectionHeader } from '../src/ui/Screen';
import { createThemedStyles } from '../src/ui/ThemeContext';

const text = germanTexts.aiPractice;

function EpisodePromptCard({ loadedEpisode }: { loadedEpisode: LoadedEpisode }) {
  const aiStyles = useAiStyles();
  const { episode } = loadedEpisode;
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
      <Text selectable style={aiStyles.prompt}>
        {promptGerman}
      </Text>
      <ButtonRow>
        <ActionButton buttonLabel={copyState === 'copied' ? text.copied : text.copyPrompt} iconName="copy-outline" isSelected={copyState === 'copied'} onPress={() => void copyPrompt()} />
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

export default function AiPracticeScreen() {
  const aiStyles = useAiStyles();
  const { episodeId } = useLocalSearchParams<{ episodeId?: string }>();
  const contentLibrary = useContentLibrary();
  const orderedEpisodes = useMemo(() => orderEpisodesFirst(contentLibrary.episodes, episodeId), [contentLibrary, episodeId]);

  return (
    <Screen>
      <HeroCard>
        <Eyebrow iconName="sparkles">{text.title}</Eyebrow>
        <BodyText>{text.intro}</BodyText>
        <View style={aiStyles.steps}>
          <Text accessibilityRole="header" style={aiStyles.stepsTitle}>
            {text.stepsTitle}
          </Text>
          {text.steps.map((stepText) => (
            <BodyText key={stepText}>{stepText}</BodyText>
          ))}
        </View>
      </HeroCard>
      {orderedEpisodes.map((loadedEpisode) => (
        <EpisodePromptCard key={loadedEpisode.episode.id} loadedEpisode={loadedEpisode} />
      ))}
      <BodyText isMuted>{text.privacyNote}</BodyText>
    </Screen>
  );
}

const useAiStyles = createThemedStyles((appColors) => ({
  steps: { gap: 4 },
  levelBox: { gap: 8 },
  stepsTitle: { fontSize: 18, fontWeight: '700', color: appColors.text },
  promptLabel: { fontSize: 18, fontWeight: '700', color: appColors.mutedText },
  prompt: {
    fontSize: 18,
    lineHeight: 26,
    color: appColors.text,
    backgroundColor: appColors.noticeBackground,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: appColors.controlBorder,
  },
  tipTitle: { fontSize: 18, fontWeight: '700', color: appColors.mutedText },
}));
