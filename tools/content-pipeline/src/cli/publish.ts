/** npm run content:publish [-- --dry-run] — uploads content/build/publish to R2 (bucket francais-entdecken-content). */
import { join, resolve } from 'node:path';
import { publishContent, WranglerContentStore } from '../publishContent';

const repositoryRoot = resolve(import.meta.dirname, '../../../..');
const isDryRun = process.argv.includes('--dry-run');

try {
  const publishReport = await publishContent({
    publishRoot: join(repositoryRoot, 'content', 'build', 'publish'),
    store: new WranglerContentStore(join(repositoryRoot, 'worker')),
    dryRun: isDryRun,
    // An interrupted publish (a 502, a closed terminal) resumes from here; gitignored.
    uploadJournalPath: join(repositoryRoot, '.content-cache', 'publish-journal.txt'),
    log: (message) => console.log(message),
  });
  console.log(
    `${isDryRun ? '(simulación) ' : '✓ '}${publishReport.uploadedPaths.length} subidos${publishReport.resumedCount ? ` (+${publishReport.resumedCount} de un intento anterior)` : ''}, ${publishReport.unchangedCount} sin cambios — versión ${publishReport.previousContentVersion ?? '(ninguna)'} → ${publishReport.contentVersion}`,
  );
} catch (publishError) {
  console.error(`✗ ${publishError instanceof Error ? publishError.message : String(publishError)}`);
  process.exit(1);
}
