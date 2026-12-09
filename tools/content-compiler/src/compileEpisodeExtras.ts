/**
 * The parts of episode.yaml that are content rather than metadata: the epilogue document and the
 * season-end text of the last episode of a season (PRD v7.1, Episode 6).
 */
import type { Character, Episode } from '@franzoesisch/content-schema';
import { SourceCompiler } from './compileLesson';
import type { EpisodeSource, ReadingDocumentSource } from './sourceSchema';
import type { YamlSource } from './yamlSource';

export type EpisodeExtras = Pick<Episode, 'epilogue' | 'seasonFinaleGerman'>;

class EpisodeExtrasCompiler extends SourceCompiler {
  compileEpilogue(epilogueSource: ReadingDocumentSource): Episode['epilogue'] | null {
    return this.compileReadingDocument(epilogueSource, ['epilogue']);
  }
}

/** Null when the epilogue has errors (reported on episodeYaml). */
export function compileEpisodeExtras(
  episodeYaml: YamlSource,
  episodeSource: EpisodeSource,
  charactersById: ReadonlyMap<string, Character>,
): EpisodeExtras | null {
  if (episodeSource.epilogue && !episodeSource.seasonFinaleGerman) {
    episodeYaml.report(['epilogue'], 'un epílogo solo tiene sentido en el último episodio de la temporada: falta "seasonFinaleGerman"');
  }
  const extrasCompiler = new EpisodeExtrasCompiler(episodeYaml, `${episodeSource.id}-epilogue`, charactersById);
  const epilogue = episodeSource.epilogue ? extrasCompiler.compileEpilogue(episodeSource.epilogue) : undefined;
  if (epilogue === null || episodeYaml.diagnostics.length > 0) return null;
  return {
    ...(epilogue ? { epilogue } : {}),
    ...(episodeSource.seasonFinaleGerman ? { seasonFinaleGerman: episodeSource.seasonFinaleGerman } : {}),
  };
}
