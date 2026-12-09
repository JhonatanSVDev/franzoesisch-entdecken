/**
 * Settings (PRD 5.4, 6.7, 9): text size, listening speed, translation, pace, daily reminder,
 * «Fehlerbericht senden», content and app versions. The hidden debug mode (7 taps on the version)
 * adds the test date, the progress reset and the debug panel.
 */
import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { Alert, Pressable, Share, View } from 'react-native';
import { formatMegabytes } from '../src/content/appUpdate';
import type { ContentSyncResult } from '../src/content/contentSync';
import { useContent, type CheckForNewContentOptions } from '../src/content/ContentContext';
import { DebugPanel } from '../src/debug/DebugPanel';
import { DifficultyChooser } from '../src/difficulty/DifficultyChooser';
import { describeDevice } from '../src/errors/deviceDescription';
import { buildErrorReportText, MAXIMUM_REPORTED_ERRORS } from '../src/errors/errorReport';
import { germanTexts } from '../src/i18n/de';
import { useLessonProgress } from '../src/lesson/LessonProgressContext';
import { useMarkingsLegend } from '../src/markings/MarkingsLegend';
import { appVersionText, readRecentErrors, recordAppError } from '../src/persistence/errorLogRepository';
import type { AppSettings } from '../src/persistence/settingsRepository';
import { requestReminderPermission } from '../src/reminder/dailyReminder';
import { formatReminderTime, shiftReminderMinutes } from '../src/reminder/reminderTime';
import { useSettings } from '../src/settings/SettingsContext';
import { ActionButton, ButtonRow } from '../src/ui/ActionButton';
import { Text } from '../src/ui/AppText';
import { BodyText, Card, Screen, SectionHeader } from '../src/ui/Screen';
import { MINIMUM_TOUCH_SIZE } from '../src/ui/theme';
import { createThemedStyles } from '../src/ui/ThemeContext';

const text = germanTexts.settings;
const TAPS_TO_TOGGLE_DEBUG_MODE = 7;
const TAP_SERIES_TIMEOUT_MILLISECONDS = 3000;


/** One choice out of a few; the chosen one is marked with ✓ (never colour alone). */
function OptionChoice<OptionValue extends string>({
  optionLabels,
  chosenValue,
  onChoose,
}: {
  optionLabels: Record<OptionValue, string>;
  chosenValue: OptionValue;
  onChoose: (optionValue: OptionValue) => void;
}) {
  return (
    <ButtonRow>
      {(Object.keys(optionLabels) as OptionValue[]).map((optionValue) => (
        <ActionButton
          key={optionValue}
          buttonLabel={optionValue === chosenValue ? `✓ ${optionLabels[optionValue]}` : optionLabels[optionValue]}
          isHighlighted={optionValue === chosenValue}
          isSelected={optionValue === chosenValue}
          onPress={() => onChoose(optionValue)}
        />
      ))}
    </ButtonRow>
  );
}

function describeSyncResult(syncResult: ContentSyncResult): string {
  switch (syncResult.outcome) {
    case 'updated':
      return text.contentUpdated;
    case 'upToDate':
      return text.contentUpToDate;
    case 'waitingForWifi':
      return text.contentWaitingForWifi(formatMegabytes(syncResult.pendingBytes));
    case 'appUpdateRequired':
      return text.contentNeedsAppUpdate;
    case 'offline':
      return text.contentOffline;
    default:
      return germanTexts.content.downloadFailed;
  }
}

function OnOffRow({ labelText, isOn, onToggle }: { labelText: string; isOn: boolean; onToggle: () => void }) {
  const settingsStyles = useSettingsStyles();
  return (
    <View style={settingsStyles.row}>
      <Text style={settingsStyles.label}>{labelText}</Text>
      <ActionButton
        buttonLabel={isOn ? text.on : text.off}
        iconName={isOn ? 'toggle' : 'toggle-outline'}
        accessibilityLabel={`${labelText}: ${isOn ? text.on : text.off}`}
        isHighlighted={isOn}
        isSelected={isOn}
        onPress={onToggle}
      />
    </View>
  );
}

export default function SettingsScreen() {
  const settingsStyles = useSettingsStyles();
  const { appSettings, updateSetting } = useSettings();
  const { openMarkingsLegend } = useMarkingsLegend();
  const { loadState, checkForNewContent } = useContent();
  const { resetAllProgress } = useLessonProgress();
  const [contentMessage, setContentMessage] = useState<string | null>(null);
  const [isWaitingForWifi, setIsWaitingForWifi] = useState(false);
  const [isCheckingContent, setIsCheckingContent] = useState(false);
  const [reminderMessage, setReminderMessage] = useState<string | null>(null);
  const [errorReportMessage, setErrorReportMessage] = useState<string | null>(null);
  const [versionTapCount, setVersionTapCount] = useState(0);
  const lastVersionTapRef = useRef(0);

  const contentVersion = loadState.status === 'ready' ? loadState.library.contentVersion : null;
  const hasPlacementTest = loadState.status === 'ready' && loadState.library.placementTest !== null;
  const router = useRouter();

  /** Hidden debug mode: tap the version 7 times within a few seconds. */
  function handleVersionTap() {
    const now = Date.now();
    const tapCount = now - lastVersionTapRef.current > TAP_SERIES_TIMEOUT_MILLISECONDS ? 1 : versionTapCount + 1;
    lastVersionTapRef.current = now;
    if (tapCount >= TAPS_TO_TOGGLE_DEBUG_MODE) {
      updateSetting('isDebugModeEnabled', !appSettings.isDebugModeEnabled);
      setVersionTapCount(0);
      return;
    }
    setVersionTapCount(tapCount);
  }

  async function handleCheckForContent(checkOptions?: CheckForNewContentOptions) {
    setIsCheckingContent(true);
    setContentMessage(null);
    const syncResult = await checkForNewContent(checkOptions);
    setIsCheckingContent(false);
    setIsWaitingForWifi(syncResult.outcome === 'waitingForWifi');
    setContentMessage(describeSyncResult(syncResult));
  }

  /** PRD 9: before Android asks, the app explains in German what the permission is for. */
  function handleReminderToggle() {
    setReminderMessage(null);
    if (appSettings.isDailyReminderEnabled) {
      updateSetting('isDailyReminderEnabled', false);
      return;
    }
    Alert.alert(text.reminderPermissionTitle, text.reminderPermissionMessage, [
      { text: text.cancel, style: 'cancel' },
      {
        text: text.reminderPermissionContinue,
        onPress: () => {
          requestReminderPermission()
            .then((isGranted) => {
              if (isGranted) updateSetting('isDailyReminderEnabled', true);
              else setReminderMessage(text.reminderPermissionDenied);
            })
            .catch((permissionError: unknown) => {
              recordAppError('reminder', permissionError);
              setReminderMessage(text.reminderPermissionDenied);
            });
        },
      },
    ]);
  }

  async function handleSendErrorReport() {
    setErrorReportMessage(null);
    try {
      const recentErrors = await readRecentErrors(MAXIMUM_REPORTED_ERRORS);
      const reportText = buildErrorReportText(recentErrors, {
        appVersion: appVersionText(),
        contentVersion,
        deviceDescription: describeDevice(),
        generatedAt: new Date(),
      });
      await Share.share({ message: reportText, title: text.sendErrorReport });
    } catch (reportError) {
      recordAppError('errorReport', reportError);
      setErrorReportMessage(text.errorReportFailed);
    }
  }

  function confirmResetProgress() {
    Alert.alert(text.resetProgressConfirmTitle, text.resetProgressConfirmMessage, [
      { text: text.cancel, style: 'cancel' },
      {
        text: text.confirm,
        style: 'destructive',
        onPress: () => {
          void resetAllProgress();
          // The level test starts over too (its results are deleted with the progress).
          updateSetting('placementOfferState', 'open');
          updateSetting('learnerLevel', '');
          updateSetting('startEpisodeId', '');
        },
      },
    ]);
  }

  const chooseSetting =
    <SettingKey extends keyof AppSettings>(settingKey: SettingKey) =>
    (settingValue: AppSettings[SettingKey]) =>
      updateSetting(settingKey, settingValue);

  return (
    <Screen>
      <Card>
        <SectionHeader iconName="text">{text.sectionText}</SectionHeader>
        <Text style={settingsStyles.label}>{text.fontSize}</Text>
        <OptionChoice optionLabels={text.fontSizeLevels} chosenValue={appSettings.fontSizeLevel} onChoose={chooseSetting('fontSizeLevel')} />
        <BodyText isMuted>{text.fontSizeExample}</BodyText>
        <OnOffRow labelText={text.darkTheme} isOn={appSettings.isDarkThemeEnabled} onToggle={() => updateSetting('isDarkThemeEnabled', !appSettings.isDarkThemeEnabled)} />
        <BodyText isMuted>{text.darkThemeHint}</BodyText>
      </Card>

      <Card>
        <SectionHeader iconName="headset">{text.sectionListening}</SectionHeader>
        <Text style={settingsStyles.label}>{text.listeningSpeed}</Text>
        <OptionChoice optionLabels={text.listeningSpeeds} chosenValue={appSettings.listeningSpeed} onChoose={chooseSetting('listeningSpeed')} />
        <BodyText isMuted>{text.listeningSpeedHint}</BodyText>
        <OnOffRow
          labelText={text.showTranslationByDefault}
          isOn={appSettings.showTranslationByDefault}
          onToggle={() => updateSetting('showTranslationByDefault', !appSettings.showTranslationByDefault)}
        />
      </Card>

      <Card>
        <SectionHeader iconName="school">{text.sectionLearning}</SectionHeader>
        <Text style={settingsStyles.label}>{text.learningPace}</Text>
        <OptionChoice optionLabels={text.learningPaces} chosenValue={appSettings.learningPace} onChoose={chooseSetting('learningPace')} />
        <BodyText isMuted>{text.learningPaceHint}</BodyText>
        <Text style={settingsStyles.label}>{germanTexts.difficulty.settingsTitle}</Text>
        <DifficultyChooser
          chosenMode={appSettings.difficultyMode}
          onChoose={(difficultyMode) => {
            updateSetting('difficultyMode', difficultyMode);
            // A fresh start for the soft auto-adjust: only lessons after this change count.
            updateSetting('difficultyRunsCountedAfter', new Date().toISOString());
          }}
        />
        <BodyText isMuted>{germanTexts.difficulty.settingsHint}</BodyText>
        {hasPlacementTest ? (
          <>
            <BodyText>
              {appSettings.learnerLevel ? germanTexts.placement.settingsLevel(germanTexts.levelLabels[appSettings.learnerLevel]) : germanTexts.placement.settingsNoLevel}
            </BodyText>
            <ActionButton buttonLabel={germanTexts.placement.settingsButton} iconName="compass" onPress={() => router.push('/placement')} />
          </>
        ) : null}
      </Card>

      <Card>
        <SectionHeader iconName="notifications">{text.sectionReminder}</SectionHeader>
        <OnOffRow labelText={text.dailyReminder} isOn={appSettings.isDailyReminderEnabled} onToggle={handleReminderToggle} />
        {appSettings.isDailyReminderEnabled ? (
          <>
            <Text style={settingsStyles.label}>{text.reminderTime(formatReminderTime(appSettings.dailyReminderMinutes))}</Text>
            <ButtonRow>
              <ActionButton buttonLabel={text.reminderEarlier} iconName="remove-circle-outline" onPress={() => updateSetting('dailyReminderMinutes', shiftReminderMinutes(appSettings.dailyReminderMinutes, -1))} />
              <ActionButton buttonLabel={text.reminderLater} iconName="add-circle-outline" onPress={() => updateSetting('dailyReminderMinutes', shiftReminderMinutes(appSettings.dailyReminderMinutes, 1))} />
            </ButtonRow>
          </>
        ) : null}
        {reminderMessage ? <BodyText isMuted>{reminderMessage}</BodyText> : null}
      </Card>

      <Card>
        <SectionHeader iconName="color-palette">{text.sectionMarkings}</SectionHeader>
        <BodyText isMuted>{text.markingsHint}</BodyText>
        <ActionButton buttonLabel={germanTexts.markings.openLegend} iconName="help-circle-outline" onPress={openMarkingsLegend} />
      </Card>

      <Card>
        <SectionHeader iconName="help-buoy">{text.sectionHelp}</SectionHeader>
        <ActionButton buttonLabel={text.sendErrorReport} iconName="mail" onPress={() => void handleSendErrorReport()} />
        <BodyText isMuted>{text.errorReportHint}</BodyText>
        {errorReportMessage ? <BodyText isMuted>{errorReportMessage}</BodyText> : null}
      </Card>

      <Card>
        <SectionHeader iconName="information-circle">{text.sectionAbout}</SectionHeader>
        <ActionButton buttonLabel={text.checkForContent} iconName="cloud-download" isBusy={isCheckingContent} onPress={() => void handleCheckForContent()} />
        {contentMessage ? <BodyText isMuted>{contentMessage}</BodyText> : null}
        {isWaitingForWifi && !isCheckingContent ? (
          <ActionButton
            buttonLabel={germanTexts.content.loadAnyway}
            iconName="cellular"
            accessibilityHint={germanTexts.content.loadAnywayHint}
            onPress={() => void handleCheckForContent({ ignoreWifiOnly: true })}
          />
        ) : null}
        <OnOffRow
          labelText={text.wifiOnlyDownload}
          isOn={appSettings.isWifiOnlyDownloadEnabled}
          onToggle={() => updateSetting('isWifiOnlyDownloadEnabled', !appSettings.isWifiOnlyDownloadEnabled)}
        />
        <BodyText isMuted>{text.wifiOnlyDownloadHint}</BodyText>
        <Text style={settingsStyles.label}>{`${text.contentVersionLabel}: ${contentVersion ?? '—'}`}</Text>
        <Pressable accessibilityRole="text" onPress={handleVersionTap} style={settingsStyles.versionRow}>
          <Text style={settingsStyles.label}>{`${text.appVersionLabel}: ${appVersionText()}`}</Text>
        </Pressable>
        {versionTapCount >= 3 ? <BodyText isMuted>{text.debugTapsRemaining(TAPS_TO_TOGGLE_DEBUG_MODE - versionTapCount)}</BodyText> : null}
        {appSettings.isDebugModeEnabled ? <BodyText isMuted>{text.debugEnabled}</BodyText> : null}
      </Card>

      {appSettings.isDebugModeEnabled ? (
        <>
          <Card>
            <Text style={settingsStyles.label}>{text.debugDayOffset(appSettings.debugDayOffset)}</Text>
            <ButtonRow>
              <ActionButton buttonLabel={text.debugNextDay} iconName="calendar" onPress={() => updateSetting('debugDayOffset', Math.min(365, appSettings.debugDayOffset + 1))} />
              <ActionButton buttonLabel={text.debugResetDay} iconName="today" onPress={() => updateSetting('debugDayOffset', 0)} />
            </ButtonRow>
          </Card>
          <ActionButton buttonLabel={text.resetProgress} iconName="trash" onPress={confirmResetProgress} />
          <DebugPanel />
        </>
      ) : null}
    </Screen>
  );
}

const useSettingsStyles = createThemedStyles((appColors) => ({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  label: { fontSize: 18, color: appColors.text, flexShrink: 1 },
  versionRow: { minHeight: MINIMUM_TOUCH_SIZE, justifyContent: 'center' },
}));
