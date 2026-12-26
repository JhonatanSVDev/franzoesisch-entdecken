/**
 * Migrations and repositories against a real SQLite database (node:sqlite instead of expo-sqlite).
 */
jest.mock('expo-sqlite', () => ({
  openDatabaseAsync: async () => (require('./helpers/nodeSqliteDatabase') as typeof import('./helpers/nodeSqliteDatabase')).createNodeSqliteDatabase(),
}));
jest.mock('expo-application', () => ({ nativeApplicationVersion: '1.0.0', nativeBuildVersion: '7' }));

import { getDatabase } from '../persistence/database';
import { DATABASE_MIGRATIONS } from '../persistence/migrations';
import {
  deleteAllLearningProgress,
  markLessonFinished,
  readAllLessonProgress,
  readCompletedStepKeys,
  readSkippedStepKeys,
  saveResumeStep,
} from '../persistence/lessonProgressRepository';
import { entryBoxForNewItem } from '../review/reviewBackfill';
import { addMissingReviewItems, countReviewsOnDay, readAllReviewItems, saveReviewResult } from '../persistence/reviewRepository';
import { readAppSettings, writeAppSetting, DEFAULT_APP_SETTINGS } from '../persistence/settingsRepository';
import { MAXIMUM_ERROR_LOG_ENTRIES, readRecentErrors, recordAppError } from '../persistence/errorLogRepository';
import { saveSpeakingAttempt, countSpeakingAttempts } from '../persistence/speakingAttemptRepository';
import { readAllPracticeDays, recordPracticeDay } from '../persistence/practiceDayRepository';
import { deleteSavedWord, readAllSavedWords, storeSavedWord } from '../persistence/savedWordRepository';
import { filterSavedWords } from '../library/learnerLibrary';
import { readLatestPlacementResult, savePlacementResult } from '../persistence/placementRepository';
import { readRecentFinishedLessonRuns, saveFinishedLessonRun } from '../persistence/lessonRunRepository';
import { applyReviewOutcome, createItemState } from '../review/leitner';
import { createNodeSqliteDatabase } from './helpers/nodeSqliteDatabase';

async function waitForBackgroundWrites(): Promise<void> {
  for (let tick = 0; tick < 20; tick++) await new Promise((resolve) => setImmediate(resolve));
}

describe('database migrations', () => {
  it('numbers migrations strictly increasing and records the last one', async () => {
    const versions = DATABASE_MIGRATIONS.map((migration) => migration.version);
    expect(versions).toEqual([...versions].sort((first, second) => first - second));
    expect(new Set(versions).size).toBe(versions.length);
    const database = await getDatabase();
    const versionRow = await database.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
    expect(versionRow?.user_version).toBe(versions[versions.length - 1]);
  });

  it('migration 3 keeps a version-2 database and fills the practice days from what she already did', async () => {
    const versionTwoDatabase = createNodeSqliteDatabase();
    for (const migration of DATABASE_MIGRATIONS.filter((candidate) => candidate.version <= 2)) await versionTwoDatabase.execAsync(migration.sql);
    await versionTwoDatabase.runAsync(
      "INSERT INTO lesson_step_completion (lesson_id, step_key, completed_at) VALUES ('ep01-l1', 'scene', '2026-12-01T10:00:00.000Z'), ('ep01-l1', 'vocabulary', '2026-12-01T10:05:00.000Z')",
    );
    await versionTwoDatabase.runAsync(
      "INSERT INTO review_log (item_id, reviewed_day, exercise_type, outcome, box_before, box_after, reviewed_at) VALUES ('x', '2026-12-03', 'chooseMeaning', 'correct', 1, 2, '2026-12-03T09:00:00.000Z')",
    );
    await versionTwoDatabase.runAsync(
      "INSERT INTO speaking_attempt (practice_context, exercise_id, exercise_type, capture_mode, result_type, created_at) VALUES ('lesson', 'n1', 'nachsprechen', 'offline', 'fast', '2026-12-03T11:00:00.000Z')",
    );

    await versionTwoDatabase.execAsync(DATABASE_MIGRATIONS.find((migration) => migration.version === 3)!.sql);

    const dayRows = await versionTwoDatabase.getAllAsync<{ practice_day: string }>('SELECT practice_day FROM practice_day ORDER BY practice_day');
    expect(dayRows.map((dayRow) => dayRow.practice_day)).toEqual(['2026-12-01', '2026-12-03']);
    const stepRows = await versionTwoDatabase.getAllAsync<{ completion_kind: string }>('SELECT completion_kind FROM lesson_step_completion');
    expect(stepRows.map((stepRow) => stepRow.completion_kind)).toEqual(['done', 'done']);
    const attemptRows = await versionTwoDatabase.getAllAsync<{ attempt_id: number; practice_context: string }>('SELECT attempt_id, practice_context FROM speaking_attempt');
    expect(attemptRows).toEqual([{ attempt_id: 1, practice_context: 'lesson' }]);
    await versionTwoDatabase.runAsync(
      "INSERT INTO speaking_attempt (practice_context, exercise_id, exercise_type, capture_mode, result_type, created_at) VALUES ('placement', 'p1', 'nachsprechen', 'online', 'fast', '2026-12-04T11:00:00.000Z')",
    );
    await versionTwoDatabase.runAsync("INSERT INTO lesson_run (lesson_id, difficulty_mode, started_at) VALUES ('ep02-l1', 'challenging', '2026-12-04T10:00:00.000Z')");
    await expect(
      versionTwoDatabase.runAsync("INSERT INTO lesson_run (lesson_id, difficulty_mode, started_at) VALUES ('ep02-l1', 'turbo', '2026-12-04T10:00:00.000Z')"),
    ).rejects.toThrow();
  });
});

describe('level test results', () => {
  it('stores the answers and the recommendation, and reads the latest result', async () => {
    expect(await readLatestPlacementResult()).toBeNull();
    const answers = [{ itemId: 'placement/a2-alter', level: 'A2' as const, outcome: 'solved' as const }];
    await savePlacementResult(answers, { estimatedLevel: 'A2', recommendedEpisodeId: 'ep01', difficultyMode: 'normal', isRecommendedEpisodeComingSoon: false, passedLevels: ['A2'] });
    await savePlacementResult(answers, { estimatedLevel: 'B1', recommendedEpisodeId: 'ep02', difficultyMode: 'challenging', isRecommendedEpisodeComingSoon: false, passedLevels: ['A2', 'A2+', 'B1'] });
    expect(await readLatestPlacementResult()).toMatchObject({ answers, recommendedEpisodeId: 'ep02', recommendedDifficulty: 'challenging', estimatedLevel: 'B1' });
  });
});

describe('lesson runs (difficulty auto-adjust)', () => {
  it('stores finished runs and reads the newest first', async () => {
    const baseRun = { lessonId: 'ep01-l1', startedAt: '2026-12-01T10:00:00.000Z', scoredItemCount: 6, firstTryCorrectCount: 6 };
    await saveFinishedLessonRun({ ...baseRun, difficultyMode: 'normal', finishedAt: '2026-12-01T10:20:00.000Z' });
    await saveFinishedLessonRun({ ...baseRun, lessonId: 'ep01-l2', difficultyMode: 'challenging', finishedAt: '2026-12-02T10:20:00.000Z', firstTryCorrectCount: 3 });
    expect(await readRecentFinishedLessonRuns()).toEqual([
      { difficultyMode: 'challenging', finishedAt: '2026-12-02T10:20:00.000Z', scoredItemCount: 6, firstTryCorrectCount: 3 },
      { difficultyMode: 'normal', finishedAt: '2026-12-01T10:20:00.000Z', scoredItemCount: 6, firstTryCorrectCount: 6 },
    ]);
    await deleteAllLearningProgress();
    expect(await readRecentFinishedLessonRuns()).toEqual([]);
  });

  it('rejects an unknown difficulty', async () => {
    await expect(
      saveFinishedLessonRun({
        lessonId: 'ep01-l1',
        difficultyMode: 'extrem' as never,
        startedAt: '2026-12-01T10:00:00.000Z',
        finishedAt: '2026-12-01T10:20:00.000Z',
        scoredItemCount: 1,
        firstTryCorrectCount: 1,
      }),
    ).rejects.toThrow();
  });
});

describe('practice days', () => {
  it('records each day once and reads them in order', async () => {
    await recordPracticeDay('2026-12-05');
    await recordPracticeDay('2026-12-04');
    await recordPracticeDay('2026-12-05');
    expect(await readAllPracticeDays()).toEqual(['2026-12-04', '2026-12-05']);
  });
});

describe('lesson progress and review entry', () => {
  it('saves completed steps and puts the lesson items into box 1 when the lesson is finished', async () => {
    await saveResumeStep('ep01-l1', 'scene', 'vocabulary');
    expect((await readAllLessonProgress()).get('ep01-l1')).toMatchObject({ status: 'inProgress', resumeStepKey: 'vocabulary' });

    const newItems = ['ep01-l1/bonjour', 'ep01-l1/merci'].map((itemId) => createItemState(itemId, 'ep01-l1', 1, '2026-12-04'));
    await markLessonFinished('ep01-l1', 'completed', 'miniGame:x', newItems);

    expect((await readAllLessonProgress()).get('ep01-l1')).toMatchObject({ status: 'completed', resumeStepKey: null });
    const storedItems = await readAllReviewItems();
    expect(storedItems).toHaveLength(2);
    expect(storedItems[0]).toMatchObject({ box: 1, dueDay: '2026-12-05', reviewCount: 0, lastExerciseType: null });

    const database = await getDatabase();
    const stepRows = await database.getAllAsync<{ step_key: string }>('SELECT step_key FROM lesson_step_completion ORDER BY step_key');
    expect(stepRows.map((stepRow) => stepRow.step_key)).toEqual(['miniGame:x', 'scene']);
  });

  it('keeps the review state when a finished lesson is repeated', async () => {
    const [firstItem] = await readAllReviewItems();
    const reviewedItem = applyReviewOutcome(firstItem!, 'correct', 'chooseMeaning', '2026-12-05');
    await saveReviewResult({ previousState: firstItem!, updatedState: reviewedItem, outcome: 'correct', exerciseType: 'chooseMeaning', reviewedDay: '2026-12-05' });

    await markLessonFinished('ep01-l1', 'completed', null, [createItemState(firstItem!.itemId, 'ep01-l1', 1, '2026-12-06')]);
    const storedAgain = (await readAllReviewItems()).find((itemState) => itemState.itemId === firstItem!.itemId);
    expect(storedAgain).toMatchObject({ box: 2, dueDay: '2026-12-08', lastExerciseType: 'chooseMeaning', reviewCount: 1 });
    expect(await countReviewsOnDay('2026-12-05')).toBe(1);
    expect(await countReviewsOnDay('2026-12-06')).toBe(0);
  });

  it('keeps "completed" when the lesson is later passed with the challenge', async () => {
    await markLessonFinished('ep01-l1', 'skipped', null, []);
    expect((await readAllLessonProgress()).get('ep01-l1')?.status).toBe('completed');
  });

  it('remembers steps passed with «Das kann ich schon»; doing the step later makes it «done»', async () => {
    await saveResumeStep('ep01-l3', 'vocabulary', 'quickCheck:vocabulary', 'skipped');
    await saveResumeStep('ep01-l3', 'explanation', 'speaking:a', 'skipped');
    await saveResumeStep('ep01-l3', 'dialogue', 'explanation');
    expect(await readSkippedStepKeys('ep01-l3')).toEqual(new Set(['vocabulary', 'explanation']));

    // A skip never overwrites a done step, a done step replaces a skip.
    await saveResumeStep('ep01-l3', 'dialogue', 'explanation', 'skipped');
    await saveResumeStep('ep01-l3', 'explanation', 'speaking:a', 'done');
    await markLessonFinished('ep01-l3', 'completed', 'miniGame:y', [], 'skipped');
    expect(await readSkippedStepKeys('ep01-l3')).toEqual(new Set(['vocabulary', 'miniGame:y']));
    expect((await readCompletedStepKeys()).get('ep01-l3')).toEqual(new Set(['vocabulary', 'explanation', 'dialogue', 'miniGame:y']));
  });

  it('puts the items of a skipped step one box higher', () => {
    expect(entryBoxForNewItem('completed', false)).toBe(1);
    expect(entryBoxForNewItem('completed', true)).toBe(2);
    expect(entryBoxForNewItem('skipped', false)).toBe(2);
  });

  it('resets lessons, review and speaking history but not the settings', async () => {
    await writeAppSetting('fontSizeLevel', 'gross');
    await saveSpeakingAttempt({ practiceContext: 'lesson', exerciseId: 'x', exerciseType: 'nachsprechen', captureMode: 'offline', resultType: 'fast' });
    await deleteAllLearningProgress();
    expect((await readAllLessonProgress()).size).toBe(0);
    expect(await readAllReviewItems()).toEqual([]);
    expect(await countSpeakingAttempts()).toBe(0);
    expect(await readAllPracticeDays()).toEqual([]);
    expect((await readAppSettings()).fontSizeLevel).toBe('gross');
  });
});

describe('settings', () => {
  it('ignores stored values that do not fit their setting', async () => {
    const database = await getDatabase();
    await database.runAsync("INSERT OR REPLACE INTO app_setting (setting_key, setting_value) VALUES ('learningPace', '\"turbo\"')", []);
    await database.runAsync("INSERT OR REPLACE INTO app_setting (setting_key, setting_value) VALUES ('dailyReminderMinutes', '5000')", []);
    const storedSettings = await readAppSettings();
    expect(storedSettings.learningPace).toBe(DEFAULT_APP_SETTINGS.learningPace);
    expect(storedSettings.dailyReminderMinutes).toBe(DEFAULT_APP_SETTINGS.dailyReminderMinutes);
  });

  it('refuses to write an invalid value', async () => {
    await expect(writeAppSetting('debugDayOffset', -3)).rejects.toThrow('Invalid value');
  });
});

describe('error log', () => {
  it('stores errors with the app version and keeps only the newest entries', async () => {
    recordAppError('test', new Error('first problem'));
    await waitForBackgroundWrites();
    const [newestError] = await readRecentErrors(1);
    expect(newestError).toMatchObject({ errorSource: 'test', message: 'Error: first problem', appVersion: '1.0.0 (7)' });

    const database = await getDatabase();
    for (let entryNumber = 0; entryNumber < MAXIMUM_ERROR_LOG_ENTRIES + 5; entryNumber++) {
      await database.runAsync("INSERT INTO error_log (created_at, error_source, message, details, app_version, content_version) VALUES ('t', 's', 'm', NULL, 'v', NULL)", []);
    }
    recordAppError('test', 'last problem');
    await waitForBackgroundWrites();
    const keptErrors = await readRecentErrors(10_000);
    expect(keptErrors).toHaveLength(MAXIMUM_ERROR_LOG_ENTRIES);
    expect(keptErrors[0]?.message).toBe('last problem');
  });
});

describe('Hito D: library and mixed review storage', () => {
  it('reads the finished steps per lesson', async () => {
    await saveResumeStep('ep01-l9', 'hoerenZuerst', 'vocabulary');
    await saveResumeStep('ep01-l9', 'vocabulary', 'dialogue');
    expect([...((await readCompletedStepKeys()).get('ep01-l9') ?? [])].sort()).toEqual(['hoerenZuerst', 'vocabulary']);
  });

  it('adds missing items without touching existing ones, and keeps the new exercise types', async () => {
    const newItem = createItemState('ep01-l9/gap-1', 'ep01-l9', 1, '2026-12-05');
    await addMissingReviewItems([newItem]);
    await addMissingReviewItems([{ ...newItem, box: 2 }]);
    const storedItem = (await readAllReviewItems()).find((itemState) => itemState.itemId === 'ep01-l9/gap-1')!;
    expect(storedItem.box).toBe(1);

    for (const exerciseType of ['typeWord', 'completeGap', 'listenAndChoose'] as const) {
      const before = (await readAllReviewItems()).find((itemState) => itemState.itemId === 'ep01-l9/gap-1')!;
      const after = applyReviewOutcome(before, 'correct', exerciseType, '2026-12-06');
      await saveReviewResult({ previousState: before, updatedState: after, outcome: 'correct', exerciseType, reviewedDay: '2026-12-06' });
      expect((await readAllReviewItems()).find((itemState) => itemState.itemId === 'ep01-l9/gap-1')!.lastExerciseType).toBe(exerciseType);
    }
  });
});

describe('saved words («Wort merken»)', () => {
  it('keeps each word once, newest first, and forgets it again', async () => {
    await storeSavedWord({ frenchWord: 'légumes', german: 'Gemüse', foundInSentence: 'Ces légumes sont bons.' }, new Date('2026-12-24T10:00:00Z'));
    await storeSavedWord({ frenchWord: 'parapente', german: null, foundInSentence: 'Je fais du parapente.' }, new Date('2026-12-25T10:00:00Z'));
    await storeSavedWord({ frenchWord: 'légumes', german: 'Gemüse', foundInSentence: 'Encore des légumes !' }, new Date('2026-12-26T10:00:00Z'));
    const savedWords = await readAllSavedWords();
    expect(savedWords).toEqual([
      { frenchWord: 'parapente', german: null, foundInSentence: 'Je fais du parapente.' },
      { frenchWord: 'légumes', german: 'Gemüse', foundInSentence: 'Ces légumes sont bons.' },
    ]);
    expect(filterSavedWords(savedWords, 'legumes')).toHaveLength(1);
    expect(filterSavedWords(savedWords, 'gemüse')).toHaveLength(1);
    expect(filterSavedWords(savedWords, '')).toHaveLength(2);
    await deleteSavedWord('légumes');
    expect((await readAllSavedWords()).map(({ frenchWord }) => frenchWord)).toEqual(['parapente']);
    await deleteAllLearningProgress();
    expect(await readAllSavedWords()).toEqual([]);
  });
});
