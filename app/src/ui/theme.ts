/**
 * Two palettes with the same names (PRD 2.4, 9):
 * - «Hell» (default): cream paper, navy text, terracotta main button and gold-bronze accents, like
 *   a warm watercolour travel journal.
 * - «Dunkel» (optional, «Dunkles Design» in the settings): night blue, warm dark cards, gold accents.
 * Calm, never red: "improve" is a soft orange. Every text colour has at least 4.5:1 contrast on the
 * backgrounds it is used on and every outline at least 3:1 (WCAG AA) — in both palettes;
 * src/__tests__/accessibility.test.ts checks all pairs.
 * Components read the active palette with useAppColors() / createThemedStyles (ui/ThemeContext.tsx).
 */
export interface AppColors {
  background: string;
  cardBackground: string;
  /** Warm card for the most important block of a screen (episode, closing). */
  heroBackground: string;
  /** Soft glow around the hero card (CSS box-shadow colour). */
  heroGlow: string;
  text: string;
  mutedText: string;
  /** Serif titles (Cinzel). */
  titleText: string;
  /** Small labels, links, icons of normal buttons, progress. */
  primary: string;
  primaryPressed: string;
  /** Main button: gradient from accentStart to accentEnd with onAccentText. */
  accentStart: string;
  accentEnd: string;
  onAccentText: string;
  /** Recording / chosen option: filled with onAccentText on top. */
  recording: string;
  selectedBackground: string;
  goodWordText: string;
  goodWordBackground: string;
  improveWordText: string;
  improveWordBackground: string;
  neutralWordText: string;
  neutralWordBackground: string;
  /** Normal buttons and feedback panels. */
  feedbackBackground: string;
  noticeBackground: string;
  activeLineBackground: string;
  /** Decorative lines between areas (no meaning of their own). */
  border: string;
  /** Outline of buttons and choices: ≥ 3:1 against every background (WCAG 1.4.11). */
  controlBorder: string;
  /** PRD 2.5: masculine = navy blue, feminine = terracotta, silent letters = readable grey. */
  masculine: string;
  feminine: string;
  silentLetters: string;
  liaisonArc: string;
  /** Lesen: chalkboard price list (PRD 4.9). */
  chalkboardBackground: string;
  chalkText: string;
  /** Lesen: SMS bubble. */
  messageBubbleBackground: string;
  messageBubbleText: string;
  /** Lesen: printed notice on paper (also receipts, doctor's advice and e-mails). */
  paperBackground: string;
  paperText: string;
  /** Lesen: station departure board — dark in both themes, amber times, highlighted delays. */
  boardBackground: string;
  boardText: string;
  boardTime: string;
  boardAlert: string;
  /** Lesen: coloured band of a medicine package. */
  packageBand: string;
  onPackageBand: string;
  /** Lesen: restaurant menu. */
  menuBackground: string;
  menuText: string;
  menuAccent: string;
  /** Lesen: night poster of an event programme. */
  posterBackground: string;
  posterText: string;
  posterHighlight: string;
  /** Season 2: handwritten card, postcard and diary page — cream paper, blue ink. */
  cardPaperBackground: string;
  cardInk: string;
  /** Season 2: newspaper clipping (greyish newsprint). */
  newspaperBackground: string;
  newspaperText: string;
  /** Season 2: weather forecast (sky blue), accent for headings and the warning. */
  weatherBackground: string;
  weatherText: string;
  weatherAccent: string;
  /** Season 2: brown tourist information panel — dark in both themes, like the real signs. */
  infoPanelBackground: string;
  infoPanelText: string;
  infoPanelAccent: string;
  /** Season 2: yellow band of the La Poste price list. */
  postBand: string;
  onPostBand: string;
}

export type ThemeName = 'light' | 'dark';

export const lightColors: AppColors = {
  background: '#FAF4E8',
  cardBackground: '#FFFDF8',
  heroBackground: '#F6E8CF',
  heroGlow: 'rgba(168, 67, 42, 0.16)',
  text: '#1B2A41',
  mutedText: '#4A5568',
  titleText: '#1F3354',
  primary: '#7A4A0C',
  primaryPressed: '#5E3906',
  accentStart: '#C0502A',
  accentEnd: '#A23C1C',
  onAccentText: '#FFFFFF',
  recording: '#A23C1C',
  selectedBackground: '#F4DDB0',
  goodWordText: '#1D6436',
  goodWordBackground: '#DDF1E3',
  improveWordText: '#8A4300',
  improveWordBackground: '#FBE5CA',
  neutralWordText: '#4A5568',
  neutralWordBackground: '#ECE6DA',
  feedbackBackground: '#F3EADA',
  noticeBackground: '#E9EEF4',
  activeLineBackground: '#F8E6C2',
  border: '#E2D6C0',
  controlBorder: '#8C6A3C',
  masculine: '#1F4E99',
  feminine: '#A3412A',
  silentLetters: '#5B6370',
  liaisonArc: '#A3412A',
  chalkboardBackground: '#2D3B33',
  chalkText: '#F4F1E8',
  messageBubbleBackground: '#DCEAF7',
  messageBubbleText: '#1B2A41',
  paperBackground: '#FFFFFF',
  paperText: '#1B2A41',
  boardBackground: '#111A2B',
  boardText: '#F5F7FA',
  boardTime: '#FFC845',
  boardAlert: '#FF9E80',
  packageBand: '#1F6F63',
  onPackageBand: '#FFFFFF',
  menuBackground: '#FFF8EC',
  menuText: '#3B2412',
  menuAccent: '#8A3B1E',
  posterBackground: '#1D1747',
  posterText: '#FFF4D6',
  posterHighlight: '#FFD166',
  cardPaperBackground: '#FFF6E0',
  cardInk: '#1E3A8A',
  newspaperBackground: '#F1EDE4',
  newspaperText: '#222222',
  weatherBackground: '#E3F1FB',
  weatherText: '#12324A',
  weatherAccent: '#0B5A8A',
  infoPanelBackground: '#4E3319',
  infoPanelText: '#FFF6E6',
  infoPanelAccent: '#FFD08A',
  postBand: '#FFCD00',
  onPostBand: '#1B2A41',
};

export const darkColors: AppColors = {
  background: '#0B0F16',
  cardBackground: '#161B24',
  heroBackground: '#1E1810',
  heroGlow: 'rgba(232, 180, 78, 0.22)',
  text: '#F3EDE2',
  mutedText: '#B3AC9F',
  titleText: '#F2D9A0',
  primary: '#E8B44E',
  primaryPressed: '#C99632',
  accentStart: '#F7A21B',
  accentEnd: '#EC6A12',
  onAccentText: '#1B1206',
  recording: '#E8B44E',
  selectedBackground: '#3A2D12',
  goodWordText: '#86E3A6',
  goodWordBackground: '#12301F',
  improveWordText: '#FFC380',
  improveWordBackground: '#3A2711',
  neutralWordText: '#B3AC9F',
  neutralWordBackground: '#232833',
  feedbackBackground: '#221D14',
  noticeBackground: '#1D222C',
  activeLineBackground: '#2C2412',
  border: '#262C38',
  controlBorder: '#8F7A4E',
  masculine: '#93BBFF',
  feminine: '#FFA285',
  silentLetters: '#9DA5B0',
  liaisonArc: '#C9A24E',
  chalkboardBackground: '#22302A',
  chalkText: '#F4F1E8',
  messageBubbleBackground: '#1F3550',
  messageBubbleText: '#F3EDE2',
  paperBackground: '#242934',
  paperText: '#F3EDE2',
  boardBackground: '#0A101C',
  boardText: '#F5F7FA',
  boardTime: '#FFC845',
  boardAlert: '#FF9E80',
  packageBand: '#1F6F63',
  onPackageBand: '#FFFFFF',
  menuBackground: '#2A2419',
  menuText: '#F3E6CF',
  menuAccent: '#E8B44E',
  posterBackground: '#1D1747',
  posterText: '#FFF4D6',
  posterHighlight: '#FFD166',
  cardPaperBackground: '#2B2618',
  cardInk: '#BFD3FF',
  newspaperBackground: '#2A2A28',
  newspaperText: '#ECE8DE',
  weatherBackground: '#13283A',
  weatherText: '#E6F2FB',
  weatherAccent: '#8FD0FF',
  infoPanelBackground: '#3E2813',
  infoPanelText: '#FFF6E6',
  infoPanelAccent: '#FFD08A',
  postBand: '#FFCD00',
  onPostBand: '#1B2A41',
};

export const PALETTES: Record<ThemeName, AppColors> = { light: lightColors, dark: darkColors };

/** Cinzel (serif capitals, loaded in app/_layout.tsx) for titles; the body stays the readable system font. */
export const appFonts = {
  display: 'Cinzel_700Bold',
  displaySemiBold: 'Cinzel_600SemiBold',
};

export const MINIMUM_TOUCH_SIZE = 48;

/** PRD 9: no informative text below the normal reading size (before the learner's text size). */
export const READING_FONT_SIZE = 18;
/** Only for short labels in bold capitals (eyebrows); still scaled with the learner's text size. */
export const MINIMUM_LABEL_FONT_SIZE = 16;
