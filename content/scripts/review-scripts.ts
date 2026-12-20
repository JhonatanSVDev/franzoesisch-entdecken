/**
 * npm run content:review-scripts — writes docs/guiones-revision-epXX-YY.md for the native reviewer: the whole
 * French text of the episodes still in draft (or of the ones given), with a code for every sentence
 * (see tools/content-compiler/src/reviewScripts.ts). Only reads the content; never changes a YAML file.
 *   npm run content:review-scripts                      → the episodes with «status: draft»
 *   npm run content:review-scripts -- ep07 ep08         → only those
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parse } from 'yaml';
import { renderReviewScripts, type ReviewScriptEpisodeSource } from '@franzoesisch/content-compiler';

const contentRoot = resolve(import.meta.dirname, '..');
const episodesRoot = join(contentRoot, 'episodes');
const requestedEpisodeIds = process.argv.slice(2).filter((argument) => /^ep\d+$/.test(argument));

const episodeSourceOf = (episodeId: string): string => readFileSync(join(episodesRoot, episodeId, 'episode.yaml'), 'utf8');
const allEpisodeIds = readdirSync(episodesRoot, { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && /^ep\d+$/.test(entry.name))
  .map((entry) => entry.name)
  .sort();
const episodeIds = requestedEpisodeIds.length > 0 ? requestedEpisodeIds.sort() : allEpisodeIds.filter((episodeId) => /^status:\s*draft\b/m.test(episodeSourceOf(episodeId)));
if (episodeIds.length === 0) {
  console.error('✗ No hay episodios en borrador (o los indicados no existen).');
  process.exit(1);
}

const episodes: ReviewScriptEpisodeSource[] = episodeIds.map((episodeId) => {
  const episodeSourceText = episodeSourceOf(episodeId);
  const lessonFiles = (parse(episodeSourceText) as { lessonFiles: string[] }).lessonFiles;
  return {
    episodeNumber: Number(episodeId.slice(2)),
    episodeSourceText,
    lessonSourceTexts: lessonFiles.map((lessonFile) => readFileSync(join(episodesRoot, episodeId, lessonFile), 'utf8')),
  };
});

const characters = JSON.parse(readFileSync(join(contentRoot, 'characters.json'), 'utf8')) as { id: string; displayName: string }[];
const characterNames = new Map(characters.map((character) => [character.id, character.displayName]));
const twoDigits = (episodeNumber: number): string => String(episodeNumber).padStart(2, '0');
const firstNumber = episodes[0]?.episodeNumber ?? 0;
const lastNumber = episodes.at(-1)?.episodeNumber ?? 0;
const fileName = `guiones-revision-ep${twoDigits(firstNumber)}${lastNumber !== firstNumber ? `-${twoDigits(lastNumber)}` : ''}.md`;
writeFileSync(resolve(contentRoot, '../docs', fileName), renderReviewScripts(episodes, characterNames));
console.log(`✓ docs/${fileName} — episodios ${episodeIds.join(', ')}`);
