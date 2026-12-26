import type { Lesson } from '@franzoesisch/content-schema';
import { useEffect, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { DebugTranslation } from '../../debug/DebugTranslation';
import { useDifficultyBehavior } from '../../difficulty/LessonDifficultyContext';
import { germanTexts } from '../../i18n/de';
import { useFontScale } from '../../settings/SettingsContext';
import { AccentBar } from '../../ui/AccentBar';
import { ActionButton, ButtonRow } from '../../ui/ActionButton';
import { Text } from '../../ui/AppText';
import { TappableFrenchWords } from '../../dictionary/TappableFrenchText';
import { FeedbackPanel } from '../../ui/FeedbackPanel';
import { ListenButtons } from '../../ui/ListenButtons';
import { BodyText, Card, Heading, NoticeText, QuestionText } from '../../ui/Screen';
import { MINIMUM_TOUCH_SIZE } from '../../ui/theme';
import { createThemedStyles, useAppColors } from '../../ui/ThemeContext';
import { LightMarkdownText } from '../components/LightMarkdownText';
import { MessageBubble } from '../components/MessageBubble';
import { ReadAloudSpeech } from '../components/ReadAloudSpeech';
import { offersReadAloud } from '../readAloud';
import { WritingFormFrame } from '../components/WritingFormFrame';
import { useWritingCheck } from '../useWritingCheck';
import { isWritingEditable } from '../writingCheck';
import {
  composeWrittenText,
  hasWrittenSomething,
  insertCharacterAtSelection,
  insertWordAtSelection,
  maximumWritingCharactersFor,
  type TextAfterInsertion,
  type TextSelection,
} from '../writingInput';

const text = germanTexts.lesson;
type Schreiben = NonNullable<Lesson['schreiben']>;

/**
 * Schreiben (PRD 4.10, v6): a short message she would really write. Big text field with an accent
 * bar and optional help blocks (inserted at the cursor); «Prüfen» asks the Worker online, offline
 * the example answers are shown for a self-check. Nothing she writes is stored. From episode 3 the
 * text can also go into a web form, a review (stars, title) or a formal e-mail (subject); season 2
 * adds a group chat, a card, a diary page and a speech, which she may then read aloud (Ep. 12).
 */
export function SchreibenStep({ lesson, onCompleted }: { lesson: Lesson; onCompleted: () => void }) {
  const schreiben = lesson.schreiben;
  if (!schreiben) return null;
  return <SchreibenExercise key={schreiben.id} schreiben={schreiben} onCompleted={onCompleted} />;
}

function SchreibenExercise({ schreiben, onCompleted }: { schreiben: Schreiben; onCompleted: () => void }) {
  const schreibenStyles = useSchreibenStyles();
  const appColors = useAppColors();
  const fontScale = useFontScale();
  const [writtenText, setWrittenText] = useState('');
  // Review title or e-mail subject (form "review" / "formalEmail").
  const [headingText, setHeadingText] = useState('');
  const form = schreiben.form;
  const maximumWritingCharacters = maximumWritingCharactersFor(form?.kind);
  const headingFieldLabel = form?.kind === 'review' ? form.titleFieldLabel : form?.kind === 'formalEmail' ? form.subjectFieldLabel : null;
  const textFieldLabel = form?.kind === 'webForm' || form?.kind === 'review' ? form.textFieldLabel : text.writingInputLabel;
  const [selection, setSelection] = useState<TextSelection>({
    start: 0,
    end: 0,
  });
  const [isModelAnswerVisible, setIsModelAnswerVisible] = useState(false);
  // Herausfordernd: no help blocks and no model answer before checking (PRD v7 §3.3).
  const { areSuggestedAnswersHidden } = useDifficultyBehavior();
  const { checkState, checkText, writeAgain, confirmSelfCheck } = useWritingCheck(schreiben);
  const isEditable = isWritingEditable(checkState);
  // Done = she wrote something and had it checked (offline: compared it with the example herself).
  const isWritingDone = checkState.phase === 'feedback' || checkState.phase === 'selfConfirmed';
  useEffect(() => {
    if (isWritingDone) onCompleted();
  }, [isWritingDone, onCompleted]);

  const applyInsertion = (textAfterInsertion: TextAfterInsertion) => {
    setWrittenText(textAfterInsertion.text);
    setSelection({
      start: textAfterInsertion.cursorPosition,
      end: textAfterInsertion.cursorPosition,
    });
  };

  const modelAnswersCard = (
    <Card>
      <Text style={schreibenStyles.label}>{text.modelAnswerLabel}</Text>
      {schreiben.modelAnswers.map((modelAnswer) => (
        <Text key={modelAnswer} style={schreibenStyles.frenchText} accessibilityLanguage="fr-FR">
          <TappableFrenchWords frenchText={modelAnswer} />
        </Text>
      ))}
    </Card>
  );

  const headingField = headingFieldLabel ? (
    <>
      <Text style={schreibenStyles.label} accessibilityLanguage="fr-FR">
        {headingFieldLabel}
      </Text>
      <TextInput
        value={headingText}
        onChangeText={setHeadingText}
        editable={isEditable}
        maxLength={80}
        autoCapitalize="sentences"
        autoCorrect={false}
        accessibilityLabel={headingFieldLabel}
        accessibilityLanguage="fr-FR"
        style={[schreibenStyles.headingInput, { fontSize: 20 * fontScale }, !isEditable && schreibenStyles.lockedInput]}
      />
    </>
  ) : null;

  const textField = (
    <>
      <Text style={schreibenStyles.label} accessibilityLanguage={form?.kind === 'webForm' || form?.kind === 'review' ? 'fr-FR' : undefined}>
        {textFieldLabel}
      </Text>
      <TextInput
        value={writtenText}
        onChangeText={setWrittenText}
        selection={selection}
        onSelectionChange={(selectionEvent) => setSelection(selectionEvent.nativeEvent.selection)}
        editable={isEditable}
        multiline
        maxLength={maximumWritingCharacters}
        placeholder={text.writingPlaceholder}
        placeholderTextColor={appColors.mutedText}
        autoCapitalize="sentences"
        autoCorrect={false}
        accessibilityLabel={textFieldLabel}
        accessibilityLanguage="fr-FR"
        textAlignVertical="top"
        style={[schreibenStyles.textInput, { fontSize: 20 * fontScale, lineHeight: 28 * fontScale }, !isEditable && schreibenStyles.lockedInput]}
      />
    </>
  );

  return (
    <>
      <Heading>{schreiben.titleGerman}</Heading>
      {schreiben.introGerman ? <BodyText>{schreiben.introGerman}</BodyText> : null}
      {schreiben.receivedMessage ? (
        <MessageBubble senderName={schreiben.receivedMessage.senderName}>
          <Text style={schreibenStyles.bubbleText} accessibilityLanguage="fr-FR">
            <TappableFrenchWords frenchText={schreiben.receivedMessage.spoken.sentence.cleanText} />
          </Text>
        </MessageBubble>
      ) : null}
      {schreiben.receivedMessage ? <ListenButtons spokenSentence={schreiben.receivedMessage.spoken} /> : null}
      <QuestionText>{schreiben.taskGerman}</QuestionText>
      {schreiben.tipGerman ? (
        <Card>
          <Text style={schreibenStyles.label}>{text.writingTipTitle}</Text>
          <LightMarkdownText markdownText={schreiben.tipGerman} />
        </Card>
      ) : null}

      {form ? (
        <WritingFormFrame form={form}>
          {headingField}
          {textField}
        </WritingFormFrame>
      ) : (
        textField
      )}
      <Text style={schreibenStyles.characterCount}>{text.writingCharacterCount(writtenText.length, maximumWritingCharacters)}</Text>

      {isEditable ? (
        <>
          <AccentBar
            onCharacterPress={(accentCharacter) => applyInsertion(insertCharacterAtSelection(writtenText, selection, accentCharacter, maximumWritingCharacters))}
          />
          {schreiben.helpBlocks.length > 0 && !areSuggestedAnswersHidden ? (
            <>
              <Text style={schreibenStyles.label}>{text.helpBlocksTitle}</Text>
              <View style={schreibenStyles.helpBlocks}>
                {schreiben.helpBlocks.map((helpBlock) => (
                  <Pressable
                    key={helpBlock}
                    accessibilityRole="button"
                    accessibilityLabel={text.insertHelpBlock(helpBlock)}
                    onPress={() => applyInsertion(insertWordAtSelection(writtenText, selection, helpBlock, maximumWritingCharacters))}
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
              onPress={() => void checkText(composeWrittenText(form?.kind, headingText, writtenText))}
            />
            {!isModelAnswerVisible && !areSuggestedAnswersHidden ? (
              <ActionButton buttonLabel={text.showModelAnswer} iconName="eye-outline" onPress={() => setIsModelAnswerVisible(true)} />
            ) : null}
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
          <DebugTranslation germanMessage={checkState.feedback.praiseGerman} modelSpanishTranslations={checkState.feedback.spanishDebug} />
          <DebugTranslation germanMessage={checkState.feedback.correctionGerman} modelSpanishTranslations={checkState.feedback.spanishDebug} />
          {checkState.feedback.exampleSuggestion ? (
            <Text selectable style={schreibenStyles.suggestion}>{`${text.writingSuggestionHint} „${checkState.feedback.exampleSuggestion}“`}</Text>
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

      {offersReadAloud(form, checkState.phase, writtenText) ? <ReadAloudSpeech key={writtenText} schreibenId={schreiben.id} writtenSpeech={writtenText} /> : null}
    </>
  );
}

const useSchreibenStyles = createThemedStyles((appColors) => ({
  label: { fontSize: 18, fontWeight: '700', color: appColors.mutedText },
  frenchText: { fontSize: 20, lineHeight: 29, color: appColors.text },
  bubbleText: {
    fontSize: 20,
    lineHeight: 29,
    color: appColors.messageBubbleText,
  },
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
  headingInput: {
    minHeight: MINIMUM_TOUCH_SIZE + 8,
    borderWidth: 2,
    borderColor: appColors.controlBorder,
    borderRadius: 14,
    paddingHorizontal: 14,
    backgroundColor: appColors.cardBackground,
    color: appColors.text,
  },
  characterCount: {
    fontSize: 16,
    color: appColors.mutedText,
    alignSelf: 'flex-end',
  },
  keyPressed: { backgroundColor: appColors.selectedBackground },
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
