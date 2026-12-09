/**
 * npm run content:compile [-- <contentRoot>]
 * Compiles content/episodes into content/build/ (episode and lesson JSON + audio-jobs.json).
 * Exits with code 1 and lists every error (file:line:column) if anything is wrong.
 */
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { compileContent } from './compileContent';
import { formatDiagnostic } from './diagnostics';

const repositoryRoot = resolve(import.meta.dirname, '../../..');
const contentRoot = resolve(process.argv[2] ?? join(repositoryRoot, 'content'));
const buildRoot = join(contentRoot, 'build');

const compileResult = compileContent(contentRoot);
if (compileResult.warnings.length > 0) {
  console.warn(`⚠ ${compileResult.warnings.length} aviso(s) (no detienen la compilación):`);
  for (const warning of compileResult.warnings) console.warn(`  ${formatDiagnostic(warning)}`);
}
if (compileResult.diagnostics.length > 0) {
  console.error(`✗ ${compileResult.diagnostics.length} error(es):`);
  for (const diagnostic of compileResult.diagnostics) console.error(`  ${formatDiagnostic(diagnostic)}`);
  process.exit(1);
}

const compiledContentRoot = join(buildRoot, 'compiled');
rmSync(compiledContentRoot, { recursive: true, force: true });
for (const { episode, lessons } of [...compileResult.episodes, ...compileResult.draftEpisodes]) {
  const episodeFolder = join(compiledContentRoot, 'episodes', episode.id);
  mkdirSync(join(episodeFolder, 'lessons'), { recursive: true });
  writeFileSync(join(episodeFolder, 'episode.json'), `${JSON.stringify(episode, null, 2)}\n`);
  for (const lesson of lessons) writeFileSync(join(episodeFolder, 'lessons', `${lesson.id}.json`), `${JSON.stringify(lesson, null, 2)}\n`);
  console.log(`✓ ${episode.id}: ${lessons.length} lecciones${episode.status === 'draft' ? ' (borrador: sin audio publicable)' : ''}`);
}
if (compileResult.placementTest) {
  writeFileSync(join(compiledContentRoot, 'placement.json'), `${JSON.stringify(compileResult.placementTest, null, 2)}\n`);
  console.log(`✓ test de nivel: ${compileResult.placementTest.items.length} ítems`);
}
writeFileSync(join(buildRoot, 'audio-jobs.json'), `${JSON.stringify(compileResult.audioJobs, null, 2)}\n`);
console.log(`✓ ${compileResult.audioJobs.length} audios referenciados (normal, lento y natural) → content/build/audio-jobs.json`);
