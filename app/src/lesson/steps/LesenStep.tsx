import type { DocumentSegment, GlossaryEntry, Lesen, Lesson } from '@franzoesisch/content-schema';
import { useState } from 'react';
import { View } from 'react-native';
import { useSpokenSentencePlayer } from '../../audio/useSpokenSentencePlayer';
import { germanTexts } from '../../i18n/de';
import { ActionButton } from '../../ui/ActionButton';
import { AppIcon } from '../../ui/AppIcon';
import { Text } from '../../ui/AppText';
import { ListenButtons } from '../../ui/ListenButtons';
import { BodyText, Heading, NoticeText, SectionHeader } from '../../ui/Screen';
import { createThemedStyles, useAppColors } from '../../ui/ThemeContext';
import { ComprehensionQuestions } from '../components/ComprehensionQuestions';
import { MessageBubble } from '../components/MessageBubble';

const text = germanTexts.lesson;

/**
 * Lesen (PRD 4.9, v6): a short real document styled by its type — a printed notice on paper, a
 * café chalkboard or an SMS bubble. Marked words can be tapped: their audio plays and the German
 * meaning appears under the document (readable at every text size). Then the questions.
 */
export function LesenStep({ lesson }: { lesson: Lesson }) {
  const lesen = lesson.lesen;
  if (!lesen) return null;
  return <LesenExercise key={lesson.id} lesen={lesen} />;
}

function LesenExercise({ lesen }: { lesen: Lesen }) {
  const lesenStyles = useLesenStyles();
  const playSpokenSentence = useSpokenSentencePlayer();
  const [shownGlossaryEntry, setShownGlossaryEntry] = useState<GlossaryEntry | null>(null);
  const glossaryById = new Map(lesen.glossary.map((glossaryEntry) => [glossaryEntry.id, glossaryEntry]));

  const showGlossaryEntry = (glossaryId: string) => {
    const glossaryEntry = glossaryById.get(glossaryId);
    if (!glossaryEntry) return;
    setShownGlossaryEntry(glossaryEntry);
    void playSpokenSentence(glossaryEntry.french, 'normal');
  };

  const documentText = (
    <DocumentLines
      lesen={lesen}
      shownGlossaryId={shownGlossaryEntry?.id ?? null}
      onWordPress={showGlossaryEntry}
    />
  );

  return (
    <>
      <Heading>{lesen.titleGerman}</Heading>
      <BodyText>{lesen.introGerman}</BodyText>
      {lesen.documentType === 'message' ? (
        <MessageBubble senderName={lesen.senderName ?? ''}>{documentText}</MessageBubble>
      ) : lesen.documentType === 'chalkboard' ? (
        <View style={lesenStyles.chalkboardFrame}>
          <View style={lesenStyles.chalkboard}>{documentText}</View>
        </View>
      ) : (
        <View style={lesenStyles.noticeSheet}>
          <View style={lesenStyles.pin} />
          {documentText}
        </View>
      )}
      {lesen.glossary.length > 0 ? <BodyText isMuted>{text.tapWordHint}</BodyText> : null}
      {shownGlossaryEntry ? (
        <View style={lesenStyles.glossaryCard} accessibilityLiveRegion="polite">
          <Text style={lesenStyles.glossaryFrench} accessibilityLanguage="fr-FR">
            {shownGlossaryEntry.french.sentence.cleanText}
          </Text>
          <Text style={lesenStyles.glossaryGerman}>{shownGlossaryEntry.german}</Text>
          <ListenButtons spokenSentence={shownGlossaryEntry.french} />
          <ActionButton buttonLabel={text.glossaryClose} iconName="close" onPress={() => setShownGlossaryEntry(null)} />
        </View>
      ) : null}
      {lesen.noteGerman ? <NoticeText>{lesen.noteGerman}</NoticeText> : null}
      <SectionHeader iconName="help-circle-outline">{text.lesenQuestionsTitle}</SectionHeader>
      <ComprehensionQuestions questions={lesen.questions} wrongAnswerHint={text.readAgainHint} />
    </>
  );
}

function DocumentLines({ lesen, shownGlossaryId, onWordPress }: { lesen: Lesen; shownGlossaryId: string | null; onWordPress: (glossaryId: string) => void }) {
  const lesenStyles = useLesenStyles();
  const appColors = useAppColors();
  const textColor =
    lesen.documentType === 'chalkboard' ? appColors.chalkText : lesen.documentType === 'message' ? appColors.messageBubbleText : appColors.paperText;
  const lineStyle = lesen.documentType === 'chalkboard' ? lesenStyles.chalkLine : lesen.documentType === 'message' ? lesenStyles.messageLine : lesenStyles.noticeLine;

  const renderSegment = (segment: DocumentSegment, segmentIndex: number) => {
    const glossaryId = segment.glossaryId;
    if (!glossaryId) return segment.text;
    const isShown = glossaryId === shownGlossaryId;
    return (
      <Text
        key={segmentIndex}
        accessibilityRole="link"
        accessibilityLabel={text.glossaryWordLabel(segment.text)}
        onPress={() => onWordPress(glossaryId)}
        // Underline AND italics stay after the tap, so a new word is always recognisable; the word
        // being explained additionally gets a highlight.
        style={isShown ? lesenStyles.shownWord : [lesenStyles.tappableWord, { color: textColor, textDecorationColor: textColor }]}
      >
        {segment.text}
      </Text>
    );
  };

  return (
    <View style={lesenStyles.documentLines}>
      {lesen.documentLines.map((documentLine, lineIndex) => (
        <Text
          key={lineIndex}
          style={[lineStyle, { color: textColor }, lineIndex === 0 && lesen.documentType === 'notice' && lesenStyles.noticeHeadline]}
          accessibilityLanguage="fr-FR"
        >
          {documentLine.length === 0 ? ' ' : documentLine.map(renderSegment)}
        </Text>
      ))}
      {lesen.documentType === 'chalkboard' ? (
        <View style={lesenStyles.chalkIcon}>
          <AppIcon iconName="cafe-outline" iconSize={26} iconColor={textColor} />
        </View>
      ) : null}
    </View>
  );
}

const useLesenStyles = createThemedStyles((appColors) => ({
  documentLines: { gap: 2 },
  noticeSheet: {
    backgroundColor: appColors.paperBackground,
    borderRadius: 4,
    paddingTop: 26,
    paddingBottom: 20,
    paddingHorizontal: 18,
    borderWidth: 1,
    borderColor: appColors.border,
    boxShadow: '0px 3px 10px rgba(0, 0, 0, 0.14)',
  },
  pin: {
    position: 'absolute',
    top: 8,
    alignSelf: 'center',
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: appColors.accentEnd,
  },
  noticeLine: { fontSize: 19, lineHeight: 28 },
  noticeHeadline: { fontSize: 21, fontWeight: '800', letterSpacing: 0.5, textAlign: 'center', marginBottom: 6 },
  chalkboardFrame: { borderRadius: 10, padding: 8, backgroundColor: appColors.controlBorder },
  chalkboard: { backgroundColor: appColors.chalkboardBackground, borderRadius: 4, paddingVertical: 18, paddingHorizontal: 18 },
  chalkLine: { fontSize: 21, lineHeight: 32, fontWeight: '600', letterSpacing: 0.4 },
  chalkIcon: { alignItems: 'flex-end', marginTop: 4 },
  messageLine: { fontSize: 20, lineHeight: 29 },
  tappableWord: { textDecorationLine: 'underline', fontStyle: 'italic', fontWeight: '700' },
  shownWord: {
    textDecorationLine: 'underline',
    fontStyle: 'italic',
    fontWeight: '700',
    color: appColors.text,
    textDecorationColor: appColors.text,
    backgroundColor: appColors.selectedBackground,
  },
  glossaryCard: {
    backgroundColor: appColors.cardBackground,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: appColors.primary,
    padding: 14,
    gap: 8,
  },
  glossaryFrench: { fontSize: 22, fontWeight: '700', color: appColors.text },
  glossaryGerman: { fontSize: 19, color: appColors.mutedText },
}));
