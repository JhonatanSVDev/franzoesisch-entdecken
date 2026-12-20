/**
 * Schreiben forms (episodes 3–6): the text field sits inside what she would really fill in — a web
 * form with fields already filled, a restaurant review with stars, or a new e-mail with recipient and
 * subject. Season 2: a group chat (name and members), a greeting card or postcard (cream paper), a
 * diary page (margin line) and a speech. The input fields themselves come from SchreibenStep (children).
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

  if (form.kind === 'groupChat') {
    return (
      <View style={frameStyles.window}>
        <View style={frameStyles.titleBar}>
          <AppIcon iconName="people-circle-outline" iconSize={30} iconColor={appColors.primary} />
          <View style={frameStyles.titleTexts}>
            <Text style={frameStyles.titleBarText} accessibilityLanguage="fr-FR">
              {form.groupName}
            </Text>
            <Text style={frameStyles.headerLabel}>{text.groupMemberCount(form.memberCount)}</Text>
          </View>
        </View>
        <View style={frameStyles.body}>{children}</View>
      </View>
    );
  }

  if (form.kind === 'card') {
    const isPostcard = form.cardStyle === 'postcard';
    return (
      <View style={[frameStyles.cardPaper, isPostcard && frameStyles.postcardPaper]}>
        <View style={frameStyles.cardHeader}>
          <AppIcon iconName={isPostcard ? 'image-outline' : 'gift-outline'} iconSize={26} iconColor={appColors.cardInk} />
          <Text style={[frameStyles.cardTitle, frameStyles.titleTexts]}>{isPostcard ? text.postcardTitle : text.greetingCardTitle}</Text>
          {isPostcard ? (
            <View style={frameStyles.stamp}>
              <AppIcon iconName="mail-outline" iconSize={22} iconColor={appColors.cardInk} />
            </View>
          ) : null}
        </View>
        {children}
      </View>
    );
  }

  if (form.kind === 'diary') {
    return (
      <View style={frameStyles.diaryPage}>
        <View style={frameStyles.cardHeader}>
          <AppIcon iconName="book-outline" iconSize={26} iconColor={appColors.cardInk} />
          <Text style={frameStyles.cardTitle}>{text.diaryTitle}</Text>
        </View>
        {children}
      </View>
    );
  }

  if (form.kind === 'speech') {
    return (
      <View style={frameStyles.window}>
        <View style={frameStyles.titleBar}>
          <AppIcon iconName="megaphone-outline" iconSize={26} iconColor={appColors.primary} />
          <Text style={frameStyles.titleBarText}>{text.speechTitle}</Text>
        </View>
        <View style={frameStyles.body}>{children}</View>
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
  titleTexts: { flex: 1, gap: 2 },
  cardPaper: {
    borderRadius: 10,
    borderWidth: 2,
    borderColor: appColors.cardInk,
    backgroundColor: appColors.cardPaperBackground,
    padding: 14,
    gap: 8,
  },
  postcardPaper: { borderStyle: 'dashed' },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cardTitle: { fontFamily: 'serif', fontStyle: 'italic', fontSize: 20, fontWeight: '700', color: appColors.cardInk },
  stamp: { borderWidth: 1.5, borderColor: appColors.cardInk, borderStyle: 'dashed', borderRadius: 4, padding: 6 },
  diaryPage: {
    borderRadius: 6,
    borderWidth: 1,
    borderColor: appColors.border,
    borderLeftWidth: 4,
    borderLeftColor: appColors.feminine,
    backgroundColor: appColors.cardPaperBackground,
    padding: 14,
    gap: 8,
  },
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
