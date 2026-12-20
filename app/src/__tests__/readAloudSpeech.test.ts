import { MAXIMUM_RECORDING_MILLISECONDS, READ_ALOUD_MAXIMUM_RECORDING_MILLISECONDS } from '../audio/recordingLimits';
import { openAnswerTextFields } from '../api/workerClient';
import { buildReadAloudRequest, offersReadAloud, READ_ALOUD_MAXIMUM_REFERENCE_CHARACTERS, READ_ALOUD_NOTE_FOR_MODEL, READ_ALOUD_QUESTION } from '../lesson/readAloud';

const SPEECH_FORM = { kind: 'speech', readAloud: true } as const;
const WRITTEN_SPEECH = 'Chers voisins, chers amis,\nQuand je suis arrivée à Lyon, je ne connaissais personne. Merci pour tout ! 👑';

describe('«Lies deine Rede vor!» (Ep. 12)', () => {
  it('sends her own text, without emoji, as the flexible reference to /assess-open', () => {
    const readAloudRequest = buildReadAloudRequest(WRITTEN_SPEECH);
    expect(readAloudRequest.suggestedAnswer).toBe('Chers voisins, chers amis,\nQuand je suis arrivée à Lyon, je ne connaissais personne. Merci pour tout !');
    expect(readAloudRequest.question).toBe(READ_ALOUD_QUESTION);
    expect(openAnswerTextFields(readAloudRequest)).toEqual({ question: READ_ALOUD_QUESTION, suggestedAnswer: readAloudRequest.suggestedAnswer, noteForModel: READ_ALOUD_NOTE_FOR_MODEL });
  });

  it('stays within the Worker limits: note up to 400 characters, reference up to 600', () => {
    expect(READ_ALOUD_NOTE_FOR_MODEL.length).toBeLessThanOrEqual(400);
    expect(READ_ALOUD_MAXIMUM_REFERENCE_CHARACTERS).toBe(600);
    expect(buildReadAloudRequest('Merci ! '.repeat(120)).suggestedAnswer.length).toBeLessThanOrEqual(600);
  });

  it('is offered only for a speech with readAloud, after her text was checked online or by herself', () => {
    expect(offersReadAloud(SPEECH_FORM, 'feedback', WRITTEN_SPEECH)).toBe(true);
    expect(offersReadAloud(SPEECH_FORM, 'selfConfirmed', WRITTEN_SPEECH)).toBe(true);
    expect(offersReadAloud(SPEECH_FORM, 'writing', WRITTEN_SPEECH)).toBe(false);
    expect(offersReadAloud(SPEECH_FORM, 'checking', WRITTEN_SPEECH)).toBe(false);
    expect(offersReadAloud(SPEECH_FORM, 'comparison', WRITTEN_SPEECH)).toBe(false);
    expect(offersReadAloud({ kind: 'speech', readAloud: false }, 'feedback', WRITTEN_SPEECH)).toBe(false);
    expect(offersReadAloud({ kind: 'diary' }, 'feedback', WRITTEN_SPEECH)).toBe(false);
    expect(offersReadAloud(undefined, 'feedback', WRITTEN_SPEECH)).toBe(false);
    expect(offersReadAloud(SPEECH_FORM, 'feedback', ' 👑 ')).toBe(false);
  });

  it('may record up to 30 s, only there, and stops before the Worker limit of 30 s', () => {
    expect(MAXIMUM_RECORDING_MILLISECONDS).toBe(15_000);
    expect(READ_ALOUD_MAXIMUM_RECORDING_MILLISECONDS).toBeGreaterThan(25_000);
    expect(READ_ALOUD_MAXIMUM_RECORDING_MILLISECONDS).toBeLessThan(30_000);
  });
});
