import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { Share, StyleSheet } from 'react-native';
import { Text } from '../src/ui/AppText';
import { useContentLibrary } from '../src/content/ContentContext';
import { germanTexts } from '../src/i18n/de';
import { ActionButton, ButtonRow } from '../src/ui/ActionButton';
import { BodyText, Card, Heading, Screen } from '../src/ui/Screen';
import { appColors } from '../src/ui/theme';

const text = germanTexts.aiPractice;

/** «Mit KI üben» (PRD 4.7): content, not an integration — the episode's prompt to copy or share. */
export default function AiPracticeScreen() {
  const contentLibrary = useContentLibrary();
  const [copiedEpisodeId, setCopiedEpisodeId] = useState<string | null>(null);

  return (
    <Screen>
      <Heading>{text.title}</Heading>
      <BodyText>{text.intro}</BodyText>
      {contentLibrary.episodes.map(({ episode }) => (
        <Card key={episode.id}>
          <Text style={aiStyles.episodeTitle}>{`${episode.titleFrench} – ${episode.titleGerman}`}</Text>
          <Text selectable style={aiStyles.prompt}>
            {episode.aiPractice.promptGerman}
          </Text>
          <ButtonRow>
            <ActionButton
              buttonLabel={copiedEpisodeId === episode.id ? text.copied : text.copyPrompt}
              onPress={() => {
                void Clipboard.setStringAsync(episode.aiPractice.promptGerman);
                setCopiedEpisodeId(episode.id);
              }}
            />
            <ActionButton buttonLabel={text.sharePrompt} onPress={() => void Share.share({ message: episode.aiPractice.promptGerman })} />
          </ButtonRow>
          <Text style={aiStyles.tipTitle}>{text.tipTitle}</Text>
          <BodyText>{episode.aiPractice.tipGerman}</BodyText>
        </Card>
      ))}
    </Screen>
  );
}

const aiStyles = StyleSheet.create({
  episodeTitle: { fontSize: 19, fontWeight: '700', color: appColors.text },
  prompt: { fontSize: 17, lineHeight: 25, color: appColors.text, backgroundColor: appColors.noticeBackground, padding: 12, borderRadius: 10 },
  tipTitle: { fontSize: 15, fontWeight: '700', color: appColors.mutedText },
});
