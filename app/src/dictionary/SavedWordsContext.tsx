/** The learner's own word list: noted in the dictionary sheet, shown in «Mein Wortschatz». */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { recordAppError } from '../persistence/errorLogRepository';
import { deleteSavedWord, readAllSavedWords, storeSavedWord, type SavedWord } from '../persistence/savedWordRepository';

interface SavedWordsContextValue {
  savedWords: readonly SavedWord[];
  saveWord: (savedWord: SavedWord) => void;
  removeWord: (frenchWord: string) => void;
}

const SavedWordsContext = createContext<SavedWordsContextValue | null>(null);

export function SavedWordsProvider({ children }: { children: ReactNode }) {
  const [savedWords, setSavedWords] = useState<readonly SavedWord[]>([]);

  useEffect(() => {
    let isStillMounted = true;
    readAllSavedWords()
      .then((storedWords) => {
        if (isStillMounted) setSavedWords(storedWords);
      })
      .catch((readError: unknown) => recordAppError('savedWords', readError));
    return () => {
      isStillMounted = false;
    };
  }, []);

  /** The list always shows what is really stored: a failed write never looks saved. */
  const changeStoredWords = useCallback((writeChange: () => Promise<void>) => {
    writeChange()
      .then(readAllSavedWords)
      .then(setSavedWords)
      .catch((writeError: unknown) => recordAppError('savedWords', writeError));
  }, []);

  const contextValue = useMemo<SavedWordsContextValue>(
    () => ({
      savedWords,
      saveWord: (savedWord) => changeStoredWords(() => storeSavedWord(savedWord)),
      removeWord: (frenchWord) => changeStoredWords(() => deleteSavedWord(frenchWord)),
    }),
    [changeStoredWords, savedWords],
  );
  return <SavedWordsContext.Provider value={contextValue}>{children}</SavedWordsContext.Provider>;
}

export function useSavedWords(): SavedWordsContextValue {
  const contextValue = useContext(SavedWordsContext);
  if (!contextValue) throw new Error('useSavedWords must be used inside SavedWordsProvider');
  return contextValue;
}
