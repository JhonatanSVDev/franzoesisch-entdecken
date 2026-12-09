import { existsSync, readFileSync, readdirSync } from 'fs';
import { join } from 'path';
import { lessonSchema } from '@franzoesisch/content-schema';
import { parseEmphasis, parseMarkdownBlocks } from '../lesson/lightMarkdown';
import {
  buildLessonSteps,
  describeLessonStatus,
  describeStepPosition,
  findConsecutivePassiveSteps,
  findResumeStepIndex,
  isChallengePassed,
  isFirstVisitOfStep,
  moveThroughCards,
  nextResumeStepKey,
  reviewItemIdsOfStep,
} from '../lesson/lessonSteps';
import { buildVocabularyQuickCheck } from '../lesson/quickCheck';
import { shuffleChoice } from '../practice/choiceShuffle';
import { isMatchingComplete, isSentenceBuiltCorrectly, shuffleDifferently, tryMatchPair, EMPTY_MATCHING_STATE, type MatchingState } from '../miniGames/miniGameLogic';

/** Output of `npm run content:compile` (git-ignored); the test is skipped on a fresh checkout without it. */
const builtLessonsFolder = join(__dirname, '../../../content/build/compiled/episodes/ep01/lessons');

function loadBuiltLessons() {
  if (!existsSync(builtLessonsFolder)) return [];
  return readdirSync(builtLessonsFolder)
    .filter((fileName) => fileName.endsWith('.json'))
    .map((fileName) => lessonSchema.parse(JSON.parse(readFileSync(join(builtLessonsFolder, fileName), 'utf8'))));
}

describe('lesson steps (PRD 4)', () => {
  const builtLessons = loadBuiltLessons();

  (builtLessons.length > 0 ? it : it.skip)('builds the seven steps of PRD 4.1 in a stable order for every Episode 1 lesson', () => {
    expect(builtLessons).toHaveLength(4);
    for (const lesson of builtLessons) {
      const lessonSteps = buildLessonSteps(lesson);
      const namedSteps = lessonSteps.map((lessonStep) => lessonStep.kind).filter((stepKind, index, stepKinds) => stepKind !== stepKinds[index - 1]);
      const readingOrWriting = lesson.lesen ? 'lesen' : 'schreiben';
      expect(namedSteps).toEqual(['hoerenZuerst', 'vocabulary', 'quickCheck', 'dialogue', 'explanation', 'speaking', readingOrWriting, 'miniGame']);
      expect(lessonSteps.filter((lessonStep) => lessonStep.kind === 'speaking').length).toBeGreaterThanOrEqual(3);
      // The Schnellcheck belongs to «Neue Wörter»: still seven steps for the learner.
      expect(describeStepPosition(lessonSteps, 2)).toMatchObject({ stepNumber: 2, stepCount: 7, stepKind: 'quickCheck' });
      expect(describeStepPosition(lessonSteps, lessonSteps.length - 1)).toMatchObject({ stepNumber: 7, stepCount: 7 });
    }
  });

  (builtLessons.length > 0 ? it : it.skip)('never shows two passive screens in a row (PRD v7 §4.12)', () => {
    for (const lesson of builtLessons) expect(findConsecutivePassiveSteps(buildLessonSteps(lesson), lesson)).toEqual([]);
  });

  (builtLessons.length > 0 ? it : it.skip)('«Das kann ich schon» on a step knows which review items it covers', () => {
    for (const lesson of builtLessons) {
      expect(reviewItemIdsOfStep(lesson, 'vocabulary')).toEqual(lesson.vocabulary.map((vocabularyCard) => vocabularyCard.id));
      expect(reviewItemIdsOfStep(lesson, 'explanation')).toEqual(lesson.kurzGeuebt.map((gapExercise) => gapExercise.id));
      expect(reviewItemIdsOfStep(lesson, 'dialogue')).toEqual([]);
      // Speaking exercises with a review item (Nachsprechen, closed Katrins Satz) map to it; open ones have none.
      const reviewItemIds = new Set(lesson.reviewItems.map((reviewItem) => reviewItem.id));
      const speakingItemIds = lesson.speaking.flatMap((exercise) => reviewItemIdsOfStep(lesson, `speaking:${exercise.id}`));
      expect(speakingItemIds).toEqual(lesson.speaking.map((exercise) => exercise.id).filter((exerciseId) => reviewItemIds.has(exerciseId)));
      expect(speakingItemIds.length).toBeGreaterThan(0);
    }
  });

  (builtLessons.length > 0 ? it : it.skip)('the Schnellcheck asks three words with distinct options, the right one first', () => {
    for (const lesson of builtLessons) {
      const quickCheckItems = buildVocabularyQuickCheck(lesson.vocabulary);
      expect(quickCheckItems).toHaveLength(Math.min(3, lesson.vocabulary.length));
      for (const quickCheckItem of quickCheckItems) {
        const { options, correctOptionIndex } = quickCheckItem.question;
        expect(new Set(options).size).toBe(options.length);
        expect(options.length).toBeGreaterThanOrEqual(2);
        expect(correctOptionIndex).toBe(0);
        expect(quickCheckItem.question.questionGerman).toContain(quickCheckItem.term.sentence.cleanText);
      }
    }
  });

  it('builds no Schnellcheck when the words have fewer than two meanings', () => {
    const card = (id: string, german: string) => ({ id, german, term: { sentence: { cleanText: id, words: [] }, speakerId: 'narrator', audio: { normal: 'a', slow: 'b', natural: 'c' } } }) as never;
    expect(buildVocabularyQuickCheck([card('un', 'eins')])).toEqual([]);
    expect(buildVocabularyQuickCheck([card('un', 'eins'), card('une', 'eins')])).toEqual([]);
    expect(buildVocabularyQuickCheck([card('un', 'eins'), card('deux', 'zwei')]).map((item) => item.question.options)).toEqual([
      ['eins', 'zwei'],
      ['zwei', 'eins'],
    ]);
  });

  it('counts the speaking exercises as one step with their own numbers', () => {
    const speakingStep = (exerciseId: string) => ({ stepKey: `speaking:${exerciseId}`, kind: 'speaking' as const, exercise: {} as never });
    const lessonSteps = [
      { stepKey: 'hoerenZuerst', kind: 'hoerenZuerst' as const },
      { stepKey: 'explanation', kind: 'explanation' as const },
      speakingStep('a'),
      speakingStep('b'),
      speakingStep('c'),
      { stepKey: 'lesen', kind: 'lesen' as const },
    ];
    expect(describeStepPosition(lessonSteps, 0)).toEqual({ stepNumber: 1, stepCount: 4, stepKind: 'hoerenZuerst' });
    expect(describeStepPosition(lessonSteps, 3)).toEqual({ stepNumber: 3, stepCount: 4, stepKind: 'speaking', exerciseNumber: 2, exerciseCount: 3 });
    expect(describeStepPosition(lessonSteps, 5)).toEqual({ stepNumber: 4, stepCount: 4, stepKind: 'lesen' });
  });

  it('resumes at the saved step and starts over when the step no longer exists', () => {
    const lessonSteps = [
      { stepKey: 'scene', kind: 'scene' as const },
      { stepKey: 'dialogue', kind: 'dialogue' as const },
      { stepKey: 'explanation', kind: 'explanation' as const },
    ];
    expect(findResumeStepIndex(lessonSteps, 'dialogue')).toBe(1);
    expect(findResumeStepIndex(lessonSteps, 'speaking:removed')).toBe(0);
    expect(findResumeStepIndex(lessonSteps, null)).toBe(0);
    expect(nextResumeStepKey(lessonSteps, 0)).toBe('dialogue');
    expect(nextResumeStepKey(lessonSteps, 2)).toBeNull();
  });

  it('shows completed lessons as completed even while they are repeated', () => {
    expect(describeLessonStatus(undefined, undefined)).toBe('notStarted');
    expect(describeLessonStatus('inProgress', 'dialogue')).toBe('inProgress');
    expect(describeLessonStatus('completed', 'dialogue')).toBe('completed');
    expect(describeLessonStatus('skipped', null)).toBe('skipped');
  });

  it('passes «Das kann ich schon» only when every item was solved without help', () => {
    expect(isChallengePassed([true, true, true], 3)).toBe(true);
    expect(isChallengePassed([true, false, true], 3)).toBe(false);
    expect(isChallengePassed([true, true], 3)).toBe(false);
    expect(isChallengePassed([], 0)).toBe(false);
  });

  it('parses the light markdown of the micro explanations', () => {
    const markdownBlocks = parseMarkdownBlocks('Das **s** am Ende von *vous*.\n\nZweiter\nAbsatz.');
    expect(markdownBlocks).toHaveLength(2);
    expect(markdownBlocks[0]).toEqual({
      kind: 'paragraph',
      textRuns: [
        { text: 'Das ', isBold: false, isItalic: false },
        { text: 's', isBold: true, isItalic: false },
        { text: ' am Ende von ', isBold: false, isItalic: false },
        { text: 'vous', isBold: false, isItalic: true },
        { text: '.', isBold: false, isItalic: false },
      ],
    });
    expect(markdownBlocks[1]).toEqual({ kind: 'paragraph', textRuns: [{ text: 'Zweiter Absatz.', isBold: false, isItalic: false }] });
  });

  it('keeps bold inside italic (*ich **bin** gegangen*, *allé**e***)', () => {
    expect(parseEmphasis('*ich **bin** gegangen*')).toEqual([
      { text: 'ich ', isBold: false, isItalic: true },
      { text: 'bin', isBold: true, isItalic: true },
      { text: ' gegangen', isBold: false, isItalic: true },
    ]);
    expect(parseEmphasis('*allé**e***.')).toEqual([
      { text: 'allé', isBold: false, isItalic: true },
      { text: 'e', isBold: true, isItalic: true },
      { text: '.', isBold: false, isItalic: false },
    ]);
  });

  it('keeps list lines and table rows apart', () => {
    const markdownBlocks = parseMarkdownBlocks('Beispiele:\n- *Je **vous** écris.*\n2. zweites\n\n| Deutsch | Français |\n| --- | --- |\n| Mit freundlichen Grüßen | *Cordialement,* |');
    expect(markdownBlocks.map((markdownBlock) => markdownBlock.kind)).toEqual(['paragraph', 'listItem', 'listItem', 'tableRow', 'tableRow']);
    expect(markdownBlocks[1]).toMatchObject({ kind: 'listItem', marker: '•' });
    expect(markdownBlocks[2]).toMatchObject({ kind: 'listItem', marker: '2.' });
    expect(markdownBlocks[3]).toMatchObject({ kind: 'tableRow', isHeader: true });
    expect(markdownBlocks[4]).toEqual({
      kind: 'tableRow',
      isHeader: false,
      cells: [[{ text: 'Mit freundlichen Grüßen', isBold: false, isItalic: false }], [{ text: 'Cordialement,', isBold: false, isItalic: true }]],
    });
  });
});

describe('mini games (PRD 4.6)', () => {
  it('accepts the built sentence regardless of punctuation and spacing', () => {
    expect(isSentenceBuiltCorrectly(['Et', 'vous,', 'vous', 'venez', "d'où", '?'], "Et vous, vous venez d'où ?")).toBe(true);
    expect(isSentenceBuiltCorrectly(['vous', 'Et', 'vous,', 'venez', "d'où", '?'], "Et vous, vous venez d'où ?")).toBe(false);
  });

  it('shuffles into a different order when possible', () => {
    const originalBlocks = ['a', 'b', 'c'];
    let randomCall = 0;
    const alwaysLast = () => [0.99, 0.99, 0.99, 0.99, 0.1, 0.1][randomCall++ % 6] ?? 0.5;
    const shuffledBlocks = shuffleDifferently(originalBlocks, alwaysLast);
    expect([...shuffledBlocks].sort()).toEqual(originalBlocks);
    expect(shuffledBlocks).not.toEqual(originalBlocks);
    expect(shuffleDifferently(['only'])).toEqual(['only']);
  });

  it('matches pairs and never penalises a wrong pair', () => {
    const pairs = [
      { left: 'le pain', right: 'das Brot' },
      { left: 'la baguette', right: 'das Baguette' },
    ];
    let matchingState: MatchingState = { ...EMPTY_MATCHING_STATE, selectedLeftItem: 'le pain' };
    const wrongTry = tryMatchPair(matchingState, 'das Baguette', pairs);
    expect(wrongTry.attempt).toBe('wrongPair');
    matchingState = { ...wrongTry.nextState, selectedLeftItem: 'le pain' };
    matchingState = tryMatchPair(matchingState, 'das Brot', pairs).nextState;
    matchingState = tryMatchPair({ ...matchingState, selectedLeftItem: 'la baguette' }, 'das Baguette', pairs).nextState;
    expect(isMatchingComplete(matchingState, pairs.length)).toBe(true);
    expect(tryMatchPair(EMPTY_MATCHING_STATE, 'das Brot', pairs).attempt).toBe('noLeftSelected');
  });
});

describe('going back with «Zurück»', () => {
  it('saves the resume position only the first time a step is passed', () => {
    expect(isFirstVisitOfStep(3, 3)).toBe(true);
    expect(isFirstVisitOfStep(4, 3)).toBe(true);
    expect(isFirstVisitOfStep(1, 3)).toBe(false);
  });
});

describe('vocabulary cards: one way to move (PRD 9)', () => {
  it('«Weiter» shows the next card and leaves the step after the last one', () => {
    expect(moveThroughCards(0, 3, 'forward')).toEqual({ kind: 'showCard', cardIndex: 1 });
    expect(moveThroughCards(2, 3, 'forward')).toEqual({ kind: 'leaveStep' });
  });

  it('«Zurück» shows the previous card and leaves the step before the first one', () => {
    expect(moveThroughCards(2, 3, 'back')).toEqual({ kind: 'showCard', cardIndex: 1 });
    expect(moveThroughCards(0, 3, 'back')).toEqual({ kind: 'leaveStep' });
  });
});

describe('shuffled options (the correct answer is first in the script)', () => {
  it('keeps the correct answer findable wherever it lands', () => {
    for (let seed = 1; seed <= 20; seed++) {
      let state = seed;
      const seededRandom = () => ((state = (state * 9301 + 49297) % 233280) / 233280);
      const shuffled = shuffleChoice(['Aus Deutschland', 'Aus Lyon', 'Aus Paris'], 0, seededRandom);
      expect([...shuffled.options].sort()).toEqual(['Aus Deutschland', 'Aus Lyon', 'Aus Paris']);
      expect(shuffled.options[shuffled.correctOptionIndex]).toBe('Aus Deutschland');
    }
  });

  it('does not leave the options in the script order', () => {
    const shuffled = shuffleChoice(['êtes', 'avez'], 0, () => 0);
    expect(shuffled).toEqual({ options: ['avez', 'êtes'], correctOptionIndex: 1 });
  });
});
