/**
 * DEBUG ONLY — Spanish translation of the 36 German templates, shown in small grey text under the
 * German message when the interface is in Spanish, so the spike can be tested without German.
 * The learner always sees the German text from feedbackTemplates.ts, which is never modified.
 */
import { feedbackTemplates } from './feedbackTemplates';

export const spanishDebugTranslationByTemplateNumber: Readonly<Record<number, string>> = {
  1: '¡Perfecto! Ha sonado de verdad muy francés.',
  2: '¡Estupendo! Cada palabra fue clara y nítida.',
  3: 'Muy bien hecho: ritmo y pronunciación encajaron exactamente.',
  4: '¡Muy bien! En Lyon te habrían entendido al instante.',
  5: '¡Excelente! Se nota lo seguro que ya tienes la frase.',
  6: '¡Genial! Fluido, claro y totalmente natural.',
  7: '¡Bravo! Has clavado la melodía de la frase.',
  8: '¡Muy bien! Justo así se dice en el día a día.',
  9: '¡Top! Tu francés suena aquí ya muy relajado.',
  10: '¡Excelente! Sigue exactamente así.',
  11: '¡Muy bien! «{goodWord}» estuvo genial. Escucha «{wordToImprove}» otra vez: ¡tú puedes!',
  12: '¡Casi lo tienes! «{goodWord}» ya sonó muy bien. La próxima vez fíjate un momento en «{wordToImprove}».',
  13: '¡Buen intento! «{goodWord}» te salió muy bien. Con «{wordToImprove}» merece la pena escuchar otra vez.',
  14: '¡Ha estado muy cerca! «{goodWord}» salió perfecto, solo «{wordToImprove}» sonó algo inseguro.',
  15: '¡Genial! Sobre todo «{goodWord}» fue muy claro. Escucha «{wordToImprove}» otra vez con calma.',
  16: '¡Muy buena ronda! «{goodWord}» salió genial. Prueba «{wordToImprove}» otra vez ahora mismo.',
  17: '¡Muy bien! «{goodWord}» fue clarísimo. Con un pequeño retoque en «{wordToImprove}» la frase queda perfecta.',
  18: '¡Me gusta! «{goodWord}» fue al punto. Mira un momento la pronunciación de «{wordToImprove}».',
  19: '¡Muy bien! «{goodWord}» y «{secondGoodWord}» estuvieron genial. Escucha «{wordToImprove}» otra vez: ¡enseguida sale!',
  20: '¡Casi perfecto! «{goodWord}» y «{secondGoodWord}» sonaron muy bien. Solo «{wordToImprove}» necesita otro pequeño intento.',
  21: '¡Genial! «{goodWord}» y «{secondGoodWord}» los dijiste con seguridad. Escucha «{wordToImprove}» otra vez despacio.',
  22: '¡Ya muy fluido! «{goodWord}» y «{secondGoodWord}» encajaron; en «{wordToImprove}» aún puedes afinar un poco.',
  23: '¡Buen comienzo! «{goodWord}» ya fue claro. Escuchemos la frase otra vez despacio, juntos.',
  24: 'El primer paso está dado: «{goodWord}» se entendió bien. Escucha la frase entera otra vez con calma.',
  25: '¡Qué bien que lo hayas intentado enseguida! «{goodWord}» ya estaba. Escuchamos la frase otra vez juntos.',
  26: 'Un buen primer paso: «{goodWord}» ya sonó bien. Inténtalo otra vez después del ejemplo lento.',
  27: '¡Buen comienzo con «{goodWord}»! En el próximo intento vamos con el resto de la frase poco a poco.',
  28: '«{goodWord}» ya se reconocía bien. Escucha la frase otra vez despacio y repítela tranquilamente.',
  29: 'No pasa nada: a veces una frase necesita escucharse dos veces. Escúchala otra vez despacio.',
  30: '¡Todo bien! Escuchemos primero la frase con calma y luego la repetimos tranquilamente.',
  31: 'Eso aún costaba entenderlo. Escucha el ejemplo otra vez despacio y repítelo a tu ritmo.',
  32: 'Las frases nuevas suelen necesitar dos intentos. Escucha bien la melodía y vuelve a probar.',
  33: '¡Gran esfuerzo! Has practicado la frase varias veces: así se afianza la pronunciación. Sigue adelante si quieres.',
  34: 'Tres intentos ya son muy buen entrenamiento para el oído. Puedes seguir tranquila o probar otra vez más tarde.',
  35: '¡Muy bien aguantado! Cada vez que hablas en voz alta ayuda. Cuando quieras, pasamos al siguiente paso.',
  36: '¡Muy bien practicado! Esta frase volverá a aparecer en las próximas lecciones: sigue adelante si quieres.',
};

const PLACEHOLDER_NAMES = ['goodWord', 'secondGoodWord', 'wordToImprove'] as const;
type PlaceholderName = (typeof PLACEHOLDER_NAMES)[number];

function escapeForRegularExpression(plainText: string): string {
  return plainText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Recovers the words selectFeedback put into the German message (by matching it against its
 * template) and fills the same words into the Spanish translation. Returns null if anything is off.
 */
export function translateFeedbackForDebug(templateNumber: number, germanMessage: string): string | null {
  const germanTemplate = feedbackTemplates.find((template) => template.templateNumber === templateNumber);
  const spanishTemplate = spanishDebugTranslationByTemplateNumber[templateNumber];
  if (!germanTemplate || !spanishTemplate) return null;

  const placeholderOrder: PlaceholderName[] = [];
  const templatePattern = germanTemplate.text
    .split(/(\{goodWord\}|\{secondGoodWord\}|\{wordToImprove\})/)
    .map((templatePart) => {
      const placeholderName = PLACEHOLDER_NAMES.find((candidateName) => templatePart === `{${candidateName}}`);
      if (!placeholderName) return escapeForRegularExpression(templatePart);
      placeholderOrder.push(placeholderName);
      return '(.*?)';
    })
    .join('');
  const messageMatch = new RegExp(`^${templatePattern}$`, 'su').exec(germanMessage);
  if (!messageMatch) return null;

  const placeholderValues: Partial<Record<PlaceholderName, string>> = {};
  placeholderOrder.forEach((placeholderName, captureIndex) => {
    placeholderValues[placeholderName] = messageMatch[captureIndex + 1] ?? '';
  });
  return spanishTemplate.replace(/\{(goodWord|secondGoodWord|wordToImprove)\}/g, (_placeholder, placeholderName: PlaceholderName) => placeholderValues[placeholderName] ?? '');
}
