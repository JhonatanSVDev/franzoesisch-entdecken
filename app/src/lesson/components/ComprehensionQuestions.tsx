import type { ComprehensionQuestion } from '@franzoesisch/content-schema';
import { useState } from 'react';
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
export function ComprehensionQuestions({ questions, wrongAnswerHint }: { questions: readonly ComprehensionQuestion[]; wrongAnswerHint: string }) {
  return (
    <>
      {questions.map((question) => (
        <QuestionCard key={question.id} question={question} wrongAnswerHint={wrongAnswerHint} />
      ))}
    </>
  );
}

function QuestionCard({ question, wrongAnswerHint }: { question: ComprehensionQuestion; wrongAnswerHint: string }) {
  const questionStyles = useQuestionStyles();
  const [shuffledChoice] = useState(() => shuffleChoice(question.options, question.correctOptionIndex));
  const [wrongOptionIndexes, setWrongOptionIndexes] = useState<number[]>([]);
  const [isSolved, setIsSolved] = useState(false);

  function chooseOption(optionIndex: number) {
    if (isSolved) return;
    if (optionIndex === shuffledChoice.correctOptionIndex) {
      setIsSolved(true);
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
