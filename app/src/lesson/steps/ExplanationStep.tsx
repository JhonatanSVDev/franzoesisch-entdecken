import type { Lesson } from '@franzoesisch/content-schema';
import { Text } from '../../ui/AppText';
import { germanTexts } from '../../i18n/de';
import { Card, Heading, SectionHeader } from '../../ui/Screen';
import { GapChoiceExercise } from '../components/GapChoiceExercise';
import { parseLightMarkdown } from '../lightMarkdown';
import { createThemedStyles } from '../../ui/ThemeContext';

/** Kurz erklärt (PRD 4.4): one idea, in German, with French examples in italics; then «Kurz geübt», two quick gap items. */
export function ExplanationStep({ lesson }: { lesson: Lesson }) {
  const explanationStyles = useExplanationStyles();
  const paragraphs = parseLightMarkdown(lesson.microExplanation.bodyGerman);
  return (
    <>
      <Heading>{germanTexts.lesson.explanationTitle}</Heading>
      <Card>
        <Text accessibilityRole="header" style={explanationStyles.title}>
          {lesson.microExplanation.titleGerman}
        </Text>
        {paragraphs.map((paragraphRuns, paragraphIndex) => (
          <Text key={paragraphIndex} style={explanationStyles.paragraph}>
            {paragraphRuns.map((textRun, runIndex) => (
              <Text key={runIndex} style={[textRun.isBold && explanationStyles.bold, textRun.isItalic && explanationStyles.italic]}>
                {textRun.text}
              </Text>
            ))}
          </Text>
        ))}
      </Card>
      {lesson.kurzGeuebt.length > 0 ? (
        <>
          <SectionHeader iconName="create-outline">{germanTexts.lesson.kurzGeuebtTitle}</SectionHeader>
          {lesson.kurzGeuebt.map((gapExercise) => (
            <GapChoiceExercise key={gapExercise.id} gapExercise={gapExercise} />
          ))}
        </>
      ) : null}
    </>
  );
}

const useExplanationStyles = createThemedStyles((appColors) => ({
  title: { fontSize: 21, fontWeight: '700', color: appColors.text },
  paragraph: { fontSize: 18, lineHeight: 27, color: appColors.text },
  bold: { fontWeight: '700' },
  italic: { fontStyle: 'italic', color: appColors.masculine },
}));
