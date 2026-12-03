import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { feedbackTextByLanguage, type FeedbackTexts } from '../feedback/feedbackTemplates';
import { defaultUiLanguage, uiText, type UiLanguage, type UiTexts } from './uiText';

interface UiLanguageContextValue {
  uiLanguage: UiLanguage;
  toggleUiLanguage: () => void;
  text: UiTexts;
  feedbackText: FeedbackTexts;
}

const UiLanguageContext = createContext<UiLanguageContextValue | null>(null);

export function UiLanguageProvider({ children }: { children: ReactNode }) {
  const [uiLanguage, setUiLanguage] = useState<UiLanguage>(defaultUiLanguage);
  const contextValue = useMemo<UiLanguageContextValue>(
    () => ({
      uiLanguage,
      toggleUiLanguage: () => setUiLanguage((previousLanguage) => (previousLanguage === 'de' ? 'es' : 'de')),
      text: uiText[uiLanguage],
      feedbackText: feedbackTextByLanguage[uiLanguage],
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
