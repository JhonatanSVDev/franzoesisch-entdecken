import type { Lesson, ReviewItem } from '@franzoesisch/content-schema';
import { buildGrammarGroups, buildVocabularyGroups, countVocabularyEntries, wordProgressLabelFor, type LessonMilestones } from '../library/learnerLibrary';
import type { LessonProgressRecord } from '../persistence/lessonProgressRepository';
import { findMissingReviewItems } from '../review/reviewBackfill';
import { judgeTypedAnswer, outcomeOfTypedAnswer } from '../review/typedAnswer';

function spoken(frenchText: string) {
  return {
    sentence: { cleanText: frenchText, words: [{ leadingText: '', segments: [{ text: frenchText, isSilent: false }], trailingText: '', liaisonToNext: false }] },
    speakerId: 'katrin',
    audio: { normal: 'a.mp3', slow: 'b.mp3', natural: 'c.mp3' },
  };
}

function lesson(lessonId: string, vocabularySituation: string, grammarSituation: string, words: [string, string][], reviewItemIds: string[] = []): Lesson {
  return {
    id: lessonId,
    vocabularySituationGerman: vocabularySituation,
    microExplanation: { titleGerman: `Titel ${lessonId}`, situationGerman: grammarSituation, bodyGerman: 'Text' },
    vocabulary: words.map(([french, german]) => ({ id: `${lessonId}/${french}`, term: spoken(french), german, example: spoken(french) })),
    reviewItems: reviewItemIds.map((itemId): ReviewItem => ({ id: itemId, kind: 'grammar', french: spoken(itemId), alternativeAnswers: [] })),
  } as unknown as Lesson;
}

const lessons = [
  lesson('l1', 'Nachbarn', 'Sich vorstellen', [['la voisine', 'die Nachbarin'], ["l'étage", 'das Stockwerk']]),
  lesson('l2', 'Bäckerei', 'Bestellen', [['le croissant', 'das Croissant']]),
  lesson('l3', 'Nachbarn', 'Sich vorstellen', [['le syndic', 'die Hausverwaltung']]),
  lesson('l4', 'Café', 'Bestellen', [['un café', 'ein Kaffee']]),
];
const milestone = (isFinished: boolean, ...stepKeys: string[]): LessonMilestones => ({ isFinished, completedStepKeys: new Set(stepKeys) });

describe('Mein Wortschatz', () => {
  const milestones = new Map([
    ['l1', milestone(true)],
    ['l2', milestone(false, 'hoerenZuerst')],
    ['l3', milestone(false, 'hoerenZuerst', 'vocabulary')],
  ]);

  it('shows only words of lessons whose «Neue Wörter» are done, grouped by situation in lesson order', () => {
    const groups = buildVocabularyGroups(lessons, milestones, new Map(), '');
    expect(groups.map((group) => group.situationGerman)).toEqual(['Nachbarn']);
    expect(groups[0]!.entries.map((entry) => entry.vocabularyCard.term.sentence.cleanText)).toEqual(['la voisine', "l'étage", 'le syndic']);
    expect(countVocabularyEntries(groups)).toBe(3);
  });

  it('uses friendly labels instead of box numbers', () => {
    expect([undefined, 1, 2, 3, 4].map((box) => wordProgressLabelFor(box as never))).toEqual(['neu', 'neu', 'wirdSicherer', 'wirdSicherer', 'sitzt']);
    const groups = buildVocabularyGroups(lessons, milestones, new Map([['l1/la voisine', 4 as const]]), '');
    expect(groups[0]!.entries[0]!.progressLabel).toBe('sitzt');
  });

  it('searches French or German, ignoring accents and case', () => {
    expect(buildVocabularyGroups(lessons, milestones, new Map(), 'ETAGE')[0]!.entries.map((entry) => entry.vocabularyCard.german)).toEqual(['das Stockwerk']);
    expect(buildVocabularyGroups(lessons, milestones, new Map(), 'hausverw')[0]!.entries).toHaveLength(1);
    expect(buildVocabularyGroups(lessons, milestones, new Map(), 'baguette')).toEqual([]);
  });
});

describe('Meine Grammatik', () => {
  it('shows each explanation the learner has read, grouped by situation', () => {
    const groups = buildGrammarGroups(lessons, new Map([['l1', milestone(true)], ['l3', milestone(false, 'explanation')], ['l4', milestone(false, 'explanation')], ['l2', milestone(false, 'vocabulary')]]));
    expect(groups.map((group) => [group.situationGerman, group.entries.map((entry) => entry.lesson.id)])).toEqual([
      ['Sich vorstellen', ['l1', 'l3']],
      ['Bestellen', ['l4']],
    ]);
  });
});

describe('Schreib das Wort', () => {
  it('ignores accents, case and punctuation', () => {
    expect(judgeTypedAnswer('L’etage', ["l'étage"])).toBe('correct');
    expect(judgeTypedAnswer('  la voisine. ', ['la voisine'])).toBe('correct');
  });

  it('counts a missing article as known with a hint', () => {
    expect(judgeTypedAnswer('voisine', ['la voisine'])).toBe('missingArticle');
    expect(judgeTypedAnswer('etage', ["l'étage"])).toBe('missingArticle');
    expect(outcomeOfTypedAnswer('missingArticle')).toBe('withHint');
  });

  it('does not accept a wrong word or the wrong article', () => {
    expect(judgeTypedAnswer('le voisine', ['la voisine'])).toBe('notYet');
    expect(judgeTypedAnswer('voisin', ['la voisine'])).toBe('notYet');
    expect(outcomeOfTypedAnswer('notYet')).toBe('incorrect');
    expect(outcomeOfTypedAnswer('correct')).toBe('correct');
  });
});

describe('review items added by a content update', () => {
  const progress = (status: LessonProgressRecord['status']): LessonProgressRecord => ({ lessonId: 'x', status, resumeStepKey: null, completedAt: null });
  const withGrammar = [lesson('l1', 'N', 'S', [], ['l1/gap-1', 'l1/gap-2']), lesson('l2', 'N', 'S', [], ['l2/gap-1']), lesson('l3', 'N', 'S', [], ['l3/gap-1'])];

  it('adds only the new items of finished lessons, in their entry box', () => {
    const missing = findMissingReviewItems(withGrammar, new Map([['l1', progress('completed')], ['l2', progress('skipped')], ['l3', progress('inProgress')]]), new Set(['l1/gap-1']), '2026-12-05');
    expect(missing.map((itemState) => [itemState.itemId, itemState.box, itemState.dueDay])).toEqual([
      ['l1/gap-2', 1, '2026-12-06'],
      ['l2/gap-1', 2, '2026-12-08'],
    ]);
  });
});
