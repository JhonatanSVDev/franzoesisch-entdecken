/** Spike content — practice sentences provided by the user (no real lesson structure yet). */
export interface PracticeSentence {
  level: 'A1' | 'A2';
  frenchSentence: string;
  spanishTranslation: string;
}

export const practiceSentences: readonly PracticeSentence[] = [
  { level: 'A1', frenchSentence: "Je m'appelle Anne et j'ai vingt ans.", spanishTranslation: 'Me llamo Anne y tengo veinte años.' },
  { level: 'A1', frenchSentence: 'Je mange du pain et je bois du café.', spanishTranslation: 'Desayuno pan y bebo café.' },
  { level: 'A1', frenchSentence: "Aujourd'hui, il fait froid et il pleut.", spanishTranslation: 'Hoy hace frío y llueve.' },
  { level: 'A1', frenchSentence: "J'habite dans une petite maison avec ma famille.", spanishTranslation: 'Vivo en una casa pequeña con mi familia.' },
  {
    level: 'A1',
    frenchSentence: 'Tu as de la chance avec ton gendre, Jhonatan aime beaucoup ta fille.',
    spanishTranslation: 'Tienes suerte con tu yerno, Jhonatan quiere mucho a tu hija.',
  },
  { level: 'A1', frenchSentence: 'Ce soir, je vais regarder un film.', spanishTranslation: 'Esta noche voy a ver una película.' },
  { level: 'A1', frenchSentence: 'Tu vas écouter de la musique ce soir ?', spanishTranslation: '¿Vas a escuchar música esta noche?' },
  { level: 'A1', frenchSentence: 'Ils vont jouer au parc demain.', spanishTranslation: 'Van a jugar en el parque mañana.' },
  { level: 'A2', frenchSentence: 'Samedi, elle est allée au marché avec sa mère.', spanishTranslation: 'El sábado ella fue al mercado con su madre.' },
  {
    level: 'A2',
    frenchSentence: "Ce matin, j'ai pris le bus pour aller à l'école.",
    spanishTranslation: 'Esta mañana tomé el autobús para ir a la escuela.',
  },
];

export const openQuestionCharacterName = 'Claire';
export const openQuestionText = "Qu'est-ce que tu manges ce soir ?";
export const openQuestionSuggestedAnswer = 'Ce soir, je mange du riz avec un œuf.';
export const openQuestionSpanishTranslation = '¿Qué comes esta noche?';
export const openQuestionSuggestedAnswerSpanish = 'Esta noche como arroz con un huevo.';

export const maximumRecordingMilliseconds = 15_000;
