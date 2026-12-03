/**
 * Persists calibration data per sentence in the app's documents folder (calibration.json), so the
 * reference result survives app restarts. Only scores/phonemes are stored, never audio.
 */
import { File, Paths } from 'expo-file-system';
import { useEffect, useState } from 'react';
import {
  appendCalibrationAttempt,
  EMPTY_SENTENCE_CALIBRATION,
  type CalibrationAssessment,
  type SentenceCalibration,
} from './calibrationExport';

type CalibrationBySentence = Record<string, SentenceCalibration>;

const CALIBRATION_FILE_NAME = 'calibration.json';
let calibrationBySentence: CalibrationBySentence | null = null;
const changeListeners = new Set<() => void>();

function getCalibrationFile(): File {
  return new File(Paths.document, CALIBRATION_FILE_NAME);
}

async function loadCalibrationData(): Promise<CalibrationBySentence> {
  if (calibrationBySentence) return calibrationBySentence;
  try {
    const calibrationFile = getCalibrationFile();
    calibrationBySentence = calibrationFile.exists ? (JSON.parse(await calibrationFile.text()) as CalibrationBySentence) : {};
  } catch {
    calibrationBySentence = {};
  }
  return calibrationBySentence;
}

async function updateSentenceCalibration(frenchSentence: string, computeNext: (previous: SentenceCalibration) => SentenceCalibration): Promise<void> {
  const allCalibrations = await loadCalibrationData();
  allCalibrations[frenchSentence] = computeNext(allCalibrations[frenchSentence] ?? EMPTY_SENTENCE_CALIBRATION);
  changeListeners.forEach((notifyListener) => notifyListener());
  try {
    await getCalibrationFile().write(JSON.stringify(allCalibrations));
  } catch {
    // Keeping it in memory is enough for the session; the export still works.
  }
}

export async function getSentenceCalibration(frenchSentence: string): Promise<SentenceCalibration> {
  return (await loadCalibrationData())[frenchSentence] ?? EMPTY_SENTENCE_CALIBRATION;
}

export function saveReferenceAssessment(frenchSentence: string, referenceAssessment: CalibrationAssessment, referenceVoice: string): Promise<void> {
  return updateSentenceCalibration(frenchSentence, (previous) => ({ ...previous, referenceAssessment, referenceVoice }));
}

export function saveCalibrationAttempt(frenchSentence: string, attempt: CalibrationAssessment): Promise<void> {
  return updateSentenceCalibration(frenchSentence, (previous) => appendCalibrationAttempt(previous, attempt));
}

/** Current calibration of one sentence; re-renders when it changes. */
export function useSentenceCalibration(frenchSentence: string): SentenceCalibration {
  const [sentenceCalibration, setSentenceCalibration] = useState<SentenceCalibration>(
    calibrationBySentence?.[frenchSentence] ?? EMPTY_SENTENCE_CALIBRATION,
  );
  useEffect(() => {
    let isStillMounted = true;
    const refreshFromStore = () => {
      getSentenceCalibration(frenchSentence).then((latestCalibration) => {
        if (isStillMounted) setSentenceCalibration(latestCalibration);
      });
    };
    refreshFromStore();
    changeListeners.add(refreshFromStore);
    return () => {
      isStillMounted = false;
      changeListeners.delete(refreshFromStore);
    };
  }, [frenchSentence]);
  return sentenceCalibration;
}
