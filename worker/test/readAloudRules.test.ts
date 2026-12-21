import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FeedbackLanguageModel, OpenAnswerFeedback, OpenAnswerFeedbackRequest, ProviderFeedbackResult } from '../src/languageModels/feedbackLanguageModel';
import { buildOpenAnswerUserMessage } from '../src/languageModels/openAnswerPrompt';
import { assessOpenAnswerWithSafetyRules } from '../src/languageModels/openAnswerSafetyRules';
import {
  applyReadAloudRules,
  correctionOnlyChangesSpelling,
  DEFAULT_READ_ALOUD_MINIMUM_SIMILARITY,
  isReadAloudRequest,
  parseMinimumSimilarity,
  READ_ALOUD_NOT_UNDERSTOOD_PRAISE,
  READ_ALOUD_PROVIDER_TIMEOUT_MILLISECONDS,
  READ_ALOUD_QUESTION,
  readingSimilarity,
  rephraseAsAchteAuf,
  toSoundWords,
} from '../src/languageModels/readAloudRules';
import { answerStep, InMemoryUsageStore, ScriptedLanguageModel } from './testDoubles';

/** The speech built from the blocks in the 1.3.0 demo (Ep. 12 L2). */
const WRITTEN_SPEECH = "Chers voisins, chers amis, Quand je suis arrivée, je ne connaissais personne Je suis tellement contente que vous soyez là Merci pour tout !";
/** What Azure heard when Katrin's speech was read aloud in the demo. */
const GOOD_READING =
  "Bons. Chers voisins, chers amis. Quand je suis arrivé, je ne connaissais personne. Aujourd'hui, j'ai l'impression d'avoir une famille à Lyon. Merci pour tout. C'est dommage que je parte. Mais je reviendrai, c'est promis.";
/** What Azure made of a silent recording with background noise in the demo. */
const NOISE_READING = "Il sera coordonné en vidéo of the eous of the applications. Le Mec a vraiment beau dans Everything's Walking à ce spectacle pour établir.";

const readAloudRequest = (learnerTranscript: string): OpenAnswerFeedbackRequest => ({
  characterQuestion: READ_ALOUD_QUESTION,
  suggestedAnswer: WRITTEN_SPEECH,
  learnerTranscript,
  readAloud: { minimumSimilarity: DEFAULT_READ_ALOUD_MINIMUM_SIMILARITY },
});

const feedbackWith = (overrides: Partial<OpenAnswerFeedback>): OpenAnswerFeedback => ({
  isMeaningfulAnswer: true,
  praiseGerman: 'Deine Rede ist toll!',
  correctionGerman: null,
  correctedSentence: null,
  resultType: 'perfekt',
  exampleSuggestion: null,
  ...overrides,
});

describe('read aloud: compared by sound, not by spelling', () => {
  it('hears «arrivé» and «arrivée» as the same word, like all endings that sound alike', () => {
    expect(toSoundWords('arrivé')).toEqual(toSoundWords('arrivée'));
    expect(toSoundWords('arrivés arrivées parler parlez')).toEqual(toSoundWords('arrivé arrivé parlé parlé'));
    expect(toSoundWords('je connaissais il connaissait ils connaissaient')).toEqual(toSoundWords('je connaissait il connaissaient ils connaissais'));
  });

  it('keeps words apart that really sound different', () => {
    expect(toSoundWords('arrive')).not.toEqual(toSoundWords('arrivé'));
    expect(toSoundWords('la mer')).not.toEqual(toSoundWords('la mé'));
    expect(toSoundWords('grand')).not.toEqual(toSoundWords('grande'));
  });

  it('drops the demo correction „Du sollst arrivée statt arrivé sagen“ (arrivé ↔ arrivée)', () => {
    const modelFeedback = feedbackWith({
      correctionGerman: "Du sollst 'arrivée' statt 'arrivé' sagen",
      correctedSentence: '„Quand je suis arrivée, je ne connaissais personne“',
      resultType: 'fast',
    });
    expect(correctionOnlyChangesSpelling(GOOD_READING, modelFeedback.correctedSentence, modelFeedback.correctionGerman)).toBe(true);
    expect(applyReadAloudRules(modelFeedback, readAloudRequest(GOOD_READING))).toEqual(feedbackWith({}));
  });

  it('also drops a spelling-only correction when the corrected sentence differs elsewhere', () => {
    expect(correctionOnlyChangesSpelling('je suis arrivé hier', 'Je suis arrivée hier soir.', '„arrivée“ statt „arrivé“')).toBe(true);
  });

  it('keeps a correction that changes what she says, worded «Achte auf …»', () => {
    const modelFeedback = feedbackWith({ correctionGerman: 'Du sollst „je suis“ statt „je es“ sagen.', correctedSentence: 'Quand je suis arrivée', resultType: 'fast' });
    expect(applyReadAloudRules(modelFeedback, readAloudRequest('quand je es arrivée'))).toEqual({ ...modelFeedback, correctionGerman: 'Achte auf „je suis“ statt „je es“.' });
  });

  it('rephrases «Du sollst / Du solltest … sagen» and leaves other wording alone', () => {
    expect(rephraseAsAchteAuf('Du solltest „la famille“ sagen.')).toBe('Achte auf „la famille“.');
    expect(rephraseAsAchteAuf('Achte auf „je suis“.')).toBe('Achte auf „je suis“.');
    expect(rephraseAsAchteAuf('Hier fehlt der Artikel „la“.')).toBe('Hier fehlt der Artikel „la“.');
  });

  it('tells the model to compare by sound and to write «Achte auf …»', () => {
    const userMessage = buildOpenAnswerUserMessage(readAloudRequest(GOOD_READING));
    expect(userMessage).toContain('compare by SOUND');
    expect(userMessage).toContain('-é/-ée/-és/-ées, -ais/-ait/-aient, -er/-ez');
    expect(userMessage).toContain('Achte auf');
    expect(buildOpenAnswerUserMessage({ ...readAloudRequest(GOOD_READING), readAloud: undefined })).not.toContain('compare by SOUND');
  });
});

describe('read aloud: a transcript that hardly resembles her text is not evaluated', () => {
  it('measures the similarity by sound', () => {
    // The demo reading also contains sentences that are not in her text, and is still well above the threshold.
    expect(readingSimilarity(GOOD_READING, WRITTEN_SPEECH)).toBeGreaterThan(DEFAULT_READ_ALOUD_MINIMUM_SIMILARITY + 0.1);
    expect(readingSimilarity(NOISE_READING, WRITTEN_SPEECH)).toBeLessThan(0.15);
    expect(readingSimilarity(WRITTEN_SPEECH.replace('arrivée', 'arrivé'), WRITTEN_SPEECH)).toBe(1);
  });

  it('answers the noise of the demo with the fixed template, without asking the model', async () => {
    const languageModel = new ScriptedLanguageModel('workersAi', []);
    const outcome = await assessOpenAnswerWithSafetyRules([{ languageModel, dailyRequestLimit: null }], readAloudRequest(NOISE_READING), { usageStore: new InMemoryUsageStore() });
    expect(languageModel.receivedPrompts).toHaveLength(0);
    expect(outcome.languageModelProvider).toBe('rules');
    expect(outcome.feedback).toEqual({
      isMeaningfulAnswer: false,
      praiseGerman: READ_ALOUD_NOT_UNDERSTOOD_PRAISE,
      correctionGerman: null,
      correctedSentence: null,
      resultType: 'nochmalZusammen',
      exampleSuggestion: null,
    });
    expect(READ_ALOUD_NOT_UNDERSTOOD_PRAISE).toBe('Ich habe dich nicht gut verstanden – versuch es noch einmal.');
  });

  it('evaluates a good reading with the model and removes its spelling-only correction', async () => {
    const languageModel = new ScriptedLanguageModel('workersAi', [
      answerStep({
        isMeaningfulAnswer: true,
        praiseGerman: 'Deine Rede ist toll!',
        correctionGerman: "Du sollst 'arrivée' statt 'arrivé' sagen",
        correctedSentence: 'Quand je suis arrivée, je ne connaissais personne',
        resultType: 'fast',
      }),
    ]);
    const outcome = await assessOpenAnswerWithSafetyRules([{ languageModel, dailyRequestLimit: null }], readAloudRequest(GOOD_READING), { usageStore: new InMemoryUsageStore() });
    expect(languageModel.receivedPrompts).toHaveLength(1);
    expect(outcome.feedback).toMatchObject({ resultType: 'perfekt', correctionGerman: null, correctedSentence: null });
  });

  it('uses a configurable threshold', () => {
    expect(parseMinimumSimilarity('0.5')).toBe(0.5);
    expect(parseMinimumSimilarity(undefined)).toBe(DEFAULT_READ_ALOUD_MINIMUM_SIMILARITY);
    expect(parseMinimumSimilarity('viel')).toBe(DEFAULT_READ_ALOUD_MINIMUM_SIMILARITY);
    expect(parseMinimumSimilarity('2')).toBe(DEFAULT_READ_ALOUD_MINIMUM_SIMILARITY);
  });

  it('recognises a reading by the readAloud field or by the fixed question of the app', () => {
    expect(isReadAloudRequest({ question: READ_ALOUD_QUESTION })).toBe(true);
    expect(isReadAloudRequest({ question: 'Claire : Ça va ?', readAloud: '1' })).toBe(true);
    expect(isReadAloudRequest({ question: 'Claire : Ça va ?' })).toBe(false);
  });

  it('leaves ordinary open answers exactly as before', async () => {
    const languageModel = new ScriptedLanguageModel('workersAi', [
      answerStep({ isMeaningfulAnswer: true, praiseGerman: 'Gut!', correctionGerman: 'Du sollst „arrivée“ sagen.', correctedSentence: 'Je suis arrivée.', resultType: 'fast' }),
    ]);
    const outcome = await assessOpenAnswerWithSafetyRules(
      [{ languageModel, dailyRequestLimit: null }],
      { characterQuestion: 'Claire : Tu es là depuis quand ?', suggestedAnswer: 'Je suis arrivée hier.', learnerTranscript: 'je suis arrivé hier' },
      { usageStore: new InMemoryUsageStore() },
    );
    expect(outcome.feedback.correctionGerman).toBe('Du sollst „arrivée“ sagen.');
  });
});

/** Answers like Workers AI with a whole speech in the demo: correct, but only after 5 s. */
class SlowLanguageModel implements FeedbackLanguageModel {
  readonly providerName = 'workersAi';
  async generateFeedback(): Promise<ProviderFeedbackResult> {
    await new Promise((resolve) => setTimeout(resolve, 5000));
    return {
      rawFeedback: { isMeaningfulAnswer: true, praiseGerman: 'Deine Rede klingt toll!', correctionGerman: null, correctedSentence: null, resultType: 'perfekt' },
      tokenUsage: { inputTokens: 400, outputTokens: 40 },
    };
  }
}

describe('read aloud: the model gets more time for a whole speech', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  const assessWithFakeClock = async (feedbackRequest: OpenAnswerFeedbackRequest) => {
    vi.useFakeTimers();
    const pendingOutcome = assessOpenAnswerWithSafetyRules([{ languageModel: new SlowLanguageModel(), dailyRequestLimit: null }], feedbackRequest, {
      usageStore: new InMemoryUsageStore(),
      retryDelayMilliseconds: 1,
    });
    await vi.advanceTimersByTimeAsync(7000);
    return pendingOutcome;
  };

  it('waits up to 6 s for the model, so a 5 s answer is not replaced by the neutral one (demo of 1.3.1)', async () => {
    expect(READ_ALOUD_PROVIDER_TIMEOUT_MILLISECONDS).toBe(6000);
    const outcome = await assessWithFakeClock(readAloudRequest(GOOD_READING));
    expect(outcome.usedFallbackFeedback).toBe(false);
    expect(outcome.feedback).toMatchObject({ resultType: 'perfekt', praiseGerman: 'Deine Rede klingt toll!' });
  });

  it('keeps the usual 4 s for ordinary open answers', async () => {
    const outcome = await assessWithFakeClock({ characterQuestion: 'Claire : Ça va ?', suggestedAnswer: 'Ça va bien, merci.', learnerTranscript: 'ça va bien merci' });
    expect(outcome.usedFallbackFeedback).toBe(true);
    expect(outcome.providerFailures[0]?.reason).toMatch(/timeout after 4000 ms/);
  });
});
