/**
 * Compiles content/placement.yaml («Wo stehst du?», PRD v7 3.3) with the same checks as the lessons:
 * markup, voices, choices, documents and speaking exercises.
 */
import { CONTENT_SCHEMA_VERSION, placementTestSchema, type Character, type CefrLevel, type PlacementItem, type PlacementTest } from '@franzoesisch/content-schema';
import { reportZodIssues, SourceCompiler } from './compileLesson';
import type { ContentDiagnostic } from './diagnostics';
import { placementSourceSchema, type PlacementSource } from './sourceSchema';
import { YamlSource } from './yamlSource';

export const PLACEMENT_ID_PREFIX = 'placement';
const PLACEMENT_LEVELS: readonly CefrLevel[] = ['A2', 'A2+', 'B1'];
/** PRD v7: a level is passed with 2 of its 3 items; fewer items would make the result a lottery. */
const MINIMUM_ITEMS_PER_LEVEL = 3;

export interface PlacementCompileResult {
  placementTest: PlacementTest | null;
  diagnostics: ContentDiagnostic[];
  warnings: ContentDiagnostic[];
}

class PlacementCompiler extends SourceCompiler {
  constructor(
    yamlSource: YamlSource,
    private readonly placementSource: PlacementSource,
    private readonly characters: readonly Character[],
  ) {
    super(yamlSource, PLACEMENT_ID_PREFIX, new Map(characters.map((character) => [character.id, character])));
  }

  private compileItem(itemSource: PlacementSource['items'][number], itemIndex: number): PlacementItem | null {
    const itemPath = ['items', itemIndex];
    const id = this.globalId(itemSource.id, [...itemPath, 'id']);
    const level = itemSource.level;
    switch (itemSource.type) {
      case 'hoeren': {
        const spoken = this.spoken([...itemPath, 'audioText'], itemSource.audioText, itemSource.speaker, [...itemPath, 'speaker']);
        const [question] = this.compileQuestions([itemSource.question], [...itemPath, 'question'], { allowChallengeOnly: false });
        if (!spoken || !question) return null;
        return { type: 'hoeren', id, level, instructionGerman: itemSource.instructionGerman, spoken, question };
      }
      case 'lesen': {
        const lesen = this.compileLesen(itemSource.lesen, [...itemPath, 'lesen'], { allowChallengeOnly: false });
        return lesen ? { type: 'lesen', id, level, lesen } : null;
      }
      case 'luecke': {
        const gap = this.compileGap(itemSource.gap, [...itemPath, 'gap']);
        return gap ? { type: 'luecke', id, level, gap } : null;
      }
      case 'sprechen': {
        const exercise = this.compileSpeaking(itemSource.exercise, [...itemPath, 'exercise']);
        if (!exercise || exercise.type === 'katrinsSatz') return null;
        return { type: 'sprechen', id, level, exercise };
      }
    }
  }

  compile(): PlacementTest | null {
    const items = this.placementSource.items.map((itemSource, itemIndex) => this.compileItem(itemSource, itemIndex));
    for (const level of PLACEMENT_LEVELS) {
      const levelItemCount = this.placementSource.items.filter((itemSource) => itemSource.level === level).length;
      if (levelItemCount < MINIMUM_ITEMS_PER_LEVEL) {
        this.yamlSource.report(['items'], `el nivel ${level} tiene ${levelItemCount} ítems; hacen falta al menos ${MINIMUM_ITEMS_PER_LEVEL}`);
      }
    }
    if (items.includes(null) || this.yamlSource.diagnostics.length > 0) return null;
    const compiledItems = items as PlacementItem[];
    const usedSpeakerIds = new Set<string>();
    const collectSpeakerIds = (value: unknown): void => {
      if (Array.isArray(value)) value.forEach(collectSpeakerIds);
      else if (value && typeof value === 'object') {
        const speakerId = (value as { speakerId?: unknown }).speakerId;
        if (typeof speakerId === 'string') usedSpeakerIds.add(speakerId);
        Object.values(value).forEach(collectSpeakerIds);
      }
    };
    collectSpeakerIds(compiledItems);
    return placementTestSchema.parse({
      schemaVersion: CONTENT_SCHEMA_VERSION,
      characters: this.characters.filter((character) => usedSpeakerIds.has(character.id)),
      items: compiledItems,
    });
  }
}

export function compilePlacementSource(sourceText: string, filePath: string, characters: readonly Character[]): PlacementCompileResult {
  const yamlSource = new YamlSource(sourceText, filePath);
  if (yamlSource.hasSyntaxErrors) return { placementTest: null, diagnostics: yamlSource.diagnostics, warnings: [] };
  const parsedSource = placementSourceSchema.safeParse(yamlSource.toPlainObject());
  if (!parsedSource.success) {
    reportZodIssues(yamlSource, parsedSource.error);
    return { placementTest: null, diagnostics: yamlSource.diagnostics, warnings: [] };
  }
  const placementTest = new PlacementCompiler(yamlSource, parsedSource.data, characters).compile();
  return { placementTest, diagnostics: yamlSource.diagnostics, warnings: yamlSource.warnings };
}
