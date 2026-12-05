/**
 * "Adventure" look: a night-blue background, warm dark cards, gold accents and an orange main
 * button, like an expedition journal. Calm, never red: "improve" is a soft orange (PRD 2.4, 2.5).
 * Every text colour has at least 4.5:1 contrast on the backgrounds it is used on and every outline
 * at least 3:1 (WCAG AA, PRD 9) — src/__tests__/accessibility.test.ts checks all pairs.
 */
export const appColors = {
  background: '#0B0F16',
  cardBackground: '#161B24',
  /** Warm, slightly golden card for the most important block of a screen (episode, closing). */
  heroBackground: '#1E1810',
  text: '#F3EDE2',
  mutedText: '#B3AC9F',
  /** Serif titles (Cinzel) in pale gold. */
  titleText: '#F2D9A0',
  /** Gold: small labels, links, outlines of normal buttons, progress. */
  primary: '#E8B44E',
  primaryPressed: '#C99632',
  /** Main button: orange gradient with dark text (white would not reach 4.5:1 on orange). */
  accentStart: '#F7A21B',
  accentEnd: '#EC6A12',
  onAccentText: '#1B1206',
  /** Recording / chosen option: gold fill with dark text. */
  recording: '#E8B44E',
  selectedBackground: '#3A2D12',
  goodWordText: '#86E3A6',
  goodWordBackground: '#12301F',
  improveWordText: '#FFC380',
  improveWordBackground: '#3A2711',
  neutralWordText: '#B3AC9F',
  neutralWordBackground: '#232833',
  /** Normal buttons and feedback panels. */
  feedbackBackground: '#221D14',
  noticeBackground: '#1D222C',
  activeLineBackground: '#2C2412',
  /** Decorative lines between areas (no meaning of their own). */
  border: '#262C38',
  /** Outline of buttons and choices: ≥ 3:1 against every dark background (WCAG 1.4.11). */
  controlBorder: '#8F7A4E',
  /** PRD 2.5: masculine = blue, feminine = coral (light shades for the dark background), silent letters = grey. */
  masculine: '#93BBFF',
  feminine: '#FFA285',
  silentLetters: '#9DA5B0',
  liaisonArc: '#C9A24E',
};

/** Cinzel (serif capitals, loaded in app/_layout.tsx) for titles; the body stays the readable system font. */
export const appFonts = {
  display: 'Cinzel_700Bold',
  displaySemiBold: 'Cinzel_600SemiBold',
};

export const MINIMUM_TOUCH_SIZE = 48;
