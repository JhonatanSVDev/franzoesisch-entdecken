import { existsSync, readFileSync, readdirSync } from 'fs';
import { join } from 'path';
import { lessonSchema } from '@franzoesisch/content-schema';
import { parseLightMarkdown } from '../lesson/lightMarkdown';
import { buildLessonSteps, describeLessonStatus, describeStepPosition, findResumeStepIndex, isChallengePassed, isFirstVisitOfStep, moveThroughCards, nextResumeStepKey } from '../lesson/lessonSteps';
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
      expect(namedSteps).toEqual(['hoerenZuerst', 'vocabulary', 'dialogue', 'explanation', 'speaking', readingOrWriting, 'miniGame']);
      expect(lessonSteps.filter((lessonStep) => lessonStep.kind === 'speaking').length).toBeGreaterThanOrEqual(3);
      expect(describeStepPosition(lessonSteps, lessonSteps.length - 1)).toMatchObject({ stepNumber: 7, stepCount: 7 });
    }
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
    const paragraphs = parseLightMarkdown('Das **s** am Ende von *vous*.\n\nZweiter\nAbsatz.');
    expect(paragraphs).toHaveLength(2);
    expect(paragraphs[0]).toEqual([
      { text: 'Das ', isBold: false, isItalic: false },
      { text: 's', isBold: true, isItalic: false },
      { text: ' am Ende von ', isBold: false, isItalic: false },
      { text: 'vous', isBold: false, isItalic: true },
      { text: '.', isBold: false, isItalic: false },
    ]);
    expect(paragraphs[1]).toEqual([{ text: 'Zweiter Absatz.', isBold: false, isItalic: false }]);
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
