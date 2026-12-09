import { View } from 'react-native';
import { germanTexts } from '../../i18n/de';
import { AppIcon } from '../../ui/AppIcon';
import { Text } from '../../ui/AppText';
import { Card } from '../../ui/Screen';
import { createThemedStyles, useAppColors } from '../../ui/ThemeContext';
import { LightMarkdownText } from './LightMarkdownText';

/** «Gut zu wissen» (PRD v7.1): a short cultural note after the Lesen questions. */
export function CulturalNoteCard({ noteGerman }: { noteGerman: string }) {
  const noteStyles = useNoteStyles();
  const appColors = useAppColors();
  return (
    <Card>
      <View style={noteStyles.titleRow}>
        <AppIcon iconName="bulb-outline" iconSize={24} iconColor={appColors.primary} />
        <Text accessibilityRole="header" style={noteStyles.title}>
          {germanTexts.lesson.culturalNoteTitle}
        </Text>
      </View>
      <LightMarkdownText markdownText={noteGerman} />
    </Card>
  );
}

const useNoteStyles = createThemedStyles((appColors) => ({
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { fontSize: 20, fontWeight: '700', color: appColors.text },
}));
