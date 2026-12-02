import type { FeedbackResultType } from '../scoring/resultMapping';

/**
 * German feedback templates for the guided sentences. Placeholders: {goodWord}, {wordToImprove}.
 * Rules: what went well first, at most one correction, always end encouragingly,
 * never grades, percentages or the word „falsch".
 */
export const guidedSentenceTemplates: Record<FeedbackResultType, readonly string[]> = {
  perfekt: [
    'Perfekt! Das klang wirklich französisch.',
    'Wunderbar! Jedes Wort war deutlich zu hören.',
    'Bravo! ‚{goodWord}‘ klang besonders schön.',
    'Klasse gemacht! So würde man es in einer Pariser Bäckerei sagen.',
  ],
  fast: [
    'Sehr gut! ‚{goodWord}‘ war super. Hör dir ‚{wordToImprove}‘ noch einmal an – du schaffst das!',
    'Schön! ‚{goodWord}‘ klang prima. Probier ‚{wordToImprove}‘ noch einmal ganz in Ruhe.',
    'Fast perfekt! Nur ‚{wordToImprove}‘ darf noch etwas klarer werden. Weiter so!',
    'Toll gesprochen! ‚{goodWord}‘ sitzt schon. Bei ‚{wordToImprove}‘ hilft es, genau hinzuhören – das wird!',
  ],
  nochmalZusammen: [
    'Guter Anfang! Lass uns den Satz noch einmal langsam zusammen hören.',
    'Schön, dass du es versuchst! Hör dir den Satz langsam an und sprich dann einfach mit.',
    'Das ist ein guter Start. Hör zuerst das Modell langsam an – dann klappt es bestimmt.',
    'Mutig! Lass uns den Satz Stück für Stück gemeinsam üben.',
  ],
};

export const nothingHeardMessage = 'Ich habe dich leider nicht gut gehört. Sprich ruhig etwas näher am Handy – noch einmal?';

export const continueOfferMessages: readonly string[] = [
  'Du hast fleißig geübt – darauf kannst du stolz sein! Möchtest du weitermachen?',
  'Super Einsatz! Für heute reicht das bei diesem Satz völlig. Weiter?',
];

export const offlineOpenAnswerPraise =
  'Schön, du hast auf Französisch geantwortet! Vergleiche gern mit der Beispielantwort.';
export const offlineOpenAnswerNotice = 'Für eine genaue Rückmeldung zu deinem Satz braucht die App Internet.';
export const offlineOpenAnswerTooShort =
  'Ich habe nur wenig verstanden. Versuch es gern noch einmal mit einem kurzen Satz!';

/** Friendly, non-technical message when the online check fails. */
export const onlineCheckUnavailableMessage =
  'Die Online-Prüfung ist gerade nicht erreichbar. Probier es gleich noch einmal – oder nutze die Offline-Übung.';
