import type { ComprehensionQuestion, SpokenSentence } from '@franzoesisch/content-schema';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, View } from 'react-native';
import { questionsForDifficulty } from '../../difficulty/difficultyRules';
import { useDifficultyBehavior, useScoredItemRecorder } from '../../difficulty/LessonDifficultyContext';
import { germanTexts } from '../../i18n/de';
import { shuffleChoice } from '../../practice/choiceShuffle';
import { ChoiceButton } from '../../ui/ChoiceButton';
import { ListenButtons } from '../../ui/ListenButtons';
import { Card, NoticeText, QuestionText } from '../../ui/Screen';
import { createThemedStyles } from '../../ui/ThemeContext';

/**
 * German questions with options (Hören zuerst, Lesen). No penalty: a wrong option is only marked,
 * a friendly hint invites to listen or read again, and the learner can choose again.
 * «challengeOnly» questions appear only in «Herausfordernd»; in a lesson the first choice is scored.
 */
export function ComprehensionQuestions({
  questions,
  wrongAnswerHint,
  onAllSolved,
  onQuestionAnswered,
  spokenSentenceByQuestionId,
}: {
  questions: readonly ComprehensionQuestion[];
  /** Optional French audio under a question (Schnellcheck: hear the word, then choose). */
  spokenSentenceByQuestionId?: ReadonlyMap<string, SpokenSentence>;
  wrongAnswerHint: string;
  /** Called once per question, with whether the first choice was right (level test). */
  onQuestionAnswered?: (questionId: string, isFirstChoiceCorrect: boolean) => void;
  /** Called once every question is answered correctly (e.g. to reveal the transcript). */
  onAllSolved?: () => void;
}) {
  const difficultyBehavior = useDifficultyBehavior();
  const recordScoredItem = useScoredItemRecorder();
  const shownQuestions = questionsForDifficulty(questions, difficultyBehavior);
  const [solvedQuestionIds, setSolvedQuestionIds] = useState<ReadonlySet<string>>(new Set());
  const areAllSolved = shownQuestions.length > 0 && shownQuestions.every((question) => solvedQuestionIds.has(question.id));
  useEffect(() => {
    if (areAllSolved) onAllSolved?.();
  }, [areAllSolved, onAllSolved]);
  return (
    <>
      {shownQuestions.map((question) => (
        <QuestionCard
          key={question.id}
          question={question}
          spokenSentence={spokenSentenceByQuestionId?.get(question.id) ?? null}
          wrongAnswerHint={wrongAnswerHint}
          onFirstChoice={(isFirstChoiceCorrect) => {
            recordScoredItem(question.id, isFirstChoiceCorrect);
            onQuestionAnswered?.(question.id, isFirstChoiceCorrect);
          }}
          onSolved={() => setSolvedQuestionIds((previousIds) => new Set([...previousIds, question.id]))}
        />
      ))}
    </>
  );
}

function QuestionCard({
  question,
  spokenSentence,
  wrongAnswerHint,
  onFirstChoice,
  onSolved,
}: {
  question: ComprehensionQuestion;
  spokenSentence: SpokenSentence | null;
  wrongAnswerHint: string;
  onFirstChoice: (isFirstChoiceCorrect: boolean) => void;
  onSolved: () => void;
}) {
  const questionStyles = useQuestionStyles();
  const [shuffledChoice] = useState(() => shuffleChoice(question.options, question.correctOptionIndex));
  const [wrongOptionIndexes, setWrongOptionIndexes] = useState<number[]>([]);
  const [isSolved, setIsSolved] = useState(false);

  function chooseOption(optionIndex: number) {
    if (isSolved) return;
    if (wrongOptionIndexes.length === 0) onFirstChoice(optionIndex === shuffledChoice.correctOptionIndex);
    if (optionIndex === shuffledChoice.correctOptionIndex) {
      setIsSolved(true);
      onSolved();
      AccessibilityInfo.announceForAccessibility(germanTexts.miniGame.correct);
    } else {
      setWrongOptionIndexes((previousIndexes) => [...previousIndexes, optionIndex]);
      AccessibilityInfo.announceForAccessibility(wrongAnswerHint);
    }
  }

  return (
    <Card>
      <QuestionText>{question.questionGerman}</QuestionText>
      {spokenSentence ? <ListenButtons spokenSentence={spokenSentence} /> : null}
      <View style={questionStyles.optionList}>
        {shuffledChoice.options.map((optionText, optionIndex) => (
          <ChoiceButton
            key={optionText}
            label={optionText}
            state={isSolved && optionIndex === shuffledChoice.correctOptionIndex ? 'correct' : wrongOptionIndexes.includes(optionIndex) ? 'wrong' : 'idle'}
            onPress={() => chooseOption(optionIndex)}
          />
        ))}
      </View>
      {isSolved ? <NoticeText>{germanTexts.miniGame.correct}</NoticeText> : wrongOptionIndexes.length > 0 ? <NoticeText>{wrongAnswerHint}</NoticeText> : null}
    </Card>
  );
}

const useQuestionStyles = createThemedStyles(() => ({
  optionList: { gap: 10 },
}));
