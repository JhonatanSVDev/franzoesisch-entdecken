import type { DialogueLine, Episode, Lesson } from '@franzoesisch/content-schema';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Pressable, View } from 'react-native';
import { AppIcon } from '../../ui/AppIcon';
import { Text } from '../../ui/AppText';
import { useDialoguePlayer, type DialoguePlayer, type SpeechSpeed } from '../../audio/useDialoguePlayer';
import {
  dialogueTranslationRules,
  isLineTranslationVisible,
  offersLineTranslationToggle,
  showsHiddenTranslationNotice,
} from '../../difficulty/translationVisibility';
import { useDifficultyBehavior } from '../../difficulty/LessonDifficultyContext';
import { germanTexts } from '../../i18n/de';
import { useSettings } from '../../settings/SettingsContext';
import { ActionButton, ButtonRow } from '../../ui/ActionButton';
import { MarkedSentenceView } from '../../ui/MarkedSentenceView';
import { HeadingWithMarkingsHelp, useMarkingsLegend } from '../../markings/MarkingsLegend';
import { BodyText, Card, SectionHeader, useScreenScroll } from '../../ui/Screen';
import { OnOffRow } from '../../ui/OnOffRow';
import { MINIMUM_TOUCH_SIZE } from '../../ui/theme';
import { createThemedStyles, useAppColors } from '../../ui/ThemeContext';

const text = germanTexts.lesson;

/**
 * Dialogue (PRD 4.3): compact lines (Season 2 dialogues have 13–16) with ▶ / 🐢 per line and a tap on
 * the French text; a tap on a word opens the dictionary; «Ganzen Dialog abspielen» plays all lines at the lesson speed, highlights and
 * scrolls to the one that is playing, and can pause and continue. Also used for the voice messages.
 */
export function DialogueStep({ lesson, episode }: { lesson: Lesson; episode: Episode }) {
  const { appSettings, updateSetting } = useSettings();
  const { openMarkingsLegend } = useMarkingsLegend();
  // PRD v7 2.5: when the light markup starts (Episode 2), a short notice says that dialogues now only mark liaisons.
  const showsLightMarkupNotice = episode.markupStyle === 'light' && !appSettings.hasSeenLightMarkupNotice;
  const dialoguePlayer = useDialoguePlayer(lesson.dialogue);
  const difficultyBehavior = useDifficultyBehavior();
  // PRD 3.3 (translationVisibility): fixed when the dialogue opens, the lesson mode does not change here.
  const [translationRules] = useState(() =>
    dialogueTranslationRules(difficultyBehavior.translationMode, appSettings.showsAllDialogueTranslationsInNormal),
  );
  const [areAllTranslationsShown, setAreAllTranslationsShown] = useState(translationRules.initiallyShowsAllTranslations);
  const [openedTranslationLineIds, setOpenedTranslationLineIds] = useState<ReadonlySet<string>>(() => new Set());
  const [isHiddenTranslationNoticeShown, setIsHiddenTranslationNoticeShown] = useState(() =>
    showsHiddenTranslationNotice(translationRules, appSettings.hasSeenHiddenTranslationNotice),
  );
  useEffect(() => {
    // Shown once: it stays on this screen until dismissed, but never appears in another dialogue.
    if (isHiddenTranslationNoticeShown) updateSetting('hasSeenHiddenTranslationNotice', true);
  }, [isHiddenTranslationNoticeShown, updateSetting]);

  function toggleAllTranslations() {
    const showsAllNow = !areAllTranslationsShown;
    setAreAllTranslationsShown(showsAllNow);
    setOpenedTranslationLineIds(new Set());
    if (translationRules.remembersShowAllChoice) updateSetting('showsAllDialogueTranslationsInNormal', showsAllNow);
  }

  function toggleLineTranslation(lineId: string) {
    setOpenedTranslationLineIds((openedLineIds) => {
      const nextOpenedLineIds = new Set(openedLineIds);
      if (nextOpenedLineIds.has(lineId)) nextOpenedLineIds.delete(lineId);
      else nextOpenedLineIds.add(lineId);
      return nextOpenedLineIds;
    });
  }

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
      {isHiddenTranslationNoticeShown ? (
        <Card>
          <BodyText>{text.hiddenTranslationNotice}</BodyText>
          <ButtonRow>
            <ActionButton buttonLabel={text.hiddenTranslationNoticeDismiss} iconName="checkmark" onPress={() => setIsHiddenTranslationNoticeShown(false)} />
          </ButtonRow>
        </Card>
      ) : null}
      <ButtonRow>
        <WholeDialogueControls dialoguePlayer={dialoguePlayer} />
      </ButtonRow>
      <BodyText isMuted>{text.dialogueWordHint}</BodyText>
      {translationRules.offersShowAllSwitch ? (
        <OnOffRow labelText={text.showAllTranslations} isOn={areAllTranslationsShown} onToggle={toggleAllTranslations} />
      ) : null}
      {lesson.dialogue.map((dialogueLine, lineIndex) => (
        <DialogueLineCard
          key={dialogueLine.id}
          dialogueLine={dialogueLine}
          speakerName={speakerName(dialogueLine.spoken.speakerId)}
          isPlaying={dialoguePlayer.playingLineIndex === lineIndex}
          wholeDialogueStatusHere={wholeDialogueStatusOfLine(dialoguePlayer, lineIndex)}
          onPauseWholeDialogue={dialoguePlayer.pauseWholeDialogue}
          onResumeWholeDialogue={() => void dialoguePlayer.resumeWholeDialogue()}
          isTranslationVisible={isLineTranslationVisible(areAllTranslationsShown, openedTranslationLineIds.has(dialogueLine.id))}
          offersTranslationToggle={offersLineTranslationToggle(areAllTranslationsShown)}
          onToggleTranslation={() => toggleLineTranslation(dialogueLine.id)}
          onPlay={(speechSpeed) => void dialoguePlayer.playLine(lineIndex, speechSpeed)}
        />
      ))}
    </>
  );
}

/** Whether the whole dialogue is playing or paused on this line (the line then shows «Pause» / «Weiter abspielen»). */
function wholeDialogueStatusOfLine(dialoguePlayer: DialoguePlayer, lineIndex: number): 'playing' | 'paused' | null {
  if (dialoguePlayer.isPlayingWholeDialogue && dialoguePlayer.playingLineIndex === lineIndex) return 'playing';
  if (dialoguePlayer.pausedLineIndex === lineIndex) return 'paused';
  return null;
}

/** «Ganzen Dialog abspielen», then «Pause» / «Weiter abspielen» and «Anhalten» while it runs. */
function WholeDialogueControls({ dialoguePlayer }: { dialoguePlayer: DialoguePlayer }) {
  switch (dialoguePlayer.wholeDialogueStatus) {
    case 'playing':
      return (
        <>
          <ActionButton buttonLabel={text.pauseDialogue} iconName="pause" isHighlighted onPress={dialoguePlayer.pauseWholeDialogue} />
          <ActionButton buttonLabel={text.stopDialogue} iconName="stop" onPress={dialoguePlayer.stopDialogue} />
        </>
      );
    case 'paused':
      return (
        <>
          <ActionButton buttonLabel={text.resumeDialogue} iconName="play" isHighlighted onPress={() => void dialoguePlayer.resumeWholeDialogue()} />
          <ActionButton buttonLabel={text.stopDialogue} iconName="stop" onPress={dialoguePlayer.stopDialogue} />
        </>
      );
    case 'idle':
      return <ActionButton buttonLabel={text.playWholeDialogue} iconName="play" onPress={() => void dialoguePlayer.playWholeDialogue('normal')} />;
  }
}

/**
 * One line: speaker with ▶ (normal) and 🐢 (slow) in one row, the French text (tap on a word = its
 * meaning, next to it or with TalkBack = play at normal speed) and the German translation. The page scrolls to the line when it starts playing.
 */
function DialogueLineCard({
  dialogueLine,
  speakerName,
  isPlaying,
  wholeDialogueStatusHere,
  onPauseWholeDialogue,
  onResumeWholeDialogue,
  isTranslationVisible,
  offersTranslationToggle,
  onToggleTranslation,
  onPlay,
}: {
  dialogueLine: DialogueLine;
  speakerName: string;
  isPlaying: boolean;
  wholeDialogueStatusHere: 'playing' | 'paused' | null;
  onPauseWholeDialogue: () => void;
  onResumeWholeDialogue: () => void;
  isTranslationVisible: boolean;
  offersTranslationToggle: boolean;
  onToggleTranslation: () => void;
  onPlay: (speechSpeed: SpeechSpeed) => void;
}) {
  const dialogueStyles = useDialogueStyles();
  const appColors = useAppColors();
  const { scrollToElement } = useScreenScroll();
  const lineRef = useRef<ComponentRef<typeof View>>(null);
  // Only the whole dialogue scrolls: a line she tapped herself is already on the screen.
  const isWholeDialoguePlayingHere = wholeDialogueStatusHere === 'playing';
  useEffect(() => {
    if (isWholeDialoguePlayingHere) scrollToElement(lineRef);
  }, [isWholeDialoguePlayingHere, scrollToElement]);
  const isPausedHere = wholeDialogueStatusHere === 'paused';
  const statusText = isPlaying ? germanTexts.audio.nowPlaying : isPausedHere ? text.dialoguePausedHere : null;

  return (
    <View ref={lineRef} style={[dialogueStyles.line, (isPlaying || isPausedHere) && dialogueStyles.playingLine]}>
      <View style={dialogueStyles.speakerRow}>
        <Text style={dialogueStyles.speaker}>
          {speakerName}
          {statusText ? `  ·  ${statusText}` : ''}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${germanTexts.audio.listen}: ${speakerName}`}
          onPress={() => onPlay('normal')}
          style={dialogueStyles.iconButton}
        >
          <AppIcon iconName="play" iconSize={22} iconColor={appColors.primary} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${germanTexts.audio.listenSlowly}: ${speakerName}`}
          onPress={() => onPlay('slow')}
          style={dialogueStyles.iconButton}
        >
          <Text style={dialogueStyles.slowIcon} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {SLOW_ICON}
          </Text>
        </Pressable>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={dialogueLine.spoken.sentence.cleanText}
        accessibilityHint={germanTexts.audio.listen}
        onPress={() => onPlay('normal')}
      >
        <MarkedSentenceView sentence={dialogueLine.spoken.sentence} />
      </Pressable>
      {isTranslationVisible ? <Text selectable style={dialogueStyles.german}>{dialogueLine.german}</Text> : null}
      {offersTranslationToggle ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${isTranslationVisible ? text.hideTranslation : text.showTranslation}: ${speakerName}`}
          accessibilityState={{ expanded: isTranslationVisible }}
          onPress={onToggleTranslation}
          style={dialogueStyles.translationToggle}
        >
          <AppIcon iconName="language" iconSize={18} iconColor={appColors.primary} />
          <Text style={dialogueStyles.translationToggleText}>{isTranslationVisible ? text.hideTranslation : text.showTranslation}</Text>
        </Pressable>
      ) : null}
      {/* The buttons at the top scroll away while the dialogue follows the voice: pause and continue stay here. */}
      {wholeDialogueStatusHere === 'playing' ? (
        <ButtonRow>
          <ActionButton buttonLabel={text.pauseDialogue} iconName="pause" isHighlighted onPress={onPauseWholeDialogue} />
        </ButtonRow>
      ) : null}
      {wholeDialogueStatusHere === 'paused' ? (
        <ButtonRow>
          <ActionButton buttonLabel={text.resumeDialogue} iconName="play" isHighlighted onPress={onResumeWholeDialogue} />
        </ButtonRow>
      ) : null}
    </View>
  );
}

/** The slow button shows a turtle (Ionicons has none); TalkBack reads «Langsam anhören». */
const SLOW_ICON = '🐢';

const useDialogueStyles = createThemedStyles((appColors) => ({
  line: { backgroundColor: appColors.cardBackground, borderRadius: 14, padding: 14, gap: 6, borderWidth: 2, borderColor: appColors.border },
  playingLine: { backgroundColor: appColors.activeLineBackground, borderColor: appColors.primary },
  speaker: { flex: 1, fontSize: 18, fontWeight: '700', color: appColors.mutedText },
  german: { fontSize: 18, color: appColors.mutedText, fontStyle: 'italic' },
  speakerRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  iconButton: {
    width: MINIMUM_TOUCH_SIZE,
    height: MINIMUM_TOUCH_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: MINIMUM_TOUCH_SIZE / 2,
    backgroundColor: appColors.feedbackBackground,
    borderWidth: 1.5,
    borderColor: appColors.controlBorder,
  },
  slowIcon: { fontSize: 22 },
  translationToggle: { minHeight: MINIMUM_TOUCH_SIZE, flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start' },
  translationToggleText: { fontSize: 17, fontWeight: '600', color: appColors.primary },
}));
