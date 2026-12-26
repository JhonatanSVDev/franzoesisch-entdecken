/** Once after an update, on the home screen: what the new version (and the ones she skipped) brought. */
import { germanTexts } from '../i18n/de';
import { useSettings } from '../settings/SettingsContext';
import { ActionButton } from '../ui/ActionButton';
import { Card, SectionHeader } from '../ui/Screen';
import { useContent } from './ContentContext';
import { installedAppVersion } from './deviceState';
import { releaseNotesAfterUpdate } from './releaseNotes';
import { ReleaseNotesList } from './ReleaseNotesList';

const text = germanTexts.appUpdate;

export function UpdatedAppCard() {
  const { installedReleaseNotes } = useContent();
  const { appSettings, updateSetting } = useSettings();
  const releaseNotes = releaseNotesAfterUpdate(installedReleaseNotes, installedAppVersion(), appSettings.lastExplainedAppVersion);
  if (releaseNotes.length === 0) return null;
  return (
    <Card>
      <SectionHeader iconName="information-circle">{text.updatedTitle}</SectionHeader>
      <ReleaseNotesList releaseNotes={releaseNotes} />
      <ActionButton buttonLabel={text.updatedClose} iconName="checkmark" isHighlighted onPress={() => updateSetting('lastExplainedAppVersion', installedAppVersion())} />
    </Card>
  );
}
