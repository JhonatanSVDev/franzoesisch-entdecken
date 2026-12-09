/**
 * «Mit KI üben» (PRD v7 4.7): the episode prompt contains the gap «[dein Niveau]». The app fills it
 * with the level from the level test, or with the level of the episode when there is no test yet;
 * she can choose another level before copying.
 */
import type { CefrLevel } from '@franzoesisch/content-schema';
import type { LearnerLevel } from '../persistence/settingsRepository';

export const LEVEL_PLACEHOLDER = '[dein Niveau]';

/** Every level she can put in the prompt, lowest first. */
export const AI_PRACTICE_LEVELS: readonly LearnerLevel[] = ['A1-A2', 'A2', 'A2+', 'B1'];

export function hasLevelPlaceholder(promptGerman: string): boolean {
  return promptGerman.includes(LEVEL_PLACEHOLDER);
}

/** The level test wins; without a test the episode's own level is the best guess. */
export function initialPromptLevel(learnerLevel: LearnerLevel | '', episodeLevel: CefrLevel): LearnerLevel {
  return learnerLevel === '' ? episodeLevel : learnerLevel;
}

export function fillLevelPlaceholder(promptGerman: string, levelLabel: string): string {
  return promptGerman.split(LEVEL_PLACEHOLDER).join(levelLabel);
}
