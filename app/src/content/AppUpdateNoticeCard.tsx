/**
 * New-APK notice (PRD 6.6) with step-by-step German instructions. The required notice cannot be
 * hidden; the optional one can be hidden for that version («Später»).
 */
import { useState } from 'react';
import { Linking, View } from 'react-native';
import { germanTexts } from '../i18n/de';
import { recordAppError } from '../persistence/errorLogRepository';
import { useSettings } from '../settings/SettingsContext';
import { ActionButton, ButtonRow } from '../ui/ActionButton';
import { Text } from '../ui/AppText';
import { BodyText } from '../ui/Screen';
import type { AppUpdateNotice } from './appUpdate';
import { ReleaseNotesList } from './ReleaseNotesList';
import { createThemedStyles } from '../ui/ThemeContext';

const text = germanTexts.appUpdate;

export function AppUpdateNoticeCard({ appUpdateNotice }: { appUpdateNotice: AppUpdateNotice }) {
  const noticeStyles = useNoticeStyles();
  const { updateSetting } = useSettings();
  const [hasOpenFailed, setHasOpenFailed] = useState(false);
  if (appUpdateNotice.kind === 'none') return null;
  const isRequired = appUpdateNotice.kind === 'required';
  const { downloadUrl, newVersion, releaseNotes } = appUpdateNotice;

  function openDownload() {
    if (!downloadUrl) return;
    setHasOpenFailed(false);
    Linking.openURL(downloadUrl).catch((openError: unknown) => {
      recordAppError('appUpdate', openError);
      setHasOpenFailed(true);
    });
  }

  return (
    <View style={noticeStyles.card} accessibilityRole="summary">
      <Text accessibilityRole="header" style={noticeStyles.title}>
        {`ⓘ  ${isRequired ? text.requiredTitle(newVersion) : text.optionalTitle(newVersion)}`}
      </Text>
      <BodyText>{isRequired ? text.requiredExplanation : text.optionalExplanation}</BodyText>
      <ReleaseNotesList releaseNotes={releaseNotes} />
      {downloadUrl ? (
        <>
          <BodyText>{text.stepsTitle}</BodyText>
          {text.steps.map((stepText) => (
            <BodyText key={stepText}>{stepText}</BodyText>
          ))}
        </>
      ) : (
        <BodyText>{text.noDownloadLink}</BodyText>
      )}
      {hasOpenFailed ? <BodyText>{text.openFailed}</BodyText> : null}
      <ButtonRow>
        {downloadUrl ? <ActionButton buttonLabel={text.download} iconName="download" isHighlighted onPress={openDownload} /> : null}
        {!isRequired ? <ActionButton buttonLabel={text.later} iconName="time-outline" onPress={() => updateSetting('dismissedAppVersion', newVersion)} /> : null}
      </ButtonRow>
    </View>
  );
}

const useNoticeStyles = createThemedStyles((appColors) => ({
  card: {
    backgroundColor: appColors.feedbackBackground,
    borderRadius: 16,
    padding: 16,
    gap: 10,
    borderWidth: 2,
    borderColor: appColors.primary,
  },
  title: { fontSize: 19, lineHeight: 26, fontWeight: '700', color: appColors.text },
}));
