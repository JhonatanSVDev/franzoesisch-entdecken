/** «Mehr»: what is not needed every day — «Meine Grammatik», «Mit KI üben» and the settings. */
import { useRouter } from 'expo-router';
import { germanTexts } from '../../src/i18n/de';
import { ActionTile } from '../../src/ui/ActionTile';
import { Screen } from '../../src/ui/Screen';

const text = germanTexts.tabs;

export default function MoreScreen() {
  const router = useRouter();
  return (
    <Screen isAboveTabBar>
      <ActionTile tileLabel={germanTexts.library.grammarTitle} detailText={text.grammarDetail} iconName="school-outline" onPress={() => router.push('/grammar')} />
      <ActionTile tileLabel={germanTexts.aiPractice.title} detailText={text.aiPracticeDetail} iconName="sparkles" onPress={() => router.push('/ai-practice')} />
      <ActionTile tileLabel={germanTexts.settings.title} detailText={text.settingsDetail} iconName="settings-outline" onPress={() => router.push('/settings')} />
    </Screen>
  );
}
