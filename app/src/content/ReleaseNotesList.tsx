/** The changes of one or more app versions: a heading per version and one line per change. */
import type { ReleaseNote } from '@franzoesisch/content-schema';
import { View } from 'react-native';
import { germanTexts } from '../i18n/de';
import { Text } from '../ui/AppText';
import { BodyText } from '../ui/Screen';
import { createThemedStyles } from '../ui/ThemeContext';

export function ReleaseNotesList({ releaseNotes }: { releaseNotes: readonly ReleaseNote[] }) {
  const listStyles = useListStyles();
  return releaseNotes.map(({ version, changes }) => (
    <View key={version} style={listStyles.version}>
      <Text accessibilityRole="header" style={listStyles.versionTitle}>
        {germanTexts.appUpdate.changesTitle(version)}
      </Text>
      {changes.map((change) => (
        <BodyText key={change}>{`•  ${change}`}</BodyText>
      ))}
    </View>
  ));
}

const useListStyles = createThemedStyles((appColors) => ({
  version: { gap: 6 },
  versionTitle: { fontSize: 17, lineHeight: 24, fontWeight: '700', color: appColors.text },
}));
