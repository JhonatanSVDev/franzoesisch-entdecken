import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

export interface DebugLogEntry {
  entryId: number;
  timestamp: string;
  cardName: string;
  usedMode: 'online' | 'offline';
  latencyMilliseconds: number;
  succeeded: boolean;
  rawResponseBody: unknown;
  errorText: string | null;
  additionalInfo?: Record<string, unknown>;
}

type NewDebugLogEntry = Omit<DebugLogEntry, 'entryId' | 'timestamp'>;

interface DebugLogContextValue {
  debugLogEntries: DebugLogEntry[];
  addDebugLogEntry: (newEntry: NewDebugLogEntry) => void;
}

const DebugLogContext = createContext<DebugLogContextValue | null>(null);
const MAXIMUM_KEPT_ENTRIES = 20;

export function DebugLogProvider({ children }: { children: ReactNode }) {
  const [debugLogEntries, setDebugLogEntries] = useState<DebugLogEntry[]>([]);
  const addDebugLogEntry = useCallback((newEntry: NewDebugLogEntry) => {
    setDebugLogEntries((previousEntries) =>
      [{ ...newEntry, entryId: Date.now() + Math.random(), timestamp: new Date().toLocaleTimeString() }, ...previousEntries].slice(
        0,
        MAXIMUM_KEPT_ENTRIES,
      ),
    );
  }, []);
  const contextValue = useMemo(() => ({ debugLogEntries, addDebugLogEntry }), [debugLogEntries, addDebugLogEntry]);
  return <DebugLogContext.Provider value={contextValue}>{children}</DebugLogContext.Provider>;
}

export function useDebugLog(): DebugLogContextValue {
  const contextValue = useContext(DebugLogContext);
  if (!contextValue) throw new Error('useDebugLog must be used inside DebugLogProvider');
  return contextValue;
}
