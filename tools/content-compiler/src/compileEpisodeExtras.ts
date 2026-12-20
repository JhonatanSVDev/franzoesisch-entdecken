/**
 * The parts of episode.yaml that are content rather than metadata: the epilogue document and the
 * season-end text of the last episode of a season (PRD v7.1, Episode 6).
 */
import type { Character, Episode, ReadingDocument } from '@franzoesisch/content-schema';
import { SourceCompiler } from './compileLesson';
import type { EpisodeSource, ReadingDocumentSource } from './sourceSchema';
import type { YamlSource } from './yamlSource';

export type EpisodeExtras = Pick<Episode, 'epilogue' | 'additionalEpilogueDocuments' | 'seasonFinaleGerman'>;

class EpisodeExtrasCompiler extends SourceCompiler {
  /** One document, or several (Episode 12: Garnier's message, then Claire's). */
  compileEpilogue(epilogueSource: ReadingDocumentSource | ReadingDocumentSource[]): ReadingDocument[] | null {
    const documentSources = Array.isArray(epilogueSource) ? epilogueSource : [epilogueSource];
    const documents = documentSources.map((documentSource, documentIndex) =>
      this.compileReadingDocument(documentSource, Array.isArray(epilogueSource) ? ['epilogue', documentIndex] : ['epilogue']),
    );
    return documents.some((document) => document === null) ? null : (documents as ReadingDocument[]);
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
  const epilogueDocuments = episodeSource.epilogue ? extrasCompiler.compileEpilogue(episodeSource.epilogue) : undefined;
  if (epilogueDocuments === null || episodeYaml.diagnostics.length > 0) return null;
  const [epilogue, ...additionalEpilogueDocuments] = epilogueDocuments ?? [];
  return {
    ...(epilogue ? { epilogue } : {}),
    ...(additionalEpilogueDocuments.length > 0 ? { additionalEpilogueDocuments } : {}),
    ...(episodeSource.seasonFinaleGerman ? { seasonFinaleGerman: episodeSource.seasonFinaleGerman } : {}),
  };
}
