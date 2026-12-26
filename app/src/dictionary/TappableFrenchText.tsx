/** French text without markings (documents, messages) whose words open the dictionary sheet. */
import { Text } from '../ui/AppText';
import { splitFrenchText } from './frenchDictionary';
import { useWordLookup } from './WordLookupContext';

/** Goes inside a <Text>: only the words get their own (unstyled) element. */
export function TappableFrenchWords({ frenchText, sentenceOnScreen = frenchText }: { frenchText: string; sentenceOnScreen?: string }) {
  const lookUpWord = useWordLookup();
  if (!lookUpWord) return frenchText;
  return splitFrenchText(frenchText).map((textPiece, pieceIndex) =>
    textPiece.isWord ? (
      <Text key={pieceIndex} onPress={() => lookUpWord(textPiece.text, sentenceOnScreen.trim())}>
        {textPiece.text}
      </Text>
    ) : (
      textPiece.text
    ),
  );
}
