import { markedSentenceSchema } from '@franzoesisch/content-schema';
import { AI_PRACTICE_LEVELS, fillLevelPlaceholder, hasLevelPlaceholder, initialPromptLevel, LEVEL_PLACEHOLDER } from '../episode/aiPracticePrompt';
import { germanTexts } from '../i18n/de';
import { buildLegendExample, LEGEND_SECTIONS, segmentsOfMarkedWord } from '../markings/legendExamples';
import { DEFAULT_APP_SETTINGS, isValidSettingValue, settingsFromStoredRows } from '../persistence/settingsRepository';

describe('«Was bedeuten die Farben?» examples (PRD v7 2.5)', () => {
  it('splits silent letters out of a word', () => {
    expect(segmentsOfMarkedWord('croissan[t]')).toEqual([
      { text: 'croissan', isSilent: false },
      { text: 't', isSilent: true },
    ]);
    expect(segmentsOfMarkedWord('parl[ent]')).toEqual([
      { text: 'parl', isSilent: false },
      { text: 'ent', isSilent: true },
    ]);
    expect(segmentsOfMarkedWord('Vous')).toEqual([{ text: 'Vous', isSilent: false }]);
  });

  it('builds valid marked sentences whose clean text is what the voice reads', () => {
    const example = buildLegendExample([{ markedWord: 'Vous', hasLiaisonToNext: true }, { markedWord: 'êt[es]' }]);
    expect(markedSentenceSchema.parse(example)).toEqual(example);
    expect(example.cleanText).toBe('Vous êtes');
    expect(example.words[0]?.liaisonToNext).toBe(true);
    expect(example.words[1]?.trailingText).toBe('');
  });

  it('has one section per sign, each with a tappable example that really shows the sign', () => {
    expect(LEGEND_SECTIONS.map((legendSection) => legendSection.sectionKey)).toEqual(['gender', 'silentLetters', 'liaison']);
    const examplesOf = (sectionKey: string) => LEGEND_SECTIONS.find((legendSection) => legendSection.sectionKey === sectionKey)?.examples ?? [];
    const genderExamples = examplesOf('gender');
    expect(genderExamples.map((example) => example.cleanText)).toEqual(['un croissant', 'une baguette', "l'ail"]);
    expect(new Set(genderExamples.flatMap((example) => example.words.map((displayWord) => displayWord.genderGroup?.gender)))).toEqual(new Set(['m', 'f']));
    expect(genderExamples[2]?.words[0]?.showsGenderLabel).toBe(true);
    for (const example of examplesOf('silentLetters')) {
      expect(example.words.some((displayWord) => displayWord.segments.some((textSegment) => textSegment.isSilent))).toBe(true);
    }
    for (const example of examplesOf('liaison')) expect(example.words[0]?.liaisonToNext).toBe(true);
    for (const legendSection of LEGEND_SECTIONS) for (const example of legendSection.examples) markedSentenceSchema.parse(example);
  });

  it('remembers the tutorial and the light-markup notice as stored settings', () => {
    expect(DEFAULT_APP_SETTINGS.hasSeenMarkingsLegend).toBe(false);
    expect(DEFAULT_APP_SETTINGS.hasSeenLightMarkupNotice).toBe(false);
    expect(isValidSettingValue('hasSeenMarkingsLegend', true)).toBe(true);
    expect(isValidSettingValue('hasSeenMarkingsLegend', 'ja')).toBe(false);
    const storedSettings = settingsFromStoredRows([
      { setting_key: 'hasSeenMarkingsLegend', setting_value: 'true' },
      { setting_key: 'hasSeenLightMarkupNotice', setting_value: '"kaputt"' },
    ]);
    expect(storedSettings.hasSeenMarkingsLegend).toBe(true);
    expect(storedSettings.hasSeenLightMarkupNotice).toBe(false);
  });
});

describe('«Mit KI üben»: [dein Niveau] (PRD v7 4.7)', () => {
  const episodePrompt = `Spiel bitte Claire. Mein Französisch ist auf Niveau ${LEVEL_PLACEHOLDER}.`;

  it('fills the gap with the level label', () => {
    expect(fillLevelPlaceholder(episodePrompt, germanTexts.levelLabels['A2+'])).toBe('Spiel bitte Claire. Mein Französisch ist auf Niveau A2+.');
    expect(fillLevelPlaceholder(episodePrompt, germanTexts.levelLabels['A1-A2'])).toBe('Spiel bitte Claire. Mein Französisch ist auf Niveau A1–A2.');
    expect(fillLevelPlaceholder(`${LEVEL_PLACEHOLDER} / ${LEVEL_PLACEHOLDER}`, 'B1')).toBe('B1 / B1');
    expect(fillLevelPlaceholder('Kein Platzhalter.', 'B1')).toBe('Kein Platzhalter.');
  });

  it('uses the level test first, else the level of the episode', () => {
    expect(initialPromptLevel('B1', 'A2+')).toBe('B1');
    expect(initialPromptLevel('A1-A2', 'A2')).toBe('A1-A2');
    expect(initialPromptLevel('', 'A2+')).toBe('A2+');
  });

  it('offers every level, and knows when a prompt has the gap', () => {
    expect(AI_PRACTICE_LEVELS).toEqual(['A1-A2', 'A2', 'A2+', 'B1']);
    expect(hasLevelPlaceholder(episodePrompt)).toBe(true);
    expect(hasLevelPlaceholder('Mein Französisch ist auf Niveau A2.')).toBe(false);
  });
});
