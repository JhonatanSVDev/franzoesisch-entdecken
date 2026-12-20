import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Character } from '@franzoesisch/content-schema';
import { audioPathFor } from '../src/audioNaming';
import { compileContent, findMainVoiceConflicts, findSharedVoicesInEpisode, findSharedVoicesInLesson } from '../src/compileContent';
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

  it('accepts openEvaluation without required words (offline the word count decides) and reports required words missing from the answers', () => {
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
    ]);
  });

  it('compiles a spelling Katrins Satz with evaluation "reference" (empty calibration until content:build) and reports wrong combinations', () => {
    const validBlock = [
      '  - type: katrinsSatz',
      '    id: weber',
      '    instructionGerman: "Buchstabier Weber."',
      '    evaluation: reference',
      '    acceptedAnswers: ["Double V, E, B, E, R."]',
    ].join('\n');
    const { lesson, diagnostics } = compileLessonSource(lessonYaml({ speakingBlock: validBlock }), TEST_CONTEXT);
    expect(diagnostics).toEqual([]);
    expect(lesson?.speaking[0]).toMatchObject({ type: 'katrinsSatz', evaluation: 'reference', referenceUnreliableWords: [], referenceWordScores: [], openEvaluation: false });

    const { lesson: closedLesson } = compileLessonSource(lessonYaml(), TEST_CONTEXT);
    expect(closedLesson?.speaking[0]).not.toHaveProperty('evaluation');
    expect(closedLesson?.speaking[0]).not.toHaveProperty('referenceWordScores');

    const invalidBlock = [
      '  - type: katrinsSatz',
      '    id: weber',
      '    instructionGerman: "Buchstabier Weber."',
      '    evaluation: reference',
      '    openEvaluation: true',
      '    acceptedAnswers: ["Double V, E, B, E, R.", "W, E, B, E, R."]',
    ].join('\n');
    const { diagnostics: invalidDiagnostics } = compileLessonSource(lessonYaml({ speakingBlock: invalidBlock }), TEST_CONTEXT);
    expect(invalidDiagnostics.map((diagnostic) => diagnostic.message)).toEqual([
      expect.stringContaining('no se combina con openEvaluation'),
      expect.stringContaining('exactamente una respuesta'),
    ]);
  });

  it('passes writingCriteria through to the Schreiben step and limits it to 400 characters', () => {
    const criteria = 'Formal register: «vous», «Monsieur», «Cordialement»; no «Salut», no «Bisous».';
    const { lesson, diagnostics } = compileLessonSource(lessonYaml({ extraBlocks: `${SCHREIBEN_BLOCK}\n  writingCriteria: "${criteria}"` }), TEST_CONTEXT);
    expect(diagnostics).toEqual([]);
    expect(lesson?.schreiben?.writingCriteria).toBe(criteria);
    expect(compileLessonSource(lessonYaml(), TEST_CONTEXT).lesson?.schreiben).not.toHaveProperty('writingCriteria');

    const { diagnostics: tooLong } = compileLessonSource(lessonYaml({ extraBlocks: `${SCHREIBEN_BLOCK}\n  writingCriteria: "${'x'.repeat(401)}"` }), TEST_CONTEXT);
    expect(tooLong).toEqual([expect.objectContaining({ message: expect.stringContaining('máximo 400') })]);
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

  it('compiles a group chat (Season 2) with its senders, tappable words and «Sender : » fallback lines, and rejects a chat with "document"', () => {
    const groupChatLesen = [
      'lesen:',
      '  titleGerman: "Die Gruppe"',
      '  introGerman: "Im Chat:"',
      '  documentType: groupChat',
      '  groupChat:',
      '    groupName: "Surprise pour Katrin"',
      '    memberCount: 9',
      '    messages:',
      '      - { sender: "Claire (2e)", text: "Bonjour à tous !\\nChut… c\'est une surprise !" }',
      '      - { sender: "Karim", text: "Je serai là !" }',
      '  glossary:',
      '    - { id: gl-chut, french: "Chut…", german: "Psst …" }',
      '  questions:',
      '    - { id: le-wer, questionGerman: "Wer kommt?", options: ["Karim", "Niemand"] }',
    ].join('\n');
    const { lesson, diagnostics } = compileLessonSource(lessonYaml({ extraBlocks: groupChatLesen }), TEST_CONTEXT);
    expect(diagnostics).toEqual([]);
    expect(lesson?.lesen?.groupChat).toEqual({
      groupName: 'Surprise pour Katrin',
      memberCount: 9,
      messages: [
        { senderName: 'Claire (2e)', lines: [[{ text: 'Bonjour à tous !' }], [{ text: 'Chut…', glossaryId: 'ep99-l1/gl-chut' }, { text: " c'est une surprise !" }]] },
        { senderName: 'Karim', lines: [[{ text: 'Je serai là !' }]] },
      ],
    });
    expect(lesson?.lesen?.documentLines.map((line) => line.map((segment) => segment.text).join(''))).toContain('Karim : Je serai là !');

    const chatWithDocument = groupChatLesen.replace('  groupChat:', '  document: "Bonjour"\n  groupChat:');
    expect(compileLessonSource(lessonYaml({ extraBlocks: chatWithDocument }), TEST_CONTEXT).diagnostics.map((diagnostic) => diagnostic.message)).toEqual([
      expect.stringContaining('no en "document"'),
    ]);
    const chatWithoutMessages = groupChatLesen.replace(/ {2}groupChat:[\s\S]*?(?= {2}glossary:)/, '');
    expect(compileLessonSource(lessonYaml({ extraBlocks: chatWithoutMessages }), TEST_CONTEXT).diagnostics.map((diagnostic) => diagnostic.message)).toContainEqual(
      expect.stringContaining('necesita "groupChat"'),
    );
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

describe('light markup (markupStyle: light, from Episode 2)', () => {
  const markupWarningsOf = (compileResult: ReturnType<typeof compileLessonSource>) =>
    compileResult.warnings.filter((warning) => warning.message.includes('marcado ligero'));

  it('warns when a dialogue line marks silent letters or gender, and accepts liaisons only', () => {
    const lightContext = { ...TEST_CONTEXT, markupStyle: 'light' as const };
    const heavyResult = compileLessonSource(lessonYaml(), lightContext);
    expect(heavyResult.diagnostics).toEqual([]);
    expect(markupWarningsOf(heavyResult)).toHaveLength(1);
    expect(markupWarningsOf(heavyResult)[0]?.line).toBe(9);

    const liaisonOnlyResult = compileLessonSource(lessonYaml({ dialogueLine: '@claire: Bonjour ! Vous‿êtes la nouvelle voisine ?' }), lightContext);
    expect(markupWarningsOf(liaisonOnlyResult)).toEqual([]);
    expect(liaisonOnlyResult.lesson?.dialogue[0]?.spoken.sentence.words.some((displayWord) => displayWord.liaisonToNext)).toBe(true);
  });

  it('keeps full markup in vocabulary cards even in light episodes, and full episodes never warn', () => {
    const lightResult = compileLessonSource(lessonYaml({ dialogueLine: '@claire: Vous‿êtes là ?' }), { ...TEST_CONTEXT, markupStyle: 'light' });
    expect(markupWarningsOf(lightResult)).toEqual([]);
    expect(lightResult.lesson?.vocabulary[0]?.term.sentence.words[0]?.genderGroup?.gender).toBe('f');
    expect(markupWarningsOf(compileLessonSource(lessonYaml(), { ...TEST_CONTEXT, markupStyle: 'full' }))).toEqual([]);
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

  it('lists both seasons with all twelve episodes; only the compiled ones are published', () => {
    expect(compileResult.seasons.map((season) => season.titleGerman)).toEqual(['Ankommen in Lyon', 'Leben in Lyon']);
    const seasonEpisodes = compileResult.seasons.flatMap((season) => season.episodes);
    expect(seasonEpisodes.map((seasonEpisode) => seasonEpisode.order)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    const compiledEpisodeIds = new Set(compileResult.episodes.map(({ episode }) => episode.id));
    for (const seasonEpisode of seasonEpisodes) expect(seasonEpisode.isPublished).toBe(compiledEpisodeIds.has(seasonEpisode.episodeId));
    expect(firstEpisode?.episode).toMatchObject({ seasonId: 's1', isWarmUp: true, markupStyle: 'full' });
  });

  it('lists each audio file once, in all three speeds (natural for Herausfordernd)', () => {
    const audioPaths = compileResult.audioJobs.map((audioJob) => audioJob.path);
    expect(new Set(audioPaths).size).toBe(audioPaths.length);
    for (const speed of ['normal', 'slow', 'natural'] as const) {
      expect(compileResult.audioJobs.filter((audioJob) => audioJob.speed === speed)).toHaveLength(compileResult.audioJobs.length / 3);
    }
  });
});

describe('Episode 2 content (content/episodes/ep02, light markup)', () => {
  const compileResult = compileContent(resolve(import.meta.dirname, '../../../content'));
  const secondEpisode = compileResult.episodes.find(({ episode }) => episode.id === 'ep02');
  const lessons = secondEpisode?.lessons ?? [];

  it('compiles the four lessons with light markup and the teaser for the next episode', () => {
    expect(lessons.map((lesson) => lesson.id)).toEqual(['ep02-l1', 'ep02-l2', 'ep02-l3', 'ep02-l4']);
    expect(secondEpisode?.episode).toMatchObject({ seasonId: 's1', markupStyle: 'light' });
    expect(secondEpisode?.episode.isWarmUp ?? false).toBe(false);
    expect(secondEpisode?.episode.nextEpisodeTeaserGerman).toContain('Bahnhof');
  });

  it('marks only liaisons in the dialogues: no silent letters, no gender colours', () => {
    const dialogueWords = lessons.flatMap((lesson) => lesson.dialogue.flatMap((dialogueLine) => dialogueLine.spoken.sentence.words));
    expect(dialogueWords.some((displayWord) => displayWord.segments.some((segment) => segment.isSilent))).toBe(false);
    expect(dialogueWords.some((displayWord) => displayWord.genderGroup)).toBe(false);
    expect(dialogueWords.filter((displayWord) => displayWord.liaisonToNext).length).toBeGreaterThan(3);
  });

  it('keeps one extra Herausfordernd question per Hören zuerst, never the only one', () => {
    for (const lesson of lessons) {
      const questions = lesson.hoerenZuerst?.questions ?? [];
      expect(questions.filter((question) => question.challengeOnly)).toHaveLength(1);
      expect(questions.some((question) => !question.challengeOnly)).toBe(true);
    }
    expect(lessons[2]?.lesen?.questions.filter((question) => question.challengeOnly)).toHaveLength(1);
  });

  it('has Lesen in lessons 1 and 3, Schreiben in 2 and 4, and the four mini-games of the script', () => {
    expect(lessons.map((lesson) => (lesson.lesen ? 'lesen' : 'schreiben'))).toEqual(['lesen', 'schreiben', 'lesen', 'schreiben']);
    expect(lessons.map((lesson) => lesson.miniGame.type)).toEqual(['multipleChoice', 'hoerenUndWaehlen', 'multipleChoice', 'satzBauen']);
    for (const lesson of lessons) {
      expect(lesson.kurzGeuebt).toHaveLength(2);
      expect(lesson.speaking.some((exercise) => exercise.type === 'freieAntwort')).toBe(true);
      expect(lesson.reviewItems.length).toBeGreaterThan(5);
    }
  });

  it('every episode prompt for «Mit KI üben» has the gap the app fills with her level', () => {
    for (const { episode } of compileResult.episodes) expect(episode.aiPractice.promptGerman).toContain('[dein Niveau]');
  });

  it('gives Madame Roux and Monsieur Bernard their own voices', () => {
    const speakerIds = new Set(lessons.flatMap((lesson) => lesson.dialogue.map((dialogueLine) => dialogueLine.spoken.speakerId)));
    expect(speakerIds.has('roux')).toBe(true);
    expect(speakerIds.has('bernard')).toBe(true);
  });
});

describe('challengeOnly questions (Herausfordernd, PRD v7 §3.3)', () => {
  const hoerenBlockWith = (questionLines: string[]) =>
    ['hoerenZuerst:', '  questions:', ...questionLines, 'kurzGeuebt:', '  - { id: kg-vous-etes, sentence: "Vous ___ de Lyon ?", options: ["êtes", "avez"] }'].join('\n');

  it('marks the extra question and leaves the others unmarked', () => {
    const extraBlocks = [
      hoerenBlockWith([
        '    - { id: hz-woher, questionGerman: "Woher kommt Katrin?", options: ["Aus Deutschland", "Aus Lyon"] }',
        '    - { id: hz-extra, questionGerman: "Was kauft sie?", options: ["Käse", "Wein", "Brot"], challengeOnly: true }',
      ]),
      SCHREIBEN_BLOCK,
    ].join('\n');
    const { lesson, diagnostics } = compileLessonSource(lessonYaml({ extraBlocks }), TEST_CONTEXT);
    expect(diagnostics).toEqual([]);
    expect(lesson?.hoerenZuerst?.questions.map((question) => [question.id, question.challengeOnly])).toEqual([
      ['ep99-l1/hz-woher', undefined],
      ['ep99-l1/hz-extra', true],
    ]);
  });

  it('reports a question list with only challengeOnly questions', () => {
    const extraBlocks = [
      hoerenBlockWith(['    - { id: hz-extra, questionGerman: "Was kauft sie?", options: ["Käse", "Wein"], challengeOnly: true }']),
      SCHREIBEN_BLOCK,
    ].join('\n');
    const { diagnostics } = compileLessonSource(lessonYaml({ extraBlocks }), TEST_CONTEXT);
    expect(diagnostics).toEqual([expect.objectContaining({ message: expect.stringContaining('al menos una pregunta sin challengeOnly') })]);
  });
});

describe('new mini-games, documents and forms (episodes 3–6)', () => {
  const messagesOf = (yamlText: string) => compileLessonSource(yamlText, TEST_CONTEXT).diagnostics.map((diagnostic) => diagnostic.message);

  it('compiles Kategorisieren with category indexes and reports unknown or unused categories', () => {
    const kategorisieren = (items: string) =>
      ['  type: kategorisieren', '  id: formell', '  instructionGerman: "Formell oder locker?"', '  categories: ["formell", "locker"]', `  items: ${items}`].join('\n');
    const { lesson, diagnostics } = compileLessonSource(
      lessonYaml({ miniGameBlock: kategorisieren('[{ text: "Monsieur,", category: formell }, { text: "Bisous !", category: locker }]') }),
      TEST_CONTEXT,
    );
    expect(diagnostics).toEqual([]);
    expect(lesson?.miniGame).toMatchObject({ type: 'kategorisieren', items: [{ text: 'Monsieur,', categoryIndex: 0 }, { text: 'Bisous !', categoryIndex: 1 }] });
    expect(messagesOf(lessonYaml({ miniGameBlock: kategorisieren('[{ text: "Monsieur,", category: formel }, { text: "Bisous !", category: formell }]') }))).toEqual([
      expect.stringContaining('«formel» no está en "categories"'),
      expect.stringContaining('ningún elemento va en «locker»'),
    ]);
  });

  it('compiles Reihenfolge and reports repeated sentences', () => {
    const reihenfolge = (sentences: string) => ['  type: reihenfolge', '  id: plan', '  instructionGerman: "Was kommt zuerst?"', `  sentencesInOrder: ${sentences}`].join('\n');
    const { lesson } = compileLessonSource(lessonYaml({ miniGameBlock: reihenfolge('["Elle arrivera.", "On déjeunera.", "On ira voir."]') }), TEST_CONTEXT);
    expect(lesson?.miniGame).toMatchObject({ type: 'reihenfolge', sentencesInOrder: ['Elle arrivera.', 'On déjeunera.', 'On ira voir.'] });
    expect(messagesOf(lessonYaml({ miniGameBlock: reihenfolge('["Elle arrivera.", "On déjeunera.", "Elle arrivera."]') }))).toEqual([
      expect.stringContaining('hay frases repetidas'),
    ]);
  });

  it('compiles «Hör und tipp!»: spelled words get their own audio, phone numbers need audioText', () => {
    const hoerUndTipp = (items: string) => ['  type: hoerUndTipp', '  id: buchstabieren', '  instructionGerman: "Hör und tipp!"', '  speaker: claire', `  items: ${items}`].join('\n');
    const { lesson, diagnostics } = compileLessonSource(
      lessonYaml({
        miniGameBlock: hoerUndTipp('[{ answer: "Weber" }, { kind: phoneNumber, answer: "04 78 12 34 56", audioText: "zéro quatre, soixante-dix-huit, douze, trente-quatre, cinquante-six", challengeOnly: true }]'),
      }),
      TEST_CONTEXT,
    );
    expect(diagnostics).toEqual([]);
    if (lesson?.miniGame.type !== 'hoerUndTipp') throw new Error('hoerUndTipp esperado');
    const [spelling, phoneNumber] = lesson.miniGame.items;
    expect(spelling).toMatchObject({ answerKind: 'spelling', answer: 'Weber', spoken: { spellOut: true } });
    // Spelled audio never shares the file of the normally read word.
    expect(spelling?.spoken.audio.normal).toBe(audioPathFor('Weber', 'fr-FR-DeniseNeural', 'normal', { spellOut: true }));
    expect(spelling?.spoken.audio.normal).not.toBe(audioPathFor('Weber', 'fr-FR-DeniseNeural', 'normal'));
    expect(phoneNumber).toMatchObject({ answerKind: 'phoneNumber', challengeOnly: true });
    expect(phoneNumber?.spoken.sentence.cleanText).toContain('soixante-dix-huit');

    expect(messagesOf(lessonYaml({ miniGameBlock: hoerUndTipp('[{ answer: "W3ber" }, { kind: phoneNumber, answer: "04 78" }]') }))).toEqual([
      expect.stringContaining('un deletreo solo lleva letras'),
      expect.stringContaining('necesita "audioText"'),
    ]);
    expect(messagesOf(lessonYaml({ miniGameBlock: hoerUndTipp('[{ answer: "Weber", challengeOnly: true }]') }))).toEqual([
      expect.stringContaining('al menos un elemento sin challengeOnly'),
    ]);
  });

  it('gives a phone message its own audio and requires a sender for e-mails', () => {
    const phoneLessonYaml = lessonYaml({ dialogueLine: '@claire: Rappelle-moi !' }).replace('    german: "Hallo!"', '    german: "Hallo!"\n    audioEffect: phone');
    const { lesson } = compileLessonSource(phoneLessonYaml, TEST_CONTEXT);
    expect(lesson?.dialogue[0]?.spoken).toMatchObject({ audioEffect: 'phone' });
    expect(lesson?.dialogue[0]?.spoken.audio.normal).toBe(audioPathFor('Rappelle-moi !', 'fr-FR-DeniseNeural', 'normal', { audioEffect: 'phone' }));

    const emailWithoutSender = LESEN_BLOCK.replace('documentType: notice', 'documentType: email');
    expect(messagesOf(lessonYaml({ extraBlocks: emailWithoutSender }))).toEqual([expect.stringContaining('necesita "senderName"')]);
    const noticeWithSubject = LESEN_BLOCK.replace('documentType: notice', 'documentType: notice\n  subject: "Ascenseur"');
    expect(messagesOf(lessonYaml({ extraBlocks: noticeWithSubject }))).toEqual([expect.stringContaining('"subject" solo se usa en documentType: email')]);
  });

  it('passes the Schreiben form and tip through, and rejects a review without stars', () => {
    const schreibenWithForm = (formLines: string[]) =>
      [
        'schreiben:',
        '  id: bewertung',
        '  titleGerman: "Eine Bewertung"',
        '  taskGerman: "Schreib eine kurze Bewertung."',
        '  tipGerman: "Mit *J\'ai adoré* fängst du gut an."',
        '  modelAnswers: ["Titre : Super !\\nJ\'ai adoré la quenelle."]',
        '  form:',
        ...formLines,
      ].join('\n');
    const { lesson, diagnostics } = compileLessonSource(
      lessonYaml({ extraBlocks: schreibenWithForm(['    kind: review', '    formTitle: "Chez Paulette"', '    starCount: 5', '    titleFieldLabel: "Titre"', '    textFieldLabel: "Votre avis"']) }),
      TEST_CONTEXT,
    );
    expect(diagnostics).toEqual([]);
    expect(lesson?.schreiben?.form).toEqual({ kind: 'review', formTitle: 'Chez Paulette', starCount: 5, titleFieldLabel: 'Titre', textFieldLabel: 'Votre avis' });
    expect(lesson?.schreiben?.tipGerman).toContain("*J'ai adoré*");
    expect(
      messagesOf(lessonYaml({ extraBlocks: schreibenWithForm(['    kind: review', '    formTitle: "Chez Paulette"', '    starCount: 6', '    titleFieldLabel: "Titre"', '    textFieldLabel: "Votre avis"']) })),
    ).toHaveLength(1);
  });
});

describe('voices (episodes 3–6)', () => {
  it('never gives a secondary character, nor its alternative, the voice of a main character', () => {
    expect(
      findMainVoiceConflicts([
        { id: 'claire', displayName: 'Claire', voiceName: 'fr-FR-DeniseNeural' },
        { id: 'nadia', displayName: 'Nadia', voiceName: 'fr-FR-JosephineNeural', alternativeVoiceName: 'fr-FR-DeniseNeural' },
        { id: 'sophie', displayName: 'Sophie', voiceName: 'fr-FR-CelesteNeural' },
      ]),
    ).toEqual([expect.stringContaining('"nadia" usa fr-FR-DeniseNeural, la voz de "claire"')]);
  });

  it('reports two speakers of one lesson who share a voice', () => {
    const sameVoiceCharacters = new Map([...TEST_CONTEXT.charactersById, ['roux', { id: 'roux', displayName: 'Madame Roux', voiceName: 'fr-FR-DeniseNeural' }]]);
    const lessonWithRoux = lessonYaml().replace('  - line: "@claire: Bonjour !', '  - line: "@roux: Bonjour !"\n    german: "Hallo!"\n  - line: "@claire: Bonjour !');
    const { lesson } = compileLessonSource(lessonWithRoux, { ...TEST_CONTEXT, charactersById: sameVoiceCharacters });
    expect(lesson && findSharedVoicesInLesson(lesson, sameVoiceCharacters)).toEqual([expect.stringContaining('roux y claire hablan en esta lección con la misma voz')]);
    expect(lesson && findSharedVoicesInLesson(lesson, TEST_CONTEXT.charactersById)).toEqual([]);
  });
});

describe('a character pitch on a voice (Noah = Eloise, a little lower)', () => {
  const pitchedCharacters: Character[] = [...TEST_CHARACTERS, { id: 'noah', displayName: 'Noah', voiceName: 'fr-FR-EloiseNeural', voicePitch: '+8%' }];
  const pitchedContext = { ...TEST_CONTEXT, charactersById: new Map(pitchedCharacters.map((character) => [character.id, character])) };

  it('names the audio with the pitch only when the speaker has one, so every existing audio keeps its name', () => {
    expect(audioPathFor('Salut !', 'fr-FR-EloiseNeural', 'normal', { voicePitch: '+8%' })).not.toBe(audioPathFor('Salut !', 'fr-FR-EloiseNeural', 'normal'));
    expect(audioPathFor('Salut !', 'fr-FR-EloiseNeural', 'normal', {})).toBe(audioPathFor('Salut !', 'fr-FR-EloiseNeural', 'normal'));
    const { lesson, diagnostics } = compileLessonSource(lessonYaml({ dialogueLine: "@noah: C'est moi le plus jeune !" }), pitchedContext);
    expect(diagnostics).toEqual([]);
    expect(lesson?.dialogue[0]?.spoken.audio.normal).toBe(audioPathFor("C'est moi le plus jeune !", 'fr-FR-EloiseNeural', 'normal', { voicePitch: '+8%' }));
    expect(lesson?.dialogue[0]?.spoken).not.toHaveProperty('voicePitch');
    const claireLesson = compileLessonSource(lessonYaml(), pitchedContext).lesson;
    expect(claireLesson?.dialogue[0]?.spoken.audio.normal).toBe(audioPathFor(claireLesson?.dialogue[0]?.spoken.sentence.cleanText ?? '', 'fr-FR-DeniseNeural', 'normal'));
  });

  it('the real Noah has the pitch chosen after listening (Eloise -8%), and his audio job carries it to the TTS', () => {
    const compileResult = compileContent(resolve(import.meta.dirname, '../../../content'));
    const noah = compileResult.characters.find((character) => character.id === 'noah');
    expect(noah).toMatchObject({ voiceName: 'fr-FR-EloiseNeural', voicePitch: '-8%' });
    expect(compileResult.characters.filter((character) => character.voicePitch).map((character) => character.id)).toEqual(['noah']);
    const noahJobs = compileResult.draftAudioJobs.filter((audioJob) => audioJob.cleanText.startsWith("C'est moi le plus jeune"));
    expect(noahJobs).toHaveLength(3);
    expect(noahJobs.every((audioJob) => audioJob.voicePitch === noah?.voicePitch)).toBe(true);
  });
});

describe('voice rule 2: never two characters with the same voice in one episode', () => {
  it('reports two speakers of one voice across the lessons of an episode, even with a different pitch', () => {
    const characters: Character[] = [
      ...TEST_CHARACTERS,
      { id: 'lea', displayName: 'Léa', voiceName: 'fr-FR-EloiseNeural' },
      { id: 'noah', displayName: 'Noah', voiceName: 'fr-FR-EloiseNeural', voicePitch: '+8%' },
    ];
    const context = { ...TEST_CONTEXT, charactersById: new Map(characters.map((character) => [character.id, character])) };
    const leaLesson = compileLessonSource(lessonYaml({ dialogueLine: '@lea: Bonjour !' }), context).lesson;
    const noahLesson = compileLessonSource(lessonYaml({ dialogueLine: '@noah: Bonjour !' }).replace('id: ep99-l1', 'id: ep99-l2').replace('order: 1', 'order: 2'), context).lesson;
    if (!leaLesson || !noahLesson) throw new Error('lecciones de prueba no compiladas');
    expect(findSharedVoicesInLesson(leaLesson, context.charactersById)).toEqual([]);
    expect(findSharedVoicesInEpisode([leaLesson, noahLesson], context.charactersById)).toEqual([
      expect.stringContaining('lea y noah hablan en este episodio con la misma voz (fr-FR-EloiseNeural)'),
    ]);
    expect(findSharedVoicesInEpisode([leaLesson], context.charactersById)).toEqual([]);
  });

  it('holds for all twelve real episodes (the compiler reports it as an error)', () => {
    const compileResult = compileContent(resolve(import.meta.dirname, '../../../content'));
    const charactersById = new Map(compileResult.characters.map((character) => [character.id, character]));
    for (const { lessons } of [...compileResult.episodes, ...compileResult.draftEpisodes]) expect(findSharedVoicesInEpisode(lessons, charactersById)).toEqual([]);
  });
});

describe('«Welcher Zug?»: options as a departure board (optionStyle trainDeparture)', () => {
  const hoerenUndWaehlenBlock = (options: string) =>
    [
      '  type: hoerenUndWaehlen',
      '  id: welcher-zug',
      '  instructionGerman: "Welcher Zug?"',
      '  optionStyle: trainDeparture',
      '  items:',
      '    - audioText: "Elle arrive à dix heures quarante."',
      `      options: ${options}`,
      '      correctOption: 0',
    ].join('\n');

  it('keeps the style in the compiled game and checks that every option is a time', () => {
    const { lesson, diagnostics } = compileLessonSource(lessonYaml({ miniGameBlock: hoerenUndWaehlenBlock('["11:02", "12:02"]') }), TEST_CONTEXT);
    expect(diagnostics).toEqual([]);
    expect(lesson?.miniGame).toMatchObject({ type: 'hoerenUndWaehlen', optionStyle: 'trainDeparture' });
    const wrongOptions = compileLessonSource(lessonYaml({ miniGameBlock: hoerenUndWaehlenBlock('["11:02", "midi"]') }), TEST_CONTEXT);
    expect(wrongOptions.diagnostics.map((diagnostic) => diagnostic.message)).toEqual(['optionStyle trainDeparture: "midi" no es una hora como «11:02»']);
  });

  it('leaves a normal «Hören und wählen» without a style', () => {
    const normalBlock = hoerenUndWaehlenBlock('["11:02", "12:02"]').replace('  optionStyle: trainDeparture\n', '');
    const { lesson } = compileLessonSource(lessonYaml({ miniGameBlock: normalBlock }), TEST_CONTEXT);
    expect(lesson?.miniGame).not.toHaveProperty('optionStyle');
  });
});
