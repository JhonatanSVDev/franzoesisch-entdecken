import type { ReactNode } from 'react';
import type { Lesson } from '@franzoesisch/content-schema';
import { Text } from '../../ui/AppText';
import { Card } from '../../ui/Screen';
import { createThemedStyles } from '../../ui/ThemeContext';
import { parseLightMarkdown } from '../lightMarkdown';

/** The «Kurz erklärt» card: title and paragraphs with **bold** and *French examples* (lesson and «Meine Grammatik»). */
export function ExplanationCard({ microExplanation, children }: { microExplanation: Lesson['microExplanation']; children?: ReactNode }) {
  const explanationStyles = useExplanationStyles();
  const paragraphs = parseLightMarkdown(microExplanation.bodyGerman);
  return (
    <Card>
      <Text accessibilityRole="header" style={explanationStyles.title}>
        {microExplanation.titleGerman}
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
      {children}
    </Card>
  );
}

const useExplanationStyles = createThemedStyles((appColors) => ({
  title: { fontSize: 21, fontWeight: '700', color: appColors.text },
  paragraph: { fontSize: 18, lineHeight: 27, color: appColors.text },
  bold: { fontWeight: '700' },
  italic: { fontStyle: 'italic', color: appColors.masculine },
}));
