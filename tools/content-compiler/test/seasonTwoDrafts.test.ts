import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { withoutEmoji, type Lesson } from '@franzoesisch/content-schema';
import { audioPathFor, speechTextOf } from '../src/audioNaming';
import { compileContent } from '../src/compileContent';

const CONTENT_ROOT = resolve(import.meta.dirname, '../../../content');
const SEASON_TWO_EPISODE_IDS = ['ep07', 'ep08', 'ep09', 'ep10', 'ep11', 'ep12'];

function yamlFilesUnder(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const entryPath = join(directory, entry.name);
    if (entry.isDirectory()) return entry.name === 'build' || entry.name === 'node_modules' ? [] : yamlFilesUnder(entryPath);
    return entry.name.endsWith('.yaml') ? [entryPath] : [];
  });
}

/** Season 2 «Leben in Lyon» (Ep. 7–12): the 24 script files, still without native review, so all drafts. */
describe('Season 2 drafts (content/episodes/ep07–ep12)', () => {
  const compileResult = compileContent(CONTENT_ROOT);
  const draftEpisodeById = new Map(compileResult.draftEpisodes.map((loadedEpisode) => [loadedEpisode.episode.id, loadedEpisode]));
  const lessonsOf = (episodeId: string): Lesson[] => draftEpisodeById.get(episodeId)?.lessons ?? [];
  const allLessons = SEASON_TWO_EPISODE_IDS.flatMap(lessonsOf);

  it('compiles all 24 lessons as drafts of season 2, without errors or warnings, and publishes none of their audio', () => {
    expect(compileResult.diagnostics).toEqual([]);
    expect(compileResult.warnings).toEqual([]);
    expect(compileResult.draftEpisodes.map(({ episode }) => episode.id)).toEqual(SEASON_TWO_EPISODE_IDS);
    expect(allLessons).toHaveLength(24);
    for (const episodeId of SEASON_TWO_EPISODE_IDS) {
      expect(draftEpisodeById.get(episodeId)?.episode).toMatchObject({ status: 'draft', seasonId: 's2', markupStyle: 'light' });
      expect(lessonsOf(episodeId).map((lesson) => lesson.id)).toEqual([1, 2, 3, 4].map((lessonOrder) => `${episodeId}-l${lessonOrder}`));
    }
    expect(compileResult.episodes.map(({ episode }) => episode.id)).not.toContain('ep07');
    const publishedAudioPaths = new Set(compileResult.audioJobs.map((audioJob) => audioJob.path));
    expect(compileResult.draftAudioJobs.length).toBeGreaterThan(0);
    expect(compileResult.draftAudioJobs.some((draftAudioJob) => publishedAudioPaths.has(draftAudioJob.path))).toBe(false);
  });

  it('activates season 2 in the manifest with the German titles approved on 20 Dec 2026', () => {
    const seasonTwo = compileResult.seasons.find((season) => season.id === 's2');
    expect(seasonTwo?.episodes.map((episode) => episode.titleGerman)).toEqual([
      'Es ist kalt!', 'Heiligabend bei Claire', 'Ein Tag in Pérouges', 'Als ich jung war …', 'Post und Bank', 'Auf Wiedersehen, Lyon',
    ]);
    expect(JSON.stringify(seasonTwo)).not.toContain('REVISAR');
  });

  it('keeps the seven steps, with the extra Herausfordernd question of the script as challengeOnly in every lesson', () => {
    for (const lesson of allLessons) {
      const hoerenQuestions = lesson.hoerenZuerst?.questions ?? [];
      expect(hoerenQuestions.filter((question) => !question.challengeOnly)).toHaveLength(2);
      expect(hoerenQuestions.filter((question) => question.challengeOnly)).toHaveLength(1);
      expect(lesson.kurzGeuebt).toHaveLength(2);
      expect(lesson.speaking.map((exercise) => exercise.type)).toEqual(['nachsprechen', 'katrinsSatz', 'freieAntwort']);
      expect(Boolean(lesson.lesen) !== Boolean(lesson.schreiben)).toBe(true);
    }
  });

  it('uses the new document types and writing forms of the script', () => {
    const documentTypes = allLessons.map((lesson) => lesson.lesen?.documentType ?? lesson.schreiben?.form?.kind ?? 'message');
    expect(documentTypes).toEqual([
      'message', 'message', 'notice', 'groupChat',
      'handwrittenCard', 'message', 'recipe', 'card',
      'weatherForecast', 'message', 'infoPanel', 'card',
      'handwrittenCard', 'diary', 'newspaperClipping', 'card',
      'priceTable', 'webForm', 'message', 'formalEmail',
      'groupChat', 'speech', 'inventoryReport', 'message',
    ]);
    const cardStyles = allLessons.flatMap((lesson) => (lesson.schreiben?.form?.kind === 'card' ? [[lesson.id, lesson.schreiben.form.cardStyle]] : []));
    expect(cardStyles).toEqual([['ep08-l4', 'greetingCard'], ['ep09-l4', 'postcard'], ['ep10-l4', 'greetingCard']]);
    expect(lessonsOf('ep12')[1]?.schreiben?.form).toEqual({ kind: 'speech', readAloud: true });
    expect(lessonsOf('ep07')[3]?.schreiben?.form).toEqual({ kind: 'groupChat', groupName: 'Immeuble 12 rue Mercière', memberCount: 14 });
  });

  it('compiles the secret group chat of episode 12 with every sender, and fallback lines for older readers', () => {
    const lesen = lessonsOf('ep12')[0]?.lesen;
    expect(lesen?.groupChat).toMatchObject({ groupName: 'Surprise pour Katrin', memberCount: 9 });
    expect(lesen?.groupChat?.messages.map((message) => message.senderName)).toEqual(['Claire (2e)', 'Madame Martin (3e)', 'Karim', 'Famille Moreau (1er)']);
    expect(lesen?.groupChat?.messages[0]?.lines).toHaveLength(4);
    const fallbackText = lesen?.documentLines.map((line) => line.map((segment) => segment.text).join('')) ?? [];
    expect(fallbackText).toContain('Karim : Je serai là ! Je viens avec ma femme et les enfants.');
  });

  it('ends the season with two epilogue documents; the crown emoji is shown but never spoken', () => {
    const finale = draftEpisodeById.get('ep12')?.episode;
    expect(finale?.epilogue?.senderName).toBe('Pierre Garnier');
    expect(finale?.additionalEpilogueDocuments?.map((document) => document.senderName)).toEqual(['Claire']);
    const claireLine = finale?.additionalEpilogueDocuments?.[0]?.documentLines[0]?.map((segment) => segment.text).join('');
    expect(claireLine).toBe('À bientôt, ma reine ! 👑');
    expect(finale?.seasonFinaleGerman).toMatch(/^Staffel 2 geschafft!.*Fortsetzung folgt!$/);
    const emojiPattern = /\p{Extended_Pictographic}/u;
    expect([...compileResult.audioJobs, ...compileResult.draftAudioJobs].filter((audioJob) => emojiPattern.test(audioJob.cleanText))).toEqual([]);
  });

  it('plays only Garnier on the phone in episodes 7 and 11 and Claire in episode 9, never Katrin; Garnier in person in episode 12', () => {
    const phoneSpeakersByLesson = allLessons.flatMap((lesson) => {
      const phoneSpeakers = new Set(lesson.dialogue.filter((dialogueLine) => dialogueLine.spoken.audioEffect === 'phone').map((dialogueLine) => dialogueLine.spoken.speakerId));
      return phoneSpeakers.size > 0 ? [[lesson.id, [...phoneSpeakers]]] : [];
    });
    expect(phoneSpeakersByLesson).toEqual([['ep07-l1', ['garnier']], ['ep09-l2', ['claire']], ['ep11-l4', ['garnier']]]);
    const garnierInPerson = lessonsOf('ep12')[2]?.dialogue.filter((dialogueLine) => dialogueLine.spoken.speakerId === 'garnier') ?? [];
    expect(garnierInPerson.length).toBeGreaterThan(0);
    expect(garnierInPerson.some((dialogueLine) => dialogueLine.spoken.audioEffect)).toBe(false);
  });

  it('«Welcher Zug?» (episode 9 lesson 2) asks for the 11:02 or the 12:02 train', () => {
    const miniGame = lessonsOf('ep09')[1]?.miniGame;
    if (miniGame?.type !== 'hoerenUndWaehlen') throw new Error('hoerenUndWaehlen esperado en ep09-l2');
    expect(miniGame.items.map((item) => item.options[item.correctOptionIndex])).toEqual(['11:02', '12:02', '11:02', '12:02']);
    expect(miniGame.optionStyle).toBe('trainDeparture');
  });

  it('only «Welcher Zug?» looks like a departure board', () => {
    const departureBoardGames = compileResult.draftEpisodes.flatMap(({ lessons }) =>
      lessons.filter((lesson) => lesson.miniGame?.type === 'hoerenUndWaehlen' && lesson.miniGame.optionStyle).map((lesson) => lesson.id),
    );
    expect(departureBoardGames).toEqual(['ep09-l2']);
  });

  it('every season 2 writing task has criteria the Worker reads whole (at most 400 characters)', () => {
    const schreibenTasks = compileResult.draftEpisodes.flatMap(({ lessons }) => lessons.flatMap((lesson) => (lesson.schreiben ? [lesson.schreiben] : [])));
    expect(schreibenTasks).toHaveLength(12);
    for (const schreiben of schreibenTasks) expect(schreiben.writingCriteria?.length ?? 0).toBeGreaterThan(0);
    for (const schreiben of schreibenTasks) expect(schreiben.writingCriteria?.length ?? 0).toBeLessThanOrEqual(400);
  });
});

describe('typographic apostrophes', () => {
  it('no YAML file under content/ contains ’: French text and accepted answers use the straight apostrophe', () => {
    const filesWithCurlyApostrophe = yamlFilesUnder(CONTENT_ROOT)
      .filter((yamlFile) => readFileSync(yamlFile, 'utf8').includes('’'))
      .map((yamlFile) => relative(CONTENT_ROOT, yamlFile));
    expect(filesWithCurlyApostrophe).toEqual([]);
  });
});

describe('emoji are shown, never spoken (withoutEmoji / speechTextOf)', () => {
  it('removes emoji and the space before them, and keeps text without emoji exactly as it was', () => {
    expect(withoutEmoji('À bientôt, ma reine ! 👑')).toBe('À bientôt, ma reine !');
    expect(withoutEmoji('Bravo 👏🏽 !')).toBe('Bravo !');
    expect(speechTextOf('Merci ❤️')).toBe('Merci');
    const textWithoutEmoji = "C'est  une surprise !  ";
    expect(withoutEmoji(textWithoutEmoji)).toBe(textWithoutEmoji);
  });

  it('names the audio of a sentence with an emoji like the same sentence without it, so existing audio keeps its name', () => {
    expect(audioPathFor('À bientôt, ma reine ! 👑', 'fr-FR-DeniseNeural', 'normal')).toBe(audioPathFor('À bientôt, ma reine !', 'fr-FR-DeniseNeural', 'normal'));
  });
});
