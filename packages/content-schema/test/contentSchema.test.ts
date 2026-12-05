import { describe, expect, it } from 'vitest';
import { CONTENT_SCHEMA_VERSION, contentManifestSchema, lessonSchema, markedSentenceSchema } from '../src/index';

describe('content schema', () => {
  it('accepts a marked sentence and rejects an empty one', () => {
    const markedSentence = {
      cleanText: 'vous êtes',
      words: [
        { leadingText: '', segments: [{ text: 'vous', isSilent: false }], trailingText: ' ', liaisonToNext: true },
        { leadingText: '', segments: [{ text: 'êt', isSilent: false }, { text: 'es', isSilent: true }], trailingText: '', liaisonToNext: false },
      ],
    };
    expect(markedSentenceSchema.parse(markedSentence)).toEqual(markedSentence);
    expect(markedSentenceSchema.safeParse({ cleanText: '', words: [] }).success).toBe(false);
  });

  it('rejects a lesson from a newer schema version (the app keeps its current content)', () => {
    expect(lessonSchema.safeParse({ schemaVersion: CONTENT_SCHEMA_VERSION + 1 }).success).toBe(false);
  });

  it('requires lowercase hex SHA-256 hashes in the manifest', () => {
    const manifest = {
      schemaVersion: CONTENT_SCHEMA_VERSION,
      contentVersion: '2026-12-04.1',
      generatedAt: '2026-12-04T12:00:00.000Z',
      latestAppVersion: '1.0.0',
      minAppVersion: '1.0.0',
      apkDownloadUrl: '',
      episodes: [{ id: 'ep01', file: 'episodes/ep01/episode.json', lessonFiles: ['episodes/ep01/lessons/ep01-l1.json'] }],
      assets: [{ path: 'audio/abc.mp3', sha256: 'a'.repeat(64), bytes: 1234 }],
    };
    expect(contentManifestSchema.safeParse(manifest).success).toBe(true);
    expect(contentManifestSchema.safeParse({ ...manifest, assets: [{ path: 'x', sha256: 'XYZ', bytes: 1 }] }).success).toBe(false);
  });
});
