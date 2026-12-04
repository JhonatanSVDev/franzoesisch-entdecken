/**
 * Interface texts. German is the real product language; Spanish is only for testing the spike
 * (switch in the header, default from EXPO_PUBLIC_UI_LANGUAGE).
 */
export type UiLanguage = 'de' | 'es';

export const defaultUiLanguage: UiLanguage = process.env.EXPO_PUBLIC_UI_LANGUAGE === 'de' ? 'de' : 'es';

export interface UiTexts {
  appSubtitle: string;
  languageSwitchLabel: string;
  sentenceLabel: string;
  card1Title: string;
  card1Subtitle: string;
  card2Title: string;
  card2Subtitle: string;
  card3Title: string;
  card3Subtitle: string;
  listen: string;
  listenSlowly: string;
  speak: string;
  finishRecording: (recordedSeconds: number) => string;
  oneMoment: string;
  myRecording: string;
  listenToModel: string;
  listeningFinish: string;
  checkRecognition: string;
  downloadFrenchOffline: string;
  answer: string;
  finish: string;
  listenToQuestion: string;
  showExample: string;
  hideExample: string;
  modeOnline: string;
  modeOffline: string;
  continueButton: string;
  understoodLabel: string;
  youSaidLabel: string;
  resultLabel: string;
  exampleLabel: string;
  resultTypeLabels: { perfekt: string; fast: string; nochmalZusammen: string };
  recognitionChecking: string;
  recognitionOnDevice: string;
  recognitionCloud: string;
  recognitionUnavailable: string;
  recognitionErrorNetwork: string;
  recognitionErrorLanguageMissing: string;
  recognitionErrorNotAllowed: string;
  recognitionErrorGeneric: string;
  offlineDownloadSuccess: string;
  offlineDownloadStarted: string;
  offlineDownloadFailed: string;
  microphoneTitle: string;
  microphoneExplanation: string;
  microphoneLater: string;
  microphoneAllow: string;
  microphoneOpenSettings: string;
  recordingCouldNotStart: string;
  switchedToOffline: string;
  preparingMicrophone: string;
  speakNow: string;
  listenToWord: (wordToImprove: string) => string;
  debugTranslationLabel: string;
  calibrationTitle: string;
  evaluateReference: string;
  exportCalibration: string;
  calibrationNoReference: string;
  calibrationReferenceSummary: (voiceName: string, unreliableWords: string) => string;
  calibrationAttemptCount: (attemptCount: number) => string;
  calibrationReferenceFailed: string;
  calibrationNothingToExport: string;
  calibrationPhonemesUnavailable: string;
}

export const uiText: Record<UiLanguage, UiTexts> = {
  de: {
    appSubtitle: 'Sprechübung · Testversion',
    languageSwitchLabel: 'Sprache: Deutsch',
    sentenceLabel: 'Satz',
    card1Title: '1 · Nachsprechen',
    card1Subtitle: 'Hör zu und sprich den Satz nach.',
    card2Title: '2 · Nachsprechen (offline)',
    card2Subtitle: 'Gleicher Satz – mit der Spracherkennung des Handys.',
    card3Title: '3 · Freie Antwort',
    card3Subtitle: 'Antworte, wie du möchtest – jede passende Antwort zählt.',
    listen: 'Anhören',
    listenSlowly: 'Langsam anhören',
    speak: 'Sprechen',
    finishRecording: (recordedSeconds) => `Fertig (${recordedSeconds} s)`,
    oneMoment: 'Einen Moment …',
    myRecording: 'Meine Aufnahme',
    listenToModel: 'Modell anhören',
    listeningFinish: 'Ich höre zu … (Fertig)',
    checkRecognition: 'Erkennung prüfen',
    downloadFrenchOffline: 'Französisch offline laden',
    answer: 'Antworten',
    finish: 'Fertig',
    listenToQuestion: 'Frage anhören',
    showExample: 'Beispiel zeigen',
    hideExample: 'Beispiel verbergen',
    modeOnline: 'Modus: online (genau)',
    modeOffline: 'Modus: offline',
    continueButton: 'Weiter',
    understoodLabel: 'Verstanden: ',
    youSaidLabel: 'Du hast gesagt: ',
    resultLabel: 'Ergebnis: ',
    exampleLabel: 'Beispiel: ',
    resultTypeLabels: { perfekt: 'Perfekt', fast: 'Fast perfekt', nochmalZusammen: 'Nochmal zusammen' },
    recognitionChecking: 'Erkennung wird geprüft …',
    recognitionOnDevice: 'Erkennung: auf dem Gerät ✓ — funktioniert auch im Flugmodus.',
    recognitionCloud:
      'Erkennung: über die Cloud (Google) — im Flugmodus nicht verfügbar. Lade das französische Offline-Paket, um offline zu üben.',
    recognitionUnavailable: 'Auf diesem Gerät ist keine Spracherkennung verfügbar.',
    recognitionErrorNetwork:
      'Die Spracherkennung braucht hier Internet. Lade das französische Offline-Paket, dann klappt es auch im Flugmodus.',
    recognitionErrorLanguageMissing: 'Französisch ist für die Spracherkennung auf diesem Gerät noch nicht installiert.',
    recognitionErrorNotAllowed: 'Bitte erlaube das Mikrofon für diese App.',
    recognitionErrorGeneric: 'Die Spracherkennung hat gerade nicht geklappt. Versuch es gern noch einmal.',
    offlineDownloadSuccess: 'Das französische Offline-Paket ist installiert.',
    offlineDownloadStarted: 'Der Download wurde gestartet. Danach bitte „Erkennung prüfen" tippen.',
    offlineDownloadFailed:
      'Der Download konnte nicht starten. In den Android-Einstellungen unter „Spracherkennung" lässt sich Französisch auch manuell laden.',
    microphoneTitle: 'Mikrofon',
    microphoneExplanation:
      'Damit du Französisch sprechen üben kannst, braucht die App dein Mikrofon. Deine Aufnahmen werden nicht gespeichert.',
    microphoneLater: 'Später',
    microphoneAllow: 'Erlauben',
    microphoneOpenSettings: 'Bitte erlaube das Mikrofon in den Android-Einstellungen unter „Apps" für diese App.',
    recordingCouldNotStart: 'Die Aufnahme konnte nicht starten. Versuch es gern noch einmal.',
    switchedToOffline: 'Keine Internetverbindung. Ich schalte auf die Offline-Erkennung um – sprich bitte noch einmal.',
    preparingMicrophone: 'Mikrofon startet …',
    speakNow: 'Jetzt sprechen … (Fertig)',
    listenToWord: (wordToImprove) => `‚${wordToImprove}' anhören`,
    debugTranslationLabel: 'ES (Debug): ',
    calibrationTitle: 'Kalibrierung (nur Spike)',
    evaluateReference: 'Referenz bewerten',
    exportCalibration: 'Kalibrierung exportieren',
    calibrationNoReference: 'Noch keine Referenz bewertet.',
    calibrationReferenceSummary: (voiceName, unreliableWords) =>
      `Referenz (${voiceName}) bewertet. Wörter unter 85 (werden nie markiert): ${unreliableWords || '—'}`,
    calibrationAttemptCount: (attemptCount) => `${attemptCount} Versuche gespeichert.`,
    calibrationReferenceFailed: 'Die Referenz konnte nicht bewertet werden (Internet? Worker?).',
    calibrationNothingToExport: 'Noch nichts zu exportieren.',
    calibrationPhonemesUnavailable: 'Hinweis: Azure hat keine Phonem-Werte geliefert (nur Wort-Werte).',
  },
  es: {
    appSubtitle: 'Práctica oral · versión de prueba',
    languageSwitchLabel: 'Idioma: Español',
    sentenceLabel: 'Frase',
    card1Title: '1 · Repetir la frase',
    card1Subtitle: 'Escucha y repite la frase.',
    card2Title: '2 · Repetir (sin conexión)',
    card2Subtitle: 'La misma frase, con el reconocimiento de voz del móvil.',
    card3Title: '3 · Respuesta libre',
    card3Subtitle: 'Responde lo que quieras: vale cualquier respuesta con sentido.',
    listen: 'Escuchar',
    listenSlowly: 'Escuchar despacio',
    speak: 'Hablar',
    finishRecording: (recordedSeconds) => `Terminar (${recordedSeconds} s)`,
    oneMoment: 'Un momento…',
    myRecording: 'Mi grabación',
    listenToModel: 'Escuchar el modelo',
    listeningFinish: 'Te escucho… (Terminar)',
    checkRecognition: 'Comprobar reconocimiento',
    downloadFrenchOffline: 'Descargar francés offline',
    answer: 'Responder',
    finish: 'Terminar',
    listenToQuestion: 'Escuchar la pregunta',
    showExample: 'Ver ejemplo',
    hideExample: 'Ocultar ejemplo',
    modeOnline: 'Modo: online (detallado)',
    modeOffline: 'Modo: sin conexión',
    continueButton: 'Seguir',
    understoodLabel: 'He entendido: ',
    youSaidLabel: 'Has dicho: ',
    resultLabel: 'Resultado: ',
    exampleLabel: 'Ejemplo: ',
    resultTypeLabels: { perfekt: 'Perfecto', fast: 'Casi perfecto', nochmalZusammen: 'Otra vez juntos' },
    recognitionChecking: 'Comprobando el reconocimiento…',
    recognitionOnDevice: 'Reconocimiento: en el dispositivo ✓ — funciona también en modo avión.',
    recognitionCloud:
      'Reconocimiento: en la nube (Google) — no funciona en modo avión. Descarga el paquete de francés offline para practicar sin conexión.',
    recognitionUnavailable: 'Este dispositivo no tiene reconocimiento de voz.',
    recognitionErrorNetwork:
      'El reconocimiento de voz necesita internet. Descarga el paquete de francés offline y funcionará también en modo avión.',
    recognitionErrorLanguageMissing: 'El francés aún no está instalado para el reconocimiento de voz en este dispositivo.',
    recognitionErrorNotAllowed: 'Permite el micrófono para esta app, por favor.',
    recognitionErrorGeneric: 'El reconocimiento de voz no ha funcionado ahora. Inténtalo otra vez.',
    offlineDownloadSuccess: 'El paquete de francés offline está instalado.',
    offlineDownloadStarted: 'Descarga iniciada. Cuando termine, pulsa «Comprobar reconocimiento».',
    offlineDownloadFailed:
      'No se pudo iniciar la descarga. También puedes instalar el francés en Ajustes de Android → Reconocimiento de voz.',
    microphoneTitle: 'Micrófono',
    microphoneExplanation:
      'Para practicar francés hablando, la app necesita tu micrófono. Tus grabaciones no se guardan.',
    microphoneLater: 'Más tarde',
    microphoneAllow: 'Permitir',
    microphoneOpenSettings: 'Permite el micrófono para esta app en Ajustes de Android → Aplicaciones.',
    recordingCouldNotStart: 'No se pudo iniciar la grabación. Inténtalo otra vez.',
    switchedToOffline: 'No hay conexión a internet. Paso al reconocimiento sin conexión: habla otra vez, por favor.',
    preparingMicrophone: 'Preparando el micrófono…',
    speakNow: '¡Habla ahora! (Terminar)',
    listenToWord: (wordToImprove) => `Escuchar «${wordToImprove}»`,
    debugTranslationLabel: 'ES (debug): ',
    calibrationTitle: 'Calibración (solo spike)',
    evaluateReference: 'Evaluar referencia',
    exportCalibration: 'Exportar calibración',
    calibrationNoReference: 'Aún no se ha evaluado la referencia.',
    calibrationReferenceSummary: (voiceName, unreliableWords) =>
      `Referencia (${voiceName}) evaluada. Palabras por debajo de 85 (nunca se marcan): ${unreliableWords || '—'}`,
    calibrationAttemptCount: (attemptCount) => `${attemptCount} intentos guardados.`,
    calibrationReferenceFailed: 'No se pudo evaluar la referencia (¿internet? ¿Worker?).',
    calibrationNothingToExport: 'Todavía no hay nada que exportar.',
    calibrationPhonemesUnavailable: 'Nota: Azure no devolvió puntuaciones por fonema (solo por palabra).',
  },
};
