import type { ReactNode } from 'react';
import type { Lesson } from '@franzoesisch/content-schema';
import { Text } from '../../ui/AppText';
import { Card } from '../../ui/Screen';
import { createThemedStyles } from '../../ui/ThemeContext';
import { LightMarkdownText } from './LightMarkdownText';

/** The «Kurz erklärt» card: title and light markdown (**bold**, *French examples*, lists, tables) — lesson and «Meine Grammatik». */
export function ExplanationCard({ microExplanation, children }: { microExplanation: Lesson['microExplanation']; children?: ReactNode }) {
  const explanationStyles = useExplanationStyles();
  return (
    <Card>
      <Text selectable accessibilityRole="header" style={explanationStyles.title}>
        {microExplanation.titleGerman}
      </Text>
      <LightMarkdownText markdownText={microExplanation.bodyGerman} />
      {children}
    </Card>
  );
}

const useExplanationStyles = createThemedStyles((appColors) => ({
  title: { fontSize: 21, fontWeight: '700', color: appColors.text },
}));
