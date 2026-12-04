import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Character } from '@franzoesisch/content-schema';
import { audioPathFor } from '../src/audioNaming';
import { compileContent } from '../src/compileContent';
import { compileLessonSource } from '../src/compileLesson';

const TEST_CHARACTERS: Character[] = [
  { id: 'katrin', displayName: 'Katrin', voiceName: 'fr-FR-BrigitteNeural' },
  { id: 'claire', displayName: 'Claire', voiceName: 'fr-FR-DeniseNeural' },
  { id: 'narrator', displayName: 'Sprecher', voiceName: 'fr-FR-YvesNeural' },
];
const TEST_CONTEXT = { filePath: 'test.yaml', episodeId: 'ep99', charactersById: new Map(TEST_CHARACTERS.map((character) => [character.id, character])) };

/** A valid minimal lesson; each test breaks one line. */
function lessonYaml(overrides: { dialogueLine?: string; speakingBlock?: string; miniGameBlock?: string } = {}): string {
  return [
    'id: ep99-l1',
    'order: 1',
    'titleGerman: "Test"',
    'goalGerman: "Test"',
    'scene: { illustration: l1-scene, description: "Escena" }',
    'vocabulary:',
    '  - { id: la-voisine, french: "{f:la voisin[e]}", german: "die Nachbarin", example: "C\'es[t] {f:ma voisin[e]}." }',
    'dialogue:',
    `  - line: "${overrides.dialogueLine ?? '@claire: Bonjour ! Vous‿êt[es] {f:la nouvell[e] voisin[e]} ?'}"`,
    '    german: "Hallo!"',
    'microExplanation: { titleGerman: "Titel", bodyGerman: "Text" }',
    'speaking:',
    overrides.speakingBlock ??
      [
        '  - type: katrinsSatz',
        '    id: aus-deutschland',
        '    instructionGerman: "Sag, dass du aus Deutschland kommst."',
        '    acceptedAnswers: ["Je viens d\'Allemagne.", "Je suis allemande."]',
      ].join('\n'),
    'miniGame:',
    overrides.miniGameBlock ??
      ['  type: satzBauen', '  id: woher', '  instructionGerman: "Bau den Satz."', '  blocks: ["Et", "vous,", "vous", "venez", "d\'où", "?"]', '  solution: "Et vous, vous venez d\'où ?"'].join('\n'),
  ].join('\n');
}

describe('compileLessonSource', () => {
  it('compiles a valid lesson with prefixed ids, audio paths and review items', () => {
    const { lesson, diagnostics } = compileLessonSource(lessonYaml(), TEST_CONTEXT);
    expect(diagnostics).toEqual([]);
    expect(lesson?.vocabulary[0]?.id).toBe('ep99-l1/la-voisine');
    expect(lesson?.dialogue[0]?.spoken.audio.normal).toBe(audioPathFor('Bonjour ! Vous êtes la nouvelle voisine ?', 'fr-FR-DeniseNeural', 'normal'));
    expect(lesson?.reviewItems.map((reviewItem) => reviewItem.id)).toEqual(['ep99-l1/la-voisine', 'ep99-l1/aus-deutschland']);
    expect(lesson?.reviewItems[1]?.alternativeAnswers).toEqual(['Je suis allemande.']);
    expect(lesson?.reviewItems[1]?.germanIsInstruction).toBe(true);
    expect(lesson?.reviewItems[0]?.germanIsInstruction).toBeUndefined();
  });

  it('reports an unknown character with its line', () => {
    const { lesson, diagnostics } = compileLessonSource(lessonYaml({ dialogueLine: '@clare: Bonjour !' }), TEST_CONTEXT);
    expect(lesson).toBeNull();
    expect(diagnostics).toEqual([expect.objectContaining({ filePath: 'test.yaml', line: 9, message: expect.stringContaining('personaje desconocido "clare"') })]);
  });

  it('reports an unclosed bracket in a dialogue line at its line and column', () => {
    const { diagnostics } = compileLessonSource(lessonYaml({ dialogueLine: '@claire: Je vien[s d[e] Munich.' }), TEST_CONTEXT);
    // line 9 is `  - line: "@claire: Je vien[s d[e] Munich."`; the "[" is at column 28
    expect(diagnostics).toEqual([expect.objectContaining({ line: 9, column: 28, message: expect.stringContaining('"[" sin cerrar') })]);
  });

  it('reports katrinsSatz without accepted answers', () => {
    const speakingBlock = ['  - type: katrinsSatz', '    id: leer', '    instructionGerman: "Sag etwas."', '    acceptedAnswers: []'].join('\n');
    const { diagnostics } = compileLessonSource(lessonYaml({ speakingBlock }), TEST_CONTEXT);
    expect(diagnostics).toEqual([expect.objectContaining({ line: 16, message: expect.stringContaining('al menos una respuesta') })]);
  });

  it('reports openEvaluation without required words, and required words missing from the answers', () => {
    const speakingBlock = [
      '  - type: katrinsSatz',
      '    id: warum',
      '    instructionGerman: "Sag, warum."',
      '    acceptedAnswers: ["Parce que j\'aime Lyon."]',
      '    requiredWords: ["car"]',
      '  - type: katrinsSatz',
      '    id: offen',
      '    instructionGerman: "Sag, warum."',
      '    acceptedAnswers: ["Parce que j\'aime Lyon."]',
      '    openEvaluation: true',
    ].join('\n');
    const { diagnostics } = compileLessonSource(lessonYaml({ speakingBlock }), TEST_CONTEXT);
    expect(diagnostics.map((diagnostic) => diagnostic.message)).toEqual([
      expect.stringContaining('"car" no aparece'),
      expect.stringContaining('openEvaluation necesita "requiredWords"'),
    ]);
  });

  it('detects the satzBauen blocks from the script that cannot form the solution', () => {
    const miniGameBlock = ['  type: satzBauen', '  id: woher', '  instructionGerman: "Bau den Satz."', '  blocks: ["vous", "d\'où", "venez", "Et", "?"]', '  solution: "Et vous, vous venez d\'où ?"'].join('\n');
    const { diagnostics } = compileLessonSource(lessonYaml({ miniGameBlock }), TEST_CONTEXT);
    expect(diagnostics).toEqual([expect.objectContaining({ line: 21, message: expect.stringContaining('no se puede formar la solución') })]);
  });

  it('reports a correctOption that does not exist and a duplicated id', () => {
    const miniGameBlock = [
      '  type: multipleChoice',
      '  id: la-voisine',
      '  instructionGerman: "Wähle."',
      '  items:',
      '    - { prompt: "J\'___ cinquante-cinq ans.", options: ["ai", "suis"], correctOption: 2 }',
    ].join('\n');
    const { diagnostics } = compileLessonSource(lessonYaml({ miniGameBlock }), TEST_CONTEXT);
    expect(diagnostics.map((diagnostic) => diagnostic.message)).toEqual([
      expect.stringContaining('id "la-voisine" repetido'),
      expect.stringContaining('correctOption 2 no existe'),
    ]);
  });

  it('reports unknown fields and YAML syntax errors', () => {
    expect(compileLessonSource(`${lessonYaml()}\nunknownField: 1`, TEST_CONTEXT).diagnostics[0]?.message).toContain('unknownField');
    expect(compileLessonSource('id: [unclosed', TEST_CONTEXT).diagnostics[0]?.message).toContain('YAML no válido');
  });
});

describe('Episode 1 content (content/episodes/ep01)', () => {
  const compileResult = compileContent(resolve(import.meta.dirname, '../../../content'));
  const [firstEpisode] = compileResult.episodes;

  it('compiles without errors', () => {
    expect(compileResult.diagnostics).toEqual([]);
    expect(firstEpisode?.lessons.map((lesson) => lesson.id)).toEqual(['ep01-l1', 'ep01-l2', 'ep01-l3', 'ep01-l4']);
  });

  it('keeps the script markup examples as tokens', () => {
    const allWords = firstEpisode?.lessons.flatMap((lesson) => lesson.dialogue.flatMap((dialogueLine) => dialogueLine.spoken.sentence.words)) ?? [];
    const lessonTwo = firstEpisode?.lessons[1];
    const deuxFils = lessonTwo?.dialogue[8]?.spoken.sentence.words.filter((displayWord) => displayWord.genderGroup?.gender === 'm');
    expect(deuxFils?.map((displayWord) => displayWord.segments)).toEqual([
      [{ text: 'deu', isSilent: false }, { text: 'x', isSilent: true }],
      [{ text: 'fi', isSilent: false }, { text: 'l', isSilent: true }, { text: 's', isSilent: false }],
    ]);
    expect(allWords.filter((displayWord) => displayWord.liaisonToNext).length).toBeGreaterThan(10);
  });

  it('every speaking exercise and mini-game has the data the app needs', () => {
    for (const lesson of firstEpisode?.lessons ?? []) {
      expect(lesson.speaking.length).toBeGreaterThanOrEqual(3);
      expect(lesson.speaking.some((exercise) => exercise.type === 'freieAntwort')).toBe(true);
      expect(lesson.reviewItems.length).toBeGreaterThan(5);
    }
    expect(firstEpisode?.lessons.map((lesson) => lesson.miniGame.type)).toEqual(['satzBauen', 'multipleChoice', 'hoerenUndWaehlen', 'zuordnen']);
    expect(firstEpisode?.lessons[0]?.canDoChallenge).toHaveLength(3);
  });

  it('lists each audio file once, in both speeds', () => {
    const audioPaths = compileResult.audioJobs.map((audioJob) => audioJob.path);
    expect(new Set(audioPaths).size).toBe(audioPaths.length);
    expect(compileResult.audioJobs.filter((audioJob) => audioJob.speed === 'slow')).toHaveLength(compileResult.audioJobs.length / 2);
  });
});
