import { appendCalibrationAttempt, buildCalibrationExport, EMPTY_SENTENCE_CALIBRATION, MAXIMUM_STORED_CALIBRATION_ATTEMPTS, type CalibrationAssessment } from '../calibration/calibrationExport';
import { EMPTY_SENTENCE_PRACTICE_STATE, recordExerciseAttempt, resetExerciseAttempts } from '../feedback/sentencePracticeStore';
import { isWordExemptByCalibration } from '../scoring/referenceCalibration';

describe('sentence practice state', () => {
  it('counts attempts per exercise and remembers the last template', () => {
    let practiceState = recordExerciseAttempt(EMPTY_SENTENCE_PRACTICE_STATE, 'guidedOnline', 7, [{ normalizedWord: 'baguette', accuracyScore: 90, wasOmitted: false }]);
    practiceState = recordExerciseAttempt(practiceState, 'guidedOffline', 12, null);
    practiceState = recordExerciseAttempt(practiceState, 'guidedOnline', 9, []);
    expect(practiceState.exerciseProgress.guidedOnline).toEqual({ attemptCount: 2, lastTemplateNumber: 9 });
    expect(practiceState.exerciseProgress.guidedOffline).toEqual({ attemptCount: 1, lastTemplateNumber: 12 });
    expect(practiceState.onlineAttemptHistory).toHaveLength(2);
  });

  it('resets only the given exercise and keeps the history for the consistency rule', () => {
    let practiceState = recordExerciseAttempt(EMPTY_SENTENCE_PRACTICE_STATE, 'guidedOnline', 7, []);
    practiceState = recordExerciseAttempt(practiceState, 'guidedOffline', 12, null);
    practiceState = resetExerciseAttempts(practiceState, 'guidedOnline');
    expect(practiceState.exerciseProgress.guidedOnline).toEqual({ attemptCount: 0, lastTemplateNumber: null });
    expect(practiceState.exerciseProgress.guidedOffline.attemptCount).toBe(1);
    expect(practiceState.onlineAttemptHistory).toHaveLength(1);
  });
});

describe('isWordExemptByCalibration', () => {
  const calibration = [
    { normalizedWord: 'je', accuracyScore: 99 },
    { normalizedWord: 'voudrais', accuracyScore: 72 },
  ];
  it('exempts words the reference scored below the minimum, by position or by word', () => {
    expect(isWordExemptByCalibration(1, 'voudrais', calibration, 85)).toBe(true);
    expect(isWordExemptByCalibration(5, 'voudrais', calibration, 85)).toBe(true);
    expect(isWordExemptByCalibration(0, 'je', calibration, 85)).toBe(false);
    expect(isWordExemptByCalibration(1, 'baguette', calibration, 85)).toBe(false);
    expect(isWordExemptByCalibration(1, 'voudrais', null, 85)).toBe(false);
  });
});

describe('calibration export', () => {
  const assessment = (accuracy: number): CalibrationAssessment => ({
    assessedAt: '2026-12-03T10:00:00.000Z',
    phonemeDetailAvailable: true,
    transcript: 'je voudrais',
    words: [
      { word: 'Je', accuracyScore: 99, errorType: 'None' },
      {
        word: 'voudrais',
        accuracyScore: accuracy,
        errorType: 'None',
        phonemes: [{ positionInWord: 1, accuracyScore: accuracy }],
        syllables: [{ grapheme: 'vou', accuracyScore: accuracy }],
      },
    ],
  });

  it('exports reference and attempts with the reference score next to each word', () => {
    const calibration = appendCalibrationAttempt({ ...EMPTY_SENTENCE_CALIBRATION, referenceAssessment: assessment(95), referenceVoice: 'fr-FR-HenriNeural' }, assessment(60));
    const exported = buildCalibrationExport('Je voudrais', calibration, new Date('2026-12-03T11:00:00Z'));
    expect(exported.reference?.voice).toBe('fr-FR-HenriNeural');
    expect(exported.attempts).toHaveLength(1);
    expect(exported.attempts[0]?.words[1]).toMatchObject({ word: 'voudrais', accuracyScore: 60, referenceAccuracyScore: 95 });
    expect(exported.attempts[0]?.words[1]?.phonemes).toEqual([{ positionInWord: 1, accuracyScore: 60 }]);
    expect(exported.attempts[0]?.words[1]?.syllables).toEqual([{ grapheme: 'vou', accuracyScore: 60 }]);
    expect(JSON.stringify(exported)).not.toMatch(/expectedPhoneme|heardPhoneme/);
    expect(JSON.parse(JSON.stringify(exported))).toEqual(exported);
  });

  it('keeps at most the last 30 attempts', () => {
    let calibration = EMPTY_SENTENCE_CALIBRATION;
    for (let attempt = 0; attempt < MAXIMUM_STORED_CALIBRATION_ATTEMPTS + 5; attempt++) calibration = appendCalibrationAttempt(calibration, assessment(attempt));
    expect(calibration.attempts).toHaveLength(MAXIMUM_STORED_CALIBRATION_ATTEMPTS);
    expect(calibration.attempts[0]?.words[1]?.accuracyScore).toBe(5);
  });
});
