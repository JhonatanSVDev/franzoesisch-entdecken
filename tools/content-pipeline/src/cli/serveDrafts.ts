/** npm run content:serve-drafts — serves content/build/drafts to the development build (see src/draftServer.ts). */
import { join, resolve } from 'node:path';
import { DRAFT_SERVER_HOST, DRAFT_SERVER_PORT, readDraftManifest, startDraftServer } from '../draftServer';

const repositoryRoot = resolve(import.meta.dirname, '../../../..');
const draftRoot = join(repositoryRoot, 'content', 'build', 'drafts');

try {
  const draftManifest = readDraftManifest(draftRoot);
  startDraftServer(draftRoot, DRAFT_SERVER_PORT, (message) => console.log(message));
  console.log(`✓ Borradores (${draftManifest.episodes.map((episode) => episode.id).join(', ') || 'ninguno'}) en http://${DRAFT_SERVER_HOST}:${DRAFT_SERVER_PORT}/manifest.json`);
  console.log(`  Con el móvil por USB: adb reverse tcp:${DRAFT_SERVER_PORT} tcp:${DRAFT_SERVER_PORT}  (solo la build de desarrollo los carga). Ctrl+C para parar.`);
} catch (serveError) {
  console.error(`✗ ${serveError instanceof Error ? serveError.message : String(serveError)}`);
  process.exit(1);
}
