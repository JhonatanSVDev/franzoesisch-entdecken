/**
 * Markup report for the native reviewer (PRD v7.1, Episodes 1–12): every marked form once, instead of
 * sentence by sentence.
 *  1. marked words: silent letters, liaisons and gender groups, with occurrences and episodes; with the
 *     list of approved forms (content/markup-approved-forms.json: what the reviewer already accepted in
 *     the published episodes) every form that is not on it is marked as new, so only those need a look;
 *  2. inconsistencies: the same word marked in different ways (c'es[t] / n'e[st]) — listed, never fixed;
 *  3. heuristic warnings to check: unclosed brackets, ‿ before a consonant, silent r of -ir words, ‿ after «et»,
 *     n/m marked silent right after a vowel (it belongs to a nasal vowel: «train», not «trai[n]»); season 2
 *     adds the pronounced s of the pronoun «tous» and of «plus» meaning «more», the pronounced final
 *     consonant of mars, bus, foot, week-end, and ‿ before «onze»;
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
  /** Only with a list of approved forms: true when the reviewer has not accepted this form yet. */
  isNew?: boolean;
}

/**
 * content/markup-approved-forms.json: the forms of the published episodes, accepted by the native
 * reviewer. Gender groups are written «f:la voisin[e]».
 */
export interface ApprovedMarkupForms {
  approvedFrom: string;
  silentLetterForms: string[];
  liaisons: string[];
  genderGroups: string[];
}

export interface InconsistentMarking {
  /** The word part compared, without marks: "est", "rendez". */
  plainWord: string;
  variants: { marking: string; fullForms: string[]; occurrenceCount: number; locations: SourceLocation[]; isNew?: boolean }[];
}

export interface InconsistentGender {
  noun: string;
  variants: { gender: 'm' | 'f'; groups: string[]; locations: SourceLocation[] }[];
}

export type MarkupWarningKind =
  | 'unclosedBracket'
  | 'invalidMarkup'
  | 'liaisonBeforeConsonant'
  | 'silentRAfterI'
  | 'liaisonAfterEt'
  | 'nasalMarkedSilent'
  | 'tousPronounSilentS'
  | 'plusMoreSilentS'
  | 'pronouncedFinalConsonantSilent'
  | 'liaisonBeforeOnze';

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
  /** Only with a list of approved forms: where it comes from («Ep. 1–6, revisión nativa v2»). */
  approvedFrom?: string;
  /** Only with a list of approved forms: new forms of each kind. */
  newFormCounts?: { silentLetterForms: number; liaisons: number; genderGroups: number };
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

/**
 * The parts compared for consistency. An unmarked part followed by a part that starts with a vowel is
 * left out: its final consonant is linked to that vowel («peut-êtr[e]», «vingt-et-un»), which does not
 * contradict «peu[t]» elsewhere.
 */
export function partsToCompare(wordParts: readonly string[]): string[] {
  return wordParts.filter((wordPart, partIndex) => {
    const nextPart = wordParts[partIndex + 1];
    return !(nextPart !== undefined && !wordPart.includes('[') && VOWEL_START_PATTERN.test(withoutAccents(nextPart)));
  });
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

/** Words after which «tous» is an adjective («tou[s] les jours»): its s stays silent. */
const DETERMINERS_AFTER_TOUS = new Set(['les', 'ces', 'mes', 'tes', 'ses', 'nos', 'vos', 'leurs', 'deux', 'trois', 'quatre', 'cinq', 'six', 'ceux']);
/** «Bonjour à tou[s] !», «on est tou[s] sortis»: «tous» without a determiner after it is the pronoun, its s is pronounced. */
export function marksPronounTousSilent(markedWord: string, nextPlainWord: string | null): boolean {
  return /(^|')tou\[s\]$/.test(markedWord) && (nextPlainWord === null || !DETERMINERS_AFTER_TOUS.has(nextPlainWord));
}

/**
 * «plu[s] de pain», «en plu[s]», «un peu plu[s].»: «plus» meaning «more» pronounces its s. Not a
 * warning: the negation «ne … plus» (any «ne»/«n'» before it in the line), «non plus» and the
 * comparative «plus grand», «plus … que».
 */
export function marksPlusMeaningMoreSilent(markedWord: string, context: { previousPlainWords: readonly string[]; nextPlainWord: string | null; isClauseEnd: boolean }): boolean {
  if (markedWord !== 'plu[s]') return false;
  if (context.previousPlainWords.some((previousWord) => previousWord === 'ne' || previousWord.startsWith("n'"))) return false;
  const wordBefore = context.previousPlainWords.at(-1);
  if (wordBefore === 'non') return false;
  const isFollowedByDe = context.nextPlainWord !== null && (context.nextPlainWord === 'de' || context.nextPlainWord.startsWith("d'"));
  return isFollowedByDe || wordBefore === 'en' || wordBefore === 'de' || context.isClauseEnd;
}

/** mars, bus, autobus, terminus, foot, week-end: the final consonant is pronounced, never silent. */
const PRONOUNCED_FINAL_CONSONANT_PATTERN = /(^|')(mar\[s\]|bu\[s\]|autobu\[s\]|terminu\[s\]|foo\[t\]|week-en\[d\])$/;
export function marksPronouncedFinalConsonantSilent(markedWord: string): boolean {
  return PRONOUNCED_FINAL_CONSONANT_PATTERN.test(markedWord);
}

/** «les onze joueurs»: no liaison and no elision before «onze» / «onzième». */
export function isLiaisonBeforeOnze(nextPlainWord: string): boolean {
  return /^onz(e|ième)s?$/.test(nextPlainWord);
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

/** «f:la voisin[e]»: how a gender group is written in the approved forms. */
export const approvedGenderGroupKey = (entry: Pick<MarkedFormEntry, 'gender' | 'markedForm'>): string => `${entry.gender ?? 'm'}:${entry.markedForm}`;

/** The approved forms of a report (run on the published episodes after a native review). */
export function approvedFormsOf(markupReport: MarkupReport, approvedFrom: string): ApprovedMarkupForms {
  return {
    approvedFrom,
    silentLetterForms: markupReport.silentLetterForms.map((entry) => entry.markedForm),
    liaisons: markupReport.liaisons.map((entry) => entry.markedForm),
    genderGroups: markupReport.genderGroups.map(approvedGenderGroupKey),
  };
}

export function buildMarkupReport(
  sourceFiles: readonly MarkupSourceFile[],
  knownCharacterIds: ReadonlySet<string>,
  approvedForms?: ApprovedMarkupForms,
): MarkupReport {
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
          for (const markedPart of partsToCompare(comparableWordParts(markedWord))) {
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
          const followingWord = displayWords[wordIndex + 1];
          const nextPlainWordOrNull = followingWord && !/[.!?;:…]/.test(displayWord.trailingText) ? toLowerFrench(plainWordOf(followingWord)) : null;
          if (marksPronounTousSilent(markedWord, nextPlainWordOrNull)) {
            warnings.push({ warningKind: 'tousPronounSilentS', detail: `«${markedWord}»: «tous» pronombre (sin determinante detrás) pronuncia la s`, location });
          }
          const previousPlainWords = displayWords.slice(0, wordIndex).map((previousWord) => toLowerFrench(plainWordOf(previousWord)));
          if (
            marksPlusMeaningMoreSilent(markedWord, {
              previousPlainWords,
              nextPlainWord: followingWord ? toLowerFrench(plainWordOf(followingWord)) : null,
              isClauseEnd: !followingWord || /[.!?;]/.test(displayWord.trailingText),
            })
          ) {
            warnings.push({ warningKind: 'plusMoreSilentS', detail: `«${markedWord}»: «plus» con sentido de «más» (plus de, en plus, al final) pronuncia la s`, location });
          }
          if (marksPronouncedFinalConsonantSilent(markedWord)) {
            warnings.push({ warningKind: 'pronouncedFinalConsonantSilent', detail: `«${markedWord}»: la consonante final se pronuncia (mars, bus, foot, week-end)`, location });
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
          if (isLiaisonBeforeOnze(nextPlainWord)) warnings.push({ warningKind: 'liaisonBeforeOnze', detail: `«${plainWord}‿${nextPlainWord}»: delante de «onze» no hay liaison`, location });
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

  const approvedSilentLetterForms = new Set(approvedForms?.silentLetterForms ?? []);
  const approvedLiaisons = new Set(approvedForms?.liaisons ?? []);
  const approvedGenderGroups = new Set(approvedForms?.genderGroups ?? []);
  const withNewFlag = (entries: MarkedFormEntry[], isApproved: (entry: MarkedFormEntry) => boolean): MarkedFormEntry[] =>
    approvedForms ? entries.map((entry) => ({ ...entry, isNew: !isApproved(entry) })) : entries;
  const silentLetterEntries = withNewFlag(silentLetterForms.sortedEntries(), (entry) => approvedSilentLetterForms.has(entry.markedForm));
  const liaisonEntries = withNewFlag(liaisons.sortedEntries(), (entry) => approvedLiaisons.has(entry.markedForm));
  const genderGroupEntries = withNewFlag(genderGroups.sortedEntries(), (entry) => approvedGenderGroups.has(approvedGenderGroupKey(entry)));
  if (approvedForms) {
    // A variant is approved when one of its full forms is an approved silent-letter form.
    for (const inconsistency of inconsistentMarkings) {
      for (const variant of inconsistency.variants) variant.isNew = !variant.fullForms.some((fullForm) => approvedSilentLetterForms.has(fullForm.replace(/ ×\d+$/, '')));
    }
  }
  const countNew = (entries: readonly MarkedFormEntry[]) => entries.filter((entry) => entry.isNew).length;

  return {
    silentLetterForms: silentLetterEntries,
    liaisons: liaisonEntries,
    genderGroups: genderGroupEntries,
    ...(approvedForms
      ? {
          approvedFrom: approvedForms.approvedFrom,
          newFormCounts: { silentLetterForms: countNew(silentLetterEntries), liaisons: countNew(liaisonEntries), genderGroups: countNew(genderGroupEntries) },
        }
      : {}),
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
  tousPronounSilentS: '«tous» pronombre con la s marcada como muda',
  plusMoreSilentS: '«plus» = «más» con la s marcada como muda',
  pronouncedFinalConsonantSilent: 'Consonante final pronunciada marcada como muda (mars, bus, foot, week-end)',
  liaisonBeforeOnze: '‿ delante de «onze»',
};

const episodeNumbers = (episodeIds: readonly string[]): string => episodeIds.map((episodeId) => String(Number(episodeId.replace(/\D/g, '')))).join(', ');
const code = (text: string): string => `\`${text.replace(/`/g, "'")}\``;
const locationText = (location: SourceLocation): string => `${location.relativePath}:${location.line}`;

const NEW_FORM_MARK = '★ nueva';

/** With approved forms: a column «Estado» (★ nueva / aprobada) and the new forms first. */
function formTable(entries: readonly MarkedFormEntry[], withGender: boolean, hasApprovedForms: boolean): string[] {
  if (entries.length === 0) return ['Ninguna.'];
  const sortedEntries = hasApprovedForms ? [...entries.filter((entry) => entry.isNew), ...entries.filter((entry) => !entry.isNew)] : entries;
  const statusHeader = hasApprovedForms ? ' Estado |' : '';
  const statusRule = hasApprovedForms ? '---|' : '';
  const statusCell = (entry: MarkedFormEntry) => (hasApprovedForms ? ` ${entry.isNew ? NEW_FORM_MARK : 'aprobada'} |` : '');
  const header = withGender
    ? [`| ☐ | Grupo | Género | Apariciones | Episodios |${statusHeader}`, `|---|---|---|---|---|${statusRule}`]
    : [`| ☐ | Forma marcada | Apariciones | Episodios |${statusHeader}`, `|---|---|---|---|${statusRule}`];
  return [
    ...header,
    ...sortedEntries.map((entry) =>
      withGender
        ? `| ☐ | ${code(entry.markedForm)} | ${entry.gender === 'f' ? 'f.' : 'm.'} | ${entry.occurrenceCount} | ${episodeNumbers(entry.episodeIds)} |${statusCell(entry)}`
        : `| ☐ | ${code(entry.markedForm)} | ${entry.occurrenceCount} | ${episodeNumbers(entry.episodeIds)} |${statusCell(entry)}`,
    ),
  ];
}

export function renderMarkupReportMarkdown(markupReport: MarkupReport): string {
  const warningKinds = Object.keys(WARNING_TITLES) as MarkupWarningKind[];
  const hasApprovedForms = markupReport.newFormCounts !== undefined;
  const newFormCounts = markupReport.newFormCounts;
  const approvedFormsLines = newFormCounts
    ? [
        `Formas aprobadas: ${markupReport.approvedFrom ?? ''} (\`content/markup-approved-forms.json\`). Solo hace falta revisar las marcadas ${NEW_FORM_MARK}: van primero en cada tabla.`,
        '',
      ]
    : [];
  const newFormSummaryLines = newFormCounts
    ? [`- Formas nuevas (sin aprobar): ${newFormCounts.silentLetterForms} con letras mudas, ${newFormCounts.liaisons} liaisons, ${newFormCounts.genderGroups} grupos con género`]
    : [];
  const lines: string[] = [
    `# Informe de marcado — Episodios ${episodeNumbers([markupReport.episodeIds[0] ?? '', markupReport.episodeIds.at(-1) ?? ''].filter(Boolean)).replace(', ', '–')}`,
    '',
    'Generado con `npm run content:markup-report` a partir de los YAML de `content/episodes` (no edites este archivo a mano).',
    'Cada forma aparece una sola vez: basta con comprobarla una vez, no frase por frase. Nada de lo que sigue se corrige automáticamente.',
    '',
    'Leyenda: `[x]` letra muda · `‿` liaison · grupo nominal con género (m./f.). Todo en minúsculas.',
    '',
    ...approvedFormsLines,
    '## Resumen',
    '',
    `- Archivos revisados: ${markupReport.scannedFileCount} (episodios ${episodeNumbers(markupReport.episodeIds)})`,
    `- Formas con letras mudas: ${markupReport.silentLetterForms.length}`,
    `- Liaisons distintas: ${markupReport.liaisons.length}`,
    `- Grupos con género: ${markupReport.genderGroups.length}`,
    ...newFormSummaryLines,
    `- Inconsistencias: ${markupReport.inconsistentMarkings.length} de letras mudas, ${markupReport.inconsistentGenders.length} de género`,
    `- Avisos para revisar: ${markupReport.warnings.length}`,
    `- Hablantes que no están en characters.json: ${markupReport.unknownSpeakers.length}`,
    '',
    '## 1. Palabras marcadas',
    '',
    '### 1a. Letras mudas',
    '',
    ...formTable(markupReport.silentLetterForms, false, hasApprovedForms),
    '',
    '### 1b. Liaisons',
    '',
    ...formTable(markupReport.liaisons, false, hasApprovedForms),
    '',
    '### 1c. Género',
    '',
    ...formTable(markupReport.genderGroups, true, hasApprovedForms),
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
      const variantStatus = variant.isNew === undefined ? '' : variant.isNew ? ` — ${NEW_FORM_MARK}` : ' — aprobada';
      lines.push(`- ☐ ${code(variant.marking)} — ${variant.occurrenceCount}× (${variant.fullForms.map(code).join(', ')})${variantStatus}`);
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
