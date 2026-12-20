import { describe, expect, it } from 'vitest';
import { cacheControlForPath, contentObjectKeyForPath, handleContentRequest } from '../src/contentRoutes';
import worker from '../src/index';
import type { WorkerEnvironment } from '../src/workerEnvironment';

const AUDIO_PATH = '/content/audio/0123456789abcdef0123456789abcdef.mp3';

/** Minimal R2 fake: honours If-None-Match like R2's onlyIf does (object without body). */
function createFakeBucket(storedObjects: Record<string, string>) {
  return {
    async get(objectKey: string, options?: { onlyIf?: Headers }) {
      const storedText = storedObjects[objectKey];
      if (storedText === undefined) return null;
      const httpEtag = `"etag-${storedText.length}"`;
      const metadata = { key: objectKey, size: storedText.length, httpEtag };
      if (options?.onlyIf?.get('If-None-Match') === httpEtag) return metadata;
      return { ...metadata, body: new Response(storedText).body };
    },
  };
}

function environmentWith(storedObjects: Record<string, string>): WorkerEnvironment {
  return { APP_SHARED_TOKEN: 'token', CONTENT_BUCKET: createFakeBucket(storedObjects) } as unknown as WorkerEnvironment;
}

describe('content routes', () => {
  it('maps only published content paths to R2 keys', () => {
    expect(contentObjectKeyForPath('/content/manifest.json')).toBe('content/v1/manifest.json');
    expect(contentObjectKeyForPath('/content/episodes/ep01/lessons/ep01-l1.json')).toBe('content/v1/episodes/ep01/lessons/ep01-l1.json');
    expect(contentObjectKeyForPath(AUDIO_PATH)).toBe('content/v1/audio/0123456789abcdef0123456789abcdef.mp3');
    expect(contentObjectKeyForPath('/content/images/ep01-l1-scene.png')).toBe('content/v1/images/ep01-l1-scene.png');
    expect(contentObjectKeyForPath('/content/../tts/abc.mp3')).toBeNull();
    expect(contentObjectKeyForPath('/content/tts/abc.mp3')).toBeNull();
    expect(contentObjectKeyForPath('/content/audio/../../secret.json')).toBeNull();
  });

  it('serves schema v5 content (app 1.3.0+, season 2) from content/v4/', () => {
    expect(contentObjectKeyForPath('/content/v4/manifest.json')).toBe('content/v4/manifest.json');
    expect(contentObjectKeyForPath('/content/v4/episodes/ep07/lessons/ep07-l1.json')).toBe('content/v4/episodes/ep07/lessons/ep07-l1.json');
    expect(contentObjectKeyForPath('/content/v4/../v3/manifest.json')).toBeNull();
    expect(contentObjectKeyForPath('/content/v5/manifest.json')).toBeNull();
  });

  it('serves schema v4 content (app 1.2.x) from content/v3/', () => {
    expect(contentObjectKeyForPath('/content/v3/manifest.json')).toBe('content/v3/manifest.json');
    expect(contentObjectKeyForPath('/content/v3/episodes/ep03/lessons/ep03-l1.json')).toBe('content/v3/episodes/ep03/lessons/ep03-l1.json');
    expect(contentObjectKeyForPath('/content/v3/audio/0123456789abcdef0123456789abcdef.mp3')).toBe('content/v3/audio/0123456789abcdef0123456789abcdef.mp3');
    expect(contentObjectKeyForPath('/content/v3/../v2/manifest.json')).toBeNull();
    expect(contentObjectKeyForPath('/content/v3/placement/placement.json')).toBe('content/v3/placement/placement.json');
  });

  it('serves schema v3 content (app 1.1.x) from content/v2/ and keeps /content/ on v1 for old APKs', () => {
    expect(contentObjectKeyForPath('/content/v2/manifest.json')).toBe('content/v2/manifest.json');
    expect(contentObjectKeyForPath('/content/v2/episodes/ep02/lessons/ep02-l1.json')).toBe('content/v2/episodes/ep02/lessons/ep02-l1.json');
    expect(contentObjectKeyForPath('/content/v2/audio/0123456789abcdef0123456789abcdef.mp3')).toBe('content/v2/audio/0123456789abcdef0123456789abcdef.mp3');
    expect(contentObjectKeyForPath('/content/v2/../v1/manifest.json')).toBeNull();
    expect(contentObjectKeyForPath('/content/v9/manifest.json')).toBeNull();
    expect(contentObjectKeyForPath('/content/v2/placement/placement.json')).toBe('content/v2/placement/placement.json');
    expect(contentObjectKeyForPath('/content/v2/placement/other.json')).toBeNull();
    expect(cacheControlForPath('/content/v2/audio/0123456789abcdef0123456789abcdef.mp3')).toContain('immutable');
  });

  it('caches hash-named audio forever and revalidates everything else', () => {
    expect(cacheControlForPath(AUDIO_PATH)).toContain('immutable');
    expect(cacheControlForPath('/content/manifest.json')).toBe('no-cache');
  });

  it('serves a file with its type and ETag, and answers 304 when unchanged', async () => {
    const environment = environmentWith({ 'content/v1/manifest.json': '{"schemaVersion":1}' });
    const firstResponse = await handleContentRequest(new Request('https://worker.test/content/manifest.json'), environment, '/content/manifest.json');
    expect(firstResponse.status).toBe(200);
    expect(firstResponse.headers.get('Content-Type')).toContain('application/json');
    expect(await firstResponse.text()).toBe('{"schemaVersion":1}');
    const etag = firstResponse.headers.get('ETag') ?? '';
    const secondResponse = await handleContentRequest(
      new Request('https://worker.test/content/manifest.json', { headers: { 'If-None-Match': etag } }),
      environment,
      '/content/manifest.json',
    );
    expect(secondResponse.status).toBe(304);
  });

  it('requires the app token and returns 404 for missing files', async () => {
    const environment = environmentWith({});
    const withoutToken = await worker.fetch(new Request('https://worker.test/content/manifest.json'), environment);
    expect(withoutToken.status).toBe(401);
    const missing = await worker.fetch(new Request('https://worker.test/content/manifest.json', { headers: { 'X-App-Token': 'token' } }), environment);
    expect(missing.status).toBe(404);
    const wrongMethod = await worker.fetch(new Request('https://worker.test/content/manifest.json', { method: 'POST', headers: { 'X-App-Token': 'token' } }), environment);
    expect(wrongMethod.status).toBe(405);
  });
});
