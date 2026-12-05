import type { Lesson } from '@franzoesisch/content-schema';
import { Text } from '../../ui/AppText';
import { germanTexts } from '../../i18n/de';
import { Card, Heading } from '../../ui/Screen';
import { parseLightMarkdown } from '../lightMarkdown';
import { createThemedStyles } from '../../ui/ThemeContext';

/** Micro explanation (PRD 4.4): one idea, in German, with French examples in italics. */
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
    </>
  );
}

const useExplanationStyles = createThemedStyles((appColors) => ({
  title: { fontSize: 21, fontWeight: '700', color: appColors.text },
  paragraph: { fontSize: 18, lineHeight: 27, color: appColors.text },
  bold: { fontWeight: '700' },
  italic: { fontStyle: 'italic', color: appColors.masculine },
}));
