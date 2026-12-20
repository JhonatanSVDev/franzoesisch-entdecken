import { readFileSync } from 'fs';
import { join } from 'path';
import { openAnswerTextFields } from '../api/workerClient';
import { debugModeAtStartup, isDebugPanelShown, settingsAtStartup, spanishDebugRequestFields } from '../debug/debugVisibility';
import { REDACTED_TEXT, redactSecretsForDebug } from '../debug/redactSecrets';
import { buildSharedDebugEntryText } from '../debug/sharedDebugEntry';
import { translateMessageForDebug } from '../debug/spanishDebugTexts';
import { FREE_MODEL_TEXT_MARKER } from '../practice/feedback/openAnswerSpanishDebug';
import { buildWritingAssessmentRequest } from '../lesson/writingCheck';
import { DEFAULT_APP_SETTINGS } from '../persistence/settingsRepository';
import { askToResetProgress, type ConfirmationButton } from '../settings/resetProgressConfirmation';

const FAKE_SHARED_TOKEN = 'fake-shared-token-1234567890';

describe('test mode in the release APK', () => {
  it('the release APK always starts with the test mode off, even if it was on last time', () => {
    expect(debugModeAtStartup(true, true)).toBe(false);
    expect(debugModeAtStartup(false, true)).toBe(false);
    const storedSettings = { ...DEFAULT_APP_SETTINGS, isDebugModeEnabled: true, debugDayOffset: 3 };
    expect(settingsAtStartup(storedSettings, true)).toEqual({ ...storedSettings, isDebugModeEnabled: false });
  });

  it('the development build keeps the stored test mode', () => {
    expect(debugModeAtStartup(true, false)).toBe(true);
    expect(settingsAtStartup({ ...DEFAULT_APP_SETTINGS, isDebugModeEnabled: true }, false).isDebugModeEnabled).toBe(true);
  });

  it('release: the panel only appears in the settings while the test mode is on', () => {
    expect(isDebugPanelShown('settings', true, true)).toBe(true);
    expect(isDebugPanelShown('home', true, true)).toBe(false);
    expect(isDebugPanelShown('practice', true, true)).toBe(false);
    for (const location of ['settings', 'home', 'practice'] as const) {
      expect(isDebugPanelShown(location, false, true)).toBe(false);
      expect(isDebugPanelShown(location, false, false)).toBe(false);
      expect(isDebugPanelShown(location, true, false)).toBe(true);
    }
  });

  it('«Share full JSON» stays available and never contains the token or a key', () => {
    const sharedText = buildSharedDebugEntryText(
      {
        entryId: 1,
        timestamp: '2026-12-19T10:00:00.000Z',
        cardName: 'Freie Antwort · online',
        usedMode: 'online',
        latencyMilliseconds: 812,
        succeeded: false,
        errorText: `httpError: 401 bad token ${FAKE_SHARED_TOKEN}`,
        rawResponseBody: { praiseGerman: 'Gut!', headers: { Authorization: `Bearer ${FAKE_SHARED_TOKEN}` } },
        additionalInfo: { apiKey: 'abc', appSharedToken: 'xyz', languageModelProvider: 'gemini' },
      },
      [FAKE_SHARED_TOKEN],
    );
    expect(sharedText).not.toContain(FAKE_SHARED_TOKEN);
    expect(sharedText).not.toContain('"abc"');
    expect(sharedText).not.toContain('"xyz"');
    expect(sharedText).toContain(REDACTED_TEXT);
    expect(sharedText).toContain('Gut!');
    expect(sharedText).toContain('gemini');
  });

  it('the redaction ignores an empty secret (no token configured)', () => {
    expect(redactSecretsForDebug({ note: 'plain text' }, [''])).toEqual({ note: 'plain text' });
  });

  it('the panel labels are not Spanish and the app never puts the token into source labels', () => {
    const panelSource = readFileSync(join(__dirname, '..', 'debug', 'DebugPanel.tsx'), 'utf8');
    const labelSource = readFileSync(join(__dirname, '..', 'debug', 'debugPanelLabels.ts'), 'utf8');
    expect(panelSource).not.toMatch(/'sí'|spanishDebugLabels/);
    expect(labelSource).not.toMatch(/[¿¡ñ]|Compartir|Sin entradas|solo pruebas/);
    expect(panelSource).not.toContain('EXPO_PUBLIC_APP_SHARED_TOKEN');
  });
});

describe('Spanish translation of the AI feedback: asked from the model only in the test mode', () => {
  const schreiben = { id: 's1', taskGerman: 'Antworte Claire.', modelAnswers: ['Oui !'] } as unknown as Parameters<typeof buildWritingAssessmentRequest>[0];

  it('no flag without the test mode, the flag with it (spoken and written answers)', () => {
    expect(spanishDebugRequestFields(false)).toEqual({});
    expect(spanishDebugRequestFields(true)).toEqual({ includeSpanishDebug: true });

    const openRequest = { question: 'Qu’est-ce que tu manges ?', suggestedAnswer: 'Des pâtes.' };
    expect(openAnswerTextFields({ ...openRequest, ...spanishDebugRequestFields(false) })).not.toHaveProperty('includeSpanishDebug');
    expect(openAnswerTextFields({ ...openRequest, ...spanishDebugRequestFields(true) }).includeSpanishDebug).toBe('1');

    expect(buildWritingAssessmentRequest(schreiben, 'Oui, à demain !', 'normal', false)).not.toHaveProperty('includeSpanishDebug');
    expect(buildWritingAssessmentRequest(schreiben, 'Oui, à demain !', 'normal', true).includeSpanishDebug).toBe(true);
  });

  it('shows the model translation for free model text; fixed texts keep their own translation', () => {
    const modelTranslations = { 'Sehr schön, du sagst klar, was du isst!': '¡Muy bien, dices claramente lo que comes!' };
    expect(translateMessageForDebug('Sehr schön, du sagst klar, was du isst!', null, modelTranslations)).toBe('¡Muy bien, dices claramente lo que comes!');
    expect(translateMessageForDebug('Sehr schön, du sagst klar, was du isst!')).toBe(FREE_MODEL_TEXT_MARKER);
    expect(translateMessageForDebug('Gut zugehört – genau das war die Frage!', null, { 'Gut zugehört – genau das war die Frage!': 'otra' })).toBe(
      '¡Bien escuchado! Esa era justo la pregunta.',
    );
  });
});

describe('«Fortschritt zurücksetzen» asks first, in German', () => {
  it('nothing is reset unless she presses «Zurücksetzen»', () => {
    const shownAlerts: { titleText: string; messageText: string; buttons: ConfirmationButton[] }[] = [];
    const resetProgress = jest.fn();
    askToResetProgress((titleText, messageText, buttons) => shownAlerts.push({ titleText, messageText, buttons }), resetProgress);

    expect(resetProgress).not.toHaveBeenCalled();
    expect(shownAlerts).toHaveLength(1);
    const [confirmation] = shownAlerts;
    expect(confirmation?.titleText).toBe('Fortschritt zurücksetzen?');
    expect(confirmation?.messageText).toMatch(/Lektionen/);
    expect(confirmation?.buttons.map((button) => [button.text, button.style])).toEqual([
      ['Abbrechen', 'cancel'],
      ['Zurücksetzen', 'destructive'],
    ]);
    confirmation?.buttons[0]?.onPress?.();
    expect(resetProgress).not.toHaveBeenCalled();
    confirmation?.buttons[1]?.onPress?.();
    expect(resetProgress).toHaveBeenCalledTimes(1);
  });
});
