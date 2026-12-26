import type { Lesson, VocabularyCard } from '@franzoesisch/content-schema';
import { useEffect, useRef, useState } from 'react';
import { FlatList, View, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { Text } from '../../ui/AppText';
import { germanTexts } from '../../i18n/de';
import { ListenButtons } from '../../ui/ListenButtons';
import { MarkedSentenceView } from '../../ui/MarkedSentenceView';
import { HeadingWithMarkingsHelp } from '../../markings/MarkingsLegend';
import { createThemedStyles } from '../../ui/ThemeContext';

const text = germanTexts.lesson;

/**
 * Vocabulary cards (PRD 4.2): term with article and gender colour, German, audio normal/slow, example.
 * The cards are swiped; the dots show where you are. «Weiter»/«Zurück» in the footer move one card
 * (the lesson screen owns cardIndex), so there is only one way to move forward (PRD 9).
 */
export function VocabularyStep({ lesson, cardIndex, onCardIndexChange }: { lesson: Lesson; cardIndex: number; onCardIndexChange: (cardIndex: number) => void }) {
  const vocabularyStyles = useVocabularyStyles();
  const cardListRef = useRef<FlatList<VocabularyCard>>(null);
  const [cardWidth, setCardWidth] = useState(0);
  const cardCount = lesson.vocabulary.length;
  /** Card the list is being moved to by «Weiter»/«Zurück»; its scroll events are not swipes. */
  const isScrollingByButtonRef = useRef(false);
  const shownOffsetRef = useRef(-1);

  useEffect(() => {
    if (cardWidth <= 0 || cardIndex >= cardCount) return;
    const targetOffset = cardIndex * cardWidth;
    if (Math.abs(shownOffsetRef.current - targetOffset) < 1) return;
    isScrollingByButtonRef.current = true;
    shownOffsetRef.current = targetOffset;
    cardListRef.current?.scrollToOffset({ offset: targetOffset, animated: true });
  }, [cardIndex, cardWidth, cardCount]);

  function handleSwipeEnd(scrollEvent: NativeSyntheticEvent<NativeScrollEvent>) {
    if (cardWidth <= 0) return;
    // Before the fix, the end of a button scroll (or its intermediate positions) was read as a swipe
    // and changed the card again: the carousel jumped back and forth.
    if (isScrollingByButtonRef.current) return;
    shownOffsetRef.current = scrollEvent.nativeEvent.contentOffset.x;
    const swipedCardIndex = Math.min(Math.max(Math.round(scrollEvent.nativeEvent.contentOffset.x / cardWidth), 0), cardCount - 1);
    if (swipedCardIndex !== cardIndex) onCardIndexChange(swipedCardIndex);
  }

  if (cardCount === 0) return null;
  return (
    <>
      <HeadingWithMarkingsHelp>{text.vocabularyTitle}</HeadingWithMarkingsHelp>
      <Text style={vocabularyStyles.counter} accessibilityLiveRegion="polite">
        {text.vocabularyCardCounter(cardIndex + 1, cardCount)}
      </Text>
      <View onLayout={(layoutEvent: LayoutChangeEvent) => setCardWidth(layoutEvent.nativeEvent.layout.width)}>
        {cardWidth > 0 ? (
          <FlatList
            ref={cardListRef}
            data={lesson.vocabulary}
            keyExtractor={(vocabularyCard) => vocabularyCard.id}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            initialScrollIndex={cardIndex}
            onLayout={() => {
              shownOffsetRef.current = cardIndex * cardWidth;
            }}
            getItemLayout={(_cards, itemIndex) => ({ length: cardWidth, offset: cardWidth * itemIndex, index: itemIndex })}
            onScrollBeginDrag={() => {
              isScrollingByButtonRef.current = false;
            }}
            onMomentumScrollEnd={handleSwipeEnd}
            renderItem={({ item: vocabularyCard, index: itemIndex }) => (
              <View
                style={{ width: cardWidth }}
                // Only the card on screen is read by TalkBack.
                importantForAccessibility={itemIndex === cardIndex ? 'auto' : 'no-hide-descendants'}
              >
                <View style={vocabularyStyles.card}>
                  <MarkedSentenceView sentence={vocabularyCard.term.sentence} textSize="large" />
                  <Text selectable style={vocabularyStyles.german}>{vocabularyCard.german}</Text>
                  <ListenButtons spokenSentence={vocabularyCard.term} />
                  <View style={vocabularyStyles.exampleBox}>
                    <Text style={vocabularyStyles.exampleLabel}>{text.exampleLabel}</Text>
                    <MarkedSentenceView sentence={vocabularyCard.example.sentence} />
                    <ListenButtons spokenSentence={vocabularyCard.example} />
                  </View>
                </View>
              </View>
            )}
          />
        ) : null}
      </View>
      <View style={vocabularyStyles.dotRow} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {lesson.vocabulary.map((vocabularyCard, dotIndex) => (
          <View key={vocabularyCard.id} style={[vocabularyStyles.dot, dotIndex === cardIndex && vocabularyStyles.activeDot]} />
        ))}
      </View>
      <Text style={vocabularyStyles.swipeHint}>{text.swipeHint}</Text>
    </>
  );
}

const useVocabularyStyles = createThemedStyles((appColors) => ({
  counter: { fontSize: 18, color: appColors.mutedText },
  card: { backgroundColor: appColors.cardBackground, borderRadius: 20, padding: 18, gap: 12, borderWidth: 1, borderColor: appColors.border, marginHorizontal: 2 },
  german: { fontSize: 19, color: appColors.mutedText },
  exampleBox: { gap: 8, borderTopWidth: 1, borderTopColor: appColors.border, paddingTop: 12 },
  exampleLabel: { fontSize: 18, fontWeight: '600', color: appColors.mutedText },
  dotRow: { flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', gap: 8 },
  dot: { width: 10, height: 10, borderRadius: 5, borderWidth: 1.5, borderColor: appColors.controlBorder },
  activeDot: { width: 26, backgroundColor: appColors.primary, borderColor: appColors.primary },
  swipeHint: { fontSize: 18, color: appColors.mutedText, textAlign: 'center' },
}));
