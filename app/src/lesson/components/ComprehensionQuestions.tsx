import type { ComprehensionQuestion } from '@franzoesisch/content-schema';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, View } from 'react-native';
import { germanTexts } from '../../i18n/de';
import { shuffleChoice } from '../../practice/choiceShuffle';
import { ChoiceButton } from '../../ui/ChoiceButton';
import { Card, NoticeText, QuestionText } from '../../ui/Screen';
import { createThemedStyles } from '../../ui/ThemeContext';

/**
 * German questions with options (Hören zuerst, Lesen). No penalty: a wrong option is only marked,
 * a friendly hint invites to listen or read again, and the learner can choose again.
 */
export function ComprehensionQuestions({
  questions,
  wrongAnswerHint,
  onAllSolved,
}: {
  questions: readonly ComprehensionQuestion[];
  wrongAnswerHint: string;
  /** Called once every question is answered correctly (e.g. to reveal the transcript). */
  onAllSolved?: () => void;
}) {
  const [solvedQuestionIds, setSolvedQuestionIds] = useState<ReadonlySet<string>>(new Set());
  const areAllSolved = questions.length > 0 && questions.every((question) => solvedQuestionIds.has(question.id));
  useEffect(() => {
    if (areAllSolved) onAllSolved?.();
  }, [areAllSolved, onAllSolved]);
  return (
    <>
      {questions.map((question) => (
        <QuestionCard
          key={question.id}
          question={question}
          wrongAnswerHint={wrongAnswerHint}
          onSolved={() => setSolvedQuestionIds((previousIds) => new Set([...previousIds, question.id]))}
        />
      ))}
    </>
  );
}

function QuestionCard({ question, wrongAnswerHint, onSolved }: { question: ComprehensionQuestion; wrongAnswerHint: string; onSolved: () => void }) {
  const questionStyles = useQuestionStyles();
  const [shuffledChoice] = useState(() => shuffleChoice(question.options, question.correctOptionIndex));
  const [wrongOptionIndexes, setWrongOptionIndexes] = useState<number[]>([]);
  const [isSolved, setIsSolved] = useState(false);

  function chooseOption(optionIndex: number) {
    if (isSolved) return;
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
