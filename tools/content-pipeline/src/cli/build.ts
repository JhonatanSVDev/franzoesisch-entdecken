/** npm run content:build — see src/buildContent.ts. Azure credentials come from tools/.env.local. */
import { join, resolve } from 'node:path';
import { AzureSpeechClient } from '../azureSpeechClient';
import { buildContent, ContentBuildError } from '../buildContent';
import { readAzureCredentials } from '../pipelineEnvironment';

const repositoryRoot = resolve(import.meta.dirname, '../../../..');
const azureCredentials = readAzureCredentials(join(repositoryRoot, 'tools', '.env.local'));
const startedAt = Date.now();

try {
  console.log(azureCredentials ? `Azure: región ${azureCredentials.region || azureCredentials.customEndpoint}` : 'Sin credenciales de Azure: solo se usa la caché.');
  const buildReport = await buildContent({
    contentRoot: join(repositoryRoot, 'content'),
    cacheRoot: join(repositoryRoot, '.content-cache'),
    outputRoot: join(repositoryRoot, 'content', 'build', 'publish'),
    speechService: azureCredentials ? new AzureSpeechClient(azureCredentials) : null,
    log: (message) => console.log(message),
  });
  console.log(`✓ Audios: ${buildReport.synthesizedAudioCount} generados (${buildReport.synthesizedCharacterCount} caracteres de TTS), ${buildReport.cachedAudioCount} de la caché`);
  console.log(`✓ Calibración: ${buildReport.calibratedSentenceCount} frases evaluadas, ${buildReport.cachedCalibrationCount} de la caché`);
  for (const [referenceSentence, unreliableWords] of Object.entries(buildReport.unreliableWordsBySentence)) {
    console.log(`    referencia < 85 en «${referenceSentence}»: ${unreliableWords.join(', ')} (no se señalarán nunca)`);
  }
  console.log(`✓ ${buildReport.publishedFileCount} archivos en content/build/publish — versión ${buildReport.contentVersion} (${Math.round((Date.now() - startedAt) / 1000)} s)`);
} catch (buildError) {
  console.error(`✗ ${buildError instanceof ContentBuildError ? buildError.message : String(buildError)}`);
  process.exit(1);
}
