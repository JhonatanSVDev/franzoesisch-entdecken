/**
 * Spanish appears ONLY in the hidden debug mode (7 taps on the version in the settings), so the
 * developer can follow what the app tells the learner. Never shown to the learner otherwise.
 */
import { translateFeedbackForDebug } from '../practice/feedback/feedbackTemplatesSpanishDebug';
import { FREE_MODEL_TEXT_MARKER, translateOpenAnswerMessageForDebug } from '../practice/feedback/openAnswerSpanishDebug';
import { germanTexts } from '../i18n/de';

export const SPANISH_DEBUG_PREFIX = 'ES (Debug): ';

const FIXED_APP_MESSAGE_TRANSLATIONS: Readonly<Record<string, string>> = {
  [germanTexts.speaking.nothingHeard]: 'No te he oído bien. Habla un poco más cerca del móvil: ¿otra vez?',
  [germanTexts.speaking.offlineOpenAnswerPraise]: '¡Bien, has respondido en francés! Compara con la respuesta de ejemplo.',
  [germanTexts.speaking.offlineOpenAnswerNotice]: 'Para una corrección detallada de tu frase, la app necesita internet.',
  [germanTexts.speaking.offlineOpenAnswerTooShort]: 'He entendido muy poco. Inténtalo otra vez con una frase corta.',
  [germanTexts.speaking.onlineCheckUnavailable]: 'La comprobación detallada no está disponible; uso el reconocimiento del móvil: habla otra vez.',
  [germanTexts.speaking.switchedToOffline]: 'Sin conexión. Uso el reconocimiento del móvil: habla otra vez.',
  [germanTexts.speaking.recordingCouldNotStart]: 'La grabación no ha podido empezar. Inténtalo otra vez.',
  [germanTexts.lesson.offlineWritingIntro]: 'Sin internet no puedo revisar tu texto en detalle. Compáralo con el ejemplo:',
  [germanTexts.lesson.writingCheckUnavailable]: 'La revisión detallada no funciona ahora. Compara tu texto con el ejemplo:',
  [germanTexts.lesson.offlineWritingConfirmed]: '¡Genial! Escribir no es fácil, y lo has hecho.',
  'Gut gelesen! Schreib jetzt deine eigene Antwort.': '¡Bien leído! Ahora escribe tu propia respuesta.',
};

/** Spanish line for a German message shown to the learner (fixed texts only; free model text is marked as such). */
export function translateMessageForDebug(germanMessage: string, templateNumber?: number | null): string {
  if (templateNumber) return translateFeedbackForDebug(templateNumber, germanMessage) ?? '—';
  return FIXED_APP_MESSAGE_TRANSLATIONS[germanMessage] ?? translateOpenAnswerMessageForDebug(germanMessage) ?? FREE_MODEL_TEXT_MARKER;
}

export const spanishDebugLabels = {
  panelTitle: 'Debug (solo pruebas)',
  noEntries: 'Sin entradas todavía.',
  shareFullJson: 'Compartir JSON completo',
  mode: 'modo',
  latency: 'latencia',
  failed: 'ERROR',
  contentVersion: 'versión de contenido',
  workerConfigured: 'Worker configurado',
  sceneDescription: 'Descripción de la escena (para el ilustrador)',
  translationOfGoal: 'Objetivo (alemán, ver arriba)',
};
