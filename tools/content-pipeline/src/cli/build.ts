/**
 * npm run content:build [-- --allow-draft [--only "<texto>"]] — see src/buildContent.ts.
 * Azure credentials come from tools/.env.local.
 *
 * --allow-draft: local tests only. Also generates the audio of draft episodes, but only into
 *   content/build/drafts (served to the development build by content:serve-drafts); content:publish
 *   never publishes that folder.
 * --only "<texto>": with --allow-draft, only the draft sentences that contain <texto>.
 */
import { join, resolve } from 'node:path';
import { AzureSpeechClient } from '../azureSpeechClient';
import { buildContent, ContentBuildError } from '../buildContent';
import { readAzureCredentials } from '../pipelineEnvironment';

const repositoryRoot = resolve(import.meta.dirname, '../../../..');
const commandLineArguments = process.argv.slice(2);
const allowDraftAudio = commandLineArguments.includes('--allow-draft');
const onlyArgumentIndex = commandLineArguments.indexOf('--only');
const onlyDraftSentencesContaining = onlyArgumentIndex >= 0 ? commandLineArguments[onlyArgumentIndex + 1] : undefined;
const azureCredentials = readAzureCredentials(join(repositoryRoot, 'tools', '.env.local'));
const startedAt = Date.now();

try {
  if (onlyArgumentIndex >= 0 && !onlyDraftSentencesContaining) throw new ContentBuildError('--only necesita un texto, p. ej. --only "Double V"');
  console.log(azureCredentials ? `Azure: región ${azureCredentials.region || azureCredentials.customEndpoint}` : 'Sin credenciales de Azure: solo se usa la caché.');
  if (allowDraftAudio) {
    console.log(`⚠ --allow-draft: genera audio de borradores${onlyDraftSentencesContaining ? ` (solo frases con «${onlyDraftSentencesContaining}»)` : ''} SOLO para pruebas locales, en content/build/drafts. Nunca se publica.`);
  }
  const buildReport = await buildContent({
    contentRoot: join(repositoryRoot, 'content'),
    cacheRoot: join(repositoryRoot, '.content-cache'),
    outputRoot: join(repositoryRoot, 'content', 'build', 'publish'),
    draftOutputRoot: join(repositoryRoot, 'content', 'build', 'drafts'),
    allowDraftAudio,
    ...(onlyDraftSentencesContaining ? { onlyDraftSentencesContaining } : {}),
    speechService: azureCredentials ? new AzureSpeechClient(azureCredentials) : null,
    log: (message) => console.log(message),
  });
  console.log(`✓ Audios: ${buildReport.synthesizedAudioCount} generados (${buildReport.synthesizedCharacterCount} caracteres de TTS), ${buildReport.cachedAudioCount} de la caché`);
  console.log(`✓ Calibración: ${buildReport.calibratedSentenceCount} frases evaluadas, ${buildReport.cachedCalibrationCount} de la caché`);
  for (const [referenceSentence, unreliableWords] of Object.entries(buildReport.unreliableWordsBySentence)) {
    console.log(`    referencia < 85 en «${referenceSentence}»: ${unreliableWords.join(', ')} (no se señalarán nunca)`);
  }
  console.log(`✓ ${buildReport.publishedFileCount} archivos en content/build/publish — versión ${buildReport.contentVersion} (${Math.round((Date.now() - startedAt) / 1000)} s)`);
  if (buildReport.draftEpisodeIds.length > 0) {
    console.log(
      `✓ Borradores (${buildReport.draftEpisodeIds.join(', ')}) en content/build/drafts — solo para la build de desarrollo (npm run content:serve-drafts). ` +
        `Audio: ${buildReport.draftAudioFileCount} archivos; ${buildReport.missingDraftAudioCount} sin generar (la app usa la voz del móvil).`,
    );
  }
} catch (buildError) {
  console.error(`✗ ${buildError instanceof ContentBuildError ? buildError.message : String(buildError)}`);
  process.exit(1);
}
