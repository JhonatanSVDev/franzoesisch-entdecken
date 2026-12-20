/**
 * Scripts for the native reviewer (docs/guiones-revision-epXX-YY.md): the whole French text of the chosen
 * episodes, lesson by lesson, as the learner reads and hears it (without the pronunciation marks), every
 * sentence with a code to cite it in the answers: «E9-L2-D5» = Episode 9, Lesson 2, dialogue, line 5;
 * «E9-L2-T12» = other French text 12 of that lesson (vocabulary, exercises, documents, model answers).
 * German texts are left out, except the translation of each dialogue line (in italics, for reference).
 * Pure: the caller reads the files (content/scripts/review-scripts.ts).
 */
import { parse } from 'yaml';
import { parseMarkup, MarkupError } from './markup/parseMarkup';

export interface ReviewScriptEpisodeSource {
  /** 9 for ep09. */
  episodeNumber: number;
  episodeSourceText: string;
  /** In the order of `lessonFiles` in episode.yaml. */
  lessonSourceTexts: string[];
}

interface FrenchTextGroup {
  heading: string;
  /** One entry per code; a text with line breaks is shown as a block. */
  texts: string[];
}

type YamlRecord = Record<string, unknown>;

const SPEAKER_PREFIX_PATTERN = /^@([a-z]+):\s*/;
const DEFAULT_SPEAKER_ID = 'narrator';

const isRecord = (value: unknown): value is YamlRecord => typeof value === 'object' && value !== null && !Array.isArray(value);
const recordsOf = (value: unknown): YamlRecord[] => (Array.isArray(value) ? value.filter(isRecord) : []);
const stringsOf = (value: unknown): string[] => (Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []);
const stringOf = (value: unknown): string | undefined => (typeof value === 'string' ? value : undefined);

/** «Je vai[s] êtr[e] en retar[d].» → «Je vais être en retard.», line by line; markup the compiler rejects is only unbracketed. */
export function withoutMarkup(markedText: string): string {
  return markedText
    .split('\n')
    .map((markedLine) => {
      try {
        return parseMarkup(markedLine).cleanText;
      } catch (thrownError) {
        if (!(thrownError instanceof MarkupError)) throw thrownError;
        return markedLine.replace(/\{[mf]:|[[\]{}‿]/g, (markCharacter) => (markCharacter === '‿' ? ' ' : ''));
      }
    })
    .join('\n')
    .trim();
}

function optionsSuffix(options: readonly string[]): string {
  return options.length > 0 ? ` (opciones: ${options.map(withoutMarkup).join(' · ')})` : '';
}

/** The French texts of a lesson after the dialogue, grouped as the learner meets them. */
function frenchTextGroupsOf(lesson: YamlRecord, speakerNameOf: (speakerId: string) => string): FrenchTextGroup[] {
  const vocabularyTexts = recordsOf(lesson.vocabulary).flatMap((entry) => [stringOf(entry.french), stringOf(entry.example)].filter((text): text is string => !!text));

  const speakingTexts = recordsOf(lesson.speaking).flatMap((exercise): string[] => {
    if (exercise.type === 'nachsprechen') return [stringOf(exercise.sentence) ?? ''];
    if (exercise.type === 'katrinsSatz') return [stringsOf(exercise.acceptedAnswers).map(withoutMarkup).join(' / ')];
    if (exercise.type === 'freieAntwort') {
      const speakerName = speakerNameOf(stringOf(exercise.speaker) ?? DEFAULT_SPEAKER_ID);
      return [`${speakerName}: ${withoutMarkup(stringOf(exercise.question) ?? '')}`, ...[stringOf(exercise.suggestedAnswer), ...stringsOf(exercise.validExamples)].filter((text): text is string => !!text)];
    }
    return [];
  });

  const shortExerciseTexts = recordsOf(lesson.kurzGeuebt).map((exercise) => `${withoutMarkup(stringOf(exercise.sentence) ?? '')}${optionsSuffix(stringsOf(exercise.options))}`);

  const readingTexts: string[] = [];
  if (isRecord(lesson.lesen)) {
    const reading = lesson.lesen;
    const document = stringOf(reading.document);
    if (document) readingTexts.push(document);
    if (isRecord(reading.groupChat)) {
      for (const chatMessage of recordsOf(reading.groupChat.messages)) readingTexts.push(`${stringOf(chatMessage.sender) ?? ''}:\n${stringOf(chatMessage.text) ?? ''}`);
    }
    for (const glossaryEntry of recordsOf(reading.glossary)) if (stringOf(glossaryEntry.french)) readingTexts.push(stringOf(glossaryEntry.french) as string);
  }

  const writingTexts: string[] = [];
  if (isRecord(lesson.schreiben)) {
    const writing = lesson.schreiben;
    if (isRecord(writing.receivedMessage) && stringOf(writing.receivedMessage.text)) {
      writingTexts.push(`${speakerNameOf(stringOf(writing.receivedMessage.from) ?? DEFAULT_SPEAKER_ID)}:\n${stringOf(writing.receivedMessage.text) as string}`);
    }
    if (isRecord(writing.form)) {
      const form = writing.form;
      for (const formText of [form.formTitle, form.groupName, form.subjectFieldLabel, form.titleFieldLabel, form.textFieldLabel].map(stringOf)) if (formText) writingTexts.push(formText);
      for (const fixedField of recordsOf(form.fixedFields)) writingTexts.push(`${stringOf(fixedField.label) ?? ''} : ${stringOf(fixedField.value) ?? ''}`);
    }
    writingTexts.push(...stringsOf(writing.modelAnswers), ...stringsOf(writing.helpBlocks));
  }

  const miniGameTexts: string[] = [];
  if (isRecord(lesson.miniGame)) {
    const miniGame = lesson.miniGame;
    for (const item of recordsOf(miniGame.items)) {
      const itemText = stringOf(item.prompt) ?? stringOf(item.audioText) ?? stringOf(item.text) ?? stringOf(item.answer);
      if (itemText) miniGameTexts.push(`${withoutMarkup(itemText)}${optionsSuffix(stringsOf(item.options))}`);
    }
    for (const pair of recordsOf(miniGame.pairs)) miniGameTexts.push(`${withoutMarkup(stringOf(pair.left) ?? '')} — ${withoutMarkup(stringOf(pair.right) ?? '')}`);
    miniGameTexts.push(...stringsOf(miniGame.sentencesInOrder));
    if (stringOf(miniGame.solution)) miniGameTexts.push(stringOf(miniGame.solution) as string);
  }

  return [
    { heading: 'Vocabulario', texts: vocabularyTexts },
    { heading: 'Hablar', texts: speakingTexts },
    { heading: 'Ejercicios con hueco', texts: shortExerciseTexts },
    { heading: 'Lesen (documento y palabras tocables)', texts: readingTexts },
    { heading: 'Schreiben (formulario, respuesta modelo y bloques de ayuda)', texts: writingTexts },
    { heading: 'Mini-juego', texts: miniGameTexts },
  ];
}

/** A list item; a text with line breaks goes below its code as an indented block. */
function renderCodedText(code: string, text: string): string[] {
  const cleanText = withoutMarkup(text);
  if (!cleanText.includes('\n')) return [`- \`${code}\` ${cleanText}`];
  return [`- \`${code}\``, '', ...cleanText.split('\n').map((textLine) => (textLine.trim() === '' ? '' : `      ${textLine}`)), ''];
}

function renderLesson(episodeNumber: number, lessonSourceText: string, speakerNameOf: (speakerId: string) => string): string[] {
  const lesson = parse(lessonSourceText) as YamlRecord;
  const lessonCode = `E${episodeNumber}-L${String(lesson.order ?? '?')}`;
  const lines: string[] = [`### ${lessonCode} · ${stringOf(lesson.titleGerman) ?? ''}`, ''];
  const sceneDescription = isRecord(lesson.scene) ? stringOf(lesson.scene.description) : undefined;
  if (sceneDescription) lines.push(`> Escena: ${sceneDescription}`, '');

  const dialogueLines = recordsOf(lesson.dialogue);
  if (dialogueLines.length > 0) {
    lines.push('**Diálogo**', '');
    dialogueLines.forEach((dialogueLine, lineIndex) => {
      const rawLine = stringOf(dialogueLine.line) ?? '';
      const speakerId = SPEAKER_PREFIX_PATTERN.exec(rawLine)?.[1] ?? DEFAULT_SPEAKER_ID;
      const phoneMark = dialogueLine.audioEffect === 'phone' ? ' (al teléfono)' : '';
      lines.push(`- \`${lessonCode}-D${lineIndex + 1}\` **${speakerNameOf(speakerId)}${phoneMark}:** ${withoutMarkup(rawLine.replace(SPEAKER_PREFIX_PATTERN, ''))}  `);
      const germanTranslation = stringOf(dialogueLine.german);
      if (germanTranslation) lines.push(`  *${germanTranslation}*`);
    });
    lines.push('');
  }

  lines.push('**Otros textos en francés**', '');
  let textNumber = 0;
  const shownTexts = new Set<string>();
  for (const textGroup of frenchTextGroupsOf(lesson, speakerNameOf)) {
    const newTexts = textGroup.texts.filter((text) => {
      const textKey = withoutMarkup(text);
      if (textKey === '' || shownTexts.has(textKey)) return false;
      shownTexts.add(textKey);
      return true;
    });
    if (newTexts.length === 0) continue;
    lines.push(`*${textGroup.heading}*`, '');
    for (const text of newTexts) {
      textNumber += 1;
      lines.push(...renderCodedText(`${lessonCode}-T${textNumber}`, text));
    }
    if (lines.at(-1) !== '') lines.push('');
  }
  return lines;
}

function renderEpilogue(episodeNumber: number, episode: YamlRecord): string[] {
  const epilogueDocuments = Array.isArray(episode.epilogue) ? recordsOf(episode.epilogue) : isRecord(episode.epilogue) ? [episode.epilogue] : [];
  const additionalDocuments = recordsOf(episode.additionalEpilogueDocuments);
  const documents = [...epilogueDocuments, ...additionalDocuments];
  if (documents.length === 0) return [];
  const lines: string[] = [`### E${episodeNumber} · Epílogo`, ''];
  documents.forEach((epilogueDocument, documentIndex) => {
    const senderName = stringOf(epilogueDocument.senderName);
    lines.push(`- \`E${episodeNumber}-EP${documentIndex + 1}\`${senderName ? ` De: ${senderName}` : ''}`, '');
    for (const textLine of withoutMarkup(stringOf(epilogueDocument.document) ?? '').split('\n')) lines.push(textLine.trim() === '' ? '' : `      ${textLine}`);
    lines.push('');
  });
  return lines;
}

export function renderReviewScripts(episodes: readonly ReviewScriptEpisodeSource[], characterNames: ReadonlyMap<string, string>): string {
  const speakerNameOf = (speakerId: string): string => characterNames.get(speakerId) ?? speakerId;
  const episodeNumbers = episodes.map((episode) => episode.episodeNumber);
  const rangeText = episodeNumbers.length > 1 ? `${episodeNumbers[0]}–${episodeNumbers.at(-1)}` : String(episodeNumbers[0] ?? '');
  const lines: string[] = [
    `# Guiones ${episodeNumbers.length > 1 ? 'de los Episodios' : 'del Episodio'} ${rangeText} para revisión nativa`,
    '',
    'Generado con `npm run content:review-scripts` a partir de los YAML de `content/episodes` (no edites este archivo a mano).',
    '',
    'Texto completo en francés, tal como lo ve y oye la alumna (sin las marcas de pronunciación). Cada frase lleva un código para citarla en las respuestas: `E9-L2-D5` = Episodio 9, Lección 2, diálogo, línea 5; `E9-L2-T12` = otro texto de esa lección; `E12-EP1` = epílogo. La traducción alemana del diálogo va en cursiva solo como referencia.',
    '',
    '**Qué revisar:** que el francés sea correcto y natural en contexto, que el registro (tu/vous) encaje con la situación y que los diálogos suenen a conversaciones reales en Lyon. No hace falta revisar el alemán.',
    '',
  ];
  for (const episodeSource of episodes) {
    const episode = parse(episodeSource.episodeSourceText) as YamlRecord;
    lines.push(`## Episodio ${episodeSource.episodeNumber} — ${stringOf(episode.titleFrench) ?? ''} (${stringOf(episode.titleGerman) ?? ''})`, '');
    for (const lessonSourceText of episodeSource.lessonSourceTexts) lines.push(...renderLesson(episodeSource.episodeNumber, lessonSourceText, speakerNameOf));
    lines.push(...renderEpilogue(episodeSource.episodeNumber, episode));
  }
  return `${lines.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd()}\n`;
}
