import type { SpokenSentence } from '@franzoesisch/content-schema';
import { germanTexts } from '../i18n/de';
import { useSpokenSentencePlayer } from '../audio/useSpokenSentencePlayer';
import { ActionButton, ButtonRow } from './ActionButton';

/** «Anhören» and «Langsam anhören» for one prepared sentence. */
export function ListenButtons({ spokenSentence, normalLabel = germanTexts.audio.listen }: { spokenSentence: SpokenSentence; normalLabel?: string }) {
  const playSpokenSentence = useSpokenSentencePlayer();
  return (
    <ButtonRow>
      <ActionButton buttonLabel={normalLabel} iconName="volume-high" onPress={() => void playSpokenSentence(spokenSentence, 'normal')} />
      <ActionButton buttonLabel={germanTexts.audio.listenSlowly} iconName="hourglass-outline" onPress={() => void playSpokenSentence(spokenSentence, 'slow')} />
    </ButtonRow>
  );
}
