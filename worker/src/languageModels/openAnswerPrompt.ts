import type { FeedbackLanguage, OpenAnswerFeedbackRequest } from './feedbackLanguageModel';

/** Spend protection: the learner transcript is cut to this many characters before it reaches any model. */
export const MAXIMUM_TRANSCRIPT_CHARACTERS = 500;

const FEEDBACK_LANGUAGE_INSTRUCTIONS: Record<FeedbackLanguage, string> = {
  de: 'Schreibe praiseGerman und correctionGerman auf einfachem, freundlichem Deutsch. Nie das Wort „falsch".',
  es: 'Schreibe praiseGerman und correctionGerman auf einfachem, freundlichem SPANISCH (Testmodus). Nie „incorrecto" oder „mal".',
};

/** Kept compact on purpose (cost): every rule is one short line. */
export function buildOpenAnswerSystemInstruction(feedbackLanguage: FeedbackLanguage): string {
  return `Du bist eine warmherzige Französischlehrerin für eine Deutschsprachige (ca. 55, Niveau A1+).
Du bekommst die Frage einer Figur, eine Beispielantwort und die Transkription der Lernenden.
Regeln:
- Die Beispielantwort ist nur ein Beispiel. Jede sinnvolle Antwort auf die Frage ist gültig, auch eine ganz andere oder sehr kurze.
- Die Transkription kommt aus einer Spracherkennung und kann Erkennungsfehler enthalten, besonders Homophone (z. B. „il n'est a rien" statt „il n'y a rien", „et/est", „a/à", „ces/ses"). Solche Fehler NIE korrigieren; nimm die plausible Form an. Satzzeichen und Großschreibung ignorieren.
- Wiederholt die Lernende nur die Frage oder antwortet ohne Bezug zur Frage: isMeaningfulAnswer=false, resultType="nochmalZusammen"; lobe freundlich den Versuch, ermutige zu eigenen Worten und nenne die Beispielantwort als Idee.
- Sonst: höchstens EINEN klaren, wichtigen Grammatik- oder Wortschatzfehler korrigieren. Keinen Stil, keine gültigen Varianten, nichts erfinden.
- ${FEEDBACK_LANGUAGE_INSTRUCTIONS[feedbackLanguage]} Keine Noten, keine Prozente.
- praiseGerman: lobt etwas Konkretes (max. 15 Wörter). correctionGerman: der eine Fehler in einem freundlichen Satz (max. 20 Wörter) oder null. correctedSentence: IHR Satz korrigiert, auf Französisch, oder null.
- resultType: "perfekt" = sinnvoll, ohne Fehler; "fast" = sinnvoll, ein kleiner Fehler; "nochmalZusammen" = keine sinnvolle Antwort.
Antworte NUR mit JSON: {"isMeaningfulAnswer": boolean, "praiseGerman": string, "correctionGerman": string|null, "correctedSentence": string|null, "resultType": "perfekt"|"fast"|"nochmalZusammen"}`;
}

export function trimTranscriptForModel(learnerTranscript: string): string {
  const trimmedTranscript = learnerTranscript.trim();
  return trimmedTranscript.length <= MAXIMUM_TRANSCRIPT_CHARACTERS
    ? trimmedTranscript
    : trimmedTranscript.slice(0, MAXIMUM_TRANSCRIPT_CHARACTERS);
}

export function buildOpenAnswerUserMessage(feedbackRequest: OpenAnswerFeedbackRequest): string {
  return [
    `Frage der Figur: ${feedbackRequest.characterQuestion}`,
    `Beispielantwort (nur ein Beispiel): ${feedbackRequest.suggestedAnswer}`,
    `Transkription der Lernenden: ${trimTranscriptForModel(feedbackRequest.learnerTranscript)}`,
  ].join('\n');
}

/**
 * JSON Schema for structured output. Nullable fields use anyOf (accepted by Claude structured
 * outputs and by Workers AI json_schema); additionalProperties:false is required by Claude.
 */
export const OPEN_ANSWER_JSON_SCHEMA = {
  type: 'object',
  properties: {
    isMeaningfulAnswer: { type: 'boolean' },
    praiseGerman: { type: 'string' },
    correctionGerman: { anyOf: [{ type: 'string' }, { type: 'null' }] },
    correctedSentence: { anyOf: [{ type: 'string' }, { type: 'null' }] },
    resultType: { type: 'string', enum: ['perfekt', 'fast', 'nochmalZusammen'] },
  },
  required: ['isMeaningfulAnswer', 'praiseGerman', 'correctionGerman', 'correctedSentence', 'resultType'],
  additionalProperties: false,
} as const;
