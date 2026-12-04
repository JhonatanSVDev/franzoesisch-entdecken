/**
 * Where the learner's own recordings live: the app cache, never the documents folder.
 * - The cache is not included in Android Auto Backup, so recordings never leave the phone.
 * - Android may clear the cache when space runs low; a recording is only needed until it is evaluated
 *   and replayed («Meine Aufnahme»).
 * Older builds wrote WAV files into the documents folder; they are removed once at start-up.
 */
import { Directory, File, Paths } from 'expo-file-system';

const recordingsDirectory = new Directory(Paths.cache, 'recordings');

/** Plain file-system path (no file:// prefix), as @siteed/audio-studio expects for outputDirectory. */
export function recordingsDirectoryPath(): string {
  recordingsDirectory.create({ intermediates: true, idempotent: true });
  return decodeURI(recordingsDirectory.uri.replace(/^file:\/\//, '')).replace(/\/$/, '');
}

/** Deletes WAV recordings left in the documents folder by earlier builds. Returns how many were removed. */
export function removeLegacyRecordings(): number {
  let removedCount = 0;
  try {
    for (const documentEntry of Paths.document.list()) {
      if (documentEntry instanceof File && documentEntry.name.toLowerCase().endsWith('.wav')) {
        documentEntry.delete();
        removedCount += 1;
      }
    }
  } catch {
    // nothing to clean up, or the folder is not readable: not worth bothering the learner
  }
  return removedCount;
}
