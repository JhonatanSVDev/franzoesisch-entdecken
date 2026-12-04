/**
 * Calm colours (PRD 2.4, 2.5, 9). "Improve" is a soft orange — never red.
 * Contrast on white: text 14:1, silent letters 5.7:1, masculine 11:1, feminine 6.1:1 (WCAG AA ≥ 4.5:1).
 */
export const appColors = {
  background: '#F6F4EF',
  cardBackground: '#FFFFFF',
  text: '#1F2933',
  mutedText: '#545F6C',
  primary: '#2F5DA8',
  primaryPressed: '#244A87',
  recording: '#C2410C',
  goodWordText: '#1E6B34',
  goodWordBackground: '#E3F4E6',
  improveWordText: '#8A4500',
  improveWordBackground: '#FFEBD2',
  neutralWordText: '#545F6C',
  neutralWordBackground: '#EFEFEC',
  feedbackBackground: '#EEF3FB',
  noticeBackground: '#F1F1EC',
  /** Decorative lines between areas (no meaning of their own). */
  border: '#E2E0D8',
  /** Outline of buttons and choices: ≥ 3:1 against white and the page background (WCAG 1.4.11). */
  controlBorder: '#7A8594',
  activeLineBackground: '#FFF6DD',
  /** PRD 2.5: masculine = navy, feminine = terracotta, silent letters = readable grey. */
  masculine: '#1F3A68',
  feminine: '#A3472A',
  silentLetters: '#5F6670',
  liaisonArc: '#7A8594',
};

export const MINIMUM_TOUCH_SIZE = 48;
