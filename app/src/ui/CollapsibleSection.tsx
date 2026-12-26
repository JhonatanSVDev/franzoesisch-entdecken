/** A long list in chapters: only the title until she taps it, so a page never becomes one endless scroll. */
import { useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { AppIcon } from './AppIcon';
import { Text } from './AppText';
import { MINIMUM_TOUCH_SIZE } from './theme';
import { createThemedStyles, useAppColors } from './ThemeContext';

export function CollapsibleSection({
  title,
  detailText,
  isInitiallyOpen = false,
  children,
}: {
  title: string;
  /** Short addition next to the title («12 Wörter»). */
  detailText?: string;
  isInitiallyOpen?: boolean;
  children: ReactNode;
}) {
  const sectionStyles = useSectionStyles();
  const appColors = useAppColors();
  const [isOpen, setIsOpen] = useState(isInitiallyOpen);
  return (
    <View style={sectionStyles.section}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={detailText ? `${title}, ${detailText}` : title}
        accessibilityState={{ expanded: isOpen }}
        onPress={() => setIsOpen((wasOpen) => !wasOpen)}
        style={({ pressed }) => [sectionStyles.header, pressed && sectionStyles.pressedHeader]}
      >
        <View style={sectionStyles.headerTexts}>
          <Text style={sectionStyles.title}>{title}</Text>
          {detailText ? <Text style={sectionStyles.detail}>{detailText}</Text> : null}
        </View>
        <AppIcon iconName={isOpen ? 'chevron-up' : 'chevron-down'} iconSize={24} iconColor={appColors.primary} />
      </Pressable>
      {isOpen ? children : null}
    </View>
  );
}

const useSectionStyles = createThemedStyles((appColors) => ({
  section: { gap: 10 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: MINIMUM_TOUCH_SIZE,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: appColors.controlBorder,
    backgroundColor: appColors.heroBackground,
  },
  pressedHeader: { opacity: 0.82 },
  headerTexts: { flex: 1, gap: 2 },
  title: { fontSize: 19, fontWeight: '700', color: appColors.text },
  detail: { fontSize: 16, color: appColors.mutedText },
}));
