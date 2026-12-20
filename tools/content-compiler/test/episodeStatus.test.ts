import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compileContent } from '../src/compileContent';

const REAL_CONTENT_ROOT = resolve(import.meta.dirname, '../../../content');

function copyRealContent(): string {
  const contentCopy = join(mkdtempSync(join(tmpdir(), 'episode-status-')), 'content');
  cpSync(REAL_CONTENT_ROOT, contentCopy, { recursive: true, filter: (sourcePath) => !sourcePath.includes(join('content', 'build')) });
  return contentCopy;
}

describe('episode status draft / published (PRD v7.1 7.2)', () => {
  it('compiles a draft episode, keeps it apart from the published ones and leaves it «Bald verfügbar» in the seasons', () => {
    const contentRoot = copyRealContent();
    const episodePath = join(contentRoot, 'episodes', 'ep02', 'episode.yaml');
    writeFileSync(episodePath, readFileSync(episodePath, 'utf8').replace(/^status: published/m, 'status: draft'));
    const compileResult = compileContent(contentRoot);

    expect(compileResult.diagnostics).toEqual([]);
    expect(compileResult.episodes.map(({ episode }) => episode.id)).toEqual(['ep01', 'ep03', 'ep04', 'ep05', 'ep06']);
    expect(compileResult.draftEpisodes.map(({ episode }) => [episode.id, episode.status])).toContainEqual(['ep02', 'draft']);
    const seasonEpisodes = compileResult.seasons.flatMap((season) => season.episodes);
    expect(seasonEpisodes.find((seasonEpisode) => seasonEpisode.episodeId === 'ep02')?.isPublished).toBe(false);
    // Draft audio is listed apart; a sentence episode 1 also uses stays published audio.
    const publishedAudioPaths = new Set(compileResult.audioJobs.map((audioJob) => audioJob.path));
    expect(compileResult.draftAudioJobs.length).toBeGreaterThan(0);
    expect(compileResult.draftAudioJobs.some((draftAudioJob) => publishedAudioPaths.has(draftAudioJob.path))).toBe(false);
  });

  it('requires an explicit status in episode.yaml', () => {
    const contentRoot = copyRealContent();
    const episodePath = join(contentRoot, 'episodes', 'ep01', 'episode.yaml');
    writeFileSync(episodePath, readFileSync(episodePath, 'utf8').replace(/^status: published.*$/m, ''));
    const compileResult = compileContent(contentRoot);
    expect(compileResult.diagnostics.some((diagnostic) => diagnostic.message.includes('status: draft'))).toBe(true);
  });

  it('all six episodes of season 1 are published', () => {
    const compileResult = compileContent(REAL_CONTENT_ROOT);
    expect(compileResult.episodes.filter(({ episode }) => episode.status === 'published').map(({ episode }) => episode.id)).toEqual([
      'ep01',
      'ep02',
      'ep03',
      'ep04',
      'ep05',
      'ep06',
    ]);
    // Season 2 (Ep. 7–12) is still a draft; nothing of season 1 is.
    expect(compileResult.draftEpisodes.map(({ episode }) => episode.seasonId)).not.toContain('s1');
  });
});
