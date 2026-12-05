import type { Lesson } from '@franzoesisch/content-schema';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../../ui/AppText';
import { germanTexts } from '../../i18n/de';
import { ActionButton, ButtonRow } from '../../ui/ActionButton';
import { ListenButtons } from '../../ui/ListenButtons';
import { MarkedSentenceView } from '../../ui/MarkedSentenceView';
import { Card, Heading } from '../../ui/Screen';
import { appColors } from '../../ui/theme';

const text = germanTexts.lesson;

/** Vocabulary cards (PRD 4.2): term with article and gender colour, German, audio normal/slow, example. */
export function VocabularyStep({ lesson }: { lesson: Lesson }) {
  const [cardIndex, setCardIndex] = useState(0);
  const cardCount = lesson.vocabulary.length;
  const vocabularyCard = lesson.vocabulary[Math.min(cardIndex, cardCount - 1)];
  if (!vocabularyCard) return null;
  return (
    <>
      <Heading>{text.vocabularyTitle}</Heading>
      <Text style={vocabularyStyles.counter}>{text.vocabularyCardCounter(cardIndex + 1, cardCount)}</Text>
      <Card>
        <MarkedSentenceView sentence={vocabularyCard.term.sentence} textSize="large" />
        <Text style={vocabularyStyles.german}>{vocabularyCard.german}</Text>
        <ListenButtons spokenSentence={vocabularyCard.term} />
        <View style={vocabularyStyles.exampleBox}>
          <Text style={vocabularyStyles.exampleLabel}>{text.exampleLabel}</Text>
          <MarkedSentenceView sentence={vocabularyCard.example.sentence} />
          <ListenButtons spokenSentence={vocabularyCard.example} />
        </View>
      </Card>
      <ButtonRow>
        <ActionButton buttonLabel={text.previousCard} iconName="chevron-back" isDisabled={cardIndex === 0} onPress={() => setCardIndex((currentIndex) => currentIndex - 1)} />
        <ActionButton
          buttonLabel={text.nextCard} iconName="chevron-forward"
          isDisabled={cardIndex >= cardCount - 1}
          onPress={() => setCardIndex((currentIndex) => currentIndex + 1)}
        />
      </ButtonRow>
    </>
  );
}

const vocabularyStyles = StyleSheet.create({
  counter: { fontSize: 16, color: appColors.mutedText },
  german: { fontSize: 19, color: appColors.mutedText },
  exampleBox: { gap: 8, borderTopWidth: 1, borderTopColor: appColors.border, paddingTop: 12 },
  exampleLabel: { fontSize: 15, fontWeight: '600', color: appColors.mutedText },
});
