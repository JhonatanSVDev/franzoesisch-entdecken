/**
 * «Lies deine Rede vor!» (Ep. 12, Schreiben form "speech" with readAloud): after the written check
 * she reads her own speech aloud. /assess-open judges it like a free answer, with the text she wrote
 * as a flexible reference: reading close to it is right, small differences are fine.
 */
import { withoutEmoji, type WritingForm } from '@franzoesisch/content-schema';
import type { OpenAnswerRequest } from '../api/workerClient';
import type { WritingCheckState } from './writingCheck';

/** Claire at the party: «A speech! Come on, Katrin, read us your speech!» */
export const READ_ALOUD_QUESTION = 'Un discours ! Allez, Katrin, lis-nous ton discours !';

/** Same cap as the Worker (MAXIMUM_REFERENCE_CHARACTERS); her speech has at most 500 characters anyway. */
export const READ_ALOUD_MAXIMUM_REFERENCE_CHARACTERS = 600;

export const READ_ALOUD_NOTE_FOR_MODEL =
  'She reads aloud the short speech she has just written herself; the example answer is her own text. ' +
  'Reading close to her text is on topic and correct (perfekt). Small differences from her text and words the speech recognition missed are fine: never correct them. ' +
  'Correct only one clear grammar error, if there is one.';

/** The request for /assess-open: her text without emoji (an emoji is never read nor evaluated). */
export function buildReadAloudRequest(writtenSpeech: string): OpenAnswerRequest {
  return {
    question: READ_ALOUD_QUESTION,
    suggestedAnswer: withoutEmoji(writtenSpeech).trim().slice(0, READ_ALOUD_MAXIMUM_REFERENCE_CHARACTERS),
    noteForModel: READ_ALOUD_NOTE_FOR_MODEL,
  };
}

/** The button appears only for a speech with readAloud, and only once her text has been checked. */
export function offersReadAloud(form: WritingForm | undefined, checkPhase: WritingCheckState['phase'], writtenSpeech: string): boolean {
  return form?.kind === 'speech' && form.readAloud && (checkPhase === 'feedback' || checkPhase === 'selfConfirmed') && /\p{L}/u.test(withoutEmoji(writtenSpeech));
}
