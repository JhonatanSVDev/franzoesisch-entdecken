import { existsSync, readFileSync, readdirSync } from 'fs';
import { join } from 'path';
import { lessonSchema, type ReviewItem } from '@franzoesisch/content-schema';
import { createItemState } from '../review/leitner';
import {
  acceptedAnswersOf,
  availableExerciseTypes,
  buildChoicePools,
  buildFrenchQuestion,
  buildListeningQuestion,
  isShortEnoughToType,
  buildMeaningQuestion,
  collectReviewItems,
  germanMeaningOf,
} from '../review/reviewContent';
import {
  EMPTY_SPEAKING_REVIEW_PROGRESS,
  firstWordsHint,
  outcomeOfChoice,
  outcomeOfSpeaking,
  planExtraRound,
  planReviewSession,
  recordSpeakingReviewAttempt,
} from '../review/reviewSession';

function reviewItem(id: string, kind: ReviewItem['kind'], french: string, german?: string, extra: Partial<ReviewItem> = {}): ReviewItem {
  return {
    id,
    kind,
    french: {
      sentence: { cleanText: french, words: [{ leadingText: '', segments: [{ text: french, isSilent: false }], trailingText: '', liaisonToNext: false }] },
      speakerId: 'katrin',
      audio: { normal: `audio/${id}.mp3`, slow: `audio/${id}-slow.mp3`, natural: `audio/${id}-natural.mp3` },
    },
    ...(german !== undefined ? { german } : {}),
    alternativeAnswers: [],
    ...extra,
  };
}

const vocabularyItems = [
  reviewItem('l1/bonjour', 'vocabulary', 'Bonjour !', 'Guten Tag!'),
  reviewItem('l1/merci', 'vocabulary', 'Merci.', 'Danke.'),
  reviewItem('l1/voisine', 'vocabulary', 'la voisine', 'die Nachbarin'),
  reviewItem('l1/etage', 'vocabulary', "l'étage", 'das Stockwerk'),
];
const sentenceItems = [
  reviewItem('l1/je-m-appelle', 'sentence', "Je m'appelle Katrin.", 'Ich heiße Katrin.'),
  reviewItem('l1/aus-deutschland', 'sentence', "Je viens d'Allemagne.", 'Sag, dass du aus Deutschland kommst.', {
    germanIsInstruction: true,
    alternativeAnswers: ['Je suis allemande.'],
  }),
  reviewItem('l1/no-german', 'sentence', 'Vous êtes de Lyon ?'),
];
const allItems = [...vocabularyItems, ...sentenceItems];
const choicePools = buildChoicePools(allItems);
let seed = 1;
const seededRandom = () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};

describe('review content', () => {
  it('never offers an instruction as a German meaning', () => {
    expect(germanMeaningOf(sentenceItems[1]!)).toBeNull();
    expect(choicePools.germanMeanings).not.toContain('Sag, dass du aus Deutschland kommst.');
    expect(availableExerciseTypes(sentenceItems[1]!, choicePools)).toEqual(['chooseFrench', 'listenAndChoose', 'sayFromGerman', 'listenAndRepeat']);
  });

  it('offers only listening exercises when there is no German at all', () => {
    expect(availableExerciseTypes(sentenceItems[2]!, choicePools)).toEqual(['listenAndChoose', 'listenAndRepeat']);
  });

  it('offers every type, writing included, for a short word with a meaning', () => {
    expect(availableExerciseTypes(vocabularyItems[0]!, choicePools)).toEqual(['chooseMeaning', 'chooseFrench', 'listenAndChoose', 'typeWord', 'sayFromGerman', 'listenAndRepeat']);
  });

  it('never asks to type a whole sentence', () => {
    expect(availableExerciseTypes(sentenceItems[0]!, choicePools)).not.toContain('typeWord');
    expect(isShortEnoughToType("Je m'appelle Katrin et je viens d'Allemagne.")).toBe(false);
  });

  it('completes the gap of a grammar item, listens and says it', () => {
    const grammarItems = [
      reviewItem('l1/gap-1', 'grammar', 'Je voudrais un café.', undefined, { gap: { sentenceWithGap: 'Je ___ un café.', options: ['voudrais', 'veux'], correctOptionIndex: 0 } }),
      reviewItem('l1/gap-2', 'grammar', 'Vous êtes de Lyon ?'),
      reviewItem('l1/gap-3', 'grammar', 'Elle a trente ans.'),
    ];
    const poolsWithGrammar = buildChoicePools([...allItems, ...grammarItems]);
    expect(availableExerciseTypes(grammarItems[0]!, poolsWithGrammar)).toEqual(['listenAndChoose', 'completeGap', 'listenAndRepeat']);
  });

  it('builds a listening question with the heard sentence among French options', () => {
    const listeningQuestion = buildListeningQuestion(vocabularyItems[2]!, choicePools, seededRandom);
    expect(listeningQuestion.options[listeningQuestion.correctOptionIndex]).toBe('la voisine');
    expect(listeningQuestion.options.length).toBeGreaterThanOrEqual(3);
  });

  it('builds choices with the right answer exactly once and no duplicates', () => {
    for (let round = 0; round < 30; round++) {
      const meaningQuestion = buildMeaningQuestion(vocabularyItems[1]!, choicePools, seededRandom);
      expect(meaningQuestion.options[meaningQuestion.correctOptionIndex]).toBe('Danke.');
      expect(new Set(meaningQuestion.options).size).toBe(meaningQuestion.options.length);
      expect(meaningQuestion.options.length).toBeGreaterThanOrEqual(3);
      expect(meaningQuestion.options.length).toBeLessThanOrEqual(4);

      const frenchQuestion = buildFrenchQuestion(sentenceItems[0]!, choicePools, seededRandom);
      expect(frenchQuestion.options[frenchQuestion.correctOptionIndex]).toBe("Je m'appelle Katrin.");
      expect(frenchQuestion.options.filter((optionText) => optionText === "Je m'appelle Katrin.")).toHaveLength(1);
    }
  });

  it('accepts the alternative answers of Katrins Satz', () => {
    expect(acceptedAnswersOf(sentenceItems[1]!)).toEqual(["Je viens d'Allemagne.", 'Je suis allemande.']);
  });
});

describe('review session', () => {
  const reviewItemsById = new Map(allItems.map((item) => [item.id, { reviewItem: item, lessonId: 'l1' }]));

  it('plans due cards with varied exercise types and skips items without content', () => {
    const itemStates = [...allItems.map((item) => createItemState(item.id, 'l1', 1, '2026-12-03')), createItemState('l9/removed', 'l9', 1, '2026-12-03')];
    const reviewCards = planReviewSession({ itemStates, reviewItemsById, choicePools, today: '2026-12-04', reviewsDoneToday: 0, dailyLimit: 20, randomNumber: seededRandom });
    expect(reviewCards).toHaveLength(allItems.length);
    expect(reviewCards.map((reviewCard) => reviewCard.reviewItem.id)).not.toContain('l9/removed');
    for (let cardIndex = 1; cardIndex < reviewCards.length; cardIndex++) {
      const sameAsBefore = reviewCards[cardIndex]!.exerciseType === reviewCards[cardIndex - 1]!.exerciseType;
      // only allowed when the item has no other type (the item without German)
      if (sameAsBefore) expect(reviewCards[cardIndex]!.reviewItem.id).toBe('l1/no-german');
    }
  });

  it('turns choices and speaking into Leitner outcomes', () => {
    expect(outcomeOfChoice(true)).toBe('correct');
    expect(outcomeOfChoice(false)).toBe('incorrect');

    const rightAtOnce = recordSpeakingReviewAttempt(EMPTY_SPEAKING_REVIEW_PROGRESS, true);
    expect(outcomeOfSpeaking(rightAtOnce)).toBe('correct');
    const rightSecondTime = recordSpeakingReviewAttempt(recordSpeakingReviewAttempt(EMPTY_SPEAKING_REVIEW_PROGRESS, false), true);
    expect(outcomeOfSpeaking(rightSecondTime)).toBe('withHint');
    expect(outcomeOfSpeaking({ ...rightAtOnce, usedHint: true })).toBe('withHint');
    expect(outcomeOfSpeaking(recordSpeakingReviewAttempt(EMPTY_SPEAKING_REVIEW_PROGRESS, false))).toBe('incorrect');
    // a wrong try after a right one does not undo it
    expect(outcomeOfSpeaking(recordSpeakingReviewAttempt(rightAtOnce, false))).toBe('correct');
  });

  it('gives a gentle hint without the whole answer', () => {
    expect(firstWordsHint("Je viens d'Allemagne.")).toBe('Je');
    expect(firstWordsHint('Je voudrais un café, s’il vous plaît.')).toBe('Je voudrais');
    expect(firstWordsHint('Bonjour !')).toBe('Bo');
  });
});

/** The compiled Episode 1 content (skipped on a fresh checkout without `npm run content:compile`). */
const builtLessonsFolder = join(__dirname, '../../../content/build/compiled/episodes/ep01/lessons');
const builtLessons = existsSync(builtLessonsFolder)
  ? readdirSync(builtLessonsFolder)
      .filter((fileName) => fileName.endsWith('.json'))
      .map((fileName) => lessonSchema.parse(JSON.parse(readFileSync(join(builtLessonsFolder, fileName), 'utf8'))))
  : [];

(builtLessons.length > 0 ? describe : describe.skip)('review with the Episode 1 content', () => {
  it('can build at least one exercise for every review item', () => {
    const reviewItemsById = collectReviewItems({ episodes: [{ episode: {} as never, lessons: builtLessons }] });
    const builtPools = buildChoicePools([...reviewItemsById.values()].map((locatedItem) => locatedItem.reviewItem));
    expect(reviewItemsById.size).toBeGreaterThan(20);
    for (const { reviewItem: builtItem } of reviewItemsById.values()) {
      const exerciseTypes = availableExerciseTypes(builtItem, builtPools);
      expect(exerciseTypes).toContain('listenAndRepeat');
      if (exerciseTypes.includes('chooseMeaning')) expect(buildMeaningQuestion(builtItem, builtPools, Math.random).options.length).toBeGreaterThanOrEqual(3);
    }
  });
});

describe('mixed review selection', () => {
  const grammarItem = reviewItem('l2/gap', 'grammar', "J'ai cinquante-cinq ans.", undefined, {
    gap: { sentenceWithGap: "J'___ cinquante-cinq ans.", options: ['ai', 'suis'], correctOptionIndex: 0 },
  });
  const mixedItems = [...allItems, grammarItem];
  const mixedPools = buildChoicePools(mixedItems);
  const mixedById = new Map(mixedItems.map((item) => [item.id, { reviewItem: item, lessonId: 'l1' }]));

  it('mixes vocabulary, sentences and grammar in one session, with several exercise types', () => {
    const itemStates = mixedItems.map((item) => createItemState(item.id, 'l1', 1, '2026-12-03'));
    const usedTypes = new Set<string>();
    const usedKinds = new Set<string>();
    for (let round = 0; round < 10; round++) {
      const reviewCards = planReviewSession({ itemStates, reviewItemsById: mixedById, choicePools: mixedPools, today: '2026-12-04', reviewsDoneToday: 0, dailyLimit: 20, randomNumber: seededRandom });
      for (const reviewCard of reviewCards) {
        usedTypes.add(reviewCard.exerciseType);
        usedKinds.add(reviewCard.reviewItem.kind);
        expect(availableExerciseTypes(reviewCard.reviewItem, mixedPools)).toContain(reviewCard.exerciseType);
      }
    }
    expect(usedKinds).toEqual(new Set(['vocabulary', 'sentence', 'grammar']));
    for (const exerciseType of ['listenAndChoose', 'completeGap', 'typeWord', 'listenAndRepeat']) expect(usedTypes).toContain(exerciseType);
  });

  it('still asks to SAY an item in box 3, so box 4 always means it can be said', () => {
    const boxThreeStates = mixedItems.map((item) => ({ ...createItemState(item.id, 'l1', 3, '2026-11-20'), box: 3 as const }));
    const reviewCards = planReviewSession({ itemStates: boxThreeStates, reviewItemsById: mixedById, choicePools: mixedPools, today: '2026-12-04', reviewsDoneToday: 0, dailyLimit: 20, randomNumber: seededRandom });
    expect(reviewCards.every((reviewCard) => reviewCard.exerciseType === 'sayFromGerman' || reviewCard.exerciseType === 'listenAndRepeat')).toBe(true);
  });
});

describe('«Noch eine Runde» (PRD v7 §4.12)', () => {
  const otherLessonItems = [reviewItem('l2/pain', 'vocabulary', 'le pain', 'das Brot'), reviewItem('l2/fromage', 'vocabulary', 'le fromage', 'der Käse')];
  const extraItems = [...allItems, ...otherLessonItems];
  const extraPools = buildChoicePools(extraItems);
  const extraById = new Map(extraItems.map((item) => [item.id, { reviewItem: item, lessonId: item.id.split('/')[0]! }]));
  const itemStates = [
    ...allItems.map((item) => createItemState(item.id, 'l1', 1, '2026-12-10')),
    { ...createItemState('l2/pain', 'l2', 3, '2026-12-20'), box: 3 as const },
    createItemState('l2/fromage', 'l2', 1, '2026-12-20'),
  ];
  const planFor = (lessonId: string, cardCount: number) =>
    planExtraRound({ itemStates, reviewItemsById: extraById, choicePools: extraPools, lessonId, cardCount, randomNumber: seededRandom });

  it('starts with the items of the lesson just finished, even when they are not due', () => {
    const reviewCards = planFor('l1', 4);
    expect(reviewCards).toHaveLength(4);
    expect(reviewCards.every((reviewCard) => reviewCard.itemState.lessonId === 'l1')).toBe(true);
  });

  it('never asks to speak, and skips items that can only be spoken', () => {
    for (let round = 0; round < 10; round++) {
      for (const reviewCard of planFor('l1', 20)) {
        expect(['sayFromGerman', 'listenAndRepeat']).not.toContain(reviewCard.exerciseType);
        expect(availableExerciseTypes(reviewCard.reviewItem, extraPools)).toContain(reviewCard.exerciseType);
      }
    }
  });

  it('fills up with the weakest items of other lessons', () => {
    const reviewCards = planFor('l9', 1);
    expect(reviewCards.map((reviewCard) => reviewCard.itemState.box)).toEqual([1]);
    const allCards = planFor('l2', 20);
    expect(allCards.slice(0, 2).map((reviewCard) => reviewCard.itemState.lessonId)).toEqual(['l2', 'l2']);
  });
});

