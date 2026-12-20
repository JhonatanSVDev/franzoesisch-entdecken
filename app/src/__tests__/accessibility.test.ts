import { readdirSync, readFileSync, statSync } from 'fs';
import { join, relative, sep } from 'path';
import { canDoListText, describeEpisodeCompletion, orderEpisodesFirst } from '../episode/episodeClosing';
import { spokenLabel, spokenLabelIfDifferent } from '../ui/accessibilityText';
import { contrastRatio, MINIMUM_CONTROL_CONTRAST, MINIMUM_TEXT_CONTRAST } from '../ui/contrast';
import { MINIMUM_LABEL_FONT_SIZE, MINIMUM_TOUCH_SIZE, PALETTES, READING_FONT_SIZE, type AppColors, type ThemeName } from '../ui/theme';

type ColourName = Exclude<keyof AppColors, 'heroGlow'>;
const THEME_NAMES = Object.keys(PALETTES) as ThemeName[];

/** Every text colour on every background it is shown on (PRD 9: also the grey of silent letters). */
const TEXT_PAIRS: [ColourName, ColourName][] = [
  ['text', 'background'],
  ['text', 'cardBackground'],
  ['text', 'noticeBackground'],
  ['text', 'activeLineBackground'],
  ['mutedText', 'background'],
  ['mutedText', 'cardBackground'],
  ['mutedText', 'noticeBackground'],
  ['mutedText', 'feedbackBackground'],
  ['mutedText', 'activeLineBackground'],
  ['primary', 'feedbackBackground'],
  ['primary', 'background'],
  ['text', 'heroBackground'],
  ['text', 'feedbackBackground'],
  ['text', 'selectedBackground'],
  ['mutedText', 'heroBackground'],
  ['titleText', 'background'],
  ['titleText', 'heroBackground'],
  ['titleText', 'cardBackground'],
  ['primary', 'cardBackground'],
  ['primary', 'heroBackground'],
  ['primary', 'selectedBackground'],
  ['onAccentText', 'accentStart'],
  ['onAccentText', 'accentEnd'],
  ['onAccentText', 'recording'],
  ['onAccentText', 'primary'],
  ['goodWordText', 'goodWordBackground'],
  ['goodWordText', 'cardBackground'],
  ['improveWordText', 'improveWordBackground'],
  ['neutralWordText', 'neutralWordBackground'],
  ['masculine', 'cardBackground'],
  ['masculine', 'activeLineBackground'],
  ['feminine', 'cardBackground'],
  ['feminine', 'activeLineBackground'],
  ['silentLetters', 'cardBackground'],
  ['silentLetters', 'activeLineBackground'],
  ['silentLetters', 'background'],
  ['chalkText', 'chalkboardBackground'],
  ['messageBubbleText', 'messageBubbleBackground'],
  ['paperText', 'paperBackground'],
  ['masculine', 'paperBackground'],
  ['feminine', 'paperBackground'],
  ['silentLetters', 'paperBackground'],
  ['boardText', 'boardBackground'],
  ['boardTime', 'boardBackground'],
  ['boardAlert', 'boardBackground'],
  ['onPackageBand', 'packageBand'],
  ['menuText', 'menuBackground'],
  ['menuAccent', 'menuBackground'],
  ['posterText', 'posterBackground'],
  ['posterHighlight', 'posterBackground'],
  // Season 2 documents and writing forms.
  ['cardInk', 'cardPaperBackground'],
  ['silentLetters', 'cardPaperBackground'],
  ['newspaperText', 'newspaperBackground'],
  ['weatherText', 'weatherBackground'],
  ['weatherAccent', 'weatherBackground'],
  ['infoPanelText', 'infoPanelBackground'],
  ['infoPanelAccent', 'infoPanelBackground'],
  ['onPostBand', 'postBand'],
  ['menuAccent', 'paperBackground'],
  ['onAccentText', 'menuAccent'],
  ['goodWordText', 'paperBackground'],
  ['mutedText', 'paperBackground'],
  ['text', 'cardPaperBackground'],
  ['mutedText', 'cardPaperBackground'],
];

/** Outlines of buttons and choices and the liaison arc: non-text contrast (WCAG 1.4.11). */
const CONTROL_PAIRS: [ColourName, ColourName][] = [
  ['controlBorder', 'cardBackground'],
  ['controlBorder', 'background'],
  ['controlBorder', 'feedbackBackground'],
  ['controlBorder', 'noticeBackground'],
  ['controlBorder', 'heroBackground'],
  ['liaisonArc', 'cardBackground'],
  ['liaisonArc', 'activeLineBackground'],
];

const withThemes = (colourPairs: [ColourName, ColourName][]) =>
  THEME_NAMES.flatMap((themeName) => colourPairs.map(([foreground, background]) => [themeName, foreground, background] as const));

describe('contrast (PRD 9, WCAG AA) in the light and the dark theme', () => {
  it.each(withThemes(TEXT_PAIRS))('%s: text %s on %s is at least 4.5:1', (themeName, foreground, background) => {
    const palette = PALETTES[themeName];
    expect(contrastRatio(palette[foreground], palette[background])).toBeGreaterThanOrEqual(MINIMUM_TEXT_CONTRAST);
  });

  it.each(withThemes(CONTROL_PAIRS))('%s: outline %s on %s is at least 3:1', (themeName, foreground, background) => {
    const palette = PALETTES[themeName];
    expect(contrastRatio(palette[foreground], palette[background])).toBeGreaterThanOrEqual(MINIMUM_CONTROL_CONTRAST);
  });

  it('defines the same colours in both palettes', () => {
    expect(Object.keys(PALETTES.dark).sort()).toEqual(Object.keys(PALETTES.light).sort());
  });

  it('computes the known extremes', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
    expect(contrastRatio('#777777', '#777777')).toBeCloseTo(1, 5);
  });
});

describe('touch targets and TalkBack labels', () => {
  it('uses at least 48 dp for everything that can be tapped', () => {
    expect(MINIMUM_TOUCH_SIZE).toBeGreaterThanOrEqual(48);
  });

  it('reads labels without decorative symbols', () => {
    expect(spokenLabel('✓ Groß')).toBe('Groß');
    expect(spokenLabel('○  Noch offen')).toBe('Noch offen');
    expect(spokenLabel('ⓘ  Neue Lektionen sind da.')).toBe('Neue Lektionen sind da.');
    expect(spokenLabelIfDifferent('Weiter')).toBeUndefined();
    expect(spokenLabelIfDifferent('✓ Kopiert!')).toBe('Kopiert!');
    expect(spokenLabelIfDifferent(['a', 'b'])).toBeUndefined();
  });

  function sourceFilesIn(directory: string): string[] {
    return readdirSync(directory).flatMap((entryName) => {
      const entryPath = join(directory, entryName);
      if (statSync(entryPath).isDirectory()) return entryName === '__tests__' ? [] : sourceFilesIn(entryPath);
      return entryPath.endsWith('.tsx') ? [entryPath] : [];
    });
  }

  it('shows no informative text below the normal reading size (PRD 9)', () => {
    const appRoot = join(__dirname, '..', '..');
    const sourceFiles = [...sourceFilesIn(join(appRoot, 'app')), ...sourceFilesIn(join(appRoot, 'src'))].filter((sourceFile) => !sourceFile.includes(`${sep}debug${sep}`));
    const tooSmallTexts = sourceFiles.flatMap((sourceFile) =>
      [...readFileSync(sourceFile, 'utf8').matchAll(/fontSize: (\d+)/g)]
        .filter(([, fontSize]) => Number(fontSize) < MINIMUM_LABEL_FONT_SIZE)
        .map(([match]) => `${relative(appRoot, sourceFile)}: ${match}`),
    );
    expect(tooSmallTexts).toEqual([]);
    expect(READING_FONT_SIZE).toBeGreaterThanOrEqual(18);
  });

  it('gives every own touchable a role and a German label', () => {
    const appRoot = join(__dirname, '..', '..');
    const sourceFiles = [...sourceFilesIn(join(appRoot, 'app')), ...sourceFilesIn(join(appRoot, 'src'))];
    const touchablesWithoutLabel = sourceFiles.flatMap((sourceFile) => {
      const sourceText = readFileSync(sourceFile, 'utf8');
      return [...sourceText.matchAll(/<(Pressable|TouchableOpacity|TouchableHighlight)\b([^>]*)>/g)]
        .filter(([, , attributes = '']) => !/accessibilityRole=/.test(attributes) || (!/accessibilityLabel=/.test(attributes) && !/accessibilityRole="text"/.test(attributes)))
        .map(() => sourceFile);
    });
    expect(touchablesWithoutLabel).toEqual([]);
    // Text from react-native would skip the learner's font size: everything uses ui/AppText.
    const nativeTextImports = sourceFiles.filter((sourceFile) => /import \{[^}]*\bText\b[^}]*\} from 'react-native'/.test(readFileSync(sourceFile, 'utf8')));
    expect(nativeTextImports.map((sourceFile) => relative(appRoot, sourceFile).split(sep).join('/'))).toEqual(['src/ui/AppText.tsx']);
  });
});

describe('episode closing (PRD 4.6)', () => {
  const lessonIds = ['ep01-l1', 'ep01-l2', 'ep01-l3'];

  it('counts completed and skipped lessons', () => {
    const progress = new Map([
      ['ep01-l1', { status: 'completed' as const }],
      ['ep01-l2', { status: 'skipped' as const }],
      ['ep01-l3', { status: 'inProgress' as const }],
    ]);
    expect(describeEpisodeCompletion(lessonIds, progress)).toEqual({ finishedLessonCount: 2, lessonCount: 3, isComplete: false });
    expect(describeEpisodeCompletion(lessonIds, progress, 'ep01-l3')).toEqual({ finishedLessonCount: 3, lessonCount: 3, isComplete: true });
    expect(describeEpisodeCompletion([], new Map()).isComplete).toBe(false);
  });

  it('shows the «Du kannst jetzt» list without repeating the heading', () => {
    expect(canDoListText('Du kannst jetzt: dich vorstellen und bestellen.')).toBe('dich vorstellen und bestellen.');
    expect(canDoListText('dich vorstellen.')).toBe('dich vorstellen.');
  });

  it('puts the episode the learner came from first in «Mit KI üben»', () => {
    const loadedEpisodes = [{ episode: { id: 'ep01', order: 1 } }, { episode: { id: 'ep02', order: 2 } }, { episode: { id: 'ep03', order: 3 } }];
    expect(orderEpisodesFirst(loadedEpisodes, 'ep02').map(({ episode }) => episode.id)).toEqual(['ep02', 'ep01', 'ep03']);
    expect(orderEpisodesFirst(loadedEpisodes, undefined).map(({ episode }) => episode.id)).toEqual(['ep01', 'ep02', 'ep03']);
  });
});
