// Feedback templates for guided speaking exercises (Nachsprechen, Katrins Satz).
// All 36 texts were reviewed by a native German speaker. See PRD, Anexo A.
// Placeholders: {goodWord}, {secondGoodWord}, {wordToImprove}.

export type FeedbackResultType = "perfekt" | "fast" | "nochmalZusammen" | "encourageToContinue";

export type FeedbackTemplateSubtype =
  | "perfekt"
  | "fastOneGoodWord" // 2A
  | "fastTwoGoodWords" // 2B
  | "nochmalZusammenWithGoodWord" // 3A
  | "nochmalZusammenWithoutWords" // 3B
  | "encourageAfterThirdAttempt"; // 4

export type EvaluationMode = "detailedOnline" | "basicOffline";

export interface FeedbackTemplate {
  templateNumber: number;
  subtype: FeedbackTemplateSubtype;
  text: string;
  // false = the text claims something about pronunciation or rhythm,
  // which the basic offline mode cannot evaluate.
  isAllowedInBasicOfflineMode: boolean;
}

export const feedbackTemplates: readonly FeedbackTemplate[] = [
  // Category 1: Perfekt
  { templateNumber: 1, subtype: "perfekt", isAllowedInBasicOfflineMode: false, text: "Perfekt! Das klang wirklich sehr französisch." },
  { templateNumber: 2, subtype: "perfekt", isAllowedInBasicOfflineMode: true, text: "Wunderbar! Jedes Wort war klar und deutlich." },
  { templateNumber: 3, subtype: "perfekt", isAllowedInBasicOfflineMode: false, text: "Klasse gemacht – Rhythmus und Aussprache haben genau gepasst." },
  { templateNumber: 4, subtype: "perfekt", isAllowedInBasicOfflineMode: true, text: "Sehr stark! Das hätte man in Lyon sofort verstanden." },
  { templateNumber: 5, subtype: "perfekt", isAllowedInBasicOfflineMode: true, text: "Ausgezeichnet! Man merkt, wie sicher der Satz schon sitzt." },
  { templateNumber: 6, subtype: "perfekt", isAllowedInBasicOfflineMode: false, text: "Ganz stark! Flüssig, klar und völlig natürlich." },
  { templateNumber: 7, subtype: "perfekt", isAllowedInBasicOfflineMode: false, text: "Bravo! Die Melodie des Satzes hast du super getroffen." },
  { templateNumber: 8, subtype: "perfekt", isAllowedInBasicOfflineMode: true, text: "Richtig gut! Genau so sagt man das im Alltag." },
  { templateNumber: 9, subtype: "perfekt", isAllowedInBasicOfflineMode: false, text: "Top! Dein Französisch klingt hier schon sehr entspannt." },
  { templateNumber: 10, subtype: "perfekt", isAllowedInBasicOfflineMode: true, text: "Hervorragend! Weiter genau so." },

  // Category 2A: Fast, one good word
  { templateNumber: 11, subtype: "fastOneGoodWord", isAllowedInBasicOfflineMode: true, text: "Sehr gut! ‚{goodWord}' war super. Hör dir ‚{wordToImprove}' noch einmal an – du schaffst das!" },
  { templateNumber: 12, subtype: "fastOneGoodWord", isAllowedInBasicOfflineMode: true, text: "Fast geschafft! ‚{goodWord}' klang schon richtig gut. Achte beim nächsten Mal noch kurz auf ‚{wordToImprove}'." },
  { templateNumber: 13, subtype: "fastOneGoodWord", isAllowedInBasicOfflineMode: true, text: "Schöner Versuch! ‚{goodWord}' hast du toll getroffen. Bei ‚{wordToImprove}' lohnt sich noch ein zweites Hinhören." },
  { templateNumber: 14, subtype: "fastOneGoodWord", isAllowedInBasicOfflineMode: true, text: "Das war schon sehr nah dran! ‚{goodWord}' saß perfekt, nur ‚{wordToImprove}' klang noch etwas unsicher." },
  { templateNumber: 15, subtype: "fastOneGoodWord", isAllowedInBasicOfflineMode: true, text: "Prima! Besonders ‚{goodWord}' war sehr deutlich. Hör dir ‚{wordToImprove}' noch einmal in Ruhe an." },
  { templateNumber: 16, subtype: "fastOneGoodWord", isAllowedInBasicOfflineMode: true, text: "Richtig guter Durchgang! ‚{goodWord}' hat super geklappt. Probier ‚{wordToImprove}' gleich noch einmal." },
  { templateNumber: 17, subtype: "fastOneGoodWord", isAllowedInBasicOfflineMode: true, text: "Stark! ‚{goodWord}' war glasklar. Mit einem kleinen Feinschliff bei ‚{wordToImprove}' ist der Satz perfekt." },
  { templateNumber: 18, subtype: "fastOneGoodWord", isAllowedInBasicOfflineMode: true, text: "Gefällt mir! ‚{goodWord}' war auf den Punkt. Schau dir noch kurz die Aussprache von ‚{wordToImprove}' an." },

  // Category 2B: Fast, two good words
  { templateNumber: 19, subtype: "fastTwoGoodWords", isAllowedInBasicOfflineMode: true, text: "Sehr gut! ‚{goodWord}' und ‚{secondGoodWord}' waren super. Hör dir ‚{wordToImprove}' noch einmal an – das klappt gleich!" },
  { templateNumber: 20, subtype: "fastTwoGoodWords", isAllowedInBasicOfflineMode: true, text: "Fast perfekt! ‚{goodWord}' und ‚{secondGoodWord}' klangen richtig gut. Nur ‚{wordToImprove}' braucht noch einen kleinen Anlauf." },
  { templateNumber: 21, subtype: "fastTwoGoodWords", isAllowedInBasicOfflineMode: true, text: "Klasse! ‚{goodWord}' und ‚{secondGoodWord}' hast du sicher gesagt. Hör dir ‚{wordToImprove}' noch einmal langsam an." },
  { templateNumber: 22, subtype: "fastTwoGoodWords", isAllowedInBasicOfflineMode: true, text: "Schon sehr flüssig! ‚{goodWord}' und ‚{secondGoodWord}' haben gepasst – bei ‚{wordToImprove}' kannst du noch etwas nachschärfen." },

  // Category 3A: Nochmal zusammen, at least one clear word
  { templateNumber: 23, subtype: "nochmalZusammenWithGoodWord", isAllowedInBasicOfflineMode: true, text: "Guter Anfang! ‚{goodWord}' war schon klar. Lass uns den Satz noch einmal langsam zusammen anhören." },
  { templateNumber: 24, subtype: "nochmalZusammenWithGoodWord", isAllowedInBasicOfflineMode: true, text: "Der Einstieg ist gemacht – ‚{goodWord}' hat man gut verstanden. Hör dir den ganzen Satz noch einmal in Ruhe an." },
  { templateNumber: 25, subtype: "nochmalZusammenWithGoodWord", isAllowedInBasicOfflineMode: true, text: "Schön, dass du es direkt probiert hast! ‚{goodWord}' war bereits dabei. Wir hören uns den Satz noch einmal gemeinsam an." },
  { templateNumber: 26, subtype: "nochmalZusammenWithGoodWord", isAllowedInBasicOfflineMode: true, text: "Ein guter erster Schritt: ‚{goodWord}' klang schon richtig. Versuch es gleich noch einmal nach dem langsamen Beispiel." },
  { templateNumber: 27, subtype: "nochmalZusammenWithGoodWord", isAllowedInBasicOfflineMode: true, text: "Prima Anfang mit ‚{goodWord}'! Beim nächsten Versuch nehmen wir den Rest des Satzes Stück für Stück mit." },
  { templateNumber: 28, subtype: "nochmalZusammenWithGoodWord", isAllowedInBasicOfflineMode: true, text: "‚{goodWord}' war schon gut zu erkennen. Hör dir den Satz noch einmal langsam an und sprich ihn entspannt nach." },

  // Category 3B: Nochmal zusammen, no word recognized
  { templateNumber: 29, subtype: "nochmalZusammenWithoutWords", isAllowedInBasicOfflineMode: true, text: "Kein Problem – manchmal braucht ein Satz erst einmal ein zweites Hinhören. Hör ihn dir noch einmal langsam an." },
  { templateNumber: 30, subtype: "nochmalZusammenWithoutWords", isAllowedInBasicOfflineMode: true, text: "Alles gut! Lass uns den Satz erst noch einmal in Ruhe anhören und dann ganz entspannt wiederholen." },
  { templateNumber: 31, subtype: "nochmalZusammenWithoutWords", isAllowedInBasicOfflineMode: true, text: "Das war akustisch noch schwer zu verstehen. Hör dir das Beispiel noch einmal langsam an und sprich es dann in deinem Tempo nach." },
  { templateNumber: 32, subtype: "nochmalZusammenWithoutWords", isAllowedInBasicOfflineMode: true, text: "Neue Sätze brauchen oft zwei Anläufe. Hör noch einmal genau auf die Sprachmelodie und probier es dann erneut." },

  // Category 4: Encourage to continue after the third attempt
  { templateNumber: 33, subtype: "encourageAfterThirdAttempt", isAllowedInBasicOfflineMode: true, text: "Super Einsatz! Du hast den Satz mehrfach aktiv geübt – genau so festigt sich die Aussprache. Geh gerne weiter, wenn du möchtest." },
  { templateNumber: 34, subtype: "encourageAfterThirdAttempt", isAllowedInBasicOfflineMode: true, text: "Drei Anläufe sind schon richtig gutes Training für das Sprachgefühl. Du kannst jetzt entspannt weitermachen oder es später noch einmal probieren." },
  { templateNumber: 35, subtype: "encourageAfterThirdAttempt", isAllowedInBasicOfflineMode: true, text: "Klasse durchgehalten! Jedes laute Mitsprechen hilft. Wenn du bereit bist, gehen wir direkt zum nächsten Schritt." },
  { templateNumber: 36, subtype: "encourageAfterThirdAttempt", isAllowedInBasicOfflineMode: true, text: "Sehr gut geübt! Der Satz wird dir in den nächsten Lektionen noch einmal begegnen – geh jetzt gerne weiter." },
];

// Words never used as {goodWord}: articles and other very short function words.
const wordsNeverPraised = new Set(["le", "la", "les", "l", "un", "une", "des", "de", "du", "d", "et", "à", "au", "en", "y", "s", "il", "je", "tu", "on"]);

export interface ScoredWord {
  text: string;
  accuracyScore: number; // 0–100; in basic offline mode: 100 if recognized, 0 if not
}

export interface FeedbackSelectionInput {
  resultType: Exclude<FeedbackResultType, "encourageToContinue">;
  evaluationMode: EvaluationMode;
  attemptNumber: number; // 1-based
  correctlySpokenWords: ScoredWord[];
  wordToImprove: string | null;
  lastUsedTemplateNumber: number | null;
}

export interface SelectedFeedback {
  templateNumber: number;
  message: string;
  showContinueButton: boolean;
}

function pickWordsWorthPraising(correctlySpokenWords: ScoredWord[]): string[] {
  return correctlySpokenWords
    .filter((scoredWord) => {
      const normalizedWord = scoredWord.text.toLowerCase().replace(/[^\p{L}]/gu, "");
      return normalizedWord.length > 2 && !wordsNeverPraised.has(normalizedWord);
    })
    .sort((firstWord, secondWord) => secondWord.accuracyScore - firstWord.accuracyScore)
    .map((scoredWord) => scoredWord.text);
}

function chooseSubtype(input: FeedbackSelectionInput, praisableWords: string[]): FeedbackTemplateSubtype {
  if (input.resultType !== "perfekt" && input.attemptNumber >= 3) {
    return "encourageAfterThirdAttempt";
  }
  if (input.resultType === "perfekt") {
    return "perfekt";
  }
  if (input.resultType === "fast" && input.wordToImprove !== null && praisableWords.length > 0) {
    return praisableWords.length >= 2 ? "fastTwoGoodWords" : "fastOneGoodWord";
  }
  return praisableWords.length > 0 ? "nochmalZusammenWithGoodWord" : "nochmalZusammenWithoutWords";
}

export function selectFeedback(input: FeedbackSelectionInput, randomNumberGenerator: () => number = Math.random): SelectedFeedback {
  const praisableWords = pickWordsWorthPraising(input.correctlySpokenWords);
  const chosenSubtype = chooseSubtype(input, praisableWords);

  const candidateTemplates = feedbackTemplates.filter(
    (template) =>
      template.subtype === chosenSubtype &&
      (input.evaluationMode === "detailedOnline" || template.isAllowedInBasicOfflineMode) &&
      template.templateNumber !== input.lastUsedTemplateNumber,
  );
  // Every subtype has several templates allowed in both modes, so candidates is never empty.
  const chosenTemplate = candidateTemplates[Math.floor(randomNumberGenerator() * candidateTemplates.length)] ?? candidateTemplates[0]!;

  const message = chosenTemplate.text
    .replace("{goodWord}", praisableWords[0] ?? "")
    .replace("{secondGoodWord}", praisableWords[1] ?? "")
    .replace("{wordToImprove}", input.wordToImprove ?? "");

  return {
    templateNumber: chosenTemplate.templateNumber,
    message,
    showContinueButton: chosenSubtype === "encourageAfterThirdAttempt",
  };
}
