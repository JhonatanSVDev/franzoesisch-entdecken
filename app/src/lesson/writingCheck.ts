/**
 * Schreiben (PRD v6): what the screen shows after «Prüfen».
 * - online: the Worker's feedback (praise + at most one correction, always German);
 * - no internet, or the check failed: the model answers for comparison and two buttons,
 *   «Hab ich ungefähr so» (self-check, no penalty) and «Nochmal versuchen».
 */
import type { Lesson } from '@franzoesisch/content-schema';
import type { WorkerCallOutcome, WritingAssessmentRequest, WritingAssessmentResponse } from '../api/workerClient';
import { germanTexts } from '../i18n/de';
import { spanishDebugRequestFields } from '../debug/debugVisibility';
import type { DifficultyMode } from '../persistence/settingsRepository';

/** Body of POST /assess-writing: the task, the examples and the lesson's own hints for the model. */
export function buildWritingAssessmentRequest(
  schreiben: NonNullable<Lesson['schreiben']>,
  writtenText: string,
  difficultyMode: DifficultyMode | null | undefined,
  isDebugMode = false,
): WritingAssessmentRequest {
  return {
    taskGerman: schreiben.taskGerman,
    modelAnswers: schreiben.modelAnswers,
    learnerText: writtenText,
    ...(schreiben.receivedMessage ? { receivedMessage: schreiben.receivedMessage.spoken.sentence.cleanText } : {}),
    ...(schreiben.noteForModel ? { noteForModel: schreiben.noteForModel } : {}),
    ...(schreiben.writingCriteria ? { writingCriteria: schreiben.writingCriteria } : {}),
    ...(difficultyMode ? { difficultyMode } : {}),
    ...spanishDebugRequestFields(isDebugMode),
  };
}

export type WritingCheckState =
  | { phase: 'writing' }
  | { phase: 'checking' }
  | { phase: 'feedback'; feedback: WritingAssessmentResponse }
  | { phase: 'comparison'; reasonMessage: string }
  | { phase: 'selfConfirmed' };

export function comparisonState(isConnectionProblem: boolean): WritingCheckState {
  return { phase: 'comparison', reasonMessage: isConnectionProblem ? germanTexts.lesson.offlineWritingIntro : germanTexts.lesson.writingCheckUnavailable };
}

export function writingCheckStateFromOutcome(assessmentOutcome: WorkerCallOutcome<WritingAssessmentResponse>): WritingCheckState {
  if (assessmentOutcome.succeeded) return { phase: 'feedback', feedback: assessmentOutcome.responseBody };
  const isConnectionProblem = ['network', 'timeout', 'notConfigured'].includes(assessmentOutcome.failureKind);
  return comparisonState(isConnectionProblem);
}

/** The text field is locked while checking and after a result; «Nochmal versuchen» unlocks it. */
export function isWritingEditable(checkState: WritingCheckState): boolean {
  return checkState.phase === 'writing';
}
