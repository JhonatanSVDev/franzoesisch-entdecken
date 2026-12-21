import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  approvedFormsOf,
  buildMarkupReport,
  comparableWordParts,
  findUnbalancedBracket,
  genderedNounOf,
  isLiaisonBeforeOnze,
  marksNasalConsonantSilent,
  marksPlusMeaningMoreSilent,
  marksPronounTousSilent,
  marksPronouncedFinalConsonantSilent,
  partsToCompare,
  renderMarkupReportMarkdown,
  type ApprovedMarkupForms,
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

describe('season 2 warnings (Hito 4)', () => {
  const reportOf = (line: string) =>
    buildMarkupReport([{ relativePath: 'episodes/ep07/lesson-01.yaml', episodeId: 'ep07', sourceText: `dialogue:\n  - line: "@claire: ${line}"` }], KNOWN_CHARACTERS);
  const warningKindsOf = (line: string) => reportOf(line).warnings.map((warning) => warning.warningKind);

  it('warns when the s of the pronoun «tous» is marked silent, not the adjective «tou[s] les jours»', () => {
    expect(marksPronounTousSilent('tou[s]', null)).toBe(true);
    expect(marksPronounTousSilent('tou[s]', 'sortis')).toBe(true);
    expect(marksPronounTousSilent('tou[s]', 'les')).toBe(false);
    expect(marksPronounTousSilent('tous', null)).toBe(false);
    expect(warningKindsOf('Bonjour à tou[s] !')).toEqual(['tousPronounSilentS']);
    expect(warningKindsOf('Ils son[t] tou[s] là.')).toEqual(['tousPronounSilentS']);
    expect(warningKindsOf('Je continuerai le françai[s] tou[s] le[s] jour[s].')).toEqual([]);
    expect(warningKindsOf('Bonjour à tous !')).toEqual([]);
  });

  it('warns when «plus» meaning «more» has a silent s, not for «ne … plus», «non plus» or «plus grand»', () => {
    const plusContext = (previousPlainWords: string[], nextPlainWord: string | null, isClauseEnd = false) => ({ previousPlainWords, nextPlainWord, isClauseEnd });
    expect(marksPlusMeaningMoreSilent('plu[s]', plusContext(['je', 'veux'], 'de'))).toBe(true);
    expect(marksPlusMeaningMoreSilent('plu[s]', plusContext(['en'], null, true))).toBe(true);
    expect(marksPlusMeaningMoreSilent('plu[s]', plusContext(['il', "n'y", 'a'], 'de'))).toBe(false);
    expect(marksPlusMeaningMoreSilent('plu[s]', plusContext(['moi', 'non'], null, true))).toBe(false);
    expect(marksPlusMeaningMoreSilent('plu[s]', plusContext(['il', 'est'], 'grand'))).toBe(false);
    expect(warningKindsOf('Je voudrai[s] plu[s] de pain.')).toEqual(['plusMoreSilentS']);
    expect(warningKindsOf('Et en plu[s], il fai[t] froi[d].')).toEqual(['plusMoreSilentS']);
    expect(warningKindsOf("J'en veu[x] un peu plu[s].")).toEqual(['plusMoreSilentS']);
    expect(warningKindsOf("Il n'y a plu[s] de pression.")).toEqual([]);
    expect(warningKindsOf('Le chauffag[e] ne march[e] plu[s].')).toEqual([]);
    expect(warningKindsOf('Il e[st] plu[s] dou[x] que le comté.')).toEqual([]);
    expect(warningKindsOf('Je voudrais plus de pain.')).toEqual([]);
  });

  it('warns about a silent final consonant in mars, bus, foot, week-end', () => {
    for (const markedWord of ['mar[s]', 'bu[s]', 'autobu[s]', 'foo[t]', 'week-en[d]']) expect(marksPronouncedFinalConsonantSilent(markedWord)).toBe(true);
    for (const markedWord of ['mars', 'bus', 'foot', 'week-end', 'ver[s]', 'plu[s]', 'tou[s]']) expect(marksPronouncedFinalConsonantSilent(markedWord)).toBe(false);
    expect(warningKindsOf('On a parlé de foo[t] le 3 mar[s].')).toEqual(['pronouncedFinalConsonantSilent', 'pronouncedFinalConsonantSilent']);
    expect(warningKindsOf("Je t'inviterai[s] tou[s] le[s] week-en[d]s !")).toEqual([]);
  });

  it('warns about ‿ before «onze»', () => {
    expect(isLiaisonBeforeOnze('onze')).toBe(true);
    expect(isLiaisonBeforeOnze('onzième')).toBe(true);
    expect(isLiaisonBeforeOnze('ont')).toBe(false);
    expect(warningKindsOf('Le[s]‿onz[e] joueur[s] arriv[ent].')).toEqual(['liaisonBeforeOnze']);
    expect(warningKindsOf('Le train de onz[e] heure[s] deu[x].')).toEqual([]);
  });

  it('does not compare a part linked to the next vowel: «peut-êtr[e]» next to «peu[t]»', () => {
    expect(partsToCompare(['peut', 'êtr[e]'])).toEqual(['êtr[e]']);
    expect(partsToCompare(['rende[z]', 'vou[s]'])).toEqual(['rende[z]', 'vou[s]']);
    expect(partsToCompare(['quatr[e]', 'vingt[s]'])).toEqual(['quatr[e]', 'vingt[s]']);
    const linkedReport = reportOf('Qui ça peu[t] êtr[e] ? Alor[s] à demain, peut-êtr[e] !');
    expect(linkedReport.inconsistentMarkings).toEqual([]);
  });
});

describe('approved forms (season 1) and new forms (season 2)', () => {
  const approvedForms: ApprovedMarkupForms = approvedFormsOf(buildMarkupReport([FIXTURE_FILES[0] as MarkupSourceFile], KNOWN_CHARACTERS), 'Ep. 1 (prueba)');
  const markupReport = buildMarkupReport(FIXTURE_FILES, KNOWN_CHARACTERS, approvedForms);

  it('lists every form of the approved episodes, gender groups with their gender', () => {
    expect(approvedForms.silentLetterForms).toContain("c'es[t]");
    expect(approvedForms.liaisons).toContain('vous‿êtes');
    expect(approvedForms.genderGroups).toContain('f:ma voisin[e]');
  });

  it('marks as new only the forms that are not approved', () => {
    expect(markupReport.silentLetterForms.find((entry) => entry.markedForm === "c'es[t]")?.isNew).toBe(false);
    expect(markupReport.silentLetterForms.find((entry) => entry.markedForm === 'tomat[es]')?.isNew).toBe(false);
    expect(markupReport.silentLetterForms.find((entry) => entry.markedForm === 'grav[e]')?.isNew).toBe(true);
    expect(markupReport.liaisons.find((entry) => entry.markedForm === 'vous‿pouvez')?.isNew).toBe(true);
    expect(markupReport.genderGroups.find((entry) => entry.markedForm === 'la journalist[e]')?.isNew).toBe(true);
    expect(markupReport.newFormCounts?.liaisons).toBe(markupReport.liaisons.filter((entry) => entry.isNew).length);
  });

  it('marks which variant of an inconsistency is already approved', () => {
    const estVariants = markupReport.inconsistentMarkings.find((inconsistency) => inconsistency.plainWord === 'est')?.variants;
    expect(estVariants?.map((variant) => `${variant.marking} ${variant.isNew}`)).toEqual(['es[t] false', 'e[st] false']);
  });

  it('renders a status column with the new forms first', () => {
    const markdown = renderMarkupReportMarkdown(markupReport);
    expect(markdown).toContain('Formas aprobadas: Ep. 1 (prueba)');
    expect(markdown).toContain('| ☐ | Forma marcada | Apariciones | Episodios | Estado |');
    expect(markdown).toContain("| ☐ | `c'es[t]` | 2 | 1 | aprobada |");
    expect(markdown).toContain('- Formas nuevas (sin aprobar):');
    const silentLetterSection = markdown.slice(markdown.indexOf('### 1a.'), markdown.indexOf('### 1b.'));
    expect(silentLetterSection.indexOf('★ nueva')).toBeLessThan(silentLetterSection.indexOf('aprobada'));
    expect(silentLetterSection.lastIndexOf('★ nueva')).toBeLessThan(silentLetterSection.indexOf('aprobada'));
  });

  it('renders without a status column when there is no list', () => {
    expect(renderMarkupReportMarkdown(buildMarkupReport(FIXTURE_FILES, KNOWN_CHARACTERS))).not.toContain('Estado');
  });
});

describe('markup report of the real content (Episodes 1–6)', () => {
  const episodesRoot = resolve(import.meta.dirname, '../../../content/episodes');
  const sourceFiles: MarkupSourceFile[] = readdirSync(episodesRoot)
    // Season 1 only: the reviewer-approved forms. Season 2 joins the report in its own test (Hito 4).
    .filter((folderName) => /^ep0[1-6]$/.test(folderName))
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

describe('markup report of the real content (Episodes 1–12, Hito 4)', () => {
  const contentRoot = resolve(import.meta.dirname, '../../../content');
  const episodesRoot = join(contentRoot, 'episodes');
  const sourceFilesOf = (episodePattern: RegExp): MarkupSourceFile[] =>
    readdirSync(episodesRoot)
      .filter((folderName) => episodePattern.test(folderName))
      .sort()
      .flatMap((episodeId) =>
        readdirSync(join(episodesRoot, episodeId))
          .filter((fileName) => fileName.endsWith('.yaml'))
          .sort()
          .map((fileName) => ({ relativePath: `episodes/${episodeId}/${fileName}`, episodeId, sourceText: readFileSync(join(episodesRoot, episodeId, fileName), 'utf8') })),
      );
  const characters = JSON.parse(readFileSync(join(contentRoot, 'characters.json'), 'utf8')) as { id: string }[];
  const knownCharacterIds = new Set(characters.map((character) => character.id));
  const approvedForms = JSON.parse(readFileSync(join(contentRoot, 'markup-approved-forms.json'), 'utf8')) as ApprovedMarkupForms;
  const markupReport = buildMarkupReport(sourceFilesOf(/^ep\d+$/), knownCharacterIds, approvedForms);

  it('keeps markup-approved-forms.json in step with the published episodes (now 1–12)', () => {
    const publishedEpisodeIds = readdirSync(episodesRoot).filter(
      (folderName) => /^ep\d+$/.test(folderName) && /^status:\s*published\b/m.test(readFileSync(join(episodesRoot, folderName, 'episode.yaml'), 'utf8')),
    );
    expect(publishedEpisodeIds.sort()).toEqual(['ep01', 'ep02', 'ep03', 'ep04', 'ep05', 'ep06', 'ep07', 'ep08', 'ep09', 'ep10', 'ep11', 'ep12']);
    const publishedForms = approvedFormsOf(buildMarkupReport(sourceFilesOf(new RegExp(`^(${publishedEpisodeIds.join('|')})$`)), knownCharacterIds), approvedForms.approvedFrom);
    expect(approvedForms).toEqual(publishedForms);
  });

  it('covers the twelve episodes and knows every speaker', () => {
    expect(markupReport.episodeIds).toHaveLength(12);
    expect(markupReport.unknownSpeakers).toEqual([]);
  });

  it('has no inconsistencies or warnings, the season 2 heuristics included', () => {
    expect(markupReport.inconsistentMarkings).toEqual([]);
    expect(markupReport.inconsistentGenders).toEqual([]);
    expect(markupReport.warnings).toEqual([]);
  });

  it('has no new forms left once season 2 is published (every form is approved)', () => {
    const newForms = [...markupReport.silentLetterForms, ...markupReport.liaisons, ...markupReport.genderGroups].filter((entry) => entry.isNew);
    expect(newForms).toEqual([]);
    expect(markupReport.newFormCounts).toEqual({ silentLetterForms: 0, liaisons: 0, genderGroups: 0 });
  });
});
