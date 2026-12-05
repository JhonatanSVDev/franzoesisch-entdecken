import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Character } from '@franzoesisch/content-schema';
import { audioPathFor } from '../src/audioNaming';
import { compileContent } from '../src/compileContent';
import { compileLessonSource, segmentDocumentLine } from '../src/compileLesson';

const TEST_CHARACTERS: Character[] = [
  { id: 'katrin', displayName: 'Katrin', voiceName: 'fr-FR-BrigitteNeural' },
  { id: 'claire', displayName: 'Claire', voiceName: 'fr-FR-DeniseNeural' },
  { id: 'narrator', displayName: 'Sprecher', voiceName: 'fr-FR-YvesNeural' },
];
const TEST_CONTEXT = { filePath: 'test.yaml', episodeId: 'ep99', charactersById: new Map(TEST_CHARACTERS.map((character) => [character.id, character])) };

/** A valid minimal lesson; each test breaks one line. */
function lessonYaml(overrides: { dialogueLine?: string; speakingBlock?: string; miniGameBlock?: string; extraBlocks?: string } = {}): string {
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
    'microExplanation: { titleGerman: "Titel", situationGerman: "Sich vorstellen", bodyGerman: "Text" }',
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
    // Added at the end, so the line numbers above stay the same.
    'vocabularySituationGerman: "Nachbarn"',
    overrides.extraBlocks ?? SCHREIBEN_BLOCK,
  ].join('\n');
}

const SCHREIBEN_BLOCK = [
  'schreiben:',
  '  id: sms',
  '  titleGerman: "Eine SMS"',
  '  receivedMessage: { from: claire, text: "Vous voulez prendre un café ?" }',
  '  taskGerman: "Antworte kurz."',
  '  modelAnswers: ["Oui, avec plaisir !"]',
].join('\n');

const LESEN_BLOCK = [
  'lesen:',
  '  titleGerman: "Ein Aushang"',
  '  introGerman: "Katrin liest:"',
  '  documentType: notice',
  '  document: |',
  '    AVIS AUX RÉSIDENTS',
  '',
  "    L'ascenseur est en panne jusqu'à vendredi.",
  '  glossary:',
  '    - { id: gl-ascenseur, french: "ascenseur", german: "der Aufzug" }',
  '    - { id: gl-en-panne, french: "en panne", german: "kaputt" }',
  '  questions:',
  '    - { id: was-kaputt, questionGerman: "Was ist kaputt?", options: ["Der Aufzug", "Die Haustür"] }',
].join('\n');

const HOEREN_UND_KURZ_GEUEBT_BLOCKS = [
  'hoerenZuerst:',
  '  questions:',
  '    - { id: hz-woher, questionGerman: "Woher kommt Katrin?", options: ["Aus Deutschland", "Aus Lyon", "Aus Paris"] }',
  'kurzGeuebt:',
  '  - { id: kg-vous-etes, sentence: "Vous ___ de Lyon ?", options: ["êtes", "avez"] }',
  '  - { id: kg-je-viens, instructionGerman: "Ergänze.", sentence: "Je ___ d\'Allemagne.", options: ["viens", "vient"] }',
].join('\n');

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

describe('the seven-step lesson blocks (PRD v6 4.1, 4.8–4.10)', () => {
  it('compiles Hören zuerst and Kurz geübt with the correct option first, and Kurz geübt as grammar review items', () => {
    const { lesson, diagnostics, warnings } = compileLessonSource(lessonYaml({ extraBlocks: `${HOEREN_UND_KURZ_GEUEBT_BLOCKS}\n${SCHREIBEN_BLOCK}` }), TEST_CONTEXT);
    expect(diagnostics).toEqual([]);
    expect(lesson?.hoerenZuerst).toEqual({
      instructionGerman: 'Hör dir das Gespräch an. Noch ohne Text!',
      questions: [{ id: 'ep99-l1/hz-woher', questionGerman: 'Woher kommt Katrin?', options: ['Aus Deutschland', 'Aus Lyon', 'Aus Paris'], correctOptionIndex: 0 }],
    });
    expect(lesson?.kurzGeuebt.map((gapExercise) => [gapExercise.instructionGerman, gapExercise.correctOptionIndex, gapExercise.solution.sentence.cleanText])).toEqual([
      ['Ergänze den Satz.', 0, 'Vous êtes de Lyon ?'],
      ['Ergänze.', 0, "Je viens d'Allemagne."],
    ]);
    const grammarItems = lesson?.reviewItems.filter((reviewItem) => reviewItem.kind === 'grammar');
    expect(grammarItems?.map((reviewItem) => reviewItem.gap?.sentenceWithGap)).toEqual(['Vous ___ de Lyon ?', "Je ___ d'Allemagne."]);
    // Only one speaking exercise in the test lesson: a warning, not an error.
    expect(warnings.map((warning) => warning.message)).toEqual([expect.stringContaining('ejercicios de habla')]);
  });

  it('compiles Schreiben with the received message in the sender voice', () => {
    const { lesson } = compileLessonSource(lessonYaml(), TEST_CONTEXT);
    expect(lesson?.schreiben?.receivedMessage?.senderName).toBe('Claire');
    expect(lesson?.schreiben?.receivedMessage?.spoken.audio.normal).toBe(audioPathFor('Vous voulez prendre un café ?', 'fr-FR-DeniseNeural', 'normal'));
    expect(lesson?.schreiben?.helpBlocks).toEqual([]);
  });

  it('compiles a Lesen document into lines with tappable glossary words that have audio', () => {
    const { lesson, diagnostics } = compileLessonSource(lessonYaml({ extraBlocks: LESEN_BLOCK }), TEST_CONTEXT);
    expect(diagnostics).toEqual([]);
    expect(lesson?.lesen?.documentLines).toEqual([
      [{ text: 'AVIS AUX RÉSIDENTS' }],
      [],
      [{ text: "L'" }, { text: 'ascenseur', glossaryId: 'ep99-l1/gl-ascenseur' }, { text: ' est ' }, { text: 'en panne', glossaryId: 'ep99-l1/gl-en-panne' }, { text: " jusqu'à vendredi." }],
    ]);
    expect(lesson?.lesen?.glossary[0]?.french.audio.normal).toBe(audioPathFor('ascenseur', 'fr-FR-YvesNeural', 'normal'));
  });

  it('reports a glossary word that is not in the document', () => {
    const brokenLesen = LESEN_BLOCK.replace('french: "en panne"', 'french: "en retard"');
    const { diagnostics } = compileLessonSource(lessonYaml({ extraBlocks: brokenLesen }), TEST_CONTEXT);
    expect(diagnostics.map((diagnostic) => diagnostic.message)).toEqual([expect.stringContaining('«en retard» no aparece en el documento')]);
  });

  it('requires exactly one of lesen or schreiben', () => {
    expect(compileLessonSource(lessonYaml({ extraBlocks: '' }), TEST_CONTEXT).diagnostics.map((diagnostic) => diagnostic.message)).toEqual([
      expect.stringContaining('exactamente uno de "lesen" o "schreiben"'),
    ]);
    const bothBlocks = compileLessonSource(lessonYaml({ extraBlocks: `${LESEN_BLOCK}\n${SCHREIBEN_BLOCK}` }), TEST_CONTEXT);
    expect(bothBlocks.lesson).toBeNull();
    expect(bothBlocks.diagnostics[0]?.message).toContain('exactamente uno');
  });

  it('warns about missing recommended steps without failing', () => {
    const { lesson, warnings } = compileLessonSource(lessonYaml(), TEST_CONTEXT);
    expect(lesson).not.toBeNull();
    expect(warnings.map((warning) => warning.message)).toEqual([
      expect.stringContaining('falta "hoerenZuerst"'),
      expect.stringContaining('"kurzGeuebt" tiene 0 ejercicios'),
      expect.stringContaining('ejercicios de habla'),
    ]);
  });

  it('reports a gap sentence without exactly one gap', () => {
    const blocks = `kurzGeuebt:\n  - { id: kg-zwei, sentence: "Je ___ de ___.", options: ["viens", "suis"] }\n${SCHREIBEN_BLOCK}`;
    expect(compileLessonSource(lessonYaml({ extraBlocks: blocks }), TEST_CONTEXT).diagnostics[0]?.message).toContain('exactamente un hueco');
  });
});

describe('segmentDocumentLine', () => {
  it('matches whole words case-insensitively, longer terms first', () => {
    const glossaryTerms = [
      { id: 'panne', french: 'panne' },
      { id: 'en-panne', french: 'en panne' },
      { id: 'lundi', french: 'Lundi' },
    ];
    expect(segmentDocumentLine('En panne le lundi, lundis non.', glossaryTerms)).toEqual([
      { text: 'En panne', glossaryId: 'en-panne' },
      { text: ' le ' },
      { text: 'lundi', glossaryId: 'lundi' },
      { text: ', lundis non.' },
    ]);
  });
});

describe('Episode 1 content (content/episodes/ep01)', () => {
  const compileResult = compileContent(resolve(import.meta.dirname, '../../../content'));
  const [firstEpisode] = compileResult.episodes;

  it('compiles without errors or warnings', () => {
    expect(compileResult.diagnostics).toEqual([]);
    expect(compileResult.warnings).toEqual([]);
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

  it('has the seven steps: Hören zuerst, two Kurz geübt items, Lesen in lessons 1 and 3, Schreiben in 2 and 4', () => {
    for (const lesson of firstEpisode?.lessons ?? []) {
      expect(lesson.hoerenZuerst?.questions.length).toBeGreaterThanOrEqual(1);
      expect(lesson.kurzGeuebt).toHaveLength(2);
    }
    expect(firstEpisode?.lessons.map((lesson) => (lesson.lesen ? 'lesen' : 'schreiben'))).toEqual(['lesen', 'schreiben', 'lesen', 'schreiben']);
    expect(firstEpisode?.lessons.map((lesson) => lesson.lesen?.documentType ?? null)).toEqual(['notice', null, 'chalkboard', null]);
  });

  it('lists each audio file once, in both speeds', () => {
    const audioPaths = compileResult.audioJobs.map((audioJob) => audioJob.path);
    expect(new Set(audioPaths).size).toBe(audioPaths.length);
    expect(compileResult.audioJobs.filter((audioJob) => audioJob.speed === 'slow')).toHaveLength(compileResult.audioJobs.length / 2);
  });
});
