/**
 * Expo side of draftContent.ts (development build only):
 *   <documents>/draft-content/files/<sha256>.<ext>   draft files, apart from the published content
 *   <documents>/draft-content/manifest.json          the draft manifest of the last successful load
 * The draft server is reached without the Worker token: it is on the computer, through adb reverse.
 */
import { Directory, File, Paths } from 'expo-file-system';
import { DEFAULT_DRAFT_CONTENT_URL, type DraftContentSource, type DraftFileStore } from './draftContent';

const DRAFT_REQUEST_TIMEOUT_MILLISECONDS = 3000;

const draftContentDirectory = new Directory(Paths.document, 'draft-content');
const draftFilesDirectory = new Directory(draftContentDirectory, 'files');
const savedDraftManifestFile = new File(draftContentDirectory, 'manifest.json');

function draftContentBaseUrl(): string {
  return (process.env.EXPO_PUBLIC_DRAFT_CONTENT_URL || DEFAULT_DRAFT_CONTENT_URL).replace(/\/+$/, '');
}

async function fetchFromDraftServer(relativePath: string): Promise<Response> {
  const abortController = new AbortController();
  const timeoutHandle = setTimeout(() => abortController.abort(), DRAFT_REQUEST_TIMEOUT_MILLISECONDS);
  try {
    return await fetch(`${draftContentBaseUrl()}/${relativePath}`, { signal: abortController.signal });
  } finally {
    clearTimeout(timeoutHandle);
  }
}

export const draftServerContentSource: DraftContentSource = {
  async fetchManifestText() {
    const manifestResponse = await fetchFromDraftServer('manifest.json');
    return manifestResponse.ok ? manifestResponse.text() : null;
  },
  async fetchFileBytes(relativePath) {
    const fileResponse = await fetchFromDraftServer(relativePath);
    if (!fileResponse.ok) throw new Error(`${relativePath}: HTTP ${fileResponse.status}`);
    return new Uint8Array(await fileResponse.arrayBuffer());
  },
};

export const expoDraftFileStore: DraftFileStore = {
  async readSavedManifestText() {
    return savedDraftManifestFile.exists ? savedDraftManifestFile.text() : null;
  },
  async writeSavedManifestText(manifestText) {
    draftContentDirectory.create({ intermediates: true, idempotent: true });
    if (savedDraftManifestFile.exists) savedDraftManifestFile.delete();
    await savedDraftManifestFile.write(manifestText);
  },
  async hasFile(storedFileName) {
    return new File(draftFilesDirectory, storedFileName).exists;
  },
  async writeFile(storedFileName, fileBytes) {
    draftFilesDirectory.create({ intermediates: true, idempotent: true });
    const draftFile = new File(draftFilesDirectory, storedFileName);
    if (draftFile.exists) draftFile.delete();
    await draftFile.write(fileBytes);
  },
  async readFileText(storedFileName) {
    return new File(draftFilesDirectory, storedFileName).text();
  },
  fileUri(storedFileName) {
    return new File(draftFilesDirectory, storedFileName).uri;
  },
};
