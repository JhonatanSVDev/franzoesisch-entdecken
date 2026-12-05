import type { Lesson } from '@franzoesisch/content-schema';
import { germanTexts } from '../../i18n/de';
import { useDialoguePlayer } from '../../audio/useDialoguePlayer';
import { ActionButton, ButtonRow } from '../../ui/ActionButton';
import { BodyText, Card, NoticeText, SectionHeader } from '../../ui/Screen';
import { ComprehensionQuestions } from '../components/ComprehensionQuestions';
import { SceneStep } from './SceneStep';

const text = germanTexts.lesson;

/**
 * Hören zuerst (PRD 4.8): the scene, then the whole dialogue without text, as often as the learner
 * likes (normal or slow, no penalty), then 1–2 questions in German.
 */
export function HoerenZuerstStep({ lesson, onStartChallenge }: { lesson: Lesson; onStartChallenge: (() => void) | null }) {
  const { isPlayingWholeDialogue, hasHeardWholeDialogue, playWholeDialogue, stopDialogue } = useDialoguePlayer(lesson.dialogue);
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
      </Card>
      <SectionHeader iconName="help-circle-outline">{text.hoerenZuerstQuestionsTitle}</SectionHeader>
      <ComprehensionQuestions questions={hoerenZuerst.questions} wrongAnswerHint={text.listenAgainHint} />
    </>
  );
}
