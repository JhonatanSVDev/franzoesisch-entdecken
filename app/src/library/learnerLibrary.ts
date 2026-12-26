/**
 * «Mein Wortschatz» and «Meine Grammatik» (PRD v6): what the learner has already met, grouped by
 * situation («Bäckerei», «Nachbarn», «Bestellen»), never by grammar terms. Pure logic: the screens
 * only render the groups.
 */
import type { SavedWord } from '../persistence/savedWordRepository';
import type { Lesson, VocabularyCard } from '@franzoesisch/content-schema';
import type { LeitnerBox } from '../review/leitner';
import { comparableTypedText } from '../review/typedAnswer';

/** Friendly labels instead of box numbers: 1 = neu, 2–3 = wird sicherer, 4 = sitzt. */
export type WordProgressLabel = 'neu' | 'wirdSicherer' | 'sitzt';

export function wordProgressLabelFor(box: LeitnerBox | undefined): WordProgressLabel {
  if (box === undefined || box === 1) return 'neu';
  return box === 4 ? 'sitzt' : 'wirdSicherer';
}

export interface LessonMilestones {
  /** Lesson completed or skipped with «Das kann ich schon». */
  isFinished: boolean;
  completedStepKeys: ReadonlySet<string>;
}

export interface VocabularyEntry {
  vocabularyCard: VocabularyCard;
  lessonId: string;
  progressLabel: WordProgressLabel;
}

export interface VocabularyGroup {
  situationGerman: string;
  entries: VocabularyEntry[];
}

export interface GrammarEntry {
  lesson: Lesson;
}

export interface GrammarGroup {
  situationGerman: string;
  entries: GrammarEntry[];
}

function hasMetStep(lessonId: string, stepKey: string, milestonesByLessonId: ReadonlyMap<string, LessonMilestones>): boolean {
  const milestones = milestonesByLessonId.get(lessonId);
  return milestones !== undefined && (milestones.isFinished || milestones.completedStepKeys.has(stepKey));
}

/** Keeps the order of first appearance (lesson order) while merging groups with the same situation. */
function groupBySituation<Entry>(situatedEntries: readonly { situationGerman: string; entry: Entry }[]): { situationGerman: string; entries: Entry[] }[] {
  const groups = new Map<string, Entry[]>();
  for (const { situationGerman, entry } of situatedEntries) {
    const groupEntries = groups.get(situationGerman) ?? [];
    groupEntries.push(entry);
    groups.set(situationGerman, groupEntries);
  }
  return [...groups].map(([situationGerman, entries]) => ({ situationGerman, entries }));
}

function matchesSearch(vocabularyCard: VocabularyCard, comparableSearch: string): boolean {
  if (comparableSearch === '') return true;
  return (
    comparableTypedText(vocabularyCard.term.sentence.cleanText).includes(comparableSearch) ||
    comparableTypedText(vocabularyCard.german).includes(comparableSearch)
  );
}

/** The words she noted herself, with the same search (word, meaning or the sentence it came from). */
export function filterSavedWords(savedWords: readonly SavedWord[], searchText: string): SavedWord[] {
  const comparableSearch = comparableTypedText(searchText);
  return savedWords.filter(({ frenchWord, german, foundInSentence }) =>
    [frenchWord, german ?? '', foundInSentence].some((searchableText) => comparableTypedText(searchableText).includes(comparableSearch)),
  );
}

/** Words of every lesson whose «Neue Wörter» step was done; search in French or German, accents ignored. */
export function buildVocabularyGroups(
  lessonsInOrder: readonly Lesson[],
  milestonesByLessonId: ReadonlyMap<string, LessonMilestones>,
  boxByItemId: ReadonlyMap<string, LeitnerBox>,
  searchText: string,
): VocabularyGroup[] {
  const comparableSearch = comparableTypedText(searchText);
  const situatedEntries = lessonsInOrder
    .filter((lesson) => hasMetStep(lesson.id, 'vocabulary', milestonesByLessonId))
    .flatMap((lesson) =>
      lesson.vocabulary
        .filter((vocabularyCard) => matchesSearch(vocabularyCard, comparableSearch))
        .map((vocabularyCard) => ({
          situationGerman: lesson.vocabularySituationGerman,
          entry: { vocabularyCard, lessonId: lesson.id, progressLabel: wordProgressLabelFor(boxByItemId.get(vocabularyCard.id)) },
        })),
    );
  return groupBySituation(situatedEntries);
}

/** One card per «Kurz erklärt» the learner has read. */
export function buildGrammarGroups(lessonsInOrder: readonly Lesson[], milestonesByLessonId: ReadonlyMap<string, LessonMilestones>): GrammarGroup[] {
  return groupBySituation(
    lessonsInOrder
      .filter((lesson) => hasMetStep(lesson.id, 'explanation', milestonesByLessonId))
      .map((lesson) => ({ situationGerman: lesson.microExplanation.situationGerman, entry: { lesson } })),
  );
}

export function countVocabularyEntries(vocabularyGroups: readonly VocabularyGroup[]): number {
  return vocabularyGroups.reduce((entryCount, vocabularyGroup) => entryCount + vocabularyGroup.entries.length, 0);
}

/** Where an entry comes from («Episode 3 · Lektion 2»): shown under every word and explanation. */
export interface LessonSource {
  episodeOrder: number;
  lessonOrder: number;
}

export function lessonSourcesById(
  loadedEpisodes: readonly { episode: { order: number }; lessons: readonly Pick<Lesson, 'id' | 'order'>[] }[],
): ReadonlyMap<string, LessonSource> {
  return new Map(
    loadedEpisodes.flatMap(({ episode, lessons }) => lessons.map((lesson): [string, LessonSource] => [lesson.id, { episodeOrder: episode.order, lessonOrder: lesson.order }])),
  );
}
