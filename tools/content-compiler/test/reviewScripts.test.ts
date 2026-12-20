import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parse } from 'yaml';
import { describe, expect, it } from 'vitest';
import { renderReviewScripts, withoutMarkup, type ReviewScriptEpisodeSource } from '../src/reviewScripts';

const CHARACTER_NAMES = new Map([
  ['katrin', 'Katrin'],
  ['claire', 'Claire'],
  ['garnier', 'Monsieur Garnier'],
]);

const EPISODE_SOURCE = [
  'id: ep09',
  'titleFrench: "Une journée à Pérouges"',
  'titleGerman: "Ein Tag in Pérouges"',
  'epilogue:',
  '  - titleGerman: "Eine Nachricht"',
  '    documentType: message',
  '    senderName: "Claire"',
  '    document: |-',
  '      Merci pour cett[e] journé[e] !',
  '      Bise[s]',
].join('\n');

const LESSON_SOURCE = [
  'id: ep09-l2',
  'order: 2',
  'titleGerman: "Planänderung am Bahnhof"',
  'scene:',
  '  description: "Domingo en la Part-Dieu."',
  'hoerenZuerst:',
  '  questions:',
  '    - { id: hz-1, questionGerman: "Warum kommt Claire zu spät?", options: ["Wegen Léa", "Wegen dem Auto"] }',
  'vocabulary:',
  '  - { id: v1, french: "{m:le doudou}", german: "das Kuscheltier", example: "Léa a oublié son doudou." }',
  '  - { id: v2, french: "Sinon, …", german: "Sonst …", example: "Léa a oublié son doudou." }',
  'dialogue:',
  '  - line: "@claire: Je vai[s] êtr[e] en retar[d] !"',
  '    german: "Ich komme zu spät!"',
  '    audioEffect: phone',
  '  - line: "@katrin: Pa[s] de souci. Le[s]‿horaire[s]…"',
  '    german: "Kein Problem."',
  'speaking:',
  '  - { type: nachsprechen, id: s1, sentence: "On se retrouv[e] où ?", german: "Wo treffen wir uns?", instructionGerman: "Hör zu." }',
  '  - { type: katrinsSatz, id: s2, acceptedAnswers: ["Pa[s] de souci.", "Pas de problème."], instructionGerman: "Sag es." }',
  '  - { type: freieAntwort, id: s3, speaker: garnier, question: "Ça va ?", suggestedAnswer: "Oui, ça va.", validExamples: ["Très bien."], instructionGerman: "Antworte." }',
  'kurzGeuebt:',
  '  - { id: k1, sentence: "Si j\'arrive avant onze heures, on ___ celui-là.", options: ["prend", "prendra"], instructionGerman: "Ergänze." }',
  'lesen:',
  '  titleGerman: "Die Wettervorhersage"',
  '  documentType: weatherForecast',
  '  document: |-',
  '    Météo : beau temp[s]',
  '    Attention : verglas',
  '  glossary:',
  '    - { id: g1, french: "verglas", german: "Glatteis" }',
  '  questions:',
  '    - { id: q1, questionGerman: "Wie wird das Wetter?", options: ["Schön", "Regen"] }',
  'miniGame:',
  '  type: hoerenUndWaehlen',
  '  id: welcher-zug',
  '  instructionGerman: "Welcher Zug?"',
  '  speaker: claire',
  '  optionStyle: trainDeparture',
  '  items:',
  '    - { audioText: "Elle arrive à onze heures deux.", options: ["11:02", "12:02"], correctOption: 0 }',
].join('\n');

const FIXTURE: ReviewScriptEpisodeSource[] = [{ episodeNumber: 9, episodeSourceText: EPISODE_SOURCE, lessonSourceTexts: [LESSON_SOURCE] }];

describe('scripts for the native reviewer', () => {
  const markdown = renderReviewScripts(FIXTURE, CHARACTER_NAMES);

  it('removes the pronunciation marks, line by line', () => {
    expect(withoutMarkup('Je vai[s] êtr[e] en retar[d] !')).toBe('Je vais être en retard !');
    expect(withoutMarkup('{f:la voisin[e]}\nLe[s]‿horaire[s]')).toBe('la voisine\nLes horaires');
    expect(markdown).not.toMatch(/\[[a-zé]+\]|‿|\{[mf]:/);
  });

  it('gives every dialogue line a code, the speaker, a phone mark and the German translation in italics', () => {
    expect(markdown).toContain('# Guiones del Episodio 9 para revisión nativa');
    expect(markdown).toContain('## Episodio 9 — Une journée à Pérouges (Ein Tag in Pérouges)');
    expect(markdown).toContain('### E9-L2 · Planänderung am Bahnhof');
    expect(markdown).toContain('> Escena: Domingo en la Part-Dieu.');
    expect(markdown).toContain('- `E9-L2-D1` **Claire (al teléfono):** Je vais être en retard !  \n  *Ich komme zu spät!*');
    expect(markdown).toContain('- `E9-L2-D2` **Katrin:** Pas de souci. Les horaires…');
  });

  it('numbers the other French texts once each, grouped as the learner meets them', () => {
    expect(markdown).toContain('- `E9-L2-T1` le doudou');
    expect(markdown).toContain('- `E9-L2-T2` Léa a oublié son doudou.');
    expect(markdown).toContain('- `E9-L2-T3` Sinon, …');
    expect(markdown.match(/Léa a oublié son doudou\./g)).toHaveLength(1);
    expect(markdown).toContain('- `E9-L2-T5` Pas de souci. / Pas de problème.');
    expect(markdown).toContain('- `E9-L2-T6` Monsieur Garnier: Ça va ?');
    expect(markdown).toContain("Si j'arrive avant onze heures, on ___ celui-là. (opciones: prend · prendra)");
    expect(markdown).toContain('- `E9-L2-T12` Elle arrive à onze heures deux. (opciones: 11:02 · 12:02)');
    for (const heading of ['*Vocabulario*', '*Hablar*', '*Ejercicios con hueco*', '*Lesen (documento y palabras tocables)*', '*Mini-juego*']) expect(markdown).toContain(heading);
  });

  it('shows documents as indented blocks under their code, and the epilogue', () => {
    expect(markdown).toContain('- `E9-L2-T10`\n\n      Météo : beau temps\n      Attention : verglas\n');
    expect(markdown).toContain('### E9 · Epílogo');
    expect(markdown).toContain('- `E9-EP1` De: Claire\n\n      Merci pour cette journée !\n      Bises\n');
  });

  it('leaves out the German texts (questions, options, instructions)', () => {
    for (const germanText of ['Warum kommt Claire', 'Wegen Léa', 'Wie wird das Wetter', 'Schön', 'Welcher Zug?', 'Hör zu.', 'Wo treffen wir uns?', 'Glatteis', 'Die Wettervorhersage']) {
      expect(markdown).not.toContain(germanText);
    }
  });
});

describe('scripts of the real season 2 (Episodes 7–12)', () => {
  const contentRoot = resolve(import.meta.dirname, '../../../content');
  const episodesRoot = join(contentRoot, 'episodes');
  const episodeIds = ['ep07', 'ep08', 'ep09', 'ep10', 'ep11', 'ep12'];
  const episodes: ReviewScriptEpisodeSource[] = episodeIds.map((episodeId) => {
    const episodeSourceText = readFileSync(join(episodesRoot, episodeId, 'episode.yaml'), 'utf8');
    const lessonFiles = (parse(episodeSourceText) as { lessonFiles: string[] }).lessonFiles;
    return { episodeNumber: Number(episodeId.slice(2)), episodeSourceText, lessonSourceTexts: lessonFiles.map((lessonFile) => readFileSync(join(episodesRoot, episodeId, lessonFile), 'utf8')) };
  });
  const characters = JSON.parse(readFileSync(join(contentRoot, 'characters.json'), 'utf8')) as { id: string; displayName: string }[];
  const markdown = renderReviewScripts(episodes, new Map(characters.map((character) => [character.id, character.displayName])));

  it('has a code for every dialogue line of the 24 lessons, with a known speaker', () => {
    const dialogueLineCount = episodes
      .flatMap((episode) => episode.lessonSourceTexts)
      .reduce((lineCount, lessonSourceText) => lineCount + ((parse(lessonSourceText) as { dialogue?: unknown[] }).dialogue?.length ?? 0), 0);
    expect(markdown.match(/^- `E\d+-L\d-D\d+` \*\*/gm)).toHaveLength(dialogueLineCount);
    expect(markdown.match(/^### E\d+-L\d · /gm)).toHaveLength(24);
    const speakerNames = new Set(characters.map((character) => character.displayName));
    for (const [, speakerName] of markdown.matchAll(/^- `E\d+-L\d-D\d+` \*\*(.+?)(?: \(al teléfono\))?:\*\*/gm)) expect(speakerNames).toContain(speakerName);
  });

  it('shows no pronunciation marks and both epilogue messages of Episode 12', () => {
    expect(markdown).not.toMatch(/\[[a-zéèàùâêîôû]+\]|‿|\{[mf]:/);
    expect(markdown).toContain('`E12-EP1` De: Pierre Garnier');
    expect(markdown).toContain('`E12-EP2` De: Claire');
  });
});
