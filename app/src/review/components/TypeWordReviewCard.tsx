/**
 * «Schreib das Wort»: German meaning → the learner types the French word (accent bar included).
 * Accents and capital letters never count; a missing article counts "with hint". One check per card,
 * then the right spelling is shown with its audio.
 */
import type { ReviewItem } from '@franzoesisch/content-schema';
import { useState } from 'react';
import { TextInput } from 'react-native';
import { germanTexts } from '../../i18n/de';
import { insertCharacterAtSelection, type TextSelection } from '../../lesson/writingInput';
import { useFontScale } from '../../settings/SettingsContext';
import { AccentBar } from '../../ui/AccentBar';
import { ActionButton } from '../../ui/ActionButton';
import { Text } from '../../ui/AppText';
import { ListenButtons } from '../../ui/ListenButtons';
import { MarkedSentenceView } from '../../ui/MarkedSentenceView';
import { BodyText, Card, QuestionText } from '../../ui/Screen';
import { createThemedStyles, useAppColors } from '../../ui/ThemeContext';
import type { ReviewOutcome } from '../leitner';
import { acceptedAnswersOf } from '../reviewContent';
import { judgeTypedAnswer, outcomeOfTypedAnswer, type TypedAnswerVerdict } from '../typedAnswer';

const text = germanTexts.review;
const MAXIMUM_TYPED_CHARACTERS = 60;

const VERDICT_MESSAGE: Record<TypedAnswerVerdict, string> = {
  correct: text.typedCorrect,
  missingArticle: text.typedMissingArticle,
  notYet: text.typedNotYet,
};

export function TypeWordReviewCard({ reviewItem, onAnswered }: { reviewItem: ReviewItem; onAnswered: (outcome: ReviewOutcome) => void }) {
  const cardStyles = useCardStyles();
  const appColors = useAppColors();
  const fontScale = useFontScale();
  const [typedText, setTypedText] = useState('');
  const [selection, setSelection] = useState<TextSelection>({ start: 0, end: 0 });
  const [verdict, setVerdict] = useState<TypedAnswerVerdict | null>(null);

  function checkTypedText() {
    const typedVerdict = judgeTypedAnswer(typedText, acceptedAnswersOf(reviewItem));
    setVerdict(typedVerdict);
    onAnswered(outcomeOfTypedAnswer(typedVerdict));
  }

  return (
    <>
      <Text style={cardStyles.exerciseType}>{text.exerciseTitles.typeWord}</Text>
      <QuestionText>{reviewItem.german ?? ''}</QuestionText>
      <TextInput
        value={typedText}
        onChangeText={setTypedText}
        selection={selection}
        onSelectionChange={(selectionEvent) => setSelection(selectionEvent.nativeEvent.selection)}
        editable={verdict === null}
        maxLength={MAXIMUM_TYPED_CHARACTERS}
        placeholder={text.typePlaceholder}
        placeholderTextColor={appColors.mutedText}
        autoCapitalize="none"
        autoCorrect={false}
        accessibilityLabel={text.typePlaceholder}
        accessibilityLanguage="fr-FR"
        returnKeyType="done"
        onSubmitEditing={() => {
          if (verdict === null && typedText.trim() !== '') checkTypedText();
        }}
        style={[cardStyles.input, { fontSize: 22 * fontScale }]}
      />
      {verdict === null ? (
        <>
          <AccentBar
            onCharacterPress={(accentCharacter) => {
              const textAfter = insertCharacterAtSelection(typedText, selection, accentCharacter);
              setTypedText(textAfter.text.slice(0, MAXIMUM_TYPED_CHARACTERS));
              setSelection({ start: textAfter.cursorPosition, end: textAfter.cursorPosition });
            }}
          />
          <ActionButton buttonLabel={germanTexts.lesson.checkWriting} iconName="checkmark-circle-outline" isHighlighted isDisabled={typedText.trim() === ''} onPress={checkTypedText} />
        </>
      ) : (
        <Card>
          <BodyText>{VERDICT_MESSAGE[verdict]}</BodyText>
          <MarkedSentenceView sentence={reviewItem.french.sentence} textSize="large" />
          <ListenButtons spokenSentence={reviewItem.french} />
        </Card>
      )}
    </>
  );
}

const useCardStyles = createThemedStyles((appColors) => ({
  exerciseType: { fontSize: 16, fontWeight: '600', color: appColors.mutedText, textTransform: 'uppercase', letterSpacing: 0.5 },
  input: {
    minHeight: 56,
    borderWidth: 2,
    borderColor: appColors.controlBorder,
    borderRadius: 14,
    paddingHorizontal: 14,
    backgroundColor: appColors.cardBackground,
    color: appColors.text,
  },
}));
