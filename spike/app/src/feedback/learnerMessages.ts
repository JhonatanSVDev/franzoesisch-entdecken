import type { UiLanguage } from '../i18n/uiText';

/**
 * Learner-facing messages that are not guided-sentence templates (those live, unchanged, in
 * feedbackTemplates.ts). German is the product language; Spanish exists only for testing the spike.
 */
export interface LearnerMessages {
  nothingHeardMessage: string;
  offlineOpenAnswerPraise: string;
  offlineOpenAnswerNotice: string;
  offlineOpenAnswerTooShort: string;
  onlineCheckUnavailableMessage: string;
}

export const learnerMessagesByLanguage: Record<UiLanguage, LearnerMessages> = {
  de: {
    nothingHeardMessage: 'Ich habe dich leider nicht gut gehört. Sprich ruhig etwas näher am Handy – noch einmal?',
    offlineOpenAnswerPraise: 'Schön, du hast auf Französisch geantwortet! Vergleiche gern mit der Beispielantwort.',
    offlineOpenAnswerNotice: 'Für eine genaue Rückmeldung zu deinem Satz braucht die App Internet.',
    offlineOpenAnswerTooShort: 'Ich habe nur wenig verstanden. Versuch es gern noch einmal mit einem kurzen Satz!',
    onlineCheckUnavailableMessage:
      'Die Online-Prüfung ist gerade nicht erreichbar. Probier es gleich noch einmal – oder nutze die Offline-Übung.',
  },
  es: {
    nothingHeardMessage: 'No te he oído bien. Habla un poco más cerca del móvil: ¿otra vez?',
    offlineOpenAnswerPraise: '¡Bien, has respondido en francés! Compara con la respuesta de ejemplo.',
    offlineOpenAnswerNotice: 'Para una corrección detallada de tu frase, la app necesita internet.',
    offlineOpenAnswerTooShort: 'He entendido muy poco. Inténtalo otra vez con una frase corta.',
    onlineCheckUnavailableMessage:
      'La comprobación online no está disponible ahora. Inténtalo en un momento o usa la práctica sin conexión.',
  },
};
