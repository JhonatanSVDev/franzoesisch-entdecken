import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Lesson } from '@franzoesisch/content-schema';
import { compileContent } from '../src/compileContent';

/** Episodes 3–6 (season 1): the 16 script files, still drafts until the native review. */
describe('Episodes 3–6 drafts (content/episodes/ep03–ep06)', () => {
  const compileResult = compileContent(resolve(import.meta.dirname, '../../../content'));
  const draftById = new Map(compileResult.draftEpisodes.map((loadedEpisode) => [loadedEpisode.episode.id, loadedEpisode]));
  const lessonsOf = (episodeId: string): Lesson[] => draftById.get(episodeId)?.lessons ?? [];
  const allLessons = ['ep03', 'ep04', 'ep05', 'ep06'].flatMap(lessonsOf);

  it('compiles all 16 lessons as drafts, without errors or warnings, and never as published audio', () => {
    expect(compileResult.diagnostics).toEqual([]);
    expect(compileResult.warnings).toEqual([]);
    expect(allLessons).toHaveLength(16);
    for (const episodeId of ['ep03', 'ep04', 'ep05', 'ep06']) {
      expect(draftById.get(episodeId)?.episode).toMatchObject({ status: 'draft', seasonId: 's1', markupStyle: 'light' });
      expect(lessonsOf(episodeId).map((lesson) => lesson.id)).toEqual([1, 2, 3, 4].map((lessonOrder) => `${episodeId}-l${lessonOrder}`));
    }
    expect(compileResult.episodes.map(({ episode }) => episode.id)).toEqual(['ep01', 'ep02']);
    const publishedAudioPaths = new Set(compileResult.audioJobs.map((audioJob) => audioJob.path));
    expect(compileResult.draftAudioJobs.some((draftAudioJob) => publishedAudioPaths.has(draftAudioJob.path))).toBe(false);
  });

  it('keeps the seven steps: one extra Herausfordernd question, two Kurz geübt, a Freie Antwort in every lesson', () => {
    for (const lesson of allLessons) {
      const hoerenQuestions = lesson.hoerenZuerst?.questions ?? [];
      expect(hoerenQuestions.some((question) => !question.challengeOnly)).toBe(true);
      expect(lesson.kurzGeuebt).toHaveLength(2);
      expect(lesson.speaking.some((exercise) => exercise.type === 'freieAntwort')).toBe(true);
      expect(Boolean(lesson.lesen) !== Boolean(lesson.schreiben)).toBe(true);
    }
  });

  it('uses the document types and forms of the script', () => {
    const documentTypes = allLessons.map((lesson) => lesson.lesen?.documentType ?? lesson.schreiben?.form?.kind ?? 'schreiben');
    expect(documentTypes).toEqual([
      'departureBoard', 'schreiben', 'notice', 'webForm',
      'medicinePackage', 'schreiben', 'doctorAdvice', 'schreiben',
      'webForm', 'menu', 'receipt', 'review',
      'message', 'schreiben', 'eventProgram', 'formalEmail',
    ]);
    expect(allLessons.filter((lesson) => lesson.lesen?.culturalNoteGerman).map((lesson) => lesson.id)).toEqual(['ep05-l2', 'ep05-l3', 'ep06-l1']);
  });

  it('has the mini-games of the script, including the three new ones', () => {
    expect(allLessons.map((lesson) => lesson.miniGame.type)).toEqual([
      'hoerenUndWaehlen', 'zuordnen', 'zuordnen', 'reihenfolge',
      'zuordnen', 'zuordnen', 'kategorisieren', 'zuordnen',
      'zuordnen', 'kategorisieren', 'zuordnen', 'kategorisieren',
      'hoerUndTipp', 'zuordnen', 'reihenfolge', 'kategorisieren',
    ]);
    const hoerUndTipp = lessonsOf('ep06')[0]?.miniGame;
    if (hoerUndTipp?.type !== 'hoerUndTipp') throw new Error('hoerUndTipp esperado en ep06-l1');
    expect(hoerUndTipp.items.filter((item) => item.answerKind === 'spelling').map((item) => item.answer)).toContain('Weber');
    expect(hoerUndTipp.items.find((item) => item.answerKind === 'phoneNumber')).toMatchObject({ answer: '04 78 12 34 56', challengeOnly: true });
  });

  it('loads every accepted Katrins Satz variant of the script; the spelling of «Weber» is judged against its reference', () => {
    const acceptedAnswerCounts = allLessons.map((lesson) =>
      lesson.speaking.flatMap((exercise) => (exercise.type === 'katrinsSatz' ? [exercise.acceptedAnswers.length] : [])).join(','),
    );
    expect(acceptedAnswerCounts).toEqual(['3', '3', '4', '2', '2', '2', '3', '3', '3', '3', '3', '3', '1', '3', '3', '3']);
    const katrinsSatzExercises = allLessons.flatMap((lesson) => lesson.speaking.filter((exercise) => exercise.type === 'katrinsSatz'));
    const referenceExercises = katrinsSatzExercises.filter((exercise) => exercise.evaluation === 'reference');
    expect(referenceExercises.map((exercise) => [exercise.id, exercise.acceptedAnswers])).toEqual([['ep06-l1/weber-buchstabieren', ['Double V, E, B, E, R.']]]);
  });

  it('the formal e-mail of episode 6 lesson 4 sends writing criteria (greeting and closing) to /assess-writing', () => {
    const writingCriteria = allLessons.flatMap((lesson) => (lesson.schreiben?.writingCriteria ? [[lesson.id, lesson.schreiben.writingCriteria]] : []));
    expect(writingCriteria).toEqual([['ep06-l4', expect.stringMatching(/Monsieur.*Cordialement.*Salut.*Bisous/)]]);
  });

  it('plays the voicemails of episode 6 lesson 2 through the phone, but not Katrin', () => {
    const dialogue = lessonsOf('ep06')[1]?.dialogue ?? [];
    const phoneSpeakers = dialogue.filter((dialogueLine) => dialogueLine.spoken.audioEffect === 'phone').map((dialogueLine) => dialogueLine.spoken.speakerId);
    expect(phoneSpeakers).toEqual(['annonce', 'nadia', 'garnier', 'garnier']);
    expect(dialogue.some((dialogueLine) => dialogueLine.spoken.speakerId === 'katrin' && dialogueLine.spoken.audioEffect)).toBe(false);
  });

  it('ends the season with Monsieur Garnier\'s e-mail and the season finale; only episode 6 has them', () => {
    const lastEpisode = draftById.get('ep06')?.episode;
    expect(lastEpisode?.epilogue).toMatchObject({ documentType: 'email', senderName: expect.stringContaining('Garnier') });
    expect(lastEpisode?.epilogue?.glossary.length).toBeGreaterThan(0);
    expect(lastEpisode?.seasonFinaleGerman).toContain('Staffel 1');
    for (const episodeId of ['ep03', 'ep04', 'ep05']) expect(draftById.get(episodeId)?.episode.epilogue).toBeUndefined();
  });

  it('every «Mit KI üben» prompt has the level gap and every closing lists what she can do now', () => {
    for (const episodeId of ['ep03', 'ep04', 'ep05', 'ep06']) {
      const episode = draftById.get(episodeId)?.episode;
      expect(episode?.aiPractice.promptGerman).toContain('[dein Niveau]');
      expect(episode?.closingCanDoGerman.length).toBeGreaterThanOrEqual(3);
    }
  });
});
