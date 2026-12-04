import { useState } from 'react';
import { Text } from 'react-native';
import { assessOpenAnswer, type OpenAnswerResultType } from '../api/workerClient';
import { playAudioFile, speakFrench } from '../audio/audioPlayback';
import { ensureMicrophonePermission } from '../audio/microphonePermission';
import { formatRecognitionEventLog } from '../audio/recognitionTranscript';
import { describeRecognitionError, useDeviceSpeechRecognition } from '../audio/useDeviceSpeechRecognition';
import { useWavRecorder, type FinishedWavRecording } from '../audio/useWavRecorder';
import { useAppConfig } from '../config/AppConfigContext';
import {
  openQuestionCharacterName,
  openQuestionSpanishTranslation,
  openQuestionSuggestedAnswer,
  openQuestionSuggestedAnswerSpanish,
  openQuestionText,
} from '../content/spikeContent';
import { useDebugLog } from '../debug/debugLog';
import { feedbackTemplates } from '../feedback/feedbackTemplates';
import { translateFeedbackForDebug } from '../feedback/feedbackTemplatesSpanishDebug';
import {
  FREE_MODEL_TEXT_MARKER,
  OWN_WORDS_HINT_GERMAN,
  OWN_WORDS_HINT_SPANISH,
  translateOpenAnswerMessageForDebug,
} from '../feedback/openAnswerSpanishDebug';
import { useUiLanguage } from '../i18n/UiLanguageContext';
import { countSpokenWords } from '../scoring/textNormalization';
import { ActionButton, ButtonRow } from '../ui/ActionButton';
import { FeedbackPanel } from '../ui/FeedbackPanel';
import { NoticeText, PracticeCard } from '../ui/PracticeCard';
import { describeRecognitionMode } from './ScriptedOfflineCard';
import { sentenceStyles } from './sentenceStyles';

type AnswerMode = 'online' | 'offline';

interface EncouragementTemplate {
  templateNumber: number;
  message: string;
}

interface DisplayedOpenFeedback {
  transcript: string;
  /** null offline; 'neutral' = the model could not judge it, so no result label is shown. */
  resultType: OpenAnswerResultType | null;
  praiseMessage: string;
  correctionMessage: string | null;
  correctedSentence: string | null;
  /** French example from the Worker (off-topic answer); shown with a fixed German hint. */
  exampleSuggestion: string | null;
  showSuggestedAnswerForComparison: boolean;
  offlineNotice: string | null;
  encouragement: EncouragementTemplate | null;
  showContinueButton: boolean;
}

/** Picks a reviewed category-4 template ("encourage after the third attempt"), never the same twice in a row. */
export function pickEncouragementTemplate(lastTemplateNumber: number | null, randomNumberGenerator: () => number = Math.random): EncouragementTemplate {
  const candidates = feedbackTemplates.filter(
    (template) => template.subtype === 'encourageAfterThirdAttempt' && template.templateNumber !== lastTemplateNumber,
  );
  const chosen = candidates[Math.floor(randomNumberGenerator() * candidates.length)] ?? candidates[0];
  return { templateNumber: chosen?.templateNumber ?? 0, message: chosen?.text ?? '' };
}

/** Card 3 — free answer: any meaningful answer counts. */
export function OpenAnswerCard() {
  const { uiLanguage, text, learnerMessages } = useUiLanguage();
  const { appConfig } = useAppConfig();
  const wavRecorder = useWavRecorder();
  const deviceRecognition = useDeviceSpeechRecognition();
  const { addDebugLogEntry } = useDebugLog();

  const [answerMode, setAnswerMode] = useState<AnswerMode>('online');
  const [isSuggestedAnswerVisible, setIsSuggestedAnswerVisible] = useState(false);
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [displayedFeedback, setDisplayedFeedback] = useState<DisplayedOpenFeedback | null>(null);
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);
  const [lastRecordingUri, setLastRecordingUri] = useState<string | null>(null);
  const [countedAttempts, setCountedAttempts] = useState(0);
  const [lastEncouragementNumber, setLastEncouragementNumber] = useState<number | null>(null);

  const fullQuestion = `${openQuestionCharacterName} : ${openQuestionText}`;

  /** Counts a judged attempt and decides whether to add the encouragement + „Weiter". */
  function countAttempt(resultType: OpenAnswerResultType | 'offline'): Pick<DisplayedOpenFeedback, 'encouragement' | 'showContinueButton'> {
    if (resultType === 'neutral') return { encouragement: null, showContinueButton: false };
    const attemptNumber = countedAttempts + 1;
    setCountedAttempts(attemptNumber);
    if (resultType === 'perfekt') return { encouragement: null, showContinueButton: true };
    if (attemptNumber >= appConfig.thresholds.attemptsBeforeOfferingContinue) {
      const encouragement = pickEncouragementTemplate(lastEncouragementNumber);
      setLastEncouragementNumber(encouragement.templateNumber);
      return { encouragement, showContinueButton: true };
    }
    return { encouragement: null, showContinueButton: false };
  }

  async function evaluateOnlineAnswer(finishedRecording: FinishedWavRecording) {
    setIsEvaluating(true);
    setLastRecordingUri(finishedRecording.fileUri);
    const assessmentOutcome = await assessOpenAnswer(finishedRecording.fileUri, fullQuestion, openQuestionSuggestedAnswer, uiLanguage);
    setIsEvaluating(false);
    addDebugLogEntry({
      cardName: 'Card 3 · open answer online',
      usedMode: 'online',
      latencyMilliseconds: assessmentOutcome.latencyMilliseconds,
      succeeded: assessmentOutcome.succeeded,
      rawResponseBody: assessmentOutcome.rawResponseBody,
      errorText: assessmentOutcome.succeeded ? null : `${assessmentOutcome.failureKind}: ${assessmentOutcome.failureDetails}`,
      additionalInfo: assessmentOutcome.succeeded
        ? {
            recordedMs: finishedRecording.durationMilliseconds,
            languageModelProvider: assessmentOutcome.responseBody.languageModelProvider ?? null,
            languageModelMs: assessmentOutcome.responseBody.languageModelMs ?? null,
            providerFailures: assessmentOutcome.responseBody.providerFailures ?? [],
          }
        : { recordedMs: finishedRecording.durationMilliseconds },
    });

    if (!assessmentOutcome.succeeded) {
      const isConnectionProblem = assessmentOutcome.failureKind === 'network' || assessmentOutcome.failureKind === 'timeout';
      if (isConnectionProblem) {
        setAnswerMode('offline');
        setNoticeMessage(text.switchedToOffline);
      } else {
        setNoticeMessage(learnerMessages.onlineCheckUnavailableMessage);
      }
      return;
    }
    const { responseBody } = assessmentOutcome;
    if (responseBody.transcript.trim() === '') {
      setDisplayedFeedback(null);
      setNoticeMessage(learnerMessages.nothingHeardMessage);
      return;
    }
    setDisplayedFeedback({
      transcript: responseBody.transcript,
      resultType: responseBody.resultType,
      praiseMessage: responseBody.praiseGerman,
      correctionMessage: responseBody.correctionGerman,
      correctedSentence: responseBody.correctedSentence,
      exampleSuggestion: responseBody.exampleSuggestion ?? null,
      showSuggestedAnswerForComparison: false,
      offlineNotice: null,
      ...countAttempt(responseBody.resultType),
    });
  }

  async function answerOffline() {
    const recognitionOutcome = await deviceRecognition.listenOnce();
    addDebugLogEntry({
      cardName: 'Card 3 · open answer offline',
      usedMode: 'offline',
      latencyMilliseconds: recognitionOutcome.millisecondsFromSpeechEndToResult ?? recognitionOutcome.latencyMilliseconds,
      succeeded: recognitionOutcome.errorCode === null,
      rawResponseBody: recognitionOutcome,
      errorText: recognitionOutcome.errorCode ? `${recognitionOutcome.errorCode}: ${recognitionOutcome.errorMessage}` : null,
      additionalInfo: {
        recognitionEvents: formatRecognitionEventLog(recognitionOutcome.eventLog),
        transcriptSource: recognitionOutcome.transcriptSource,
        peakVolume: recognitionOutcome.peakVolume,
      },
    });
    const recognitionErrorDescription = describeRecognitionError(recognitionOutcome.errorCode, text);
    if (recognitionErrorDescription) {
      setNoticeMessage(recognitionErrorDescription);
      return;
    }
    const transcript = recognitionOutcome.transcript.trim();
    if (transcript === '') {
      setNoticeMessage(learnerMessages.nothingHeardMessage);
      return;
    }
    const hasEnoughWords = countSpokenWords(transcript) >= appConfig.thresholds.minimumWordsForOfflineOpenAnswer;
    setDisplayedFeedback({
      transcript,
      resultType: null,
      praiseMessage: hasEnoughWords ? learnerMessages.offlineOpenAnswerPraise : learnerMessages.offlineOpenAnswerTooShort,
      correctionMessage: null,
      correctedSentence: null,
      exampleSuggestion: null,
      showSuggestedAnswerForComparison: hasEnoughWords,
      offlineNotice: hasEnoughWords ? learnerMessages.offlineOpenAnswerNotice : null,
      ...(hasEnoughWords ? countAttempt('offline') : { encouragement: null, showContinueButton: false }),
    });
  }

  async function handleSpeakButton() {
    if (wavRecorder.isRecording) {
      await wavRecorder.stop();
      return;
    }
    if (deviceRecognition.isListening) {
      deviceRecognition.stopListening();
      return;
    }
    setNoticeMessage(null);
    setDisplayedFeedback(null);
    if (answerMode === 'offline') {
      await answerOffline();
      return;
    }
    if (!(await ensureMicrophonePermission(text))) return;
    try {
      await wavRecorder.start((finishedRecording) => void evaluateOnlineAnswer(finishedRecording));
    } catch (recordingError) {
      setNoticeMessage(text.recordingCouldNotStart);
      addDebugLogEntry({ cardName: 'Card 3', usedMode: 'online', latencyMilliseconds: 0, succeeded: false, rawResponseBody: null, errorText: String(recordingError) });
    }
  }

  function handleContinue() {
    setCountedAttempts(0);
    setDisplayedFeedback(null);
    setLastRecordingUri(null);
  }

  const isCapturing = wavRecorder.isRecording || deviceRecognition.isListening;
  const speakButtonLabel = wavRecorder.isRecording
    ? text.finish
    : deviceRecognition.isListening
      ? deviceRecognition.isReadyToSpeak
        ? text.speakNow
        : text.preparingMicrophone
      : isEvaluating
        ? text.oneMoment
        : text.answer;
  const shownResultType = displayedFeedback?.resultType && displayedFeedback.resultType !== 'neutral' ? displayedFeedback.resultType : null;
  const encouragement = displayedFeedback?.encouragement ?? null;

  /** Spanish debug line, built only from fixed app/worker texts (never translated by the language model). */
  function buildSpanishDebugTranslation(): string | null {
    if (!displayedFeedback) return null;
    const translatedParts: string[] = [];
    if (displayedFeedback.resultType !== null) {
      translatedParts.push(translateOpenAnswerMessageForDebug(displayedFeedback.praiseMessage) ?? FREE_MODEL_TEXT_MARKER);
      if (displayedFeedback.correctionMessage) translatedParts.push(FREE_MODEL_TEXT_MARKER);
    }
    if (displayedFeedback.exampleSuggestion) translatedParts.push(`${OWN_WORDS_HINT_SPANISH} «${displayedFeedback.exampleSuggestion}»`);
    if (encouragement) translatedParts.push(translateFeedbackForDebug(encouragement.templateNumber, encouragement.message) ?? '—');
    return translatedParts.length > 0 ? `${text.debugTranslationLabel}${translatedParts.join(' · ')}` : null;
  }

  return (
    <PracticeCard cardTitle={text.card3Title} cardSubtitle={text.card3Subtitle}>
      <Text style={sentenceStyles.characterQuestion}>
        <Text style={sentenceStyles.characterName}>{openQuestionCharacterName} : </Text>
        {openQuestionText}
      </Text>
      {uiLanguage === 'es' ? <Text style={sentenceStyles.translation}>{openQuestionSpanishTranslation}</Text> : null}
      <ButtonRow>
        <ActionButton buttonLabel={text.listenToQuestion} onPress={() => void speakFrench(openQuestionText, 'normal', 'claire')} />
        <ActionButton
          buttonLabel={isSuggestedAnswerVisible ? text.hideExample : text.showExample}
          onPress={() => setIsSuggestedAnswerVisible((wasVisible) => !wasVisible)}
        />
      </ButtonRow>
      {isSuggestedAnswerVisible ? (
        <Text style={sentenceStyles.suggestedAnswer}>
          {openQuestionSuggestedAnswer}
          {uiLanguage === 'es' ? ` — ${openQuestionSuggestedAnswerSpanish}` : ''}
        </Text>
      ) : null}
      <ActionButton
        buttonSize="big"
        buttonLabel={speakButtonLabel}
        isHighlighted={wavRecorder.isRecording || deviceRecognition.isReadyToSpeak}
        isBusy={isEvaluating}
        onPress={() => void handleSpeakButton()}
      />
      <ButtonRow>
        <ActionButton
          buttonLabel={answerMode === 'online' ? text.modeOnline : text.modeOffline}
          onPress={() => setAnswerMode((previousMode) => (previousMode === 'online' ? 'offline' : 'online'))}
        />
      </ButtonRow>
      {answerMode === 'offline' ? (
        <Text style={sentenceStyles.modeInfo}>{describeRecognitionMode(deviceRecognition.capabilities, text)}</Text>
      ) : null}
      {noticeMessage ? <NoticeText>{noticeMessage}</NoticeText> : null}
      {displayedFeedback ? (
        <>
          <Text style={sentenceStyles.transcriptLabel}>
            {text.youSaidLabel}
            <Text style={sentenceStyles.transcript}>{displayedFeedback.transcript}</Text>
          </Text>
          {shownResultType ? (
            <Text style={sentenceStyles.transcriptLabel}>
              {text.resultLabel}
              {text.resultTypeLabels[shownResultType]}
            </Text>
          ) : null}
          <FeedbackPanel
            feedbackMessage={displayedFeedback.praiseMessage}
            correctionMessage={displayedFeedback.correctionMessage}
            correctedSentence={displayedFeedback.correctedSentence}
            continueOfferMessage={encouragement?.message ?? null}
            showContinueButton={displayedFeedback.showContinueButton}
            debugTranslation={uiLanguage === 'es' ? buildSpanishDebugTranslation() : null}
            continueButtonLabel={text.continueButton}
            onContinue={handleContinue}
          />
          {displayedFeedback.exampleSuggestion ? (
            <Text style={sentenceStyles.suggestedAnswer}>
              {OWN_WORDS_HINT_GERMAN} „{displayedFeedback.exampleSuggestion}“
            </Text>
          ) : null}
          {displayedFeedback.showSuggestedAnswerForComparison ? (
            <Text style={sentenceStyles.suggestedAnswer}>
              {text.exampleLabel}
              {openQuestionSuggestedAnswer}
            </Text>
          ) : null}
          {displayedFeedback.offlineNotice ? <NoticeText>{displayedFeedback.offlineNotice}</NoticeText> : null}
        </>
      ) : null}
      {lastRecordingUri && !isCapturing ? (
        <ButtonRow>
          <ActionButton buttonLabel={text.myRecording} onPress={() => playAudioFile(lastRecordingUri)} />
        </ButtonRow>
      ) : null}
    </PracticeCard>
  );
}
