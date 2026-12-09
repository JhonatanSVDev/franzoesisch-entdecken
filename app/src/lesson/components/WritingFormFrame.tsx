/**
 * Schreiben forms (episodes 3–6): the text field sits inside what she would really fill in — a web
 * form with fields already filled, a restaurant review with stars, or a new e-mail with recipient and
 * subject. The input fields themselves come from SchreibenStep (children).
 */
import type { WritingForm } from '@franzoesisch/content-schema';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { germanTexts } from '../../i18n/de';
import { AppIcon } from '../../ui/AppIcon';
import { Text } from '../../ui/AppText';
import { createThemedStyles, useAppColors } from '../../ui/ThemeContext';

const text = germanTexts.lesson;
const MAXIMUM_STARS = 5;

export function WritingFormFrame({ form, children }: { form: WritingForm; children: ReactNode }) {
  const frameStyles = useFrameStyles();
  const appColors = useAppColors();

  if (form.kind === 'formalEmail') {
    return (
      <View style={frameStyles.window}>
        <View style={frameStyles.titleBar}>
          <AppIcon iconName="mail-outline" iconSize={24} iconColor={appColors.primary} />
          <Text style={frameStyles.titleBarText}>{text.emailComposeTitle}</Text>
        </View>
        <View style={frameStyles.body}>
          <View style={frameStyles.headerField}>
            <Text style={frameStyles.headerLabel}>{text.emailToLabel}</Text>
            <Text style={frameStyles.headerValue}>{form.recipientName}</Text>
          </View>
          {children}
        </View>
      </View>
    );
  }

  if (form.kind === 'review') {
    return (
      <View style={frameStyles.window}>
        <View style={frameStyles.titleBar}>
          <AppIcon iconName="restaurant-outline" iconSize={24} iconColor={appColors.primary} />
          <Text style={frameStyles.titleBarText} accessibilityLanguage="fr-FR">
            {form.formTitle}
          </Text>
        </View>
        <View style={frameStyles.body}>
          <View style={frameStyles.stars} accessible accessibilityLabel={text.reviewStarsLabel(form.starCount)}>
            {Array.from({ length: MAXIMUM_STARS }, (_star, starIndex) => (
              <AppIcon key={starIndex} iconName={starIndex < form.starCount ? 'star' : 'star-outline'} iconSize={30} iconColor={appColors.accentEnd} />
            ))}
          </View>
          {children}
        </View>
      </View>
    );
  }

  return (
    <View style={frameStyles.window}>
      <View style={frameStyles.browserBar}>
        <AppIcon iconName="globe-outline" iconSize={22} iconColor={appColors.mutedText} />
        <View style={frameStyles.addressField}>
          <Text style={frameStyles.addressText} accessibilityLanguage="fr-FR" numberOfLines={2}>
            {form.formTitle}
          </Text>
        </View>
      </View>
      <View style={frameStyles.body}>
        {form.fixedFields.map((fixedField) => (
          <View key={fixedField.label} style={frameStyles.fixedField}>
            <Text style={frameStyles.headerLabel} accessibilityLanguage="fr-FR">
              {fixedField.label}
            </Text>
            <View style={frameStyles.filledBox}>
              <Text style={frameStyles.headerValue} accessibilityLanguage="fr-FR">
                {fixedField.value}
              </Text>
            </View>
          </View>
        ))}
        {children}
      </View>
    </View>
  );
}

const useFrameStyles = createThemedStyles((appColors) => ({
  window: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: appColors.controlBorder,
    backgroundColor: appColors.paperBackground,
    overflow: 'hidden',
  },
  titleBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
    backgroundColor: appColors.feedbackBackground,
    borderBottomWidth: 1,
    borderBottomColor: appColors.border,
  },
  titleBarText: { flex: 1, fontSize: 19, fontWeight: '800', color: appColors.text },
  browserBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    paddingHorizontal: 10,
    backgroundColor: appColors.feedbackBackground,
    borderBottomWidth: 1,
    borderBottomColor: appColors.border,
  },
  addressField: { flex: 1, backgroundColor: appColors.cardBackground, borderRadius: 18, paddingVertical: 6, paddingHorizontal: 12 },
  addressText: { fontSize: 17, fontWeight: '700', color: appColors.text },
  body: { padding: 14, gap: 8 },
  headerField: { flexDirection: 'row', alignItems: 'baseline', gap: 8, borderBottomWidth: 1, borderBottomColor: appColors.border, paddingBottom: 8 },
  headerLabel: { fontSize: 17, fontWeight: '700', color: appColors.mutedText },
  headerValue: { fontSize: 19, color: appColors.paperText },
  fixedField: { gap: 4 },
  filledBox: { borderRadius: 8, borderWidth: 1, borderColor: appColors.border, backgroundColor: appColors.feedbackBackground, paddingVertical: 10, paddingHorizontal: 12 },
  stars: { flexDirection: 'row', gap: 4 },
}));
