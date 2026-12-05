import type { Lesson } from '@franzoesisch/content-schema';
import { useState } from 'react';
import { Text } from '../../ui/AppText';
import { germanTexts } from '../../i18n/de';
import { ActionButton } from '../../ui/ActionButton';
import { ListenButtons } from '../../ui/ListenButtons';
import { BodyText, Card, Heading, QuestionText } from '../../ui/Screen';
import { createThemedStyles } from '../../ui/ThemeContext';

const text = germanTexts.lesson;

/** Schreiben (PRD 4.10): a short message she would really write. */
export function SchreibenStep({ lesson }: { lesson: Lesson }) {
  const schreibenStyles = useSchreibenStyles();
  const [isModelAnswerVisible, setIsModelAnswerVisible] = useState(false);
  const schreiben = lesson.schreiben;
  if (!schreiben) return null;
  return (
    <>
      <Heading>{schreiben.titleGerman}</Heading>
      {schreiben.introGerman ? <BodyText>{schreiben.introGerman}</BodyText> : null}
      {schreiben.receivedMessage ? (
        <Card>
          <Text style={schreibenStyles.sender}>{schreiben.receivedMessage.senderName}</Text>
          <Text style={schreibenStyles.message} accessibilityLanguage="fr-FR">
            {schreiben.receivedMessage.spoken.sentence.cleanText}
          </Text>
          <ListenButtons spokenSentence={schreiben.receivedMessage.spoken} />
        </Card>
      ) : null}
      <QuestionText>{schreiben.taskGerman}</QuestionText>
      {isModelAnswerVisible ? (
        <Card>
          <Text style={schreibenStyles.sender}>{text.modelAnswerLabel}</Text>
          {schreiben.modelAnswers.map((modelAnswer) => (
            <Text key={modelAnswer} style={schreibenStyles.message} accessibilityLanguage="fr-FR">
              {modelAnswer}
            </Text>
          ))}
        </Card>
      ) : (
        <ActionButton buttonLabel={text.showModelAnswer} iconName="eye-outline" onPress={() => setIsModelAnswerVisible(true)} />
      )}
    </>
  );
}

const useSchreibenStyles = createThemedStyles((appColors) => ({
  sender: { fontSize: 18, fontWeight: '700', color: appColors.mutedText },
  message: { fontSize: 20, lineHeight: 29, color: appColors.text },
}));
