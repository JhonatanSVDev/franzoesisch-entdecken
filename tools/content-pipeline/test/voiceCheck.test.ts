import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { charactersSourceSchema } from '@franzoesisch/content-compiler';
import { checkCharacterVoices } from '../src/voiceCheck';

const realCharacters = charactersSourceSchema.parse(JSON.parse(readFileSync(resolve(import.meta.dirname, '../../../content/characters.json'), 'utf8')));
const allUsedVoices = new Set(realCharacters.flatMap((character) => [character.voiceName, ...(character.alternativeVoiceName ? [character.alternativeVoiceName] : [])]));

describe('npm run content:check-voices (checkCharacterVoices)', () => {
  it('accepts the real characters of both seasons when Azure offers their voices, and shows Noah\'s own pitch', () => {
    const { characterReports, problems } = checkCharacterVoices(realCharacters, allUsedVoices);
    expect(problems).toEqual([]);
    expect(characterReports.map((report) => report.characterId)).toEqual(
      expect.arrayContaining(['martin', 'karim', 'julien', 'lea', 'vendeuse', 'bernadette', 'petit', 'lefevre', 'noah']),
    );
    const noahReport = characterReports.find((report) => report.characterId === 'noah');
    expect(noahReport).toMatchObject({ voiceName: 'fr-FR-EloiseNeural', voicePitch: '-8%' });
    expect(characterReports.find((report) => report.characterId === 'lea')?.voicePitch).toBeNull();
  });

  it('season 2 never uses HD or MAI voices, and no secondary character takes the voice of Katrin, Claire, Garnier, the narrator or the announcements', () => {
    expect([...allUsedVoices].filter((voiceName) => /HD|MAI|Dragon/i.test(voiceName))).toEqual([]);
    const withGarnierVoice = realCharacters.map((character) => (character.id === 'karim' ? { ...character, voiceName: 'fr-FR-MauriceNeural' } : character));
    expect(checkCharacterVoices(withGarnierVoice, allUsedVoices).problems).toEqual([expect.stringContaining('"karim" usa fr-FR-MauriceNeural, la voz de "garnier"')]);
  });

  it('reports a voice Azure does not offer', () => {
    const withoutEloise = new Set([...allUsedVoices].filter((voiceName) => voiceName !== 'fr-FR-EloiseNeural'));
    expect(checkCharacterVoices(realCharacters, withoutEloise).problems).toEqual([
      '"noah": Azure no ofrece fr-FR-EloiseNeural',
      '"lea": Azure no ofrece la alternativa fr-FR-EloiseNeural',
    ]);
  });
});
