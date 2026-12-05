import type { Lesson } from '@franzoesisch/content-schema';
import { Text } from '../../ui/AppText';
import { germanTexts } from '../../i18n/de';
import { BodyText, Card, Heading, NoticeText, SectionHeader } from '../../ui/Screen';
import { createThemedStyles } from '../../ui/ThemeContext';
import { ComprehensionQuestions } from '../components/ComprehensionQuestions';

const text = germanTexts.lesson;

/** Lesen (PRD 4.9): a short real document, then questions. */
export function LesenStep({ lesson }: { lesson: Lesson }) {
  const lesenStyles = useLesenStyles();
  const lesen = lesson.lesen;
  if (!lesen) return null;
  return (
    <>
      <Heading>{lesen.titleGerman}</Heading>
      <BodyText>{lesen.introGerman}</BodyText>
      <Card>
        {lesen.documentLines.map((documentLine, lineIndex) => (
          <Text key={lineIndex} style={lesenStyles.documentLine} accessibilityLanguage="fr-FR">
            {documentLine.map((segment) => segment.text).join('') || ' '}
          </Text>
        ))}
      </Card>
      {lesen.noteGerman ? <NoticeText>{lesen.noteGerman}</NoticeText> : null}
      <SectionHeader iconName="help-circle-outline">{text.lesenQuestionsTitle}</SectionHeader>
      <ComprehensionQuestions questions={lesen.questions} wrongAnswerHint={text.readAgainHint} />
    </>
  );
}

const useLesenStyles = createThemedStyles((appColors) => ({
  documentLine: { fontSize: 19, lineHeight: 28, color: appColors.text },
}));
