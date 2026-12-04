import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useState } from 'react';
import { Share, StyleSheet, Text, View } from 'react-native';
import { assessScriptedPronunciation, fetchSpeechAudioFile } from '../api/workerClient';
import { buildCalibrationExport } from '../calibration/calibrationExport';
import { saveReferenceAssessment, useSentenceCalibration } from '../calibration/calibrationStore';
import { useAppConfig } from '../config/AppConfigContext';
import { useDebugLog } from '../debug/debugLog';
import { useUiLanguage } from '../i18n/UiLanguageContext';
import { selectReferenceWords } from '../scoring/pronunciationTypes';
import { ActionButton, ButtonRow } from './ActionButton';
import { NoticeText } from './PracticeCard';
import { appColors } from './theme';

/**
 * Spike-only calibration: assess the model audio (Azure TTS as 16 kHz WAV) with the same
 * pronunciation assessment as the learner, store it as this sentence's reference, and export
 * reference + attempts (word, syllable and phoneme scores) as a .json file through the Android share menu.
 */
export function CalibrationPanel({ frenchSentence }: { frenchSentence: string }) {
  const { text } = useUiLanguage();
  const { appConfig } = useAppConfig();
  const { addDebugLogEntry } = useDebugLog();
  const sentenceCalibration = useSentenceCalibration(frenchSentence);
  const [isEvaluatingReference, setIsEvaluatingReference] = useState(false);
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);

  async function evaluateReference() {
    setIsEvaluatingReference(true);
    setNoticeMessage(null);
    const evaluationStartTime = Date.now();
    try {
      const referenceAudio = await fetchSpeechAudioFile({ text: frenchSentence, voice: 'narrator', speed: 'normal', format: 'wav' });
      const assessmentOutcome = await assessScriptedPronunciation(referenceAudio.fileUri, frenchSentence);
      addDebugLogEntry({
        cardName: 'Calibration · reference',
        usedMode: 'online',
        latencyMilliseconds: Date.now() - evaluationStartTime,
        succeeded: assessmentOutcome.succeeded,
        rawResponseBody: assessmentOutcome.rawResponseBody,
        errorText: assessmentOutcome.succeeded ? null : `${assessmentOutcome.failureKind}: ${assessmentOutcome.failureDetails}`,
        additionalInfo: { ttsCache: referenceAudio.cacheStatus, voice: referenceAudio.voiceName },
      });
      if (!assessmentOutcome.succeeded) {
        setNoticeMessage(text.calibrationReferenceFailed);
        return;
      }
      await saveReferenceAssessment(
        frenchSentence,
        {
          assessedAt: new Date().toISOString(),
          phonemeDetailAvailable: assessmentOutcome.responseBody.phonemeDetailAvailable ?? false,
          transcript: assessmentOutcome.responseBody.transcript,
          words: assessmentOutcome.responseBody.words,
        },
        referenceAudio.voiceName ?? appConfig.voices.narrator,
      );
    } catch (referenceError) {
      setNoticeMessage(text.calibrationReferenceFailed);
      addDebugLogEntry({
        cardName: 'Calibration · reference',
        usedMode: 'online',
        latencyMilliseconds: Date.now() - evaluationStartTime,
        succeeded: false,
        rawResponseBody: null,
        errorText: String(referenceError),
      });
    } finally {
      setIsEvaluatingReference(false);
    }
  }

  async function exportCalibration() {
    if (!sentenceCalibration.referenceAssessment && sentenceCalibration.attempts.length === 0) {
      setNoticeMessage(text.calibrationNothingToExport);
      return;
    }
    const exportedJson = JSON.stringify(buildCalibrationExport(frenchSentence, sentenceCalibration, new Date()), null, 2);
    const sentenceSlug = frenchSentence.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
    try {
      // Share a real .json FILE (a long text message gets truncated by the receiving apps).
      const exportFile = new File(Paths.cache, `calibration-${sentenceSlug}.json`);
      if (exportFile.exists) exportFile.delete();
      exportFile.create();
      exportFile.write(exportedJson);
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(exportFile.uri, {
          mimeType: 'application/json',
          UTI: 'public.json',
          dialogTitle: `Kalibrierung: ${frenchSentence}`,
        });
        return;
      }
    } catch (exportError) {
      addDebugLogEntry({
        cardName: 'Calibration · export',
        usedMode: 'offline',
        latencyMilliseconds: 0,
        succeeded: false,
        rawResponseBody: null,
        errorText: String(exportError),
      });
    }
    // Fallback when file sharing is unavailable: plain text share sheet.
    await Share.share({ title: `Kalibrierung: ${frenchSentence}`, message: exportedJson });
  }

  const referenceAssessment = sentenceCalibration.referenceAssessment;
  const unreliableReferenceWords = referenceAssessment
    ? selectReferenceWords(referenceAssessment.words)
        .filter((assessedWord) => assessedWord.errorType === 'Omission' || assessedWord.accuracyScore < appConfig.thresholds.referenceCalibrationMinimumAccuracy)
        .map((assessedWord) => `${assessedWord.word} (${Math.round(assessedWord.accuracyScore)})`)
        .join(', ')
    : '';

  return (
    <View style={calibrationStyles.box}>
      <Text style={calibrationStyles.title}>{text.calibrationTitle}</Text>
      <Text style={calibrationStyles.info}>
        {referenceAssessment
          ? text.calibrationReferenceSummary(sentenceCalibration.referenceVoice ?? '?', unreliableReferenceWords)
          : text.calibrationNoReference}
      </Text>
      {referenceAssessment && !referenceAssessment.phonemeDetailAvailable ? (
        <Text style={calibrationStyles.info}>{text.calibrationPhonemesUnavailable}</Text>
      ) : null}
      <Text style={calibrationStyles.info}>{text.calibrationAttemptCount(sentenceCalibration.attempts.length)}</Text>
      <ButtonRow>
        <ActionButton buttonLabel={text.evaluateReference} isBusy={isEvaluatingReference} onPress={() => void evaluateReference()} />
        <ActionButton buttonLabel={text.exportCalibration} onPress={() => void exportCalibration()} />
      </ButtonRow>
      {noticeMessage ? <NoticeText>{noticeMessage}</NoticeText> : null}
    </View>
  );
}

const calibrationStyles = StyleSheet.create({
  box: { borderTopWidth: 1, borderTopColor: appColors.border, paddingTop: 10, gap: 6 },
  title: { fontSize: 14, fontWeight: '700', color: appColors.mutedText },
  info: { fontSize: 13, color: appColors.mutedText, lineHeight: 18 },
});
