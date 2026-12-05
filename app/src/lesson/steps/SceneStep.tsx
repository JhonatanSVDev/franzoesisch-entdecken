import type { Lesson } from '@franzoesisch/content-schema';
import { Image, View } from 'react-native';
import { Text } from '../../ui/AppText';
import { useContent } from '../../content/ContentContext';
import { germanTexts } from '../../i18n/de';
import { ActionButton } from '../../ui/ActionButton';
import { BodyText, Card, Heading } from '../../ui/Screen';
import { createThemedStyles } from '../../ui/ThemeContext';

const text = germanTexts.lesson;

/** Scene (PRD 4.2): one static illustration, the lesson title and its goal. */
export function SceneStep({ lesson, onStartChallenge }: { lesson: Lesson; onStartChallenge: (() => void) | null }) {
  const sceneStyles = useSceneStyles();
  const { resolveContentUri } = useContent();
  const imageUri = lesson.scene.imagePath ? resolveContentUri(lesson.scene.imagePath) : null;
  return (
    <>
      <Heading>{lesson.titleGerman}</Heading>
      {imageUri ? (
        <Image source={{ uri: imageUri }} style={sceneStyles.illustration} resizeMode="cover" accessibilityIgnoresInvertColors accessible={false} />
      ) : null}
      <Card>
        <Text style={sceneStyles.goalLabel}>{text.goalLabel}</Text>
        <BodyText>{lesson.goalGerman}</BodyText>
      </Card>
      {onStartChallenge ? (
        <View style={sceneStyles.challengeBox}>
          <BodyText isMuted>{text.challengeIntro}</BodyText>
          <ActionButton buttonLabel={text.alreadyKnowButton} iconName="flash" onPress={onStartChallenge} />
        </View>
      ) : null}
    </>
  );
}

const useSceneStyles = createThemedStyles((appColors) => ({
  illustration: { width: '100%', aspectRatio: 3 / 2, borderRadius: 16, backgroundColor: appColors.border },
  goalLabel: { fontSize: 16, fontWeight: '600', color: appColors.mutedText, textTransform: 'uppercase', letterSpacing: 0.5 },
  challengeBox: { gap: 8 },
}));
