/** «Schnellcheck» between the word cards and the dialogue (PRD v7 §4.12: never two passive screens in a row). */
import { useMemo } from 'react';
import { germanTexts } from '../../i18n/de';
import { BodyText, Heading } from '../../ui/Screen';
import { ComprehensionQuestions } from '../components/ComprehensionQuestions';
import type { QuickCheckItem } from '../quickCheck';

const text = germanTexts.lesson;

export function QuickCheckStep({ items, onCompleted }: { items: readonly QuickCheckItem[]; onCompleted: () => void }) {
  const questions = useMemo(() => items.map((item) => item.question), [items]);
  const spokenSentenceByQuestionId = useMemo(() => new Map(items.map((item) => [item.question.id, item.term])), [items]);
  return (
    <>
      <Heading>{text.quickCheckTitle}</Heading>
      <BodyText>{text.quickCheckIntro}</BodyText>
      <ComprehensionQuestions questions={questions} wrongAnswerHint={text.quickCheckWrongHint} spokenSentenceByQuestionId={spokenSentenceByQuestionId} onAllSolved={onCompleted} />
    </>
  );
}
