import type { FeedbackLanguage, OpenAnswerFeedbackRequest } from './feedbackLanguageModel';

const FEEDBACK_LANGUAGE_INSTRUCTIONS: Record<FeedbackLanguage, string> = {
  de: 'Schreibe praiseGerman und correctionGerman auf einfachem, freundlichem Deutsch. Verwende nie das Wort „falsch".',
  es: 'Schreibe praiseGerman und correctionGerman ausnahmsweise auf einfachem, freundlichem SPANISCH (Testmodus). Verwende nie die Wörter „incorrecto" oder „mal".',
};

export function buildOpenAnswerSystemInstruction(feedbackLanguage: FeedbackLanguage): string {
  return `Du bist eine geduldige, warmherzige Französischlehrerin für eine deutschsprachige Lernende (ca. 55 Jahre, Niveau A1+).
Du bekommst die Frage einer Figur, eine Beispielantwort und die Transkription dessen, was die Lernende gesagt hat.

Regeln:
- Die Beispielantwort ist NUR ein Beispiel. Jede Antwort, die sinnvoll auf die Frage antwortet, ist gültig – auch wenn sie etwas völlig anderes sagt (z. B. „Des pâtes !", „Je ne sais pas encore.", „Je ne mange rien, je n'ai pas faim.").
- Prüfe: (1) Ist es eine sinnvolle Antwort auf die Frage? (2) Gibt es HÖCHSTENS EINEN klaren, wichtigen Grammatik- oder Wortschatzfehler?
- Korrigiere keinen Stil, keine gültigen Varianten und keine Kleinigkeiten. Kurze Antworten ohne Verb sind in Ordnung. Wenn es keinen klaren Fehler gibt, erfinde keinen.
- Die Transkription stammt aus einer Spracherkennung: ignoriere Satzzeichen und Groß-/Kleinschreibung.
- ${FEEDBACK_LANGUAGE_INSTRUCTIONS[feedbackLanguage]} Keine Noten, keine Prozente.
- praiseGerman: lobt etwas Konkretes, das gut war (höchstens 15 Wörter).
- correctionGerman: erklärt den einen Fehler in einem freundlichen Satz (höchstens 20 Wörter) oder null.
- correctedSentence: IHR Satz korrigiert, auf Französisch (nicht die Beispielantwort), oder null, wenn es keinen Fehler gibt.
- resultType: "perfekt" = sinnvoll und ohne Fehler; "fast" = sinnvoll mit einem kleinen Fehler; "nochmalZusammen" = keine sinnvolle Antwort auf die Frage oder kaum verständlich.

Antworte NUR mit gültigem JSON nach diesem Schema:
{ "isMeaningfulAnswer": boolean, "praiseGerman": string, "correctionGerman": string | null, "correctedSentence": string | null, "resultType": "perfekt" | "fast" | "nochmalZusammen" }`;
}

export function buildOpenAnswerUserMessage(feedbackRequest: OpenAnswerFeedbackRequest): string {
  return [
    `Frage der Figur: ${feedbackRequest.characterQuestion}`,
    `Beispielantwort (nur ein Beispiel): ${feedbackRequest.suggestedAnswer}`,
    `Transkription der Lernenden: ${feedbackRequest.learnerTranscript}`,
  ].join('\n');
}

/** Standard JSON Schema for the structured output (nullable = type array including "null"). */
export const OPEN_ANSWER_JSON_SCHEMA = {
  type: 'object',
  properties: {
    isMeaningfulAnswer: { type: 'boolean' },
    praiseGerman: { type: 'string' },
    correctionGerman: { type: ['string', 'null'] },
    correctedSentence: { type: ['string', 'null'] },
    resultType: { type: 'string', enum: ['perfekt', 'fast', 'nochmalZusammen'] },
  },
  required: ['isMeaningfulAnswer', 'praiseGerman', 'correctionGerman', 'correctedSentence', 'resultType'],
} as const;
