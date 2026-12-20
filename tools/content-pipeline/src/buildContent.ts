/**
 * npm run content:build [-- --allow-draft]
 *  1. compiles the lessons (content-compiler);
 *  2. synthesizes every sentence and card of the PUBLISHED episodes, normal + slow + natural, with
 *     each character's Azure voice;
 *     (a word to spell out uses SSML say-as, or letter by letter if Azure refuses it; a voice
 *     message gets the ffmpeg phone effect, see phoneEffect.ts);
 *  3. reuses audio from the local cache (file name = hash of text + voice + speed + SSML version);
 *  4. calibrates every Nachsprechen sentence (lessons and level test) against its own reference audio (PRD 4.5);
 *  5. adds placeholder (or final) illustrations;
 *  6. writes content/build/publish/ with manifest.json (SHA-256 of every file).
 *
 * Draft episodes (PRD v7.1 7.2: script not yet reviewed by a native speaker) never reach
 * content/build/publish. They go to content/build/drafts/ (manifest marked isDraftPreview), which
 * only `npm run content:serve-drafts` serves to the development build. Their audio is NOT generated:
 * the app reads them with the phone's voice. --allow-draft (local tests only) generates it, and
 * --only <text> limits that to the draft sentences containing <text>; the audio still only lands in
 * content/build/drafts, which content:publish refuses to publish.
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { compileContent, formatDiagnostic, type AudioJob, type CompiledEpisode } from '@franzoesisch/content-compiler';
import {
  contentManifestSchema,
  lessonSchema,
  placementTestSchema,
  type KatrinsSatzExercise,
  type Lesson,
  type NachsprechenExercise,
  type PlacementItem,
  type PlacementTest,
  type SpeakingExercise,
  type SpokenSentence,
} from '@franzoesisch/content-schema';
import { TTS_RENDERING_VERSION } from '@franzoesisch/speech-shared';
import { AzureRequestError, type SpeechService } from './azureSpeechClient';
import { renderPhoneEffectWithFfmpeg, type PhoneEffectRenderer } from './phoneEffect';
import { buildContentManifest, sha256Hex, type PublishedFile, type ReleaseInfo } from './contentManifest';
import { buildPlaceholderSvg, renderSvgToPng } from './placeholderImage';
import { CALIBRATION_VERSION, summarizeReferenceAssessment, type ReferenceCalibrationSummary } from './referenceCalibration';

export class ContentBuildError extends Error {}

/** Spelling: SSML say-as first; if Azure refuses it (HTTP 400), each letter on its own with a pause. */
async function synthesizeSpelling(speechService: SpeechService, audioJob: AudioJob, log: (message: string) => void): Promise<Uint8Array> {
  try {
    return await speechService.synthesize(audioJob.cleanText, audioJob.voiceName, audioJob.speed, 'mp3', 'sayAsCharacters', audioJob.voicePitch);
  } catch (spellingError) {
    if (!(spellingError instanceof AzureRequestError) || spellingError.httpStatus !== 400) throw spellingError;
    log(`  ⚠ Azure rechazó say-as para «${audioJob.cleanText}»: se deletrea letra por letra.`);
    return speechService.synthesize(audioJob.cleanText, audioJob.voiceName, audioJob.speed, 'mp3', 'separateLetters', audioJob.voicePitch);
  }
}

/** Published path of the level test; the Worker only serves the paths it knows (contentRoutes.ts). */
export const PLACEMENT_FILE_PATH = 'placement/placement.json';

const FINAL_ILLUSTRATION_EXTENSIONS = ['png', 'webp', 'jpg'] as const;

export interface ContentBuildOptions {
  contentRoot: string;
  cacheRoot: string;
  outputRoot: string;
  /** content/build/drafts: the draft episodes for the development build. Omit to skip them. */
  draftOutputRoot?: string;
  /** --allow-draft: also synthesize (and calibrate) draft audio — into draftOutputRoot only. */
  allowDraftAudio?: boolean;
  /** --only: with allowDraftAudio, only the draft sentences whose text contains this (case-insensitive). */
  onlyDraftSentencesContaining?: string;
  /** null = no Azure credentials: only possible when everything is already cached. */
  speechService: SpeechService | null;
  renderPng?: (svgText: string) => Uint8Array;
  /** Default: the local ffmpeg. */
  renderPhoneEffect?: PhoneEffectRenderer;
  now?: Date;
  log?: (message: string) => void;
}

export interface ContentBuildReport {
  synthesizedAudioCount: number;
  cachedAudioCount: number;
  synthesizedCharacterCount: number;
  calibratedSentenceCount: number;
  cachedCalibrationCount: number;
  unreliableWordsBySentence: Record<string, string[]>;
  contentVersion: string;
  publishedFileCount: number;
  draftEpisodeIds: string[];
  /** Draft audio files present in content/build/drafts (generated with --allow-draft, now or before). */
  draftAudioFileCount: number;
  /** Draft audio files that do not exist: the development build reads these sentences with the phone's voice. */
  missingDraftAudioCount: number;
}

function writeFileCreatingFolders(filePath: string, fileContents: Uint8Array | string): void {
  mkdirSync(dirname(filePath), { recursive: true });
  writeFileSync(filePath, fileContents);
}

function requireSpeechService(speechService: SpeechService | null, whatIsMissing: string): SpeechService {
  if (!speechService) {
    throw new ContentBuildError(
      `Falta ${whatIsMissing} en la caché y no hay credenciales de Azure. Crea tools/.env.local con AZURE_SPEECH_KEY y AZURE_SPEECH_REGION.`,
    );
  }
  return speechService;
}

const jsonBytes = (value: unknown): Uint8Array => new TextEncoder().encode(`${JSON.stringify(value, null, 2)}\n`);

/** Exercises judged against one reference sentence, whose own audio is assessed at build time (PRD 4.5). */
export function isCalibratedReference(exercise: SpeakingExercise): exercise is NachsprechenExercise | KatrinsSatzExercise {
  return exercise.type === 'nachsprechen' || (exercise.type === 'katrinsSatz' && exercise.evaluation === 'reference');
}

/** True for a draft sentence that --only selects (no filter = every draft sentence). */
export function isSelectedDraftAudioJob(audioJob: AudioJob, onlyDraftSentencesContaining: string | undefined): boolean {
  if (!onlyDraftSentencesContaining) return true;
  return audioJob.cleanText.toLocaleLowerCase('fr-FR').includes(onlyDraftSentencesContaining.toLocaleLowerCase('fr-FR'));
}

export async function buildContent(options: ContentBuildOptions): Promise<ContentBuildReport> {
  const log = options.log ?? (() => undefined);
  const renderPng = options.renderPng ?? renderSvgToPng;
  if (options.allowDraftAudio && !options.draftOutputRoot) {
    throw new ContentBuildError('--allow-draft necesita una carpeta de borradores (content/build/drafts): el audio de borrador nunca va a content/build/publish.');
  }
  if (options.onlyDraftSentencesContaining && !options.allowDraftAudio) {
    throw new ContentBuildError('--only solo sirve junto con --allow-draft.');
  }
  const compileResult = compileContent(options.contentRoot);
  if (compileResult.diagnostics.length > 0) {
    throw new ContentBuildError(`El contenido tiene errores:\n${compileResult.diagnostics.map(formatDiagnostic).join('\n')}`);
  }
  for (const warning of compileResult.warnings) log(`⚠ ${formatDiagnostic(warning)}`);
  const releaseInfo = JSON.parse(readFileSync(join(options.contentRoot, 'release.json'), 'utf8')) as ReleaseInfo;
  const voiceNameBySpeaker = new Map(compileResult.characters.map((character) => [character.id, character.voiceName]));
  const voicePitchBySpeaker = new Map(compileResult.characters.flatMap((character) => (character.voicePitch ? [[character.id, character.voicePitch] as const] : [])));

  const report: ContentBuildReport = {
    synthesizedAudioCount: 0,
    cachedAudioCount: 0,
    synthesizedCharacterCount: 0,
    calibratedSentenceCount: 0,
    cachedCalibrationCount: 0,
    unreliableWordsBySentence: {},
    contentVersion: '',
    publishedFileCount: 0,
    draftEpisodeIds: compileResult.draftEpisodes.map(({ episode }) => episode.id),
    draftAudioFileCount: 0,
    missingDraftAudioCount: 0,
  };

  const isCached = (audioJob: AudioJob): boolean => existsSync(join(options.cacheRoot, audioJob.path));
  const draftAudioJobsToSynthesize = options.allowDraftAudio
    ? compileResult.draftAudioJobs.filter((audioJob) => isSelectedDraftAudioJob(audioJob, options.onlyDraftSentencesContaining))
    : [];
  if (options.onlyDraftSentencesContaining && draftAudioJobsToSynthesize.length === 0) {
    throw new ContentBuildError(`--only "${options.onlyDraftSentencesContaining}": ninguna frase de los borradores contiene ese texto.`);
  }
  const missingAudioJobs = [...compileResult.audioJobs, ...draftAudioJobsToSynthesize].filter((audioJob) => !isCached(audioJob));

  // Voices: fail early with a clear message instead of 250 failed TTS calls (only the voices still needed).
  if (missingAudioJobs.length > 0 && options.speechService) {
    const availableVoiceNames = new Set(await options.speechService.listFrenchVoiceNames());
    const neededVoiceNames = new Set(missingAudioJobs.map((audioJob) => audioJob.voiceName));
    const unknownVoices = compileResult.characters.filter((character) => neededVoiceNames.has(character.voiceName) && !availableVoiceNames.has(character.voiceName));
    if (unknownVoices.length > 0) {
      throw new ContentBuildError(
        `Voces que este recurso de Azure no ofrece: ${unknownVoices.map((character) => `${character.id} → ${character.voiceName}`).join(', ')}. Cámbialas en content/characters.json.`,
      );
    }
  }

  // 1. audio (mp3 for the app): published episodes, plus draft sentences only with --allow-draft
  for (const audioJob of [...compileResult.audioJobs, ...draftAudioJobsToSynthesize]) {
    const cachedAudioPath = join(options.cacheRoot, audioJob.path);
    if (existsSync(cachedAudioPath)) {
      report.cachedAudioCount += 1;
      continue;
    }
    const speechService = requireSpeechService(options.speechService, `el audio «${audioJob.cleanText}»`);
    const voiceBytes = audioJob.spellOut ? await synthesizeSpelling(speechService, audioJob, log) : await speechService.synthesize(audioJob.cleanText, audioJob.voiceName, audioJob.speed, 'mp3', undefined, audioJob.voicePitch);
    const audioBytes = audioJob.audioEffect === 'phone' ? (options.renderPhoneEffect ?? renderPhoneEffectWithFfmpeg)(voiceBytes) : voiceBytes;
    writeFileCreatingFolders(cachedAudioPath, audioBytes);
    report.synthesizedAudioCount += 1;
    report.synthesizedCharacterCount += audioJob.cleanText.length;
    if (report.synthesizedAudioCount % 10 === 0) log(`  … ${report.synthesizedAudioCount}/${missingAudioJobs.length} audios generados`);
  }

  // 2. calibration of the reference sentences: Nachsprechen (lessons and level test) and Katrins Satz with evaluation "reference"
  const calibrateReferenceSentence = async <ReferenceExercise extends { model: SpokenSentence }>(exercise: ReferenceExercise): Promise<ReferenceExercise> => {
    const referenceText = exercise.model.sentence.cleanText;
    const voiceName = voiceNameBySpeaker.get(exercise.model.speakerId) as string;
    const voicePitch = voicePitchBySpeaker.get(exercise.model.speakerId);
    const calibrationCachePath = join(
      options.cacheRoot,
      'calibration',
      // The pitch joins the key only when set, so existing calibrations stay valid.
      `${sha256Hex([CALIBRATION_VERSION, TTS_RENDERING_VERSION, voiceName, referenceText, ...(voicePitch ? [`pitch:${voicePitch}`] : [])].join('\n')).slice(0, 32)}.json`,
    );
    let calibrationSummary: ReferenceCalibrationSummary;
    if (existsSync(calibrationCachePath)) {
      calibrationSummary = JSON.parse(readFileSync(calibrationCachePath, 'utf8')) as ReferenceCalibrationSummary;
      report.cachedCalibrationCount += 1;
    } else {
      const speechService = requireSpeechService(options.speechService, `la calibración de «${referenceText}»`);
      const referenceWav = await speechService.synthesize(referenceText, voiceName, 'normal', 'wav', undefined, voicePitch);
      const referenceAssessment = await speechService.assessPronunciation(referenceWav, referenceText);
      if (referenceAssessment.words.length === 0) {
        throw new ContentBuildError(`Azure no reconoció la referencia «${referenceText}» (${referenceAssessment.recognitionStatus}).`);
      }
      calibrationSummary = summarizeReferenceAssessment(referenceAssessment.words);
      writeFileCreatingFolders(calibrationCachePath, JSON.stringify(calibrationSummary, null, 2));
      report.calibratedSentenceCount += 1;
    }
    if (calibrationSummary.referenceUnreliableWords.length > 0) report.unreliableWordsBySentence[referenceText] = calibrationSummary.referenceUnreliableWords;
    return { ...exercise, ...calibrationSummary };
  };

  /** shouldCalibrate(exercise) false = keep the uncalibrated exercise (drafts without --allow-draft). */
  const calibrateEpisodes = async (
    compiledEpisodes: readonly CompiledEpisode[],
    shouldCalibrate: (exercise: { model: SpokenSentence }) => boolean,
  ): Promise<CompiledEpisode[]> => {
    const calibratedEpisodes: CompiledEpisode[] = [];
    for (const compiledEpisode of compiledEpisodes) {
      const calibratedLessons: Lesson[] = [];
      for (const lesson of compiledEpisode.lessons) {
        const calibratedSpeaking: Lesson['speaking'] = [];
        for (const exercise of lesson.speaking) {
          calibratedSpeaking.push(isCalibratedReference(exercise) && shouldCalibrate(exercise) ? await calibrateReferenceSentence(exercise) : exercise);
        }
        calibratedLessons.push({ ...lesson, speaking: calibratedSpeaking });
      }
      calibratedEpisodes.push({ episode: compiledEpisode.episode, lessons: calibratedLessons });
    }
    return calibratedEpisodes;
  };

  const calibratedEpisodes = await calibrateEpisodes(compileResult.episodes, () => true);
  const selectedDraftAudioPaths = new Set(draftAudioJobsToSynthesize.map((audioJob) => audioJob.path));
  const calibratedDraftEpisodes = await calibrateEpisodes(compileResult.draftEpisodes, (exercise) =>
    [exercise.model.audio.normal, exercise.model.audio.slow, exercise.model.audio.natural].some((audioPath) => selectedDraftAudioPaths.has(audioPath)),
  );

  let calibratedPlacementTest: PlacementTest | null = null;
  if (compileResult.placementTest) {
    const calibratedItems: PlacementItem[] = [];
    for (const item of compileResult.placementTest.items) {
      calibratedItems.push(item.type === 'sprechen' && item.exercise.type === 'nachsprechen' ? { ...item, exercise: await calibrateReferenceSentence(item.exercise) } : item);
    }
    calibratedPlacementTest = placementTestSchema.parse({ ...compileResult.placementTest, items: calibratedItems });
  }

  // 3. illustrations: final file if present, else a generated placeholder
  let lessonColorIndex = 0;
  const attachIllustrations = (episodesToFinish: readonly CompiledEpisode[], publishedFiles: PublishedFile[]): CompiledEpisode[] =>
    episodesToFinish.map(({ episode, lessons }) => ({
      episode,
      lessons: lessons.map((lesson) => {
        const illustrationId = lesson.scene.illustration;
        const finalExtension = FINAL_ILLUSTRATION_EXTENSIONS.find((extension) => existsSync(join(options.contentRoot, 'illustrations', `${illustrationId}.${extension}`)));
        const imagePath = `images/${illustrationId}.${finalExtension ?? 'png'}`;
        const imageBytes = finalExtension
          ? new Uint8Array(readFileSync(join(options.contentRoot, 'illustrations', `${illustrationId}.${finalExtension}`)))
          : renderPng(buildPlaceholderSvg(lesson.titleGerman, lesson.goalGerman, lessonColorIndex));
        lessonColorIndex += 1;
        publishedFiles.push({ path: imagePath, bytes: imageBytes });
        return lessonSchema.parse({ ...lesson, scene: { ...lesson.scene, imagePath } });
      }),
    }));

  const addEpisodeFiles = (finishedEpisodes: readonly CompiledEpisode[], publishedFiles: PublishedFile[]) =>
    finishedEpisodes.map(({ episode, lessons }) => {
      const episodeFile = `episodes/${episode.id}/episode.json`;
      publishedFiles.push({ path: episodeFile, bytes: jsonBytes(episode) });
      const lessonFiles = lessons.map((lesson) => {
        const lessonFile = `episodes/${episode.id}/lessons/${lesson.id}.json`;
        publishedFiles.push({ path: lessonFile, bytes: jsonBytes(lesson) });
        return lessonFile;
      });
      return { id: episode.id, file: episodeFile, lessonFiles };
    });

  // 4. published content: JSON + audio into the publish folder, manifest last
  const publishedFiles: PublishedFile[] = [];
  const manifestEpisodes = addEpisodeFiles(attachIllustrations(calibratedEpisodes, publishedFiles), publishedFiles);
  const placementFile = calibratedPlacementTest ? PLACEMENT_FILE_PATH : undefined;
  if (calibratedPlacementTest) publishedFiles.push({ path: PLACEMENT_FILE_PATH, bytes: jsonBytes(calibratedPlacementTest) });
  for (const audioJob of compileResult.audioJobs) {
    publishedFiles.push({ path: audioJob.path, bytes: new Uint8Array(readFileSync(join(options.cacheRoot, audioJob.path))) });
  }

  rmSync(options.outputRoot, { recursive: true, force: true });
  for (const publishedFile of publishedFiles) writeFileCreatingFolders(join(options.outputRoot, publishedFile.path), publishedFile.bytes);
  const manifest = buildContentManifest(publishedFiles, compileResult.seasons, manifestEpisodes, releaseInfo, options.now ?? new Date(), placementFile);
  writeFileCreatingFolders(join(options.outputRoot, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  report.contentVersion = manifest.contentVersion;
  report.publishedFileCount = publishedFiles.length;

  // 5. draft content for the development build (never published)
  if (options.draftOutputRoot) {
    const draftFiles: PublishedFile[] = [];
    const draftManifestEpisodes = addEpisodeFiles(attachIllustrations(calibratedDraftEpisodes, draftFiles), draftFiles);
    for (const draftAudioJob of compileResult.draftAudioJobs) {
      if (!isCached(draftAudioJob)) {
        report.missingDraftAudioCount += 1;
        continue;
      }
      draftFiles.push({ path: draftAudioJob.path, bytes: new Uint8Array(readFileSync(join(options.cacheRoot, draftAudioJob.path))) });
      report.draftAudioFileCount += 1;
    }
    rmSync(options.draftOutputRoot, { recursive: true, force: true });
    for (const draftFile of draftFiles) writeFileCreatingFolders(join(options.draftOutputRoot, draftFile.path), draftFile.bytes);
    const draftManifest = contentManifestSchema.parse({
      ...buildContentManifest(draftFiles, compileResult.seasons, draftManifestEpisodes, releaseInfo, options.now ?? new Date()),
      isDraftPreview: true,
    });
    writeFileCreatingFolders(join(options.draftOutputRoot, 'manifest.json'), `${JSON.stringify(draftManifest, null, 2)}\n`);
  }
  return report;
}
