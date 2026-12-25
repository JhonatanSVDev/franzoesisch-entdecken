/** Opens the dictionary sheet for a tapped word; null where words cannot be looked up. */
import { createContext, useContext } from 'react';

export type WordLookup = (tappedWord: string, sentenceOnScreen: string) => void;

export const WordLookupContext = createContext<WordLookup | null>(null);

export function useWordLookup(): WordLookup | null {
  return useContext(WordLookupContext);
}
