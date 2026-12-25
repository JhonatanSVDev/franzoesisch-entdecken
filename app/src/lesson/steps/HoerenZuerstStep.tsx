import type { Episode, Lesson } from '@franzoesisch/content-schema';
import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { Text } from '../../ui/AppText';
import { MarkedSentenceView } from '../../ui/MarkedSentenceView';
import { TranscriptToggle } from '../../ui/TranscriptToggle';
import { createThemedStyles } from '../../ui/ThemeContext';
import { germanTexts } from '../../i18n/de';
import { useDialoguePlayer } from '../../audio/useDialoguePlayer';
import { ActionButton, ButtonRow } from '../../ui/ActionButton';
import { BodyText, Card, NoticeText, SectionHeader } from '../../ui/Screen';
import { ComprehensionQuestions } from '../components/ComprehensionQuestions';
import { SceneStep } from './SceneStep';

const text = germanTexts.lesson;

/**
 * Hören zuerst (PRD 4.8): the scene, then the whole dialogue without text, as often as the learner
 * likes (normal or slow, no penalty), then 1–2 questions in German. «Text zeigen» shows the
 * transcript on request; once every question is answered correctly it appears by itself.
 */
export function HoerenZuerstStep({ lesson, episode, onStartChallenge, onCompleted }: { lesson: Lesson; episode: Episode; onStartChallenge: (() => void) | null; onCompleted: () => void }) {
  const hoerenStyles = useHoerenStyles();
  const { playingLineIndex, isPlayingWholeDialogue, hasHeardWholeDialogue, playWholeDialogue, stopDialogue } = useDialoguePlayer(lesson.dialogue);
  const [areQuestionsSolved, setAreQuestionsSolved] = useState(false);
  const markQuestionsSolved = useCallback(() => {
    setAreQuestionsSolved(true);
    onCompleted();
  }, [onCompleted]);
  const speakerName = (speakerId: string) => episode.characters.find((character) => character.id === speakerId)?.displayName ?? speakerId;
  const hoerenZuerst = lesson.hoerenZuerst;
  if (!hoerenZuerst) return null;
  return (
    <>
      <SceneStep lesson={lesson} onStartChallenge={onStartChallenge} />
      <Card>
        <SectionHeader iconName="ear-outline">{text.hoerenZuerstTitle}</SectionHeader>
        <BodyText>{hoerenZuerst.instructionGerman}</BodyText>
        {isPlayingWholeDialogue ? (
          <>
            <NoticeText>{text.conversationPlaying}</NoticeText>
            <ActionButton buttonLabel={text.stopDialogue} iconName="stop" isHighlighted onPress={stopDialogue} />
          </>
        ) : (
          <ButtonRow>
            <ActionButton
              buttonSize="big"
              buttonLabel={hasHeardWholeDialogue ? text.playConversationAgain : text.playWholeConversation}
              iconName={hasHeardWholeDialogue ? 'refresh' : 'play'}
              onPress={() => void playWholeDialogue('normal')}
            />
            <ActionButton buttonLabel={text.playConversationSlowly} iconName="hourglass-outline" onPress={() => void playWholeDialogue('slow')} />
          </ButtonRow>
        )}
        <TranscriptToggle isRevealedAutomatically={areQuestionsSolved}>
          {lesson.dialogue.map((dialogueLine, lineIndex) => (
            <View key={dialogueLine.id} style={[hoerenStyles.line, playingLineIndex === lineIndex && hoerenStyles.playingLine]}>
              <Text style={hoerenStyles.speaker}>{speakerName(dialogueLine.spoken.speakerId)}</Text>
              <MarkedSentenceView sentence={dialogueLine.spoken.sentence} />
            </View>
          ))}
        </TranscriptToggle>
      </Card>
      <SectionHeader iconName="help-circle-outline">{text.hoerenZuerstQuestionsTitle}</SectionHeader>
      <ComprehensionQuestions questions={hoerenZuerst.questions} wrongAnswerHint={text.listenAgainHint} onAllSolved={markQuestionsSolved} />
    </>
  );
}

const useHoerenStyles = createThemedStyles((appColors) => ({
  line: { gap: 4, borderRadius: 10, padding: 6 },
  playingLine: { backgroundColor: appColors.activeLineBackground },
  speaker: { fontSize: 18, fontWeight: '700', color: appColors.mutedText },
}));
