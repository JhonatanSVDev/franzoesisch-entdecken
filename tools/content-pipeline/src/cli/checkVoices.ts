/**
 * npm run content:check-voices — compares content/characters.json with the voice list of the Azure
 * resource (free: the list costs no characters). No audio is generated.
 */
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { charactersSourceSchema } from '@franzoesisch/content-compiler';
import { AzureSpeechClient } from '../azureSpeechClient';
import { readAzureCredentials } from '../pipelineEnvironment';
import { checkCharacterVoices } from '../voiceCheck';

const repositoryRoot = resolve(import.meta.dirname, '../../../..');

try {
  const credentials = readAzureCredentials(join(repositoryRoot, 'tools', '.env.local'));
  if (!credentials) throw new Error('Faltan AZURE_SPEECH_KEY y AZURE_SPEECH_REGION en tools/.env.local.');
  const characterSources = charactersSourceSchema.parse(JSON.parse(readFileSync(join(repositoryRoot, 'content', 'characters.json'), 'utf8')));
  const availableVoiceNames = new Set(await new AzureSpeechClient(credentials).listFrenchVoiceNames());
  const { characterReports, problems } = checkCharacterVoices(characterSources, availableVoiceNames);
  for (const report of characterReports) {
    const alternativeText = report.alternativeVoiceName ? `  · alternativa ${report.isAlternativeAvailable ? '✓' : '✗'} ${report.alternativeVoiceName}` : '';
    const pitchText = report.voicePitch ? ` (tono ${report.voicePitch})` : '';
    console.log(`${report.isVoiceAvailable ? '✓' : '✗'} ${report.characterId.padEnd(11)} ${report.voiceName}${pitchText}${alternativeText}`);
  }
  if (problems.length > 0) {
    console.error(`\n✗ ${problems.length} problema(s):\n  ${problems.join('\n  ')}`);
    process.exit(1);
  }
  console.log('\n✓ Todas las voces existen y ninguna repite la de un personaje principal.');
} catch (checkError) {
  console.error(`✗ ${checkError instanceof Error ? checkError.message : String(checkError)}`);
  process.exit(1);
}
