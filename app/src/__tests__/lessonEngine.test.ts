import { existsSync, readFileSync, readdirSync } from 'fs';
import { join } from 'path';
import { lessonSchema } from '@franzoesisch/content-schema';
import { parseLightMarkdown } from '../lesson/lightMarkdown';
import { buildLessonSteps, describeLessonStatus, findResumeStepIndex, isChallengePassed, isFirstVisitOfStep, moveThroughCards, nextResumeStepKey } from '../lesson/lessonSteps';
import { isMatchingComplete, isSentenceBuiltCorrectly, shuffleDifferently, tryMatchPair, EMPTY_MATCHING_STATE, type MatchingState } from '../miniGames/miniGameLogic';

/** Output of `npm run content:build` (git-ignored); the test is skipped on a fresh checkout without it. */
const builtLessonsFolder = join(__dirname, '../../../content/build/publish/episodes/ep01/lessons');

function loadBuiltLessons() {
  if (!existsSync(builtLessonsFolder)) return [];
  return readdirSync(builtLessonsFolder)
    .filter((fileName) => fileName.endsWith('.json'))
    .map((fileName) => lessonSchema.parse(JSON.parse(readFileSync(join(builtLessonsFolder, fileName), 'utf8'))));
}

describe('lesson steps (PRD 4)', () => {
  const builtLessons = loadBuiltLessons();

  (builtLessons.length > 0 ? it : it.skip)('builds the five components in a stable order for every Episode 1 lesson', () => {
    expect(builtLessons).toHaveLength(4);
    for (const lesson of builtLessons) {
      const stepKinds = buildLessonSteps(lesson).map((lessonStep) => lessonStep.kind);
      expect(stepKinds[0]).toBe('scene');
      expect(stepKinds.at(-1)).toBe('miniGame');
      expect(stepKinds.filter((stepKind) => stepKind === 'speaking').length).toBeGreaterThanOrEqual(3);
      expect(stepKinds.indexOf('explanation')).toBeLessThan(stepKinds.indexOf('speaking'));
    }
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
