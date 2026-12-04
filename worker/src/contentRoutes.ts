/**
 * GET /content/manifest.json and GET /content/<file> — lesson content published by
 * `npm run content:publish` to R2 (bucket francais-entdecken-content, prefix content/v1/).
 * Requires the app token like every other route, but does NOT count against the daily request
 * limit: downloading content costs nothing (R2 has no egress fees).
 * Supports If-None-Match, so an unchanged manifest costs one tiny 304.
 */
import { createErrorResponse } from './httpResponses';
import type { WorkerEnvironment } from './workerEnvironment';

export const CONTENT_ROUTE_PREFIX = '/content/';
export const CONTENT_OBJECT_PREFIX = 'content/v1/';

const ALLOWED_CONTENT_PATH = /^(manifest\.json|episodes\/[a-z0-9-]+\/(episode\.json|lessons\/[a-z0-9-]+\.json)|audio\/[0-9a-f]{32}\.mp3|images\/[a-z0-9-]+\.(png|webp|jpg))$/;

const CONTENT_TYPE_BY_EXTENSION: Record<string, string> = {
  json: 'application/json; charset=utf-8',
  mp3: 'audio/mpeg',
  png: 'image/png',
  webp: 'image/webp',
  jpg: 'image/jpeg',
};

/** Returns the R2 key for a request path, or null when the path is not a content file we publish. */
export function contentObjectKeyForPath(requestPath: string): string | null {
  if (!requestPath.startsWith(CONTENT_ROUTE_PREFIX)) return null;
  const contentPath = requestPath.slice(CONTENT_ROUTE_PREFIX.length);
  return ALLOWED_CONTENT_PATH.test(contentPath) ? `${CONTENT_OBJECT_PREFIX}${contentPath}` : null;
}

/** Audio files are named by their content hash and never change; JSON and images are revalidated. */
export function cacheControlForPath(requestPath: string): string {
  return /\/audio\/[0-9a-f]{32}\.mp3$/.test(requestPath) ? 'public, max-age=31536000, immutable' : 'no-cache';
}

export async function handleContentRequest(request: Request, environment: WorkerEnvironment, requestPath: string): Promise<Response> {
  const objectKey = contentObjectKeyForPath(requestPath);
  if (!objectKey) return createErrorResponse(404, 'not_found');
  if (!environment.CONTENT_BUCKET) return createErrorResponse(503, 'content_unavailable', 'CONTENT_BUCKET binding missing');

  const storedObject = await environment.CONTENT_BUCKET.get(objectKey, { onlyIf: request.headers });
  if (!storedObject) return createErrorResponse(404, 'not_found');

  const responseHeaders = new Headers({
    'Content-Type': CONTENT_TYPE_BY_EXTENSION[objectKey.split('.').pop() ?? ''] ?? 'application/octet-stream',
    'Cache-Control': cacheControlForPath(requestPath),
    ETag: storedObject.httpEtag,
  });
  // R2 returns an object without a body when the If-None-Match precondition matched.
  if (!('body' in storedObject)) return new Response(null, { status: 304, headers: responseHeaders });
  responseHeaders.set('Content-Length', String(storedObject.size));
  return new Response(storedObject.body, { status: 200, headers: responseHeaders });
}
