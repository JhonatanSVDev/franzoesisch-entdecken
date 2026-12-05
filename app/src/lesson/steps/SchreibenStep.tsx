import type { Lesson } from '@franzoesisch/content-schema';
import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { DebugTranslation } from '../../debug/DebugTranslation';
import { germanTexts } from '../../i18n/de';
import { useFontScale } from '../../settings/SettingsContext';
import { ActionButton, ButtonRow } from '../../ui/ActionButton';
import { Text } from '../../ui/AppText';
import { FeedbackPanel } from '../../ui/FeedbackPanel';
import { ListenButtons } from '../../ui/ListenButtons';
import { BodyText, Card, Heading, NoticeText, QuestionText } from '../../ui/Screen';
import { MINIMUM_TOUCH_SIZE } from '../../ui/theme';
import { createThemedStyles, useAppColors } from '../../ui/ThemeContext';
import { MessageBubble } from '../components/MessageBubble';
import { useWritingCheck } from '../useWritingCheck';
import { isWritingEditable } from '../writingCheck';
import {
  hasWrittenSomething,
  insertCharacterAtSelection,
  insertWordAtSelection,
  MAXIMUM_WRITING_CHARACTERS,
  WRITING_ACCENT_CHARACTERS,
  type TextAfterInsertion,
  type TextSelection,
} from '../writingInput';

const text = germanTexts.lesson;
type Schreiben = NonNullable<Lesson['schreiben']>;

/**
 * Schreiben (PRD 4.10, v6): a short message she would really write. Big text field with an accent
 * bar and optional help blocks (inserted at the cursor); «Prüfen» asks the Worker online, offline
 * the example answers are shown for a self-check. Nothing she writes is stored.
 */
export function SchreibenStep({ lesson }: { lesson: Lesson }) {
  const schreiben = lesson.schreiben;
  if (!schreiben) return null;
  return <SchreibenExercise key={schreiben.id} schreiben={schreiben} />;
}

function SchreibenExercise({ schreiben }: { schreiben: Schreiben }) {
  const schreibenStyles = useSchreibenStyles();
  const appColors = useAppColors();
  const fontScale = useFontScale();
  const [writtenText, setWrittenText] = useState('');
  const [selection, setSelection] = useState<TextSelection>({ start: 0, end: 0 });
  const [isModelAnswerVisible, setIsModelAnswerVisible] = useState(false);
  const { checkState, checkText, writeAgain, confirmSelfCheck } = useWritingCheck(schreiben);
  const isEditable = isWritingEditable(checkState);

  const applyInsertion = (textAfterInsertion: TextAfterInsertion) => {
    setWrittenText(textAfterInsertion.text);
    setSelection({ start: textAfterInsertion.cursorPosition, end: textAfterInsertion.cursorPosition });
  };

  const modelAnswersCard = (
    <Card>
      <Text style={schreibenStyles.label}>{text.modelAnswerLabel}</Text>
      {schreiben.modelAnswers.map((modelAnswer) => (
        <Text key={modelAnswer} style={schreibenStyles.frenchText} accessibilityLanguage="fr-FR">
          {modelAnswer}
        </Text>
      ))}
    </Card>
  );

  return (
    <>
      <Heading>{schreiben.titleGerman}</Heading>
      {schreiben.introGerman ? <BodyText>{schreiben.introGerman}</BodyText> : null}
      {schreiben.receivedMessage ? (
        <MessageBubble senderName={schreiben.receivedMessage.senderName}>
          <Text style={schreibenStyles.bubbleText} accessibilityLanguage="fr-FR">
            {schreiben.receivedMessage.spoken.sentence.cleanText}
          </Text>
        </MessageBubble>
      ) : null}
      {schreiben.receivedMessage ? <ListenButtons spokenSentence={schreiben.receivedMessage.spoken} /> : null}
      <QuestionText>{schreiben.taskGerman}</QuestionText>

      <Text style={schreibenStyles.label}>{text.writingInputLabel}</Text>
      <TextInput
        value={writtenText}
        onChangeText={setWrittenText}
        selection={selection}
        onSelectionChange={(selectionEvent) => setSelection(selectionEvent.nativeEvent.selection)}
        editable={isEditable}
        multiline
        maxLength={MAXIMUM_WRITING_CHARACTERS}
        placeholder={text.writingPlaceholder}
        placeholderTextColor={appColors.mutedText}
        autoCapitalize="sentences"
        autoCorrect={false}
        accessibilityLabel={text.writingInputLabel}
        accessibilityLanguage="fr-FR"
        textAlignVertical="top"
        style={[schreibenStyles.textInput, { fontSize: 20 * fontScale, lineHeight: 28 * fontScale }, !isEditable && schreibenStyles.lockedInput]}
      />
      <Text style={schreibenStyles.characterCount}>{text.writingCharacterCount(writtenText.length, MAXIMUM_WRITING_CHARACTERS)}</Text>

      {isEditable ? (
        <>
          <View style={schreibenStyles.accentBar} accessibilityLabel={text.accentBarLabel}>
            {WRITING_ACCENT_CHARACTERS.map((accentCharacter) => (
              <Pressable
                key={accentCharacter}
                accessibilityRole="button"
                accessibilityLabel={text.insertCharacter(accentCharacter)}
                onPress={() => applyInsertion(insertCharacterAtSelection(writtenText, selection, accentCharacter))}
                style={({ pressed }) => [schreibenStyles.accentKey, pressed && schreibenStyles.keyPressed]}
              >
                <Text style={schreibenStyles.accentKeyText}>{accentCharacter}</Text>
              </Pressable>
            ))}
          </View>
          {schreiben.helpBlocks.length > 0 ? (
            <>
              <Text style={schreibenStyles.label}>{text.helpBlocksTitle}</Text>
              <View style={schreibenStyles.helpBlocks}>
                {schreiben.helpBlocks.map((helpBlock) => (
                  <Pressable
                    key={helpBlock}
                    accessibilityRole="button"
                    accessibilityLabel={text.insertHelpBlock(helpBlock)}
                    onPress={() => applyInsertion(insertWordAtSelection(writtenText, selection, helpBlock))}
                    style={({ pressed }) => [schreibenStyles.helpBlock, pressed && schreibenStyles.keyPressed]}
                  >
                    <Text style={schreibenStyles.helpBlockText} accessibilityLanguage="fr-FR">
                      {helpBlock}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </>
          ) : null}
          <ButtonRow>
            <ActionButton
              buttonLabel={text.checkWriting}
              iconName="checkmark-circle-outline"
              isHighlighted
              isDisabled={!hasWrittenSomething(writtenText)}
              onPress={() => void checkText(writtenText)}
            />
            {!isModelAnswerVisible ? <ActionButton buttonLabel={text.showModelAnswer} iconName="eye-outline" onPress={() => setIsModelAnswerVisible(true)} /> : null}
          </ButtonRow>
          {isModelAnswerVisible ? modelAnswersCard : null}
        </>
      ) : null}

      {checkState.phase === 'checking' ? <NoticeText>{text.checkingWriting}</NoticeText> : null}

      {checkState.phase === 'feedback' ? (
        <>
          {checkState.feedback.resultType !== 'neutral' ? (
            <Text style={schreibenStyles.resultLabel}>{germanTexts.resultTypeLabels[checkState.feedback.resultType]}</Text>
          ) : null}
          <FeedbackPanel
            feedbackMessage={checkState.feedback.praiseGerman}
            correctionMessage={checkState.feedback.correctionGerman}
            correctedSentence={checkState.feedback.correctedSentence}
          />
          <DebugTranslation germanMessage={checkState.feedback.praiseGerman} />
          {checkState.feedback.exampleSuggestion ? (
            <Text style={schreibenStyles.suggestion}>{`${text.writingSuggestionHint} „${checkState.feedback.exampleSuggestion}“`}</Text>
          ) : null}
          <ActionButton buttonLabel={text.writeAgain} iconName="create-outline" onPress={writeAgain} />
        </>
      ) : null}

      {checkState.phase === 'comparison' ? (
        <>
          <NoticeText>{checkState.reasonMessage}</NoticeText>
          <DebugTranslation germanMessage={checkState.reasonMessage} />
          {modelAnswersCard}
          <ButtonRow>
            <ActionButton buttonLabel={text.offlineWritingConfirm} iconName="thumbs-up-outline" isHighlighted onPress={confirmSelfCheck} />
            <ActionButton buttonLabel={text.writeAgain} iconName="create-outline" onPress={writeAgain} />
          </ButtonRow>
        </>
      ) : null}

      {checkState.phase === 'selfConfirmed' ? (
        <>
          <FeedbackPanel feedbackMessage={text.offlineWritingConfirmed} />
          <DebugTranslation germanMessage={text.offlineWritingConfirmed} />
          <ActionButton buttonLabel={text.writeAgain} iconName="create-outline" onPress={writeAgain} />
        </>
      ) : null}
    </>
  );
}

const useSchreibenStyles = createThemedStyles((appColors) => ({
  label: { fontSize: 18, fontWeight: '700', color: appColors.mutedText },
  frenchText: { fontSize: 20, lineHeight: 29, color: appColors.text },
  bubbleText: { fontSize: 20, lineHeight: 29, color: appColors.messageBubbleText },
  textInput: {
    minHeight: 150,
    borderWidth: 2,
    borderColor: appColors.controlBorder,
    borderRadius: 14,
    padding: 14,
    backgroundColor: appColors.cardBackground,
    color: appColors.text,
  },
  lockedInput: { backgroundColor: appColors.feedbackBackground },
  characterCount: { fontSize: 16, color: appColors.mutedText, alignSelf: 'flex-end' },
  accentBar: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  accentKey: {
    minWidth: MINIMUM_TOUCH_SIZE,
    minHeight: MINIMUM_TOUCH_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: appColors.controlBorder,
    backgroundColor: appColors.feedbackBackground,
  },
  keyPressed: { backgroundColor: appColors.selectedBackground },
  accentKeyText: { fontSize: 22, fontWeight: '700', color: appColors.text },
  helpBlocks: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  helpBlock: {
    minHeight: MINIMUM_TOUCH_SIZE,
    paddingHorizontal: 14,
    justifyContent: 'center',
    borderRadius: 24,
    borderWidth: 1.5,
    borderColor: appColors.controlBorder,
    backgroundColor: appColors.cardBackground,
  },
  helpBlockText: { fontSize: 18, fontWeight: '600', color: appColors.primary },
  resultLabel: { fontSize: 18, color: appColors.mutedText },
  suggestion: { fontSize: 18, color: appColors.text },
}));
