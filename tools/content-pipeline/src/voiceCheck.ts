/**
 * Voice check (episodes 3–6): every character has its voice and, for secondary characters, a second
 * verified one to switch to after listening. Pure, so a fake voice list can test it.
 */
import { findMainVoiceConflicts, type CharacterSource } from '@franzoesisch/content-compiler';

export interface CharacterVoiceReport {
  characterId: string;
  voiceName: string;
  isVoiceAvailable: boolean;
  alternativeVoiceName: string | null;
  isAlternativeAvailable: boolean;
  /** The character's own pitch on a shared voice (Noah), or null. */
  voicePitch: string | null;
}

export interface VoiceCheckReport {
  characterReports: CharacterVoiceReport[];
  /** Everything that needs a fix in content/characters.json, in Spanish. */
  problems: string[];
}

export function checkCharacterVoices(characterSources: readonly CharacterSource[], availableVoiceNames: ReadonlySet<string>): VoiceCheckReport {
  const characterReports = characterSources.map((character): CharacterVoiceReport => ({
    characterId: character.id,
    voiceName: character.voiceName,
    isVoiceAvailable: availableVoiceNames.has(character.voiceName),
    alternativeVoiceName: character.alternativeVoiceName ?? null,
    isAlternativeAvailable: character.alternativeVoiceName ? availableVoiceNames.has(character.alternativeVoiceName) : false,
    voicePitch: character.voicePitch ?? null,
  }));
  const problems = [
    ...characterReports.filter((report) => !report.isVoiceAvailable).map((report) => `"${report.characterId}": Azure no ofrece ${report.voiceName}`),
    ...characterReports
      .filter((report) => report.alternativeVoiceName && !report.isAlternativeAvailable)
      .map((report) => `"${report.characterId}": Azure no ofrece la alternativa ${report.alternativeVoiceName}`),
    ...findMainVoiceConflicts(characterSources),
  ];
  return { characterReports, problems };
}
