/**
 * npm run content:build
 *  1. compiles the lessons (content-compiler);
 *  2. synthesizes every sentence and card, normal + slow, with each character's Azure voice;
 *  3. reuses audio from the local cache (file name = hash of text + voice + speed + SSML version);
 *  4. calibrates every Nachsprechen sentence against its own reference audio (PRD 4.5);
 *  5. adds placeholder (or final) illustrations;
 *  6. writes content/build/publish/ with manifest.json (SHA-256 of every file).
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { compileContent, formatDiagnostic, type CompiledEpisode } from '@franzoesisch/content-compiler';
import { lessonSchema, type Lesson } from '@franzoesisch/content-schema';
import { TTS_RENDERING_VERSION } from '@franzoesisch/speech-shared';
import type { SpeechService } from './azureSpeechClient';
import { buildContentManifest, sha256Hex, type PublishedFile, type ReleaseInfo } from './contentManifest';
import { buildPlaceholderSvg, renderSvgToPng } from './placeholderImage';
import { CALIBRATION_VERSION, summarizeReferenceAssessment, type ReferenceCalibrationSummary } from './referenceCalibration';

export class ContentBuildError extends Error {}

const FINAL_ILLUSTRATION_EXTENSIONS = ['png', 'webp', 'jpg'] as const;

export interface ContentBuildOptions {
  contentRoot: string;
  cacheRoot: string;
  outputRoot: string;
  /** null = no Azure credentials: only possible when everything is already cached. */
  speechService: SpeechService | null;
  renderPng?: (svgText: string) => Uint8Array;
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

export async function buildContent(options: ContentBuildOptions): Promise<ContentBuildReport> {
  const log = options.log ?? (() => undefined);
  const renderPng = options.renderPng ?? renderSvgToPng;
  const compileResult = compileContent(options.contentRoot);
  if (compileResult.diagnostics.length > 0) {
    throw new ContentBuildError(`El contenido tiene errores:\n${compileResult.diagnostics.map(formatDiagnostic).join('\n')}`);
  }
  for (const warning of compileResult.warnings) log(`⚠ ${formatDiagnostic(warning)}`);
  const releaseInfo = JSON.parse(readFileSync(join(options.contentRoot, 'release.json'), 'utf8')) as ReleaseInfo;
  const voiceNameBySpeaker = new Map(compileResult.characters.map((character) => [character.id, character.voiceName]));

  const report: ContentBuildReport = {
    synthesizedAudioCount: 0,
    cachedAudioCount: 0,
    synthesizedCharacterCount: 0,
    calibratedSentenceCount: 0,
    cachedCalibrationCount: 0,
    unreliableWordsBySentence: {},
    contentVersion: '',
    publishedFileCount: 0,
  };

  // Voices: fail early with a clear message instead of 250 failed TTS calls.
  const missingAudioJobs = compileResult.audioJobs.filter((audioJob) => !existsSync(join(options.cacheRoot, audioJob.path)));
  if (missingAudioJobs.length > 0 && options.speechService) {
    const availableVoiceNames = new Set(await options.speechService.listFrenchVoiceNames());
    const unknownVoices = compileResult.characters.filter((character) => !availableVoiceNames.has(character.voiceName));
    if (unknownVoices.length > 0) {
      throw new ContentBuildError(
        `Voces que este recurso de Azure no ofrece: ${unknownVoices.map((character) => `${character.id} → ${character.voiceName}`).join(', ')}. Cámbialas en content/characters.json.`,
      );
    }
  }

  // 1. audio (mp3 for the app)
  for (const audioJob of compileResult.audioJobs) {
    const cachedAudioPath = join(options.cacheRoot, audioJob.path);
    if (existsSync(cachedAudioPath)) {
      report.cachedAudioCount += 1;
      continue;
    }
    const speechService = requireSpeechService(options.speechService, `el audio «${audioJob.cleanText}»`);
    const audioBytes = await speechService.synthesize(audioJob.cleanText, audioJob.voiceName, audioJob.speed, 'mp3');
    writeFileCreatingFolders(cachedAudioPath, audioBytes);
    report.synthesizedAudioCount += 1;
    report.synthesizedCharacterCount += audioJob.cleanText.length;
    if (report.synthesizedAudioCount % 10 === 0) log(`  … ${report.synthesizedAudioCount}/${missingAudioJobs.length} audios generados`);
  }

  // 2. calibration of Nachsprechen references
  const calibratedEpisodes: CompiledEpisode[] = [];
  for (const compiledEpisode of compileResult.episodes) {
    const calibratedLessons: Lesson[] = [];
    for (const lesson of compiledEpisode.lessons) {
      const calibratedSpeaking: Lesson['speaking'] = [];
      for (const exercise of lesson.speaking) {
        if (exercise.type !== 'nachsprechen') {
          calibratedSpeaking.push(exercise);
          continue;
        }
        const referenceText = exercise.model.sentence.cleanText;
        const voiceName = voiceNameBySpeaker.get(exercise.model.speakerId) as string;
        const calibrationCachePath = join(
          options.cacheRoot,
          'calibration',
          `${sha256Hex([CALIBRATION_VERSION, TTS_RENDERING_VERSION, voiceName, referenceText].join('\n')).slice(0, 32)}.json`,
        );
        let calibrationSummary: ReferenceCalibrationSummary;
        if (existsSync(calibrationCachePath)) {
          calibrationSummary = JSON.parse(readFileSync(calibrationCachePath, 'utf8')) as ReferenceCalibrationSummary;
          report.cachedCalibrationCount += 1;
        } else {
          const speechService = requireSpeechService(options.speechService, `la calibración de «${referenceText}»`);
          const referenceWav = await speechService.synthesize(referenceText, voiceName, 'normal', 'wav');
          const referenceAssessment = await speechService.assessPronunciation(referenceWav, referenceText);
          if (referenceAssessment.words.length === 0) {
            throw new ContentBuildError(`Azure no reconoció la referencia «${referenceText}» (${referenceAssessment.recognitionStatus}).`);
          }
          calibrationSummary = summarizeReferenceAssessment(referenceAssessment.words);
          writeFileCreatingFolders(calibrationCachePath, JSON.stringify(calibrationSummary, null, 2));
          report.calibratedSentenceCount += 1;
        }
        if (calibrationSummary.referenceUnreliableWords.length > 0) report.unreliableWordsBySentence[referenceText] = calibrationSummary.referenceUnreliableWords;
        calibratedSpeaking.push({ ...exercise, ...calibrationSummary });
      }
      calibratedLessons.push({ ...lesson, speaking: calibratedSpeaking });
    }
    calibratedEpisodes.push({ episode: compiledEpisode.episode, lessons: calibratedLessons });
  }

  // 3. illustrations: final file if present, else a generated placeholder
  const publishedFiles: PublishedFile[] = [];
  const finishedEpisodes: CompiledEpisode[] = [];
  let lessonColorIndex = 0;
  for (const calibratedEpisode of calibratedEpisodes) {
    const finishedLessons = calibratedEpisode.lessons.map((lesson) => {
      const illustrationId = lesson.scene.illustration;
      const finalExtension = FINAL_ILLUSTRATION_EXTENSIONS.find((extension) => existsSync(join(options.contentRoot, 'illustrations', `${illustrationId}.${extension}`)));
      const imagePath = `images/${illustrationId}.${finalExtension ?? 'png'}`;
      const imageBytes = finalExtension
        ? new Uint8Array(readFileSync(join(options.contentRoot, 'illustrations', `${illustrationId}.${finalExtension}`)))
        : renderPng(buildPlaceholderSvg(lesson.titleGerman, lesson.goalGerman, lessonColorIndex));
      lessonColorIndex += 1;
      publishedFiles.push({ path: imagePath, bytes: imageBytes });
      return lessonSchema.parse({ ...lesson, scene: { ...lesson.scene, imagePath } });
    });
    finishedEpisodes.push({ episode: calibratedEpisode.episode, lessons: finishedLessons });
  }

  // 4. JSON + audio into the publish folder, manifest last
  const manifestEpisodes = finishedEpisodes.map(({ episode, lessons }) => {
    const episodeFile = `episodes/${episode.id}/episode.json`;
    publishedFiles.push({ path: episodeFile, bytes: new TextEncoder().encode(`${JSON.stringify(episode, null, 2)}\n`) });
    const lessonFiles = lessons.map((lesson) => {
      const lessonFile = `episodes/${episode.id}/lessons/${lesson.id}.json`;
      publishedFiles.push({ path: lessonFile, bytes: new TextEncoder().encode(`${JSON.stringify(lesson, null, 2)}\n`) });
      return lessonFile;
    });
    return { id: episode.id, file: episodeFile, lessonFiles };
  });
  for (const audioJob of compileResult.audioJobs) {
    publishedFiles.push({ path: audioJob.path, bytes: new Uint8Array(readFileSync(join(options.cacheRoot, audioJob.path))) });
  }

  rmSync(options.outputRoot, { recursive: true, force: true });
  for (const publishedFile of publishedFiles) writeFileCreatingFolders(join(options.outputRoot, publishedFile.path), publishedFile.bytes);
  const manifest = buildContentManifest(publishedFiles, manifestEpisodes, releaseInfo, options.now ?? new Date());
  writeFileCreatingFolders(join(options.outputRoot, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);

  report.contentVersion = manifest.contentVersion;
  report.publishedFileCount = publishedFiles.length;
  return report;
}

