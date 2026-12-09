import type { Episode, Lesson } from '@franzoesisch/content-schema';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { AppIcon } from '../../ui/AppIcon';
import { Text } from '../../ui/AppText';
import { useDialoguePlayer } from '../../audio/useDialoguePlayer';
import { initialTranslationVisibility } from '../../difficulty/difficultyRules';
import { useDifficultyBehavior } from '../../difficulty/LessonDifficultyContext';
import { germanTexts } from '../../i18n/de';
import { useSettings } from '../../settings/SettingsContext';
import { ActionButton, ButtonRow } from '../../ui/ActionButton';
import { MarkedSentenceView } from '../../ui/MarkedSentenceView';
import { HeadingWithMarkingsHelp, useMarkingsLegend } from '../../markings/MarkingsLegend';
import { BodyText, Card, SectionHeader } from '../../ui/Screen';
import { MINIMUM_TOUCH_SIZE } from '../../ui/theme';
import { createThemedStyles, useAppColors } from '../../ui/ThemeContext';

const text = germanTexts.lesson;

/**
 * Dialogue (PRD 4.3): play the whole conversation or line by line, normal or slow; the line that
 * is playing is highlighted (one MP3 per line); German translation can be shown or hidden.
 */
export function DialogueStep({ lesson, episode }: { lesson: Lesson; episode: Episode }) {
  const dialogueStyles = useDialogueStyles();
  const appColors = useAppColors();
  const { appSettings, updateSetting } = useSettings();
  const { openMarkingsLegend } = useMarkingsLegend();
  // PRD v7 2.5: when the light markup starts (Episode 2), a short notice says that dialogues now only mark liaisons.
  const showsLightMarkupNotice = episode.markupStyle === 'light' && !appSettings.hasSeenLightMarkupNotice;
  const { playingLineIndex, isPlayingWholeDialogue, playLine, playWholeDialogue, stopDialogue } = useDialoguePlayer(lesson.dialogue);
  const difficultyBehavior = useDifficultyBehavior();
  // Entspannt: visible; Normal: the setting; Herausfordernd: hidden. The button still toggles it.
  const [isTranslationVisible, setIsTranslationVisible] = useState(() => initialTranslationVisibility(difficultyBehavior, appSettings.showTranslationByDefault));

  const speakerName = (speakerId: string) =>
    episode.characters.find((character) => character.id === speakerId)?.displayName ?? speakerId;

  return (
    <>
      <HeadingWithMarkingsHelp>{text.dialogueTitle}</HeadingWithMarkingsHelp>
      {showsLightMarkupNotice ? (
        <Card>
          <SectionHeader iconName="information-circle">{germanTexts.markings.lightNoticeTitle}</SectionHeader>
          <BodyText>{germanTexts.markings.lightNoticeText}</BodyText>
          <ButtonRow>
            <ActionButton buttonLabel={germanTexts.markings.lightNoticeDismiss} iconName="checkmark" onPress={() => updateSetting('hasSeenLightMarkupNotice', true)} />
            <ActionButton buttonLabel={germanTexts.markings.openLegend} iconName="help-circle-outline" onPress={openMarkingsLegend} />
          </ButtonRow>
        </Card>
      ) : null}
      <ButtonRow>
        {isPlayingWholeDialogue ? (
          <ActionButton buttonLabel={text.stopDialogue} iconName="stop" isHighlighted onPress={stopDialogue} />
        ) : (
          <>
            <ActionButton buttonLabel={text.playWholeDialogue} iconName="play" onPress={() => void playWholeDialogue('normal')} />
            <ActionButton buttonLabel={germanTexts.audio.listenSlowly} iconName="hourglass-outline" onPress={() => void playWholeDialogue('slow')} />
          </>
        )}
        <ActionButton
          buttonLabel={isTranslationVisible ? text.hideTranslation : text.showTranslation} iconName="language"
          onPress={() => setIsTranslationVisible((wasVisible) => !wasVisible)}
        />
      </ButtonRow>
      {lesson.dialogue.map((dialogueLine, lineIndex) => {
        const isPlaying = playingLineIndex === lineIndex;
        const lineSpeakerName = speakerName(dialogueLine.spoken.speakerId);
        return (
          <View key={dialogueLine.id} style={[dialogueStyles.line, isPlaying && dialogueStyles.playingLine]}>
            <Text style={dialogueStyles.speaker}>
              {lineSpeakerName}
              {isPlaying ? `  ·  ${germanTexts.audio.nowPlaying}` : ''}
            </Text>
            <MarkedSentenceView sentence={dialogueLine.spoken.sentence} />
            {isTranslationVisible ? <Text style={dialogueStyles.german}>{dialogueLine.german}</Text> : null}
            <View style={dialogueStyles.lineButtons}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={germanTexts.audio.playLine(lineSpeakerName)}
                onPress={() => void playLine(lineIndex, 'normal')}
                style={dialogueStyles.lineButton}
              >
                <AppIcon iconName="volume-high" iconSize={18} iconColor={appColors.primary} />
                <Text style={dialogueStyles.lineButtonText}>{germanTexts.audio.listen}</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${germanTexts.audio.listenSlowly}: ${lineSpeakerName}`}
                onPress={() => void playLine(lineIndex, 'slow')}
                style={dialogueStyles.lineButton}
              >
                <AppIcon iconName="hourglass-outline" iconSize={18} iconColor={appColors.primary} />
                <Text style={dialogueStyles.lineButtonText}>{germanTexts.audio.listenSlowly}</Text>
              </Pressable>
            </View>
          </View>
        );
      })}
    </>
  );
}

const useDialogueStyles = createThemedStyles((appColors) => ({
  line: { backgroundColor: appColors.cardBackground, borderRadius: 14, padding: 14, gap: 6, borderWidth: 2, borderColor: appColors.border },
  playingLine: { backgroundColor: appColors.activeLineBackground, borderColor: appColors.primary },
  speaker: { fontSize: 18, fontWeight: '700', color: appColors.mutedText },
  german: { fontSize: 18, color: appColors.mutedText, fontStyle: 'italic' },
  lineButtons: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  lineButton: {
    minHeight: MINIMUM_TOUCH_SIZE,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 14,
    backgroundColor: appColors.feedbackBackground,
    borderWidth: 1.5,
    borderColor: appColors.controlBorder,
  },
  lineButtonText: { fontSize: 18, fontWeight: '600', color: appColors.primary },
}));
