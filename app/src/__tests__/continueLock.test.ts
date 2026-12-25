import type { Lesson } from '@franzoesisch/content-schema';
import { behaviorOf } from '../difficulty/difficultyRules';
import { findOpenRequirement, stepRequirement, type LessonStep } from '../lesson/lessonSteps';

const lesson = {
  hoerenZuerst: { questions: [{ id: 'q1' }] },
  lesen: { questions: [{ id: 'q2', challengeOnly: true }] },
  kurzGeuebt: [{ id: 'k1' }],
} as unknown as Lesson;
const normalBehavior = behaviorOf('normal');
const requirementOf = (lessonStep: unknown, ofLesson = lesson, behavior = normalBehavior) => stepRequirement(lessonStep as LessonStep, ofLesson, behavior);

describe('«Weiter» stays locked until the step is done', () => {
  it('asks for the exercises of a step, never on screens to look at', () => {
    expect(requirementOf({ kind: 'hoerenZuerst' })).toBe('questions');
    expect(requirementOf({ kind: 'explanation' })).toBe('gaps');
    expect(requirementOf({ kind: 'speaking' })).toBe('speaking');
    expect(requirementOf({ kind: 'schreiben' })).toBe('writing');
    expect(requirementOf({ kind: 'miniGame', miniGame: { type: 'zuordnen' } })).toBe('game');
    for (const kind of ['scene', 'vocabulary', 'dialogue']) expect(requirementOf({ kind })).toBeNull();
  });

  it('never locks a step that has nothing to solve in this difficulty', () => {
    expect(requirementOf({ kind: 'lesen' })).toBeNull();
    expect(requirementOf({ kind: 'lesen' }, lesson, behaviorOf('challenging'))).toBe('questions');
    expect(requirementOf({ kind: 'miniGame', miniGame: { type: 'hoerUndTipp', items: [{ challengeOnly: true }] } })).toBeNull();
    expect(requirementOf({ kind: 'explanation' }, { ...lesson, kurzGeuebt: [] })).toBeNull();
  });

  it('opens once the step is done and stays open when she comes back to it', () => {
    const lessonStep: LessonStep = { stepKey: 'explanation', kind: 'explanation' };
    const stepState = { lessonStep, lesson, difficultyBehavior: normalBehavior, completedStepKeys: new Set<string>(), stepIndex: 3, furthestStepIndex: 3 };
    expect(findOpenRequirement(stepState)).toBe('gaps');
    expect(findOpenRequirement({ ...stepState, completedStepKeys: new Set(['explanation']) })).toBeNull();
    expect(findOpenRequirement({ ...stepState, furthestStepIndex: 4 })).toBeNull();
  });
});
