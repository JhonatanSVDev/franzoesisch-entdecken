/**
 * Markup report for the native reviewer (PRD v7.1, Episodes 1–6): every marked form once, instead of
 * sentence by sentence.
 *  1. marked words: silent letters, liaisons and gender groups, with occurrences and episodes;
 *  2. inconsistencies: the same word marked in different ways (c'es[t] / n'e[st]) — listed, never fixed;
 *  3. heuristic warnings to check: unclosed brackets, ‿ before a consonant, silent r of -ir words, ‿ after «et»,
 *     n/m marked silent right after a vowel (it belongs to a nasal vowel: «train», not «trai[n]»);
 *  4. speakers that are not in characters.json.
 * Pure: the caller reads the files (content/scripts/markup-report.ts).
 */
import type { DisplayWord } from '@franzoesisch/content-schema';
import { isPair, isScalar, LineCounter, parseDocument, Scalar, visit } from 'yaml';
import { parseMarkup, MarkupError } from './markup/parseMarkup';

export interface MarkupSourceFile {
  /** Shown in the report, e.g. "episodes/ep04/lesson-03-beim-arzt.yaml". */
  relativePath: string;
  /** "ep04" */
  episodeId: string;
  sourceText: string;
}

export interface SourceLocation {
  relativePath: string;
  line: number;
  /** The marked text of that line, shortened. */
  excerpt: string;
}

export interface MarkedFormEntry {
  /** As marked, lower case: "c'es[t]", "vous‿avez", "la voisin[e]". */
  markedForm: string;
  /** Without marks: "c'est". */
  plainText: string;
  occurrenceCount: number;
  episodeIds: string[];
  /** Gender groups only. */
  gender?: 'm' | 'f';
}

export interface InconsistentMarking {
  /** The word part compared, without marks: "est", "rendez". */
  plainWord: string;
  variants: { marking: string; fullForms: string[]; occurrenceCount: number; locations: SourceLocation[] }[];
}

export interface InconsistentGender {
  noun: string;
  variants: { gender: 'm' | 'f'; groups: string[]; locations: SourceLocation[] }[];
}

export type MarkupWarningKind = 'unclosedBracket' | 'invalidMarkup' | 'liaisonBeforeConsonant' | 'silentRAfterI' | 'liaisonAfterEt' | 'nasalMarkedSilent';

export interface MarkupWarning {
  warningKind: MarkupWarningKind;
  detail: string;
  location: SourceLocation;
}

export interface UnknownSpeaker {
  speakerId: string;
  locations: SourceLocation[];
}

export interface MarkupReport {
  silentLetterForms: MarkedFormEntry[];
  liaisons: MarkedFormEntry[];
  genderGroups: MarkedFormEntry[];
  inconsistentMarkings: InconsistentMarking[];
  inconsistentGenders: InconsistentGender[];
  warnings: MarkupWarning[];
  unknownSpeakers: UnknownSpeaker[];
  scannedFileCount: number;
  episodeIds: string[];
}

const MARKUP_CHARACTERS_PATTERN = /[[\]‿]|\{[mf]:/;
const SPEAKER_PREFIX_PATTERN = /^@([a-z]+):\s*/;
const SPEAKER_FIELD_NAMES = new Set(['speaker', 'from']);
const GERMAN_FIELD_PATTERN = /German$|^german$/;
/** Determiners dropped to find the noun a gender belongs to: «la nouvelle voisine» → «nouvelle voisine». */
const DETERMINER_PATTERN = /^(le|la|les|l'|un|une|des|du|de|d'|mon|ma|mes|ton|ta|tes|son|sa|ses|notre|votre|nos|vos|leur|leurs|ce|cet|cette|ces|quel|quelle)$/;
const PREPOSITIONS_AFTER_NOUN = new Set(['de', "d'", 'à', 'au', 'aux', 'en', 'pour']);

/** «un kilo de tomates» → «kilo», «l'appartement» → «appartement», «la nouvelle voisine» → «nouvelle voisine». */
export function genderedNounOf(plainGroup: string): string {
  const groupWords = plainGroup
    .replace(/(^|\s)([ld])'/g, "$1$2' ")
    .split(/\s+/)
    .filter(Boolean);
  let firstContentIndex = 0;
  while (firstContentIndex < groupWords.length - 1 && DETERMINER_PATTERN.test(groupWords[firstContentIndex] as string)) firstContentIndex += 1;
  const nounWords: string[] = [];
  for (const groupWord of groupWords.slice(firstContentIndex)) {
    if (nounWords.length > 0 && PREPOSITIONS_AFTER_NOUN.has(groupWord)) break;
    nounWords.push(groupWord);
  }
  return nounWords.join(' ');
}
const VOWEL_START_PATTERN = /^[aeiouyhœæ]/;
const MAXIMUM_EXCERPT_CHARACTERS = 90;
const MAXIMUM_LOCATIONS_PER_ENTRY = 4;

const normalizeApostrophes = (text: string): string => text.replace(/’/g, "'");
const toLowerFrench = (text: string): string => normalizeApostrophes(text).toLocaleLowerCase('fr-FR').normalize('NFC');
const withoutAccents = (text: string): string => text.normalize('NFD').replace(/[̀-ͯ]/g, '');

/** "c'es[t]": the word as the author marked it (brackets around silent letters), without liaison or gender. */
export function renderMarkedWord(displayWord: DisplayWord): string {
  return displayWord.segments.map((segment) => (segment.isSilent ? `[${segment.text}]` : segment.text)).join('');
}

function plainWordOf(displayWord: DisplayWord): string {
  return displayWord.segments.map((segment) => segment.text).join('');
}

/**
 * Splits a marked word at apostrophes and hyphens outside brackets and drops elided prefixes:
 * "qu'e[st]-c[e]" → ["e[st]", "c[e]"], "rende[z]-vou[s]" → ["rende[z]", "vou[s]"].
 */
export function comparableWordParts(markedWord: string): string[] {
  const wordParts: string[] = [];
  let currentPart = '';
  let bracketDepth = 0;
  for (const character of normalizeApostrophes(markedWord)) {
    if (character === '[') bracketDepth += 1;
    if (character === ']') bracketDepth = Math.max(0, bracketDepth - 1);
    if (bracketDepth === 0 && character === "'") {
      currentPart = ''; // elided prefix (c', qu', n', l') is not compared
      continue;
    }
    if (bracketDepth === 0 && character === '-') {
      if (currentPart !== '') wordParts.push(currentPart);
      currentPart = '';
      continue;
    }
    currentPart += character;
  }
  if (currentPart !== '') wordParts.push(currentPart);
  return wordParts;
}

/** Bracket balance of the raw text: a "[" without "]" or a "]" without "[". */
/**
 * Heuristic: a bracket that starts with n or m right after a vowel («trai[n]», «bie[n]», «no[m]»). That
 * n/m is not a silent letter but part of the nasal vowel (in, on, an, en…), so it is written unmarked.
 * Only a warning: rare true silent letters exist («auto[m]ne»).
 */
const NASAL_MARKED_SILENT_PATTERN = /[aeiouyàâäéèêëîïôöûùü]\[[nm]/u;

export function marksNasalConsonantSilent(markedWord: string): boolean {
  return NASAL_MARKED_SILENT_PATTERN.test(markedWord);
}

export function findUnbalancedBracket(markedText: string): string | null {
  let isInsideBracket = false;
  for (const character of markedText) {
    if (character === '[') {
      if (isInsideBracket) return '«[» dentro de otro corchete';
      isInsideBracket = true;
    } else if (character === ']') {
      if (!isInsideBracket) return '«]» sin «[»';
      isInsideBracket = false;
    }
  }
  return isInsideBracket ? '«[» sin cerrar' : null;
}

interface MarkedLine {
  markedText: string;
  location: SourceLocation;
  episodeId: string;
}

interface CollectedSource {
  markedLines: MarkedLine[];
  speakerUses: { speakerId: string; location: SourceLocation }[];
}

function shorten(text: string): string {
  const trimmedText = text.trim();
  return trimmedText.length > MAXIMUM_EXCERPT_CHARACTERS ? `${trimmedText.slice(0, MAXIMUM_EXCERPT_CHARACTERS - 1)}…` : trimmedText;
}

/** Every string of a YAML file that carries markup, one entry per text line, with its line number. */
function collectFromSourceFile(sourceFile: MarkupSourceFile): CollectedSource {
  const lineCounter = new LineCounter();
  const yamlDocument = parseDocument(sourceFile.sourceText, { lineCounter, prettyErrors: false });
  const collected: CollectedSource = { markedLines: [], speakerUses: [] };
  visit(yamlDocument, {
    Scalar(_key, scalarNode, ancestors) {
      if (typeof scalarNode.value !== 'string' || !scalarNode.range) return;
      const parentPair = ancestors[ancestors.length - 1];
      if (isPair(parentPair) && parentPair.key === scalarNode) return; // keys are never French text
      const nearestPair = [...ancestors].reverse().find((ancestor) => isPair(ancestor));
      const fieldName = isPair(nearestPair) && isScalar(nearestPair.key) ? String(nearestPair.key.value) : null;
      // German texts (instructionGerman, promptGerman with «[…]» placeholders, german) carry no markup.
      if (fieldName && GERMAN_FIELD_PATTERN.test(fieldName)) return;
      const startLine = lineCounter.linePos(scalarNode.range[0]).line;
      const isBlockScalar = scalarNode.type === Scalar.BLOCK_LITERAL || scalarNode.type === Scalar.BLOCK_FOLDED;
      const textLines = scalarNode.value.split('\n');
      textLines.forEach((textLine, lineIndex) => {
        const location: SourceLocation = {
          relativePath: sourceFile.relativePath,
          line: startLine + lineIndex + (isBlockScalar ? 1 : 0),
          excerpt: shorten(textLine),
        };
        if (fieldName && SPEAKER_FIELD_NAMES.has(fieldName) && /^[a-z]+$/.test(textLine.trim())) {
          collected.speakerUses.push({ speakerId: textLine.trim(), location });
          return;
        }
        const speakerMatch = SPEAKER_PREFIX_PATTERN.exec(textLine);
        if (speakerMatch?.[1]) collected.speakerUses.push({ speakerId: speakerMatch[1], location });
        const markedText = textLine.replace(SPEAKER_PREFIX_PATTERN, '');
        if (MARKUP_CHARACTERS_PATTERN.test(markedText)) collected.markedLines.push({ markedText, location, episodeId: sourceFile.episodeId });
      });
    },
  });
  return collected;
}

class FormCounter {
  private readonly entriesByKey = new Map<string, MarkedFormEntry & { episodeIdSet: Set<string> }>();

  add(markedForm: string, plainText: string, episodeId: string, gender?: 'm' | 'f'): void {
    const entryKey = `${markedForm}|${gender ?? ''}`;
    const existingEntry = this.entriesByKey.get(entryKey);
    if (existingEntry) {
      existingEntry.occurrenceCount += 1;
      existingEntry.episodeIdSet.add(episodeId);
      return;
    }
    this.entriesByKey.set(entryKey, { markedForm, plainText, occurrenceCount: 1, episodeIds: [], episodeIdSet: new Set([episodeId]), ...(gender ? { gender } : {}) });
  }

  sortedEntries(): MarkedFormEntry[] {
    return [...this.entriesByKey.values()]
      .map(({ episodeIdSet, ...entry }) => ({ ...entry, episodeIds: [...episodeIdSet].sort() }))
      .sort((firstEntry, secondEntry) => compareFrench(firstEntry.plainText, secondEntry.plainText) || compareFrench(firstEntry.markedForm, secondEntry.markedForm));
  }
}

const frenchCollator = new Intl.Collator('fr-FR', { sensitivity: 'base' });
function compareFrench(firstText: string, secondText: string): number {
  return frenchCollator.compare(firstText, secondText);
}

interface MarkingVariantBuilder {
  fullFormCounts: Map<string, number>;
  occurrenceCount: number;
  locations: SourceLocation[];
}

function addLocation(locations: SourceLocation[], location: SourceLocation): void {
  if (locations.length < MAXIMUM_LOCATIONS_PER_ENTRY) locations.push(location);
}

export function buildMarkupReport(sourceFiles: readonly MarkupSourceFile[], knownCharacterIds: ReadonlySet<string>): MarkupReport {
  const silentLetterForms = new FormCounter();
  const liaisons = new FormCounter();
  const genderGroups = new FormCounter();
  const markingsByPlainPart = new Map<string, Map<string, MarkingVariantBuilder>>();
  const gendersByNoun = new Map<string, Map<'m' | 'f', { groups: Set<string>; locations: SourceLocation[] }>>();
  const warnings: MarkupWarning[] = [];
  const unknownSpeakerLocations = new Map<string, SourceLocation[]>();

  for (const sourceFile of sourceFiles) {
    const { markedLines, speakerUses } = collectFromSourceFile(sourceFile);
    for (const { speakerId, location } of speakerUses) {
      if (knownCharacterIds.has(speakerId)) continue;
      const speakerLocations = unknownSpeakerLocations.get(speakerId) ?? [];
      addLocation(speakerLocations, location);
      unknownSpeakerLocations.set(speakerId, speakerLocations);
    }

    for (const { markedText, location, episodeId } of markedLines) {
      const bracketProblem = findUnbalancedBracket(markedText);
      if (bracketProblem) {
        warnings.push({ warningKind: 'unclosedBracket', detail: bracketProblem, location });
        continue;
      }
      let displayWords: DisplayWord[];
      try {
        displayWords = parseMarkup(markedText).words;
      } catch (thrownError) {
        if (!(thrownError instanceof MarkupError)) throw thrownError;
        warnings.push({ warningKind: 'invalidMarkup', detail: thrownError.message, location });
        continue;
      }

      displayWords.forEach((displayWord, wordIndex) => {
        const markedWord = toLowerFrench(renderMarkedWord(displayWord));
        const plainWord = toLowerFrench(plainWordOf(displayWord));
        const hasSilentLetters = displayWord.segments.some((segment) => segment.isSilent);

        if (hasSilentLetters) {
          silentLetterForms.add(markedWord, plainWord, episodeId);
          for (const markedPart of comparableWordParts(markedWord)) {
            const plainPart = markedPart.replace(/[[\]]/g, '');
            const variants = markingsByPlainPart.get(plainPart) ?? new Map<string, MarkingVariantBuilder>();
            const variant = variants.get(markedPart) ?? { fullFormCounts: new Map<string, number>(), occurrenceCount: 0, locations: [] };
            variant.fullFormCounts.set(markedWord, (variant.fullFormCounts.get(markedWord) ?? 0) + 1);
            variant.occurrenceCount += 1;
            addLocation(variant.locations, location);
            variants.set(markedPart, variant);
            markingsByPlainPart.set(plainPart, variants);
          }
          if (marksNasalConsonantSilent(markedWord)) {
            warnings.push({ warningKind: 'nasalMarkedSilent', detail: `«${markedWord}»: la n/m tras vocal forma la nasal, no es muda (train, bien)`, location });
          }
          if (/i\[r\]$/.test(markedWord)) {
            warnings.push({ warningKind: 'silentRAfterI', detail: `«${markedWord}»: en -ir la r se pronuncia (partir, venir, plaisir)`, location });
          }
        }

        const nextWord = displayWords[wordIndex + 1];
        if (displayWord.liaisonToNext && nextWord) {
          const nextPlainWord = toLowerFrench(plainWordOf(nextWord));
          liaisons.add(`${plainWord}‿${nextPlainWord}`, `${plainWord} ${nextPlainWord}`, episodeId);
          if (!VOWEL_START_PATTERN.test(withoutAccents(nextPlainWord))) {
            warnings.push({ warningKind: 'liaisonBeforeConsonant', detail: `«${plainWord}‿${nextPlainWord}»`, location });
          }
          if (plainWord === 'et') warnings.push({ warningKind: 'liaisonAfterEt', detail: `«et‿${nextPlainWord}»: tras «et» nunca hay liaison`, location });
        }
      });

      // Gender groups: all words with the same groupIndex form one nominal group ({f:la nouvell[e] voisin[e]}).
      const wordsByGroupIndex = new Map<number, DisplayWord[]>();
      for (const displayWord of displayWords) {
        if (!displayWord.genderGroup) continue;
        const groupWords = wordsByGroupIndex.get(displayWord.genderGroup.groupIndex) ?? [];
        groupWords.push(displayWord);
        wordsByGroupIndex.set(displayWord.genderGroup.groupIndex, groupWords);
      }
      for (const groupWords of wordsByGroupIndex.values()) {
        const gender = groupWords[0]?.genderGroup?.gender;
        if (!gender) continue;
        const markedGroup = groupWords.map((groupWord) => toLowerFrench(renderMarkedWord(groupWord))).join(' ');
        const plainGroup = groupWords.map((groupWord) => toLowerFrench(plainWordOf(groupWord))).join(' ');
        genderGroups.add(markedGroup, plainGroup, episodeId, gender);
        const noun = genderedNounOf(plainGroup);
        const genders = gendersByNoun.get(noun) ?? new Map<'m' | 'f', { groups: Set<string>; locations: SourceLocation[] }>();
        const genderVariant = genders.get(gender) ?? { groups: new Set<string>(), locations: [] };
        genderVariant.groups.add(plainGroup);
        addLocation(genderVariant.locations, location);
        genders.set(gender, genderVariant);
        gendersByNoun.set(noun, genders);
      }
    }
  }

  const inconsistentMarkings: InconsistentMarking[] = [...markingsByPlainPart.entries()]
    .filter(([, variants]) => variants.size > 1)
    .map(([plainWord, variants]) => ({
      plainWord,
      variants: [...variants.entries()]
        .map(([marking, variant]) => ({
          marking,
          fullForms: [...variant.fullFormCounts.entries()]
            .sort(([, firstCount], [, secondCount]) => secondCount - firstCount)
            .map(([fullForm, count]) => `${fullForm} ×${count}`),
          occurrenceCount: variant.occurrenceCount,
          locations: variant.locations,
        }))
        .sort((firstVariant, secondVariant) => secondVariant.occurrenceCount - firstVariant.occurrenceCount),
    }))
    .sort((firstEntry, secondEntry) => compareFrench(firstEntry.plainWord, secondEntry.plainWord));

  const inconsistentGenders: InconsistentGender[] = [...gendersByNoun.entries()]
    .filter(([, genders]) => genders.size > 1)
    .map(([noun, genders]) => ({
      noun,
      variants: [...genders.entries()].map(([gender, genderVariant]) => ({
        gender,
        groups: [...genderVariant.groups].sort(compareFrench),
        locations: genderVariant.locations,
      })),
    }))
    .sort((firstEntry, secondEntry) => compareFrench(firstEntry.noun, secondEntry.noun));

  return {
    silentLetterForms: silentLetterForms.sortedEntries(),
    liaisons: liaisons.sortedEntries(),
    genderGroups: genderGroups.sortedEntries(),
    inconsistentMarkings,
    inconsistentGenders,
    warnings,
    unknownSpeakers: [...unknownSpeakerLocations.entries()]
      .map(([speakerId, locations]) => ({ speakerId, locations }))
      .sort((first, second) => compareFrench(first.speakerId, second.speakerId)),
    scannedFileCount: sourceFiles.length,
    episodeIds: [...new Set(sourceFiles.map((sourceFile) => sourceFile.episodeId))].sort(),
  };
}

// ── Markdown ──────────────────────────────────────────────────────────────────

const WARNING_TITLES: Record<MarkupWarningKind, string> = {
  unclosedBracket: 'Corchetes sin cerrar',
  invalidMarkup: 'Marcado que el compilador no entiende',
  liaisonBeforeConsonant: '‿ delante de consonante',
  silentRAfterI: 'r final muda en palabras en -ir',
  liaisonAfterEt: '‿ después de «et»',
  nasalMarkedSilent: 'n/m de una vocal nasal marcada como muda',
};

const episodeNumbers = (episodeIds: readonly string[]): string => episodeIds.map((episodeId) => String(Number(episodeId.replace(/\D/g, '')))).join(', ');
const code = (text: string): string => `\`${text.replace(/`/g, "'")}\``;
const locationText = (location: SourceLocation): string => `${location.relativePath}:${location.line}`;

function formTable(entries: readonly MarkedFormEntry[], withGender: boolean): string[] {
  if (entries.length === 0) return ['Ninguna.'];
  const header = withGender
    ? ['| ☐ | Grupo | Género | Apariciones | Episodios |', '|---|---|---|---|---|']
    : ['| ☐ | Forma marcada | Apariciones | Episodios |', '|---|---|---|---|'];
  return [
    ...header,
    ...entries.map((entry) =>
      withGender
        ? `| ☐ | ${code(entry.markedForm)} | ${entry.gender === 'f' ? 'f.' : 'm.'} | ${entry.occurrenceCount} | ${episodeNumbers(entry.episodeIds)} |`
        : `| ☐ | ${code(entry.markedForm)} | ${entry.occurrenceCount} | ${episodeNumbers(entry.episodeIds)} |`,
    ),
  ];
}

export function renderMarkupReportMarkdown(markupReport: MarkupReport): string {
  const warningKinds = Object.keys(WARNING_TITLES) as MarkupWarningKind[];
  const lines: string[] = [
    `# Informe de marcado — Episodios ${episodeNumbers([markupReport.episodeIds[0] ?? '', markupReport.episodeIds.at(-1) ?? ''].filter(Boolean)).replace(', ', '–')}`,
    '',
    'Generado con `npm run content:markup-report` a partir de los YAML de `content/episodes` (no edites este archivo a mano).',
    'Cada forma aparece una sola vez: basta con comprobarla una vez, no frase por frase. Nada de lo que sigue se corrige automáticamente.',
    '',
    'Leyenda: `[x]` letra muda · `‿` liaison · grupo nominal con género (m./f.). Todo en minúsculas.',
    '',
    '## Resumen',
    '',
    `- Archivos revisados: ${markupReport.scannedFileCount} (episodios ${episodeNumbers(markupReport.episodeIds)})`,
    `- Formas con letras mudas: ${markupReport.silentLetterForms.length}`,
    `- Liaisons distintas: ${markupReport.liaisons.length}`,
    `- Grupos con género: ${markupReport.genderGroups.length}`,
    `- Inconsistencias: ${markupReport.inconsistentMarkings.length} de letras mudas, ${markupReport.inconsistentGenders.length} de género`,
    `- Avisos para revisar: ${markupReport.warnings.length}`,
    `- Hablantes que no están en characters.json: ${markupReport.unknownSpeakers.length}`,
    '',
    '## 1. Palabras marcadas',
    '',
    '### 1a. Letras mudas',
    '',
    ...formTable(markupReport.silentLetterForms, false),
    '',
    '### 1b. Liaisons',
    '',
    ...formTable(markupReport.liaisons, false),
    '',
    '### 1c. Género',
    '',
    ...formTable(markupReport.genderGroups, true),
    '',
    '## 2. Inconsistencias',
    '',
    'La misma palabra marcada de formas distintas. Decide cuál es la buena; las demás se corrigen a mano en el YAML.',
    '',
  ];
  if (markupReport.inconsistentMarkings.length === 0 && markupReport.inconsistentGenders.length === 0) lines.push('Ninguna.', '');
  for (const inconsistency of markupReport.inconsistentMarkings) {
    lines.push(`### ${code(inconsistency.plainWord)}`, '');
    for (const variant of inconsistency.variants) {
      lines.push(`- ☐ ${code(variant.marking)} — ${variant.occurrenceCount}× (${variant.fullForms.map(code).join(', ')})`);
      for (const location of variant.locations) lines.push(`  - ${locationText(location)}: ${code(location.excerpt)}`);
    }
    lines.push('');
  }
  if (markupReport.inconsistentGenders.length > 0) {
    lines.push('### Género distinto para el mismo nombre', '');
    for (const inconsistency of markupReport.inconsistentGenders) {
      lines.push(`- ☐ ${code(inconsistency.noun)}`);
      for (const variant of inconsistency.variants) {
        lines.push(`  - ${variant.gender === 'f' ? 'f.' : 'm.'}: ${variant.groups.map(code).join(', ')} — ${variant.locations.map(locationText).join(', ')}`);
      }
    }
    lines.push('');
  }
  lines.push('## 3. Avisos para revisar', '', 'Heurísticas: pueden ser falsos avisos. Revisar, no corregir automáticamente.', '');
  if (markupReport.warnings.length === 0) lines.push('Ninguno.', '');
  for (const warningKind of warningKinds) {
    const warningsOfKind = markupReport.warnings.filter((warning) => warning.warningKind === warningKind);
    if (warningsOfKind.length === 0) continue;
    lines.push(`### ${WARNING_TITLES[warningKind]} (${warningsOfKind.length})`, '');
    for (const warning of warningsOfKind) lines.push(`- ☐ ${warning.detail} — ${locationText(warning.location)}: ${code(warning.location.excerpt)}`);
    lines.push('');
  }
  lines.push('## 4. Hablantes que no están en `characters.json`', '');
  if (markupReport.unknownSpeakers.length === 0) lines.push('Ninguno.');
  for (const unknownSpeaker of markupReport.unknownSpeakers) {
    lines.push(`- ${code(unknownSpeaker.speakerId)} — ${unknownSpeaker.locations.map(locationText).join(', ')}`);
  }
  return `${lines.join('\n')}\n`;
}
