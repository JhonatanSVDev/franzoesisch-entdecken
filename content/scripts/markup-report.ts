/**
 * npm run content:markup-report — reads the YAML of every episode in content/episodes and writes
 * content/markup-report.md for the native reviewer (see tools/content-compiler/src/markupReport.ts).
 * Only reads the content; never changes a YAML file.
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { buildMarkupReport, renderMarkupReportMarkdown, type MarkupSourceFile } from '@franzoesisch/content-compiler';

const contentRoot = resolve(import.meta.dirname, '..');
const episodesRoot = join(contentRoot, 'episodes');
const reportPath = join(contentRoot, 'markup-report.md');

const sourceFiles: MarkupSourceFile[] = readdirSync(episodesRoot, { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && /^ep\d+$/.test(entry.name))
  .map((entry) => entry.name)
  .sort()
  .flatMap((episodeId) =>
    readdirSync(join(episodesRoot, episodeId))
      .filter((fileName) => fileName.endsWith('.yaml'))
      .sort()
      .map((fileName) => ({
        relativePath: `episodes/${episodeId}/${fileName}`,
        episodeId,
        sourceText: readFileSync(join(episodesRoot, episodeId, fileName), 'utf8'),
      })),
  );

const characters = JSON.parse(readFileSync(join(contentRoot, 'characters.json'), 'utf8')) as { id: string }[];
const markupReport = buildMarkupReport(sourceFiles, new Set(characters.map((character) => character.id)));
writeFileSync(reportPath, renderMarkupReportMarkdown(markupReport));

console.log(`✓ content/markup-report.md — ${sourceFiles.length} archivos (episodios ${markupReport.episodeIds.join(', ')})`);
console.log(
  `  ${markupReport.silentLetterForms.length} formas con letras mudas, ${markupReport.liaisons.length} liaisons, ${markupReport.genderGroups.length} grupos con género`,
);
console.log(
  `  ${markupReport.inconsistentMarkings.length + markupReport.inconsistentGenders.length} inconsistencias, ${markupReport.warnings.length} avisos, ${markupReport.unknownSpeakers.length} hablantes desconocidos`,
);
