/**
 * npm run content:markup-report — reads the YAML of every episode in content/episodes and writes
 * content/markup-report.md for the native reviewer (see tools/content-compiler/src/markupReport.ts).
 * Only reads the content; never changes a YAML file.
 *
 * With content/markup-approved-forms.json (the forms of the published, natively reviewed episodes) every
 * form that is not on it is marked «★ nueva» in the report.
 *   npm run content:markup-report -- --approve-published   rewrites that list from the episodes with
 *   «status: published» (run it only after a native review has been applied and those episodes published).
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { approvedFormsOf, buildMarkupReport, renderMarkupReportMarkdown, type ApprovedMarkupForms, type MarkupSourceFile } from '@franzoesisch/content-compiler';

const contentRoot = resolve(import.meta.dirname, '..');
const episodesRoot = join(contentRoot, 'episodes');
const reportPath = join(contentRoot, 'markup-report.md');
const approvedFormsPath = join(contentRoot, 'markup-approved-forms.json');
const shouldApprovePublished = process.argv.includes('--approve-published');

const episodeIds = readdirSync(episodesRoot, { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && /^ep\d+$/.test(entry.name))
  .map((entry) => entry.name)
  .sort();

const isPublished = (episodeId: string): boolean => /^status:\s*published\b/m.test(readFileSync(join(episodesRoot, episodeId, 'episode.yaml'), 'utf8'));

const sourceFilesOf = (selectedEpisodeIds: readonly string[]): MarkupSourceFile[] =>
  selectedEpisodeIds.flatMap((episodeId) =>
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
const knownCharacterIds = new Set(characters.map((character) => character.id));

if (shouldApprovePublished) {
  const publishedEpisodeIds = episodeIds.filter(isPublished);
  const publishedReport = buildMarkupReport(sourceFilesOf(publishedEpisodeIds), knownCharacterIds);
  const episodeRange = publishedEpisodeIds.map((episodeId) => Number(episodeId.slice(2)));
  const approvedForms = approvedFormsOf(publishedReport, `Ep. ${episodeRange[0]}–${episodeRange.at(-1)} (publicados tras la revisión nativa)`);
  writeFileSync(approvedFormsPath, `${JSON.stringify(approvedForms, null, 2)}\n`);
  console.log(
    `✓ content/markup-approved-forms.json — ${approvedForms.silentLetterForms.length} formas con letras mudas, ${approvedForms.liaisons.length} liaisons, ${approvedForms.genderGroups.length} grupos con género (${publishedEpisodeIds.join(', ')})`,
  );
}

const approvedForms = existsSync(approvedFormsPath) ? (JSON.parse(readFileSync(approvedFormsPath, 'utf8')) as ApprovedMarkupForms) : undefined;
const sourceFiles = sourceFilesOf(episodeIds);
const markupReport = buildMarkupReport(sourceFiles, knownCharacterIds, approvedForms);
writeFileSync(reportPath, renderMarkupReportMarkdown(markupReport));

console.log(`✓ content/markup-report.md — ${sourceFiles.length} archivos (episodios ${markupReport.episodeIds.join(', ')})`);
console.log(
  `  ${markupReport.silentLetterForms.length} formas con letras mudas, ${markupReport.liaisons.length} liaisons, ${markupReport.genderGroups.length} grupos con género`,
);
if (markupReport.newFormCounts) {
  const { silentLetterForms, liaisons, genderGroups } = markupReport.newFormCounts;
  console.log(`  nuevas (sin aprobar): ${silentLetterForms} con letras mudas, ${liaisons} liaisons, ${genderGroups} grupos con género`);
}
console.log(
  `  ${markupReport.inconsistentMarkings.length + markupReport.inconsistentGenders.length} inconsistencias, ${markupReport.warnings.length} avisos, ${markupReport.unknownSpeakers.length} hablantes desconocidos`,
);
