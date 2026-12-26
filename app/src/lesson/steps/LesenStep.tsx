import type { Lesen, Lesson } from '@franzoesisch/content-schema';
import { germanTexts } from '../../i18n/de';
import { NoticeText, SectionHeader } from '../../ui/Screen';
import { ComprehensionQuestions } from '../components/ComprehensionQuestions';
import { CulturalNoteCard } from '../components/CulturalNoteCard';
import { ReadingDocumentView } from '../components/ReadingDocumentView';

const text = germanTexts.lesson;

/**
 * Lesen (PRD 4.9, v6): a short real document styled by its type (see ReadingDocumentView), then the
 * questions and, if there is one, «Gut zu wissen».
 */
export function LesenStep({ lesson, onCompleted }: { lesson: Lesson; onCompleted: () => void }) {
  const lesen = lesson.lesen;
  if (!lesen) return null;
  return <LesenExercise key={lesson.id} lesen={lesen} onAllSolved={onCompleted} />;
}

/** Also used by the level test, which listens to the first answer of each question. */
export function LesenExercise({
  lesen,
  onQuestionAnswered,
  onAllSolved,
}: {
  lesen: Lesen;
  onQuestionAnswered?: (questionId: string, isFirstChoiceCorrect: boolean) => void;
  onAllSolved?: () => void;
}) {
  return (
    <>
      <ReadingDocumentView readingDocument={lesen} />
      {lesen.noteGerman ? <NoticeText>{lesen.noteGerman}</NoticeText> : null}
      <SectionHeader iconName="help-circle-outline">{text.lesenQuestionsTitle}</SectionHeader>
      <ComprehensionQuestions questions={lesen.questions} wrongAnswerHint={text.readAgainHint} onQuestionAnswered={onQuestionAnswered} onAllSolved={onAllSolved} />
      {lesen.culturalNoteGerman ? <CulturalNoteCard noteGerman={lesen.culturalNoteGerman} /> : null}
    </>
  );
}
