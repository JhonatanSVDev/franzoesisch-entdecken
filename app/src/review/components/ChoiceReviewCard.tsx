/**
 * Recognition cards: "Was bedeutet das?" (French → German), "Wie sagt man das auf
 * Französisch?" (German → French) and "Hör zu und wähle" (audio only → French; the text appears
 * after the answer). The first pick decides the Leitner result; afterwards the right
 * answer is always shown and can be heard.
 */
import type { ReviewItem } from '@franzoesisch/content-schema';
import { useState } from 'react';
import { View } from 'react-native';
import { germanTexts } from '../../i18n/de';
import { ActionButton } from '../../ui/ActionButton';
import { ListenButtons } from '../../ui/ListenButtons';
import { MarkedSentenceView } from '../../ui/MarkedSentenceView';
import { BodyText, Card, QuestionText } from '../../ui/Screen';
import { Text } from '../../ui/AppText';
import type { ReviewOutcome } from '../leitner';
import { buildFrenchQuestion, buildListeningQuestion, buildMeaningQuestion, type ChoicePools } from '../reviewContent';
import { outcomeOfChoice } from '../reviewSession';
import { createThemedStyles } from '../../ui/ThemeContext';

const text = germanTexts.review;

interface ChoiceReviewCardProps {
  reviewItem: ReviewItem;
  exerciseType: 'chooseMeaning' | 'chooseFrench' | 'listenAndChoose';
  choicePools: ChoicePools;
  onAnswered: (outcome: ReviewOutcome) => void;
}

export function ChoiceReviewCard({ reviewItem, exerciseType, choicePools, onAnswered }: ChoiceReviewCardProps) {
  const cardStyles = useCardStyles();
  // Options are drawn once per card, so a re-render never reshuffles them under the learner's finger.
  const [choiceQuestion] = useState(() =>
    exerciseType === 'chooseMeaning'
      ? buildMeaningQuestion(reviewItem, choicePools, Math.random)
      : exerciseType === 'listenAndChoose'
        ? buildListeningQuestion(reviewItem, choicePools, Math.random)
        : buildFrenchQuestion(reviewItem, choicePools, Math.random),
  );
  const [firstPickIndex, setFirstPickIndex] = useState<number | null>(null);
  const correctOption = choiceQuestion.options[choiceQuestion.correctOptionIndex] ?? '';
  const isAnswered = firstPickIndex !== null;
  const isFirstPickCorrect = firstPickIndex === choiceQuestion.correctOptionIndex;

  function pickOption(optionIndex: number) {
    if (isAnswered) return;
    setFirstPickIndex(optionIndex);
    onAnswered(outcomeOfChoice(optionIndex === choiceQuestion.correctOptionIndex));
  }

  const optionButtons = choiceQuestion.options.map((optionText, optionIndex) => {
        const isRightOne = optionIndex === choiceQuestion.correctOptionIndex;
        // Never only colour (PRD 9): the marks ✓ / ✗ carry the meaning as well.
        const markedLabel = isAnswered && isRightOne ? `✓ ${optionText}` : isAnswered && optionIndex === firstPickIndex ? `✗ ${optionText}` : optionText;
        return (
          <ActionButton
            key={optionText}
            buttonLabel={markedLabel}
            isHighlighted={isAnswered && isRightOne}
            isDisabled={isAnswered && !isRightOne}
            onPress={() => pickOption(optionIndex)}
          />
        );
  });

  return (
    <>
      <Text style={cardStyles.exerciseType}>{text.exerciseTitles[exerciseType]}</Text>
      {exerciseType === 'chooseMeaning' ? (
        <Card>
          <MarkedSentenceView sentence={reviewItem.french.sentence} isWordLookupEnabled={isAnswered} />
          <ListenButtons spokenSentence={reviewItem.french} />
        </Card>
      ) : exerciseType === 'listenAndChoose' ? (
        <ListenButtons spokenSentence={reviewItem.french} />
      ) : (
        <QuestionText>{reviewItem.german ?? ''}</QuestionText>
      )}
      <View style={cardStyles.options}>{optionButtons}</View>
      {isAnswered ? (
        <Card>
          <BodyText>{isFirstPickCorrect ? text.correctChoice : `${text.wrongChoice} ${correctOption}`}</BodyText>
          {exerciseType !== 'chooseMeaning' ? (
            <>
              <MarkedSentenceView sentence={reviewItem.french.sentence} />
              <ListenButtons spokenSentence={reviewItem.french} />
            </>
          ) : null}
        </Card>
      ) : null}
    </>
  );
}

const useCardStyles = createThemedStyles((appColors) => ({
  exerciseType: { fontSize: 16, fontWeight: '600', color: appColors.mutedText, textTransform: 'uppercase', letterSpacing: 0.5 },
  options: { gap: 10 },
}));
