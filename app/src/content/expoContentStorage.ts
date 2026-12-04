/**
 * Content storage on the phone (expo-file-system):
 *   <documents>/content/files/<sha256>.<ext>   every downloaded file, named by its hash
 *   <documents>/content/active-manifest.json   which files make up the active version
 * The content folder is excluded from Android Auto Backup (Milestone 4): it can be downloaded again.
 */
import * as Crypto from 'expo-crypto';
import { Directory, File, Paths } from 'expo-file-system';
import { fetchContentFileBytes, fetchContentManifestText } from '../api/workerClient';
import { isReleaseInfo, releaseInfoOf, type ReleaseInfo } from './appUpdate';
import type { ContentFileStore, ContentSource, Sha256Function } from './contentSync';

const contentDirectory = new Directory(Paths.document, 'content');
const storedFilesDirectory = new Directory(contentDirectory, 'files');
const activeManifestFile = new File(contentDirectory, 'active-manifest.json');
const pendingManifestFile = new File(contentDirectory, 'active-manifest.pending.json');

function ensureDirectories(): void {
  contentDirectory.create({ intermediates: true, idempotent: true });
  storedFilesDirectory.create({ intermediates: true, idempotent: true });
}

export function storedFileUri(storedFileName: string): string {
  return new File(storedFilesDirectory, storedFileName).uri;
}

export const expoContentFileStore: ContentFileStore = {
  async readActiveManifestText() {
    return activeManifestFile.exists ? activeManifestFile.text() : null;
  },
  async writeActiveManifestText(manifestText) {
    ensureDirectories();
    if (pendingManifestFile.exists) pendingManifestFile.delete();
    await pendingManifestFile.write(manifestText);
    // A rename is the single step that switches versions: the old manifest stays valid until then.
    pendingManifestFile.moveSync(activeManifestFile, { overwrite: true });
  },
  async hasStoredFile(storedFileName) {
    return new File(storedFilesDirectory, storedFileName).exists;
  },
  async writeStoredFile(storedFileName, fileBytes) {
    ensureDirectories();
    const temporaryFile = new File(storedFilesDirectory, `.${storedFileName}.part`);
    if (temporaryFile.exists) temporaryFile.delete();
    await temporaryFile.write(fileBytes);
    temporaryFile.moveSync(new File(storedFilesDirectory, storedFileName), { overwrite: true });
  },
  async readStoredFileText(storedFileName) {
    return new File(storedFilesDirectory, storedFileName).text();
  },
  async listStoredFileNames() {
    ensureDirectories();
    return storedFilesDirectory.list().map((storedEntry) => storedEntry.name);
  },
  async deleteStoredFile(storedFileName) {
    const storedFile = new File(storedFilesDirectory, storedFileName);
    if (storedFile.exists) storedFile.delete();
  },
};

export const workerContentSource: ContentSource = {
  fetchManifestText: fetchContentManifestText,
  fetchFileBytes: fetchContentFileBytes,
};

export const computeSha256WithExpoCrypto: Sha256Function = async (fileBytes) => {
  const digestBuffer = await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, fileBytes as Uint8Array<ArrayBuffer>);
  return Array.from(new Uint8Array(digestBuffer), (byteValue) => byteValue.toString(16).padStart(2, '0')).join('');
};

// ---------- release info (new-APK notice) ----------

/** Last release info seen on the server, so the update notice also shows while offline. */
const releaseInfoFile = new File(contentDirectory, 'release-info.json');

export async function readStoredReleaseInfo(): Promise<ReleaseInfo | null> {
  try {
    if (!releaseInfoFile.exists) return null;
    const storedValue: unknown = JSON.parse(await releaseInfoFile.text());
    return isReleaseInfo(storedValue) ? releaseInfoOf(storedValue) : null;
  } catch {
    return null;
  }
}

export async function writeStoredReleaseInfo(releaseInfo: ReleaseInfo): Promise<void> {
  ensureDirectories();
  await releaseInfoFile.write(JSON.stringify(releaseInfo));
}
