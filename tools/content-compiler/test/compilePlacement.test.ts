import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Character } from '@franzoesisch/content-schema';
import { compileContent } from '../src/compileContent';
import { compilePlacementSource } from '../src/compilePlacement';

const TEST_CHARACTERS: Character[] = [
  { id: 'katrin', displayName: 'Katrin', voiceName: 'fr-FR-BrigitteNeural' },
  { id: 'claire', displayName: 'Claire', voiceName: 'fr-FR-DeniseNeural' },
  { id: 'narrator', displayName: 'Sprecher', voiceName: 'fr-FR-YvesNeural' },
];

function gapItem(itemId: string, level: string): string {
  return [`  - type: luecke`, `    id: ${itemId}`, `    level: ${level}`, `    gap: { id: ${itemId}-gap, sentence: "Je ___ là.", options: ["suis", "ai"] }`].join('\n');
}

describe('level test source (content/placement.yaml)', () => {
  it('needs at least three items per level', () => {
    const sourceText = ['items:', gapItem('a', 'A2'), gapItem('b', 'A2'), gapItem('c', 'A2'), gapItem('d', 'A2+'), gapItem('e', 'B1')].join('\n');
    const compileResult = compilePlacementSource(sourceText, 'placement.yaml', TEST_CHARACTERS);
    expect(compileResult.placementTest).toBeNull();
    expect(compileResult.diagnostics.map((diagnostic) => diagnostic.message)).toEqual([
      expect.stringContaining('A2+ tiene 1 ítems'),
      expect.stringContaining('B1 tiene 1 ítems'),
    ]);
  });

  it('rejects challengeOnly questions (the level test is the same for everyone)', () => {
    const sourceText = [
      'items:',
      '  - type: hoeren',
      '    id: preis',
      '    level: A2',
      '    instructionGerman: "Hör zu."',
      '    speaker: claire',
      '    audioText: "Bonjour !"',
      '    question: { id: q, questionGerman: "Was?", options: ["a", "b"], challengeOnly: true }',
    ].join('\n');
    const compileResult = compilePlacementSource(sourceText, 'placement.yaml', TEST_CHARACTERS);
    expect(compileResult.diagnostics.map((diagnostic) => diagnostic.message)).toContainEqual(expect.stringContaining('challengeOnly no se usa aquí'));
  });

  it('reports unknown speakers and broken choices with their line', () => {
    const sourceText = [
      'items:',
      '  - type: hoeren',
      '    id: preis',
      '    level: A2',
      '    instructionGerman: "Hör zu."',
      '    speaker: nobody',
      '    audioText: "Bonjour !"',
      '    question: { id: q, questionGerman: "Was?", options: ["a", "a"] }',
    ].join('\n');
    const compileResult = compilePlacementSource(sourceText, 'placement.yaml', TEST_CHARACTERS);
    const messages = compileResult.diagnostics.map((diagnostic) => `${diagnostic.line}: ${diagnostic.message}`);
    expect(messages).toContain('6: personaje desconocido "nobody" (no está en characters.json)');
    expect(messages).toContain('8: hay opciones repetidas');
  });

  it('compiles the real test: three items per level, listening, reading, gaps and two spoken items', () => {
    const compileResult = compileContent(resolve(import.meta.dirname, '../../../content'));
    expect(compileResult.diagnostics).toEqual([]);
    const placementTest = compileResult.placementTest;
    expect(placementTest?.items.map((item) => `${item.level}:${item.type}`)).toEqual([
      'A2:hoeren',
      'A2:lesen',
      'A2:luecke',
      'A2+:hoeren',
      'A2+:luecke',
      'A2+:sprechen',
      'B1:lesen',
      'B1:luecke',
      'B1:sprechen',
    ]);
    expect(placementTest?.items.every((item) => item.id.startsWith('placement/'))).toBe(true);
    expect(placementTest?.characters.map((character) => character.id).sort()).toEqual(['claire', 'katrin', 'laurent', 'narrator']);
    const placementAudio = compileResult.audioJobs.filter((audioJob) => audioJob.cleanText === 'Ça fait quatre euros vingt, madame. Bonne journée !');
    expect(placementAudio.map((audioJob) => audioJob.speed).sort()).toEqual(['natural', 'normal', 'slow']);
  });
});
