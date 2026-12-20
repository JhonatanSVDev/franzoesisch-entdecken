import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildMarkupReport,
  comparableWordParts,
  findUnbalancedBracket,
  genderedNounOf,
  marksNasalConsonantSilent,
  renderMarkupReportMarkdown,
  type MarkupSourceFile,
} from '../src/markupReport';

const KNOWN_CHARACTERS = new Set(['katrin', 'claire', 'laurent']);

/** Two small «episodes» with the known inconsistencies of the script and one of every warning. */
const FIXTURE_FILES: MarkupSourceFile[] = [
  {
    relativePath: 'episodes/ep01/lesson-01.yaml',
    episodeId: 'ep01',
    sourceText: [
      'dialogue:',
      '  - line: "@claire: C\'es[t] {f:ma voisin[e]}. Vous‿êt[es] d\'ici ?"', // line 2
      '    german: "Das ist meine Nachbarin [sic]."',
      '  - line: "@laurent: Qu\'e[st]-c[e] que je vou[s] ser[s] ?"', // line 4: «les‿tomates» = ‿ before a consonant
      'vocabulary:',
      '  - { french: "prendr[e] rendez-vou[s]", german: "einen Termin machen", example: "C\'es[t] {m:un kilo d[e] tomat[es]}." }', // line 6
      'aiPractice:',
      '  promptGerman: "Antworte mit [deinem Satz] auf Französisch."',
    ].join('\n'),
  },
  {
    relativePath: 'episodes/ep02/lesson-01.yaml',
    episodeId: 'ep02',
    sourceText: [
      'dialogue:',
      '  - line: "@nadia: Ce n\'e[st] pa[s] grav[e]. Je peu[x] sorti[r] ?"', // line 2: unknown speaker, -ir
      '  - line: "@katrin: Je voudrai[s] prendr[e] rende[z]-vou[s] et‿un café."', // line 3: et‿
      '  - line: "@claire: Les‿tomat[es] sont {f:des tomat[es]} et {m:le journalist[e]} parl[e] à {f:la journalist[e]}."', // line 4: «les‿tomates» = ‿ before a consonant
      '  - line: "@katrin: Il[s] sont‿parti[s] dan[s‿la maison."', // line 5: unclosed bracket
      '  - line: "@katrin: Vous‿pouvez venir."', // line 6: ‿ before a consonant
      '  - speaker: inconnu', // line 7
      '    question: "Ça va ?"',
    ].join('\n'),
  },
];

describe('markup report helpers', () => {
  it('compares the word parts after elision and at hyphens, brackets kept', () => {
    expect(comparableWordParts("qu'e[st]-c[e]")).toEqual(['e[st]', 'c[e]']);
    expect(comparableWordParts("c'es[t]")).toEqual(['es[t]']);
    expect(comparableWordParts('rende[z]-vou[s]')).toEqual(['rende[z]', 'vou[s]']);
    expect(comparableWordParts('aujourd’hui')).toEqual(['hui']);
  });

  it('finds unbalanced brackets', () => {
    expect(findUnbalancedBracket('dan[s la maison')).toBe('«[» sin cerrar');
    expect(findUnbalancedBracket('dans] la')).toBe('«]» sin «[»');
    expect(findUnbalancedBracket('vou[s] êt[es]')).toBeNull();
  });

  it('finds the noun a gender belongs to', () => {
    expect(genderedNounOf('un kilo de tomates')).toBe('kilo');
    expect(genderedNounOf('des tomates')).toBe('tomates');
    expect(genderedNounOf("l'appartement")).toBe('appartement');
    expect(genderedNounOf('la nouvelle voisine')).toBe('nouvelle voisine');
  });
});

describe('markup report (fixture with inconsistencies)', () => {
  const markupReport = buildMarkupReport(FIXTURE_FILES, KNOWN_CHARACTERS);

  it('lists every silent-letter form once, with occurrences and episodes', () => {
    const cestEntry = markupReport.silentLetterForms.find((entry) => entry.markedForm === "c'es[t]");
    expect(cestEntry).toMatchObject({ plainText: "c'est", occurrenceCount: 2, episodeIds: ['ep01'] });
    const vousEntry = markupReport.silentLetterForms.find((entry) => entry.markedForm === 'vou[s]');
    expect(vousEntry?.occurrenceCount).toBe(1);
    expect(markupReport.silentLetterForms.find((entry) => entry.markedForm === 'tomat[es]')).toMatchObject({ occurrenceCount: 3, episodeIds: ['ep01', 'ep02'] });
  });

  it('lists liaisons as word pairs and gender groups with their gender', () => {
    expect(markupReport.liaisons.map((entry) => entry.markedForm)).toEqual(expect.arrayContaining(['vous‿êtes', 'et‿un', 'les‿tomates', 'vous‿pouvez']));
    expect(markupReport.genderGroups.find((entry) => entry.markedForm === 'ma voisin[e]')).toMatchObject({ gender: 'f', occurrenceCount: 1 });
  });

  it('reports «est» marked as es[t] and e[st], and rendez-vous with and without [z] — without changing anything', () => {
    const estInconsistency = markupReport.inconsistentMarkings.find((inconsistency) => inconsistency.plainWord === 'est');
    expect(estInconsistency?.variants.map((variant) => variant.marking)).toEqual(['es[t]', 'e[st]']);
    expect(estInconsistency?.variants[1]?.fullForms).toEqual(["qu'e[st]-c[e] ×1", "n'e[st] ×1"]);
    expect(estInconsistency?.variants[1]?.locations.map((location) => `${location.relativePath}:${location.line}`)).toEqual([
      'episodes/ep01/lesson-01.yaml:4',
      'episodes/ep02/lesson-01.yaml:2',
    ]);
    const rendezInconsistency = markupReport.inconsistentMarkings.find((inconsistency) => inconsistency.plainWord === 'rendez');
    expect(rendezInconsistency?.variants.map((variant) => variant.marking).sort()).toEqual(['rende[z]', 'rendez']);
    expect(markupReport.inconsistentMarkings.some((inconsistency) => inconsistency.plainWord === 'vous')).toBe(false);
  });

  it('reports a noun with both genders, but not «un kilo de tomates» next to «des tomates»', () => {
    expect(markupReport.inconsistentGenders.map((inconsistency) => inconsistency.noun)).toEqual(['journaliste']);
  });

  it('warns about an unclosed bracket, ‿ before a consonant, a silent r of -ir and ‿ after «et»', () => {
    const warningSummary = markupReport.warnings.map((warning) => `${warning.warningKind} ${warning.location.relativePath}:${warning.location.line}`);
    expect(warningSummary).toEqual(
      expect.arrayContaining([
        'unclosedBracket episodes/ep02/lesson-01.yaml:5',
        'liaisonBeforeConsonant episodes/ep02/lesson-01.yaml:6',
        'liaisonBeforeConsonant episodes/ep02/lesson-01.yaml:4',
        'silentRAfterI episodes/ep02/lesson-01.yaml:2',
        'liaisonAfterEt episodes/ep02/lesson-01.yaml:3',
      ]),
    );
    expect(markupReport.warnings).toHaveLength(5);
  });

  it('warns when the n/m of a nasal vowel is marked silent («trai[n]»), not for real silent letters', () => {
    for (const nasalMarkedSilent of ['trai[n]', 'bie[n]', 'no[m]', 'prochai[n]', 'u[n]']) expect(marksNasalConsonantSilent(nasalMarkedSilent)).toBe(true);
    for (const correctMarking of ['train', 'bien', 'son[t]', 'parl[ent]', 'fon[t]', 'an[s]', "c'es[t]", 'grand[s]']) expect(marksNasalConsonantSilent(correctMarking)).toBe(false);

    const nasalReport = buildMarkupReport(
      [
        {
          relativePath: 'episodes/ep03/lesson-01.yaml',
          episodeId: 'ep03',
          sourceText: ['vocabulary:', '  - { french: "{m:le trai[n]}", german: "der Zug", example: "Le train par[t] de la voi[e] G." }'].join('\n'),
        },
      ],
      KNOWN_CHARACTERS,
    );
    expect(nasalReport.warnings.map((warning) => `${warning.warningKind} ${warning.detail}`)).toEqual([
      'nasalMarkedSilent «trai[n]»: la n/m tras vocal forma la nasal, no es muda (train, bien)',
    ]);
    expect(renderMarkupReportMarkdown(nasalReport)).toContain('n/m de una vocal nasal marcada como muda (1)');
  });

  it('ignores German texts, also with «[…]» placeholders', () => {
    expect(markupReport.warnings.some((warning) => warning.location.relativePath.includes('ep01'))).toBe(false);
    expect(markupReport.silentLetterForms.some((entry) => entry.markedForm.includes('sic'))).toBe(false);
  });

  it('lists the speakers that are not in characters.json', () => {
    expect(markupReport.unknownSpeakers.map((unknownSpeaker) => unknownSpeaker.speakerId)).toEqual(['inconnu', 'nadia']);
    expect(markupReport.unknownSpeakers.find((unknownSpeaker) => unknownSpeaker.speakerId === 'nadia')?.locations[0]?.line).toBe(2);
  });

  it('renders the four sections of markup-report.md', () => {
    const markdown = renderMarkupReportMarkdown(markupReport);
    expect(markdown).toContain('# Informe de marcado — Episodios 1–2');
    expect(markdown).toContain('## 1. Palabras marcadas');
    expect(markdown).toContain("| ☐ | `c'es[t]` | 2 | 1 |");
    expect(markdown).toContain('### `est`');
    expect(markdown).toContain("- ☐ `e[st]` — 2× (`qu'e[st]-c[e] ×1`, `n'e[st] ×1`)");
    expect(markdown).toContain('### r final muda en palabras en -ir (1)');
    expect(markdown).toContain('- `nadia` — episodes/ep02/lesson-01.yaml:2');
  });
});

describe('markup report of the real content (Episodes 1–6)', () => {
  const episodesRoot = resolve(import.meta.dirname, '../../../content/episodes');
  const sourceFiles: MarkupSourceFile[] = readdirSync(episodesRoot)
    .filter((folderName) => /^ep\d+$/.test(folderName))
    .flatMap((episodeId) =>
      readdirSync(join(episodesRoot, episodeId))
        .filter((fileName) => fileName.endsWith('.yaml'))
        .map((fileName) => ({ relativePath: `episodes/${episodeId}/${fileName}`, episodeId, sourceText: readFileSync(join(episodesRoot, episodeId, fileName), 'utf8') })),
    );
  const characters = JSON.parse(readFileSync(resolve(episodesRoot, '../characters.json'), 'utf8')) as { id: string }[];
  const markupReport = buildMarkupReport(sourceFiles, new Set(characters.map((character) => character.id)));

  it('covers the six episodes and knows every speaker', () => {
    expect(markupReport.episodeIds).toEqual(['ep01', 'ep02', 'ep03', 'ep04', 'ep05', 'ep06']);
    expect(markupReport.unknownSpeakers).toEqual([]);
  });

  it('has no inconsistencies or warnings left after the corrections (est = e[st], rende[z]-vous, quatr[e]-vingts, cinq, sortir)', () => {
    expect(markupReport.inconsistentMarkings).toEqual([]);
    expect(markupReport.inconsistentGenders).toEqual([]);
    expect(markupReport.warnings).toEqual([]);
    expect(markupReport.silentLetterForms.some((entry) => entry.markedForm.endsWith('es[t]'))).toBe(false);
  });
});
