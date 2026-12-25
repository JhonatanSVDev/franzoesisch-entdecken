/** Words the learner noted herself with «Wort merken» in the dictionary sheet. */
import { getDatabase } from './database';

export interface SavedWord {
  frenchWord: string;
  /** null: the dictionary did not know the word. */
  german: string | null;
  /** The sentence where she met the word. */
  foundInSentence: string;
}

/** Idempotent: a word that is already in the list keeps its first sentence. */
export async function storeSavedWord({ frenchWord, german, foundInSentence }: SavedWord, savedAt: Date = new Date()): Promise<void> {
  const database = await getDatabase();
  await database.runAsync('INSERT OR IGNORE INTO saved_word (french_word, german, found_in_sentence, saved_at) VALUES (?, ?, ?, ?)', [
    frenchWord,
    german,
    foundInSentence,
    savedAt.toISOString(),
  ]);
}

export async function deleteSavedWord(frenchWord: string): Promise<void> {
  const database = await getDatabase();
  await database.runAsync('DELETE FROM saved_word WHERE french_word = ?', [frenchWord]);
}

/** Newest first. */
export async function readAllSavedWords(): Promise<SavedWord[]> {
  const database = await getDatabase();
  const wordRows = await database.getAllAsync<{ french_word: string; german: string | null; found_in_sentence: string }>(
    'SELECT french_word, german, found_in_sentence FROM saved_word ORDER BY saved_at DESC',
  );
  return wordRows.map((wordRow) => ({ frenchWord: wordRow.french_word, german: wordRow.german, foundInSentence: wordRow.found_in_sentence }));
}
