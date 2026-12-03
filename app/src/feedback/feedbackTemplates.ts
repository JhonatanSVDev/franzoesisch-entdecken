import type { UiLanguage } from '../i18n/uiText';
import type { FeedbackResultType } from '../scoring/resultMapping';

/**
 * Feedback templates for the guided sentences. Placeholders: {goodWord}, {wordToImprove}.
 * Rules: what went well first, at most one correction, always end encouragingly,
 * never grades, percentages or the word „falsch" / «incorrecto».
 * German is the product language; Spanish exists only for testing the spike.
 */
export interface FeedbackTexts {
  guidedSentenceTemplates: Record<FeedbackResultType, readonly string[]>;
  nothingHeardMessage: string;
  continueOfferMessages: readonly string[];
  offlineOpenAnswerPraise: string;
  offlineOpenAnswerNotice: string;
  offlineOpenAnswerTooShort: string;
  onlineCheckUnavailableMessage: string;
  safeFallbackMessage: string;
}

export const feedbackTextByLanguage: Record<UiLanguage, FeedbackTexts> = {
  de: {
    guidedSentenceTemplates: {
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
    },
    nothingHeardMessage: 'Ich habe dich leider nicht gut gehört. Sprich ruhig etwas näher am Handy – noch einmal?',
    continueOfferMessages: [
      'Du hast fleißig geübt – darauf kannst du stolz sein! Möchtest du weitermachen?',
      'Super Einsatz! Für heute reicht das bei diesem Satz völlig. Weiter?',
    ],
    offlineOpenAnswerPraise: 'Schön, du hast auf Französisch geantwortet! Vergleiche gern mit der Beispielantwort.',
    offlineOpenAnswerNotice: 'Für eine genaue Rückmeldung zu deinem Satz braucht die App Internet.',
    offlineOpenAnswerTooShort: 'Ich habe nur wenig verstanden. Versuch es gern noch einmal mit einem kurzen Satz!',
    onlineCheckUnavailableMessage:
      'Die Online-Prüfung ist gerade nicht erreichbar. Probier es gleich noch einmal – oder nutze die Offline-Übung.',
    safeFallbackMessage: 'Schön gemacht! Hör dir den Satz gern noch einmal an.',
  },
  es: {
    guidedSentenceTemplates: {
      perfekt: [
        '¡Perfecto! Ha sonado de verdad a francés.',
        '¡Estupendo! Se ha entendido cada palabra.',
        '¡Bravo! «{goodWord}» ha sonado especialmente bien.',
        '¡Muy bien hecho! Así se diría en una panadería de París.',
      ],
      fast: [
        '¡Muy bien! «{goodWord}» ha sido genial. Escucha «{wordToImprove}» otra vez: ¡tú puedes!',
        '¡Bien! «{goodWord}» ha sonado muy bien. Prueba «{wordToImprove}» otra vez con calma.',
        '¡Casi perfecto! Solo «{wordToImprove}» puede quedar un poco más claro. ¡Sigue así!',
        '¡Muy bien dicho! «{goodWord}» ya te sale. Con «{wordToImprove}» ayuda escuchar con atención: ¡ya casi está!',
      ],
      nochmalZusammen: [
        '¡Buen comienzo! Escuchemos la frase otra vez despacio, juntos.',
        '¡Qué bien que lo intentes! Escucha la frase despacio y repítela conmigo.',
        'Es un buen comienzo. Escucha primero el modelo despacio y seguro que sale.',
        '¡Valiente! Practiquemos la frase poco a poco.',
      ],
    },
    nothingHeardMessage: 'No te he oído bien. Habla un poco más cerca del móvil: ¿otra vez?',
    continueOfferMessages: [
      'Has practicado mucho: ¡puedes estar orgullosa! ¿Seguimos?',
      '¡Qué esfuerzo! Con esta frase ya basta por hoy. ¿Seguimos?',
    ],
    offlineOpenAnswerPraise: '¡Bien, has respondido en francés! Compara con la respuesta de ejemplo.',
    offlineOpenAnswerNotice: 'Para una corrección detallada de tu frase, la app necesita internet.',
    offlineOpenAnswerTooShort: 'He entendido muy poco. Inténtalo otra vez con una frase corta.',
    onlineCheckUnavailableMessage:
      'La comprobación online no está disponible ahora. Inténtalo en un momento o usa la práctica sin conexión.',
    safeFallbackMessage: '¡Bien hecho! Escucha la frase otra vez si quieres.',
  },
};
