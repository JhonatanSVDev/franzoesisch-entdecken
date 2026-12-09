/**
 * Local server for the draft episodes (PRD v7.1 7.2), used only by the development build:
 *   npm run content:serve-drafts   → http://127.0.0.1:8790/manifest.json
 *   adb reverse tcp:8790 tcp:8790  → the phone reaches it as http://localhost:8790
 * It listens on 127.0.0.1 only (nothing on the network) and serves exactly the files listed in
 * content/build/drafts/manifest.json, which must be a draft preview manifest. Nothing goes to R2.
 */
import { existsSync, readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { join } from 'node:path';
import { contentManifestSchema, type ContentManifest } from '@franzoesisch/content-schema';
import { contentTypeFor } from './publishContent';

export const DRAFT_SERVER_PORT = 8790;
export const DRAFT_SERVER_HOST = '127.0.0.1';

export function readDraftManifest(draftRoot: string): ContentManifest {
  const manifestPath = join(draftRoot, 'manifest.json');
  if (!existsSync(manifestPath)) throw new Error('No hay borradores: ejecuta antes npm run content:build.');
  const draftManifest = contentManifestSchema.parse(JSON.parse(readFileSync(manifestPath, 'utf8')));
  if (!draftManifest.isDraftPreview) throw new Error(`${manifestPath} no es un manifiesto de borradores.`);
  return draftManifest;
}

/** The file to serve for a request path, or null (404): only manifest.json and the manifest's assets. */
export function draftFilePathForRequest(draftManifest: ContentManifest, requestPath: string): string | null {
  const relativePath = decodeURIComponent(requestPath.split('?')[0] ?? '').replace(/^\/+/, '');
  if (relativePath === 'manifest.json') return relativePath;
  return draftManifest.assets.some((asset) => asset.path === relativePath) ? relativePath : null;
}

/** Re-reads the manifest on every request, so a new content:build is served without restarting. */
export function startDraftServer(draftRoot: string, port = DRAFT_SERVER_PORT, log: (message: string) => void = () => undefined): Server {
  const draftServer = createServer((request, response) => {
    try {
      const draftManifest = readDraftManifest(draftRoot);
      const relativePath = request.method === 'GET' ? draftFilePathForRequest(draftManifest, request.url ?? '/') : null;
      if (!relativePath) {
        response.writeHead(404).end();
        return;
      }
      const fileBytes = readFileSync(join(draftRoot, relativePath));
      response.writeHead(200, { 'Content-Type': contentTypeFor(relativePath), 'Content-Length': fileBytes.byteLength, 'Cache-Control': 'no-cache' }).end(fileBytes);
      log(`  GET /${relativePath}`);
    } catch (serveError) {
      response.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' }).end(serveError instanceof Error ? serveError.message : String(serveError));
    }
  });
  draftServer.listen(port, DRAFT_SERVER_HOST);
  return draftServer;
}
