import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { learnerMessagesByLanguage, type LearnerMessages } from '../feedback/learnerMessages';
import { defaultUiLanguage, uiText, type UiLanguage, type UiTexts } from './uiText';

interface UiLanguageContextValue {
  uiLanguage: UiLanguage;
  toggleUiLanguage: () => void;
  text: UiTexts;
  /** Learner-facing messages outside the guided templates (German; Spanish only for testing). */
  learnerMessages: LearnerMessages;
}

const UiLanguageContext = createContext<UiLanguageContextValue | null>(null);

export function UiLanguageProvider({ children }: { children: ReactNode }) {
  const [uiLanguage, setUiLanguage] = useState<UiLanguage>(defaultUiLanguage);
  const contextValue = useMemo<UiLanguageContextValue>(
    () => ({
      uiLanguage,
      toggleUiLanguage: () => setUiLanguage((previousLanguage) => (previousLanguage === 'de' ? 'es' : 'de')),
      text: uiText[uiLanguage],
      learnerMessages: learnerMessagesByLanguage[uiLanguage],
    }),
    [uiLanguage],
  );
  return <UiLanguageContext.Provider value={contextValue}>{children}</UiLanguageContext.Provider>;
}

export function useUiLanguage(): UiLanguageContextValue {
  const contextValue = useContext(UiLanguageContext);
  if (!contextValue) throw new Error('useUiLanguage must be used inside UiLanguageProvider');
  return contextValue;
}
