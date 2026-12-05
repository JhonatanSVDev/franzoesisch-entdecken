/**
 * Migrations and repositories against a real SQLite database (node:sqlite instead of expo-sqlite).
 */
jest.mock('expo-sqlite', () => ({
  openDatabaseAsync: async () => (require('./helpers/nodeSqliteDatabase') as typeof import('./helpers/nodeSqliteDatabase')).createNodeSqliteDatabase(),
}));
jest.mock('expo-application', () => ({ nativeApplicationVersion: '1.0.0', nativeBuildVersion: '7' }));

import { getDatabase } from '../persistence/database';
import { DATABASE_MIGRATIONS } from '../persistence/migrations';
import { deleteAllLearningProgress, markLessonFinished, readAllLessonProgress, readCompletedStepKeys, saveResumeStep } from '../persistence/lessonProgressRepository';
import { addMissingReviewItems, countReviewsOnDay, readAllReviewItems, saveReviewResult } from '../persistence/reviewRepository';
import { readAppSettings, writeAppSetting, DEFAULT_APP_SETTINGS } from '../persistence/settingsRepository';
import { MAXIMUM_ERROR_LOG_ENTRIES, readRecentErrors, recordAppError } from '../persistence/errorLogRepository';
import { saveSpeakingAttempt, countSpeakingAttempts } from '../persistence/speakingAttemptRepository';
import { applyReviewOutcome, createItemState } from '../review/leitner';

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

  it('resets lessons, review and speaking history but not the settings', async () => {
    await writeAppSetting('fontSizeLevel', 'gross');
    await saveSpeakingAttempt({ practiceContext: 'lesson', exerciseId: 'x', exerciseType: 'nachsprechen', captureMode: 'offline', resultType: 'fast' });
    await deleteAllLearningProgress();
    expect((await readAllLessonProgress()).size).toBe(0);
    expect(await readAllReviewItems()).toEqual([]);
    expect(await countSpeakingAttempts()).toBe(0);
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
