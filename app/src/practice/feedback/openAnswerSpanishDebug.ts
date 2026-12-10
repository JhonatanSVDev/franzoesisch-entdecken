/**
 * Spanish debug translations for the FIXED German messages the Worker can return for card 3.
 * The translation is done here in the app — never by the language model. Free-form model text
 * has no translation and is shown as such in the debug line.
 */
const FIXED_WORKER_MESSAGE_TRANSLATIONS: Readonly<Record<string, string>> = {
  'Gut zugehört – genau das war die Frage!': '¡Bien escuchado! Esa era justo la pregunta.',
  'Gut gemacht – du hast auf die Frage geantwortet!': '¡Bien hecho! Has respondido a la pregunta.',
  'Schön, dass du etwas auf Französisch gesagt hast!': '¡Qué bien que hayas dicho algo en francés!',
  'Schön, dass du auf Französisch geantwortet hast! Jedes Sprechen bringt dich weiter.':
    '¡Qué bien que hayas respondido en francés! Cada vez que hablas avanzas.',
  'Schön, dass du auf Französisch geschrieben hast! Jeder Text bringt dich weiter.': '¡Qué bien que hayas escrito en francés! Cada texto te hace avanzar.',
  'Ich habe dich leider nicht gut gehört. Versuch es gern noch einmal – ganz in Ruhe!':
    'Por desgracia no te he oído bien. Inténtalo otra vez, con calma.',
};

/** German hint shown above the worker's example answer (fixed text, so it has a fixed translation). */
export const OWN_WORDS_HINT_GERMAN = 'Antworte gern mit eigenen Worten, zum Beispiel:';
export const OWN_WORDS_HINT_SPANISH = 'Responde con tus propias palabras, por ejemplo:';

export const FREE_MODEL_TEXT_MARKER = '(texto libre del modelo, sin traducción fija)';

export function translateOpenAnswerMessageForDebug(germanMessage: string): string | null {
  return FIXED_WORKER_MESSAGE_TRANSLATIONS[germanMessage.trim()] ?? null;
}
