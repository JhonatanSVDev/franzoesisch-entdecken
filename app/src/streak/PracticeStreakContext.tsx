/** Soft streak state for the home screen; lessons, reviews and speaking attempts mark today as practised. */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { recordAppError } from '../persistence/errorLogRepository';
import { readAllPracticeDays, recordPracticeDay } from '../persistence/practiceDayRepository';
import type { CalendarDay } from '../review/leitner';
import { todayFor, useSettings } from '../settings/SettingsContext';
import { describePracticeStreak, type PracticeStreak } from './practiceStreak';

interface PracticeStreakContextValue {
  practiceStreak: PracticeStreak;
  /** Safe to call often: only the first call of a day writes to the database. */
  recordPracticeToday: () => void;
  /** After the debug reset. */
  reloadPracticeDays: () => Promise<void>;
}

const PracticeStreakContext = createContext<PracticeStreakContextValue | null>(null);

export function PracticeStreakProvider({ children }: { children: ReactNode }) {
  const { appSettings } = useSettings();
  const [practiceDays, setPracticeDays] = useState<readonly CalendarDay[]>([]);
  const recordedDaysRef = useRef(new Set<CalendarDay>());

  const reloadPracticeDays = useCallback(async () => {
    const storedDays = await readAllPracticeDays();
    recordedDaysRef.current = new Set(storedDays);
    setPracticeDays(storedDays);
  }, []);

  useEffect(() => {
    let isStillMounted = true;
    readAllPracticeDays()
      .then((storedDays) => {
        if (!isStillMounted) return;
        recordedDaysRef.current = new Set(storedDays);
        setPracticeDays(storedDays);
      })
      .catch((readError: unknown) => recordAppError('progress', readError));
    return () => {
      isStillMounted = false;
    };
  }, []);

  const today = todayFor(appSettings);
  const recordPracticeToday = useCallback(() => {
    if (recordedDaysRef.current.has(today)) return;
    recordedDaysRef.current.add(today);
    setPracticeDays((previousDays) => [...previousDays, today]);
    recordPracticeDay(today).catch((saveError: unknown) => recordAppError('progress', saveError));
  }, [today]);

  const contextValue = useMemo<PracticeStreakContextValue>(
    () => ({ practiceStreak: describePracticeStreak(practiceDays, today), recordPracticeToday, reloadPracticeDays }),
    [practiceDays, today, recordPracticeToday, reloadPracticeDays],
  );
  return <PracticeStreakContext.Provider value={contextValue}>{children}</PracticeStreakContext.Provider>;
}

export function usePracticeStreak(): PracticeStreakContextValue {
  const contextValue = useContext(PracticeStreakContext);
  if (!contextValue) throw new Error('usePracticeStreak must be used inside PracticeStreakProvider');
  return contextValue;
}

/** For hooks that may also run outside the provider: then recording is simply skipped. */
export function useRecordPracticeToday(): () => void {
  return useContext(PracticeStreakContext)?.recordPracticeToday ?? noPracticeRecording;
}

function noPracticeRecording(): void {}
