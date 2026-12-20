/**
 * Free answers (Freie Antwort and the open Katrins Satz), PRD 4.5:
 * - online: Azure transcribes, the language model chain in the Worker judges (praise + at most one
 *   correction, always German); if no model answers, neutral praise without a result label;
 * - offline: at least two French words (and the required words) earn praise, the suggested answer
 *   is shown for comparison and a note says detailed feedback needs internet.
 * After the configured number of judged attempts a reviewed encouragement offers «Weiter».
 */
import { useCallback, useRef, useState } from 'react';
import { assessOpenAnswer, type OpenAnswerRequest, type OpenAnswerResultType } from '../api/workerClient';
import { useDebugLog } from '../debug/debugLog';
import { spanishDebugRequestFields } from '../debug/debugVisibility';
import { useLessonDifficultyMode } from '../difficulty/LessonDifficultyContext';
import { germanTexts } from '../i18n/de';
import { useIsDebugMode } from '../settings/SettingsContext';
import { useAppConfig } from './AppConfigContext';
import { useSpeakingAttemptRecorder } from './PracticeContext';
import { findMissingRequiredWords } from './katrinsSatzEvaluation';
import { judgeOfflineOpenAnswer, pickEncouragementTemplate, type EncouragementTemplate } from './openAnswerEvaluation';
import { useSpeechAttempt, type AttemptControls, type CapturedAttempt, type SpeechAttemptOptions } from './useSpeechAttempt';

const text = germanTexts.speaking;

export interface ShownOpenFeedback {
  transcript: string;
  /** null offline; 'neutral' = no model could judge it, so no result label is shown. */
  resultType: OpenAnswerResultType | null;
  praiseMessage: string;
  correctionMessage: string | null;
  correctedSentence: string | null;
  /** French example from the Worker when the answer did not fit; shown with a fixed German hint. */
  exampleSuggestion: string | null;
  showSuggestedAnswerForComparison: boolean;
  offlineNotice: string | null;
  encouragement: EncouragementTemplate | null;
  showContinueButton: boolean;
  /** The answer fits (used by «Das kann ich schon»): perfekt/fast/neutral online, enough words offline. */
  isAcceptableAnswer: boolean;
  /** Test mode only: the model's Spanish translation of its own German text. */
  spanishDebugTranslations?: Readonly<Record<string, string>>;
}

export function useOpenAnswerAttempt(
  exerciseLabel: string,
  openAnswerRequest: OpenAnswerRequest,
  requiredWords: readonly string[],
  exerciseIdentity: { exerciseId: string; exerciseType: string },
  speechAttemptOptions: SpeechAttemptOptions = {},
) {
  const { appConfig } = useAppConfig();
  const recordSpeakingAttempt = useSpeakingAttemptRecorder(exerciseIdentity.exerciseId, exerciseIdentity.exerciseType);
  const { addDebugLogEntry } = useDebugLog();
  const difficultyMode = useLessonDifficultyMode();
  const isDebugMode = useIsDebugMode();
  const [shownFeedback, setShownFeedback] = useState<ShownOpenFeedback | null>(null);
  const judgedAttemptCountRef = useRef(0);
  const lastEncouragementNumberRef = useRef<number | null>(null);

  const countJudgedAttempt = useCallback(
    (resultType: OpenAnswerResultType | 'offline'): Pick<ShownOpenFeedback, 'encouragement' | 'showContinueButton'> => {
      if (resultType === 'neutral') return { encouragement: null, showContinueButton: false };
      judgedAttemptCountRef.current += 1;
      if (resultType === 'perfekt') return { encouragement: null, showContinueButton: true };
      if (judgedAttemptCountRef.current >= appConfig.thresholds.attemptsBeforeOfferingContinue) {
        const encouragement = pickEncouragementTemplate(lastEncouragementNumberRef.current);
        lastEncouragementNumberRef.current = encouragement.templateNumber;
        return { encouragement, showContinueButton: true };
      }
      return { encouragement: null, showContinueButton: false };
    },
    [appConfig.thresholds.attemptsBeforeOfferingContinue],
  );

  const evaluateAttempt = useCallback(
    async (capturedAttempt: CapturedAttempt, attemptControls: AttemptControls) => {
      if (capturedAttempt.captureMode === 'recordOnly') return;
      if (capturedAttempt.captureMode === 'offline') {
        const transcript = capturedAttempt.transcript;
        const missingRequiredWords = findMissingRequiredWords(transcript, requiredWords);
        const offlineVerdict = judgeOfflineOpenAnswer(transcript, appConfig.thresholds.minimumWordsForOfflineOpenAnswer, missingRequiredWords);
        const praiseMessage =
          offlineVerdict === 'enoughWords'
            ? text.offlineOpenAnswerPraise
            : offlineVerdict === 'missingRequiredWords'
              ? text.offlineRequiredWordsMissing(missingRequiredWords.join(', '))
              : text.offlineOpenAnswerTooShort;
        setShownFeedback({
          transcript,
          resultType: null,
          praiseMessage,
          correctionMessage: null,
          correctedSentence: null,
          exampleSuggestion: null,
          showSuggestedAnswerForComparison: offlineVerdict !== 'tooShort',
          offlineNotice: offlineVerdict === 'enoughWords' ? text.offlineOpenAnswerNotice : null,
          isAcceptableAnswer: offlineVerdict === 'enoughWords',
          ...(offlineVerdict === 'tooShort' ? { encouragement: null, showContinueButton: false } : countJudgedAttempt('offline')),
        });
        recordSpeakingAttempt('offline', offlineVerdict);
        return;
      }

      const assessmentOutcome = await assessOpenAnswer(capturedAttempt.recording.fileUri, {
        ...openAnswerRequest,
        ...(difficultyMode ? { difficultyMode } : {}),
        ...spanishDebugRequestFields(isDebugMode),
      });
      addDebugLogEntry({
        cardName: `${exerciseLabel} · online`,
        usedMode: 'online',
        latencyMilliseconds: assessmentOutcome.latencyMilliseconds,
        succeeded: assessmentOutcome.succeeded,
        rawResponseBody: assessmentOutcome.rawResponseBody,
        errorText: assessmentOutcome.succeeded ? null : `${assessmentOutcome.failureKind}: ${assessmentOutcome.failureDetails}`,
        additionalInfo: assessmentOutcome.succeeded
          ? {
              languageModelProvider: assessmentOutcome.responseBody.languageModelProvider ?? null,
              languageModelMs: assessmentOutcome.responseBody.languageModelMs ?? null,
              providerFailures: assessmentOutcome.responseBody.providerFailures ?? [],
            }
          : undefined,
      });
      if (!assessmentOutcome.succeeded) {
        const isConnectionProblem = assessmentOutcome.failureKind === 'network' || assessmentOutcome.failureKind === 'timeout';
        attemptControls.switchToOffline(isConnectionProblem ? text.switchedToOffline : text.onlineCheckUnavailable);
        return;
      }
      const { responseBody } = assessmentOutcome;
      if (responseBody.transcript.trim() === '') {
        attemptControls.showNotice(text.nothingHeard);
        return;
      }
      setShownFeedback({
        transcript: responseBody.transcript,
        resultType: responseBody.resultType,
        praiseMessage: responseBody.praiseGerman,
        correctionMessage: responseBody.correctionGerman,
        correctedSentence: responseBody.correctedSentence,
        exampleSuggestion: responseBody.exampleSuggestion ?? null,
        showSuggestedAnswerForComparison: false,
        offlineNotice: null,
        isAcceptableAnswer: responseBody.resultType !== 'nochmalZusammen',
        ...(responseBody.spanishDebug ? { spanishDebugTranslations: responseBody.spanishDebug } : {}),
        ...countJudgedAttempt(responseBody.resultType),
      });
      recordSpeakingAttempt('online', responseBody.resultType);
    },
    [addDebugLogEntry, appConfig.thresholds.minimumWordsForOfflineOpenAnswer, countJudgedAttempt, difficultyMode, exerciseLabel, isDebugMode, openAnswerRequest, recordSpeakingAttempt, requiredWords],
  );

  const speechAttempt = useSpeechAttempt(exerciseLabel, evaluateAttempt, speechAttemptOptions);
  return { speechAttempt, shownFeedback };
}
