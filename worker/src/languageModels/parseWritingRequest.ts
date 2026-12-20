import { ClientRequestError } from '../httpResponses';
import { parseDifficultyMode } from './difficultyMode';
import type { WritingFeedbackRequest } from './writingPrompt';

/** Generous caps on the lesson context (it comes from our own lesson files; the prompt keeps 400 characters of each); the learner text itself is trimmed to 300 later. */
const MAXIMUM_FIELD_CHARACTERS = 2000;
const MAXIMUM_MODEL_ANSWERS = 5;

function readText(requestFields: Record<string, unknown>, fieldName: string, isRequired: boolean): string | undefined {
  const fieldValue = requestFields[fieldName];
  if (fieldValue === undefined || fieldValue === null) {
    if (isRequired) throw new ClientRequestError(400, 'missing_field', `${fieldName} is required`);
    return undefined;
  }
  if (typeof fieldValue !== 'string' || fieldValue.length > MAXIMUM_FIELD_CHARACTERS) {
    throw new ClientRequestError(400, 'invalid_field', `${fieldName} must be a string up to ${MAXIMUM_FIELD_CHARACTERS} characters`);
  }
  return fieldValue;
}

/** Checks the JSON body of POST /assess-writing. */
export function parseWritingRequest(requestBody: unknown): WritingFeedbackRequest {
  if (typeof requestBody !== 'object' || requestBody === null || Array.isArray(requestBody)) {
    throw new ClientRequestError(400, 'invalid_body', 'JSON object expected');
  }
  const requestFields = requestBody as Record<string, unknown>;
  const learnerText = (readText(requestFields, 'learnerText', true) ?? '').trim();
  if (learnerText === '') throw new ClientRequestError(400, 'empty_text', 'learnerText is empty');

  const modelAnswersValue = requestFields.modelAnswers ?? [];
  if (
    !Array.isArray(modelAnswersValue) ||
    modelAnswersValue.length > MAXIMUM_MODEL_ANSWERS ||
    !modelAnswersValue.every((modelAnswer) => typeof modelAnswer === 'string' && modelAnswer.length <= MAXIMUM_FIELD_CHARACTERS)
  ) {
    throw new ClientRequestError(400, 'invalid_field', `modelAnswers must be up to ${MAXIMUM_MODEL_ANSWERS} strings`);
  }

  const receivedMessage = readText(requestFields, 'receivedMessage', false)?.trim();
  const noteForModel = readText(requestFields, 'noteForModel', false)?.trim();
  const writingCriteria = readText(requestFields, 'writingCriteria', false)?.trim();
  const difficultyMode = parseDifficultyMode(requestFields.difficultyMode);
  return {
    taskGerman: readText(requestFields, 'taskGerman', true) ?? '',
    modelAnswers: modelAnswersValue as string[],
    learnerText,
    ...(receivedMessage ? { receivedMessage } : {}),
    ...(noteForModel ? { noteForModel } : {}),
    ...(writingCriteria ? { writingCriteria } : {}),
    ...(difficultyMode ? { difficultyMode } : {}),
    ...(requestFields.includeSpanishDebug === true ? { includeSpanishDebug: true } : {}),
  };
}
