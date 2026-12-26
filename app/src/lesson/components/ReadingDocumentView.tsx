/**
 * A Lesen document styled like the real thing (PRD 4.9; episodes 3–6 add the paper documents):
 * notice, chalkboard, SMS, e-mail, departure board, medicine package, doctor's advice, menu, receipt
 * and event programme. Season 2 adds a recipe, a weather forecast, a tourist information panel, a
 * handwritten card, a newspaper clipping, a price list, a group chat and an «état des lieux».
 * Every word can be tapped for its meaning (dictionary); the words marked in the script have their own
 * explanation. Marked words can be tapped: their audio plays and the German meaning appears in a card fixed at the
 * bottom of the screen, so it is visible even in a long document. Lines that the script wrapped by
 * hand are joined again (see joinWrappedLines).
 * Columns come from the script (two or more spaces) and become real rows, so they stay readable at
 * every text size. Also used for the season epilogue. A document type this app does not know is
 * shown as a notice (the schema already turns it into one).
 */
import type { DocumentSegment, GlossaryEntry, ReadingDocument } from '@franzoesisch/content-schema';
import { useMemo, useState, type ReactNode } from 'react';
import { Modal, Pressable, useWindowDimensions, View, type TextStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSpokenSentencePlayer } from '../../audio/useSpokenSentencePlayer';
import { useFontScale } from '../../settings/SettingsContext';
import { germanTexts } from '../../i18n/de';
import { ActionButton, ButtonRow } from '../../ui/ActionButton';
import { AppIcon } from '../../ui/AppIcon';
import { TappableFrenchWords } from '../../dictionary/TappableFrenchText';
import { Text } from '../../ui/AppText';
import { CopyTextButton } from '../../ui/CopyTextButton';
import { ListenButtons } from '../../ui/ListenButtons';
import { BodyText, Heading } from '../../ui/Screen';
import { appFonts } from '../../ui/theme';
import { createThemedStyles, useAppColors } from '../../ui/ThemeContext';
import {
  groupColumnBlocks,
  isDepartureAlert,
  isPlaceAndDateLine,
  isSectionHeading,
  isTipLabel,
  isTotalLine,
  isWarningLabel,
  joinWrappedLines,
  lineText,
  RUNNING_TEXT_DOCUMENT_TYPES,
  showsTableRowsAsCards,
  signatureLineIndex,
  splitCheckmarkLine,
  splitIntoColumns,
  splitLabeledLine,
  splitNumberedStep,
  tableColumnWeights,
} from '../documentLayout';
import { MessageBubble } from './MessageBubble';

const text = germanTexts.lesson;

type RenderSegments = (segments: readonly DocumentSegment[], textColor: string) => ReactNode[];

export function ReadingDocumentView({ readingDocument }: { readingDocument: ReadingDocument }) {
  const documentStyles = useDocumentStyles();
  const playSpokenSentence = useSpokenSentencePlayer();
  const [shownGlossaryEntry, setShownGlossaryEntry] = useState<GlossaryEntry | null>(null);
  const glossaryById = new Map(readingDocument.glossary.map((glossaryEntry) => [glossaryEntry.id, glossaryEntry]));
  const flowingDocument = useMemo(
    () => ({
      ...readingDocument,
      documentLines: joinWrappedLines(readingDocument.documentLines, { joinWholeParagraphs: RUNNING_TEXT_DOCUMENT_TYPES.has(readingDocument.documentType) }),
    }),
    [readingDocument],
  );
  const closeGlossaryEntry = () => setShownGlossaryEntry(null);

  const showGlossaryEntry = (glossaryId: string) => {
    const glossaryEntry = glossaryById.get(glossaryId);
    if (!glossaryEntry) return;
    setShownGlossaryEntry(glossaryEntry);
    void playSpokenSentence(glossaryEntry.french, 'normal');
  };

  const renderSegments: RenderSegments = (segments, textColor) =>
    segments.map((segment, segmentIndex) => {
      const glossaryId = segment.glossaryId;
      if (!glossaryId) return <TappableFrenchWords key={segmentIndex} frenchText={segment.text} sentenceOnScreen={lineText(segments)} />;
      const isShown = glossaryId === shownGlossaryEntry?.id;
      return (
        <Text
          key={segmentIndex}
          accessibilityRole="link"
          accessibilityLabel={text.glossaryWordLabel(segment.text)}
          onPress={() => showGlossaryEntry(glossaryId)}
          // Underline AND italics stay after the tap, so a new word is always recognisable; the word
          // being explained additionally gets a highlight.
          style={isShown ? documentStyles.shownWord : [documentStyles.tappableWord, { color: textColor, textDecorationColor: textColor }]}
        >
          {segment.text}
        </Text>
      );
    });

  return (
    <>
      <Heading>{readingDocument.titleGerman}</Heading>
      <BodyText>{readingDocument.introGerman}</BodyText>
      <DocumentBody readingDocument={flowingDocument} renderSegments={renderSegments} />
      <BodyText isMuted>{readingDocument.glossary.length > 0 ? text.tapMarkedOrAnyWordHint : text.tapAnyWordHint}</BodyText>
      <ButtonRow>
        <CopyTextButton buttonLabel={germanTexts.copying.copyDocument} copiedText={flowingDocument.documentLines.map(lineText).join('\n')} />
      </ButtonRow>
      {/* A transparent sheet at the bottom: the document stays visible above it; tapping outside closes it. */}
      <Modal visible={shownGlossaryEntry !== null} transparent animationType="slide" navigationBarTranslucent statusBarTranslucent onRequestClose={closeGlossaryEntry}>
        <View style={documentStyles.glossarySheetBackdrop}>
          <Pressable style={documentStyles.glossarySheetDismissArea} accessibilityRole="button" accessibilityLabel={text.glossaryClose} onPress={closeGlossaryEntry} />
          <SafeAreaView edges={['bottom']} style={documentStyles.glossarySheet}>
            {shownGlossaryEntry ? (
              <View style={documentStyles.glossaryCard} accessibilityLiveRegion="polite">
                <Text style={documentStyles.glossaryFrench} accessibilityLanguage="fr-FR">
                  {shownGlossaryEntry.french.sentence.cleanText}
                </Text>
                <Text style={documentStyles.glossaryGerman}>{shownGlossaryEntry.german}</Text>
                <ListenButtons spokenSentence={shownGlossaryEntry.french} />
                <ActionButton buttonLabel={text.glossaryClose} iconName="close" onPress={closeGlossaryEntry} />
              </View>
            ) : null}
          </SafeAreaView>
        </View>
      </Modal>
    </>
  );
}

interface DocumentProps {
  readingDocument: ReadingDocument;
  renderSegments: RenderSegments;
}

function DocumentBody(documentProps: DocumentProps) {
  const documentType = documentProps.readingDocument.documentType;
  switch (documentType) {
    case 'notice':
      return <NoticeDocument {...documentProps} />;
    case 'chalkboard':
      return <ChalkboardDocument {...documentProps} />;
    case 'message':
      return <MessageDocument {...documentProps} />;
    case 'email':
      return <EmailDocument {...documentProps} />;
    case 'departureBoard':
      return <DepartureBoardDocument {...documentProps} />;
    case 'medicinePackage':
      return <MedicinePackageDocument {...documentProps} />;
    case 'doctorAdvice':
      return <DoctorAdviceDocument {...documentProps} />;
    case 'menu':
      return <MenuDocument {...documentProps} />;
    case 'receipt':
      return <ReceiptDocument {...documentProps} />;
    case 'eventProgram':
      return <EventProgramDocument {...documentProps} />;
    case 'recipe':
      return <RecipeDocument {...documentProps} />;
    case 'weatherForecast':
      return <WeatherForecastDocument {...documentProps} />;
    case 'infoPanel':
      return <InfoPanelDocument {...documentProps} />;
    case 'handwrittenCard':
      return <HandwrittenCardDocument {...documentProps} />;
    case 'newspaperClipping':
      return <NewspaperClippingDocument {...documentProps} />;
    case 'priceTable':
      return <PriceTableDocument {...documentProps} />;
    case 'groupChat':
      return <GroupChatDocument {...documentProps} />;
    case 'inventoryReport':
      return <InventoryReportDocument {...documentProps} />;
    default:
      // Unreachable with parsed content (an unknown type becomes "notice"); kept as a safety net.
      documentType satisfies never;
      return <NoticeDocument {...documentProps} />;
  }
}

/** One French line; an empty line keeps its height. */
function DocumentLine({ segments, textStyle, renderSegments, textColor }: { segments: readonly DocumentSegment[]; textStyle: TextStyle | TextStyle[]; renderSegments: RenderSegments; textColor: string }) {
  return (
    <Text style={[textStyle, { color: textColor }]} accessibilityLanguage="fr-FR">
      {segments.length === 0 ? ' ' : renderSegments(segments, textColor)}
    </Text>
  );
}

/** «Matin : brouillard…»: the label in bold (in its own colour), the value as normal text. */
function LabeledOrPlainLine({
  segments,
  textStyle,
  renderSegments,
  textColor,
  labelColor,
}: {
  segments: readonly DocumentSegment[];
  textStyle: TextStyle | TextStyle[];
  renderSegments: RenderSegments;
  textColor: string;
  labelColor: string;
}) {
  const documentStyles = useDocumentStyles();
  const labeledLine = splitLabeledLine(segments);
  if (!labeledLine) return <DocumentLine segments={segments} textStyle={textStyle} renderSegments={renderSegments} textColor={textColor} />;
  return (
    <Text style={[textStyle, { color: textColor }]} accessibilityLanguage="fr-FR">
      <Text style={[documentStyles.lineLabel, { color: labelColor }]}>{renderSegments(labeledLine.labelSegments, labelColor)}</Text>
      {' : '}
      {renderSegments(labeledLine.valueSegments, textColor)}
    </Text>
  );
}

/** «• Repos à la maison»: the bullet hangs, wrapped lines start under the text. */
function BulletOrPlainLine({ segments, textStyle, renderSegments, textColor, bulletColor }: { segments: readonly DocumentSegment[]; textStyle: TextStyle; renderSegments: RenderSegments; textColor: string; bulletColor: string }) {
  const documentStyles = useDocumentStyles();
  const firstSegment = segments[0];
  if (!firstSegment || firstSegment.glossaryId || !/^\s*[•·-]\s+/.test(firstSegment.text)) {
    return <DocumentLine segments={segments} textStyle={textStyle} renderSegments={renderSegments} textColor={textColor} />;
  }
  const segmentsWithoutBullet = [{ ...firstSegment, text: firstSegment.text.replace(/^\s*[•·-]\s+/, '') }, ...segments.slice(1)];
  return (
    <View style={documentStyles.bulletRow}>
      <Text style={[textStyle, { color: bulletColor }]}>•</Text>
      <View style={documentStyles.bulletText}>
        <DocumentLine segments={segmentsWithoutBullet} textStyle={textStyle} renderSegments={renderSegments} textColor={textColor} />
      </View>
    </View>
  );
}

function NoticeDocument({ readingDocument, renderSegments }: DocumentProps) {
  const documentStyles = useDocumentStyles();
  const appColors = useAppColors();
  const [headline = [], ...bodyLines] = readingDocument.documentLines;
  return (
    <View style={documentStyles.noticeSheet}>
      <View style={documentStyles.pin} />
      <DocumentLine segments={headline} textStyle={[documentStyles.paperLine, documentStyles.noticeHeadline]} renderSegments={renderSegments} textColor={appColors.paperText} />
      {bodyLines.map((documentLine, lineIndex) => (
        <DocumentLine key={lineIndex} segments={documentLine} textStyle={documentStyles.paperLine} renderSegments={renderSegments} textColor={appColors.paperText} />
      ))}
    </View>
  );
}

function ChalkboardDocument({ readingDocument, renderSegments }: DocumentProps) {
  const documentStyles = useDocumentStyles();
  const appColors = useAppColors();
  return (
    <View style={documentStyles.chalkboardFrame}>
      <View style={documentStyles.chalkboard}>
        {readingDocument.documentLines.map((documentLine, lineIndex) => (
          <DocumentLine key={lineIndex} segments={documentLine} textStyle={documentStyles.chalkLine} renderSegments={renderSegments} textColor={appColors.chalkText} />
        ))}
        <View style={documentStyles.chalkIcon}>
          <AppIcon iconName="cafe-outline" iconSize={26} iconColor={appColors.chalkText} />
        </View>
      </View>
    </View>
  );
}

function MessageDocument({ readingDocument, renderSegments }: DocumentProps) {
  const documentStyles = useDocumentStyles();
  const appColors = useAppColors();
  return (
    <MessageBubble senderName={readingDocument.senderName ?? ''}>
      {readingDocument.documentLines.map((documentLine, lineIndex) => (
        <DocumentLine key={lineIndex} segments={documentLine} textStyle={documentStyles.messageLine} renderSegments={renderSegments} textColor={appColors.messageBubbleText} />
      ))}
    </MessageBubble>
  );
}

function EmailDocument({ readingDocument, renderSegments }: DocumentProps) {
  const documentStyles = useDocumentStyles();
  const appColors = useAppColors();
  return (
    <View style={documentStyles.emailSheet}>
      <View style={documentStyles.emailHeaderRow}>
        <AppIcon iconName="mail-outline" iconSize={26} iconColor={appColors.primary} />
        <View style={documentStyles.emailHeaderTexts}>
          <Text style={documentStyles.emailHeader}>{`${text.emailFromLabel} ${readingDocument.senderName ?? ''}`}</Text>
          {readingDocument.subject ? (
            <Text style={[documentStyles.emailHeader, documentStyles.emailSubject]} accessibilityLanguage="fr-FR">
              {`${text.emailSubjectLabel} ${readingDocument.subject}`}
            </Text>
          ) : null}
        </View>
      </View>
      <View style={documentStyles.emailDivider} />
      {readingDocument.documentLines.map((documentLine, lineIndex) => (
        <DocumentLine key={lineIndex} segments={documentLine} textStyle={documentStyles.paperLine} renderSegments={renderSegments} textColor={appColors.paperText} />
      ))}
    </View>
  );
}

/**
 * Departure board: «time · destination · train · platform · status» per line. Time and destination
 * on top, the rest below; a delay or cancellation is highlighted (colour AND an icon).
 */
function DepartureBoardDocument({ readingDocument, renderSegments }: DocumentProps) {
  const documentStyles = useDocumentStyles();
  const appColors = useAppColors();
  const [headline = [], ...bodyLines] = readingDocument.documentLines;
  return (
    <View style={documentStyles.board}>
      <View style={documentStyles.boardHeader}>
        <AppIcon iconName="train-outline" iconSize={26} iconColor={appColors.boardTime} />
        <View style={documentStyles.flexText}>
          <DocumentLine segments={headline} textStyle={documentStyles.boardHeadline} renderSegments={renderSegments} textColor={appColors.boardText} />
        </View>
      </View>
      {bodyLines.map((documentLine, lineIndex) => {
        const columns = splitIntoColumns(documentLine);
        if (columns.length === 0) return null;
        if (columns.length < 3) {
          return <DocumentLine key={lineIndex} segments={documentLine} textStyle={documentStyles.boardLine} renderSegments={renderSegments} textColor={appColors.boardText} />;
        }
        const [timeCell = [], destinationCell = [], ...detailCells] = columns;
        const statusCell = detailCells.pop() ?? [];
        const isAlert = isDepartureAlert(lineText(statusCell));
        return (
          <View key={lineIndex} style={documentStyles.departure}>
            <View style={documentStyles.departureRow}>
              <Text accessibilityLanguage="fr-FR" style={[documentStyles.boardTime, { color: appColors.boardTime }]}>{renderSegments(timeCell, appColors.boardTime)}</Text>
              <Text accessibilityLanguage="fr-FR" style={[documentStyles.boardDestination, { color: appColors.boardText }]}>{renderSegments(destinationCell, appColors.boardText)}</Text>
            </View>
            <View style={documentStyles.departureRow}>
              <Text accessibilityLanguage="fr-FR" style={[documentStyles.boardLine, documentStyles.flexText, { color: appColors.boardText }]}>
                {detailCells.flatMap((detailCell, cellIndex) => [cellIndex > 0 ? ' · ' : '', ...renderSegments(detailCell, appColors.boardText)])}
              </Text>
              <View style={documentStyles.statusRow}>
                {isAlert ? <AppIcon iconName="warning-outline" iconSize={20} iconColor={appColors.boardAlert} /> : null}
                <Text accessibilityLanguage="fr-FR" style={[documentStyles.boardLine, documentStyles.boardStatus, { color: isAlert ? appColors.boardAlert : appColors.boardText }]}>
                  {renderSegments(statusCell, isAlert ? appColors.boardAlert : appColors.boardText)}
                </Text>
              </View>
            </View>
          </View>
        );
      })}
    </View>
  );
}

function MedicinePackageDocument({ readingDocument, renderSegments }: DocumentProps) {
  const documentStyles = useDocumentStyles();
  const appColors = useAppColors();
  const [headline = [], ...bodyLines] = readingDocument.documentLines;
  return (
    <View style={documentStyles.packageBox}>
      <View style={documentStyles.packageBand}>
        <AppIcon iconName="medkit" iconSize={28} iconColor={appColors.onPackageBand} />
        <View style={documentStyles.flexText}>
          <DocumentLine segments={headline} textStyle={documentStyles.packageHeadline} renderSegments={renderSegments} textColor={appColors.onPackageBand} />
        </View>
      </View>
      <View style={documentStyles.packageBody}>
        {bodyLines.map((documentLine, lineIndex) => (
          <BulletOrPlainLine key={lineIndex} segments={documentLine} textStyle={documentStyles.paperLine} renderSegments={renderSegments} textColor={appColors.paperText} bulletColor={appColors.packageBand} />
        ))}
      </View>
    </View>
  );
}

function DoctorAdviceDocument({ readingDocument, renderSegments }: DocumentProps) {
  const documentStyles = useDocumentStyles();
  const appColors = useAppColors();
  const [headline = [], ...bodyLines] = readingDocument.documentLines;
  return (
    <View style={documentStyles.prescriptionSheet}>
      <View style={documentStyles.prescriptionHeader}>
        <AppIcon iconName="medical-outline" iconSize={26} iconColor={appColors.masculine} />
        <View style={documentStyles.flexText}>
          <DocumentLine segments={headline} textStyle={[documentStyles.paperLine, documentStyles.prescriptionHeadline]} renderSegments={renderSegments} textColor={appColors.paperText} />
        </View>
      </View>
      {bodyLines.map((documentLine, lineIndex) => (
        <BulletOrPlainLine key={lineIndex} segments={documentLine} textStyle={documentStyles.paperLine} renderSegments={renderSegments} textColor={appColors.paperText} bulletColor={appColors.masculine} />
      ))}
    </View>
  );
}

function MenuDocument({ readingDocument, renderSegments }: DocumentProps) {
  const documentStyles = useDocumentStyles();
  const appColors = useAppColors();
  const [headline = [], ...bodyLines] = readingDocument.documentLines;
  return (
    <View style={documentStyles.menuOuter}>
      <View style={documentStyles.menuInner}>
        <AppIcon iconName="restaurant-outline" iconSize={28} iconColor={appColors.menuAccent} />
        <DocumentLine segments={headline} textStyle={documentStyles.menuHeadline} renderSegments={renderSegments} textColor={appColors.menuAccent} />
        {bodyLines.map((documentLine, lineIndex) =>
          isSectionHeading(documentLine) ? (
            <View key={lineIndex} style={documentStyles.menuSectionRow} accessibilityRole="header">
              <View style={documentStyles.menuRule} />
              <DocumentLine segments={documentLine} textStyle={documentStyles.menuSection} renderSegments={renderSegments} textColor={appColors.menuAccent} />
              <View style={documentStyles.menuRule} />
            </View>
          ) : (
            <DocumentLine key={lineIndex} segments={documentLine} textStyle={documentStyles.menuLine} renderSegments={renderSegments} textColor={appColors.menuText} />
          ),
        )}
      </View>
    </View>
  );
}

/** Receipt: «2 × Café   5,00 €» becomes item on the left, amount aligned on the right. */
function ReceiptDocument({ readingDocument, renderSegments }: DocumentProps) {
  const documentStyles = useDocumentStyles();
  const appColors = useAppColors();
  const [headline = [], ...bodyLines] = readingDocument.documentLines;
  return (
    <View style={documentStyles.receipt}>
      <AppIcon iconName="receipt-outline" iconSize={26} iconColor={appColors.paperText} />
      <DocumentLine segments={headline} textStyle={[documentStyles.paperLine, documentStyles.receiptHeadline]} renderSegments={renderSegments} textColor={appColors.paperText} />
      <View style={documentStyles.receiptRule} />
      {bodyLines.map((documentLine, lineIndex) => {
        const columns = splitIntoColumns(documentLine);
        if (columns.length === 2) {
          const [itemCell = [], amountCell = []] = columns;
          const isTotal = isTotalLine(documentLine);
          return (
            <View key={lineIndex} style={[documentStyles.receiptRow, isTotal && documentStyles.receiptTotalRow]}>
              <Text accessibilityLanguage="fr-FR" style={[documentStyles.paperLine, documentStyles.flexText, isTotal && documentStyles.receiptTotal, { color: appColors.paperText }]}>
                {renderSegments(itemCell, appColors.paperText)}
              </Text>
              <Text accessibilityLanguage="fr-FR" style={[documentStyles.paperLine, documentStyles.receiptAmount, isTotal && documentStyles.receiptTotal, { color: appColors.paperText }]}>
                {renderSegments(amountCell, appColors.paperText)}
              </Text>
            </View>
          );
        }
        return <DocumentLine key={lineIndex} segments={documentLine} textStyle={[documentStyles.paperLine, documentStyles.receiptFooter]} renderSegments={renderSegments} textColor={appColors.paperText} />;
      })}
    </View>
  );
}

function EventProgramDocument({ readingDocument, renderSegments }: DocumentProps) {
  const documentStyles = useDocumentStyles();
  const appColors = useAppColors();
  const [headline = [], ...bodyLines] = readingDocument.documentLines;
  return (
    <View style={documentStyles.poster}>
      <View style={documentStyles.posterIcon}>
        <AppIcon iconName="sparkles" iconSize={30} iconColor={appColors.posterHighlight} />
      </View>
      <DocumentLine segments={headline} textStyle={documentStyles.posterHeadline} renderSegments={renderSegments} textColor={appColors.posterHighlight} />
      {bodyLines.map((documentLine, lineIndex) => {
        const isSubheading = /:\s*$/.test(lineText(documentLine)) || isSectionHeading(documentLine);
        return (
          <BulletOrPlainLine
            key={lineIndex}
            segments={documentLine}
            textStyle={isSubheading ? documentStyles.posterSubheading : documentStyles.posterLine}
            renderSegments={renderSegments}
            textColor={isSubheading ? appColors.posterHighlight : appColors.posterText}
            bulletColor={appColors.posterHighlight}
          />
        );
      })}
    </View>
  );
}

/** Recipe card: numbered steps get a round badge, «Astuce : …» becomes a framed tip. */
function RecipeDocument({ readingDocument, renderSegments }: DocumentProps) {
  const documentStyles = useDocumentStyles();
  const appColors = useAppColors();
  const [headline = [], ...bodyLines] = readingDocument.documentLines;
  return (
    <View style={documentStyles.recipeCard}>
      <View style={documentStyles.recipeHeader}>
        <AppIcon iconName="restaurant-outline" iconSize={26} iconColor={appColors.menuAccent} />
        <View style={documentStyles.flexText}>
          <DocumentLine segments={headline} textStyle={documentStyles.recipeHeadline} renderSegments={renderSegments} textColor={appColors.menuAccent} />
        </View>
      </View>
      {bodyLines.map((documentLine, lineIndex) => {
        const numberedStep = splitNumberedStep(documentLine);
        if (numberedStep) {
          return (
            <View key={lineIndex} style={documentStyles.recipeStepRow}>
              <View style={documentStyles.recipeStepBadge}>
                <Text style={documentStyles.recipeStepNumber}>{numberedStep.stepNumber}</Text>
              </View>
              <View style={documentStyles.flexText}>
                <DocumentLine segments={numberedStep.stepSegments} textStyle={documentStyles.paperLine} renderSegments={renderSegments} textColor={appColors.paperText} />
              </View>
            </View>
          );
        }
        const labeledLine = splitLabeledLine(documentLine);
        if (labeledLine && isTipLabel(labeledLine.labelSegments)) {
          return (
            <View key={lineIndex} style={documentStyles.recipeTip}>
              <AppIcon iconName="bulb-outline" iconSize={24} iconColor={appColors.menuAccent} />
              <View style={documentStyles.flexText}>
                <LabeledOrPlainLine segments={documentLine} textStyle={documentStyles.paperLine} renderSegments={renderSegments} textColor={appColors.paperText} labelColor={appColors.menuAccent} />
              </View>
            </View>
          );
        }
        return (
          <LabeledOrPlainLine key={lineIndex} segments={documentLine} textStyle={documentStyles.paperLine} renderSegments={renderSegments} textColor={appColors.paperText} labelColor={appColors.menuAccent} />
        );
      })}
    </View>
  );
}

/** Weather forecast: sky-blue card; a line without a label is a subheading (the day); a warning gets an icon. */
function WeatherForecastDocument({ readingDocument, renderSegments }: DocumentProps) {
  const documentStyles = useDocumentStyles();
  const appColors = useAppColors();
  const [headline = [], ...bodyLines] = readingDocument.documentLines;
  return (
    <View style={documentStyles.weatherCard}>
      <View style={documentStyles.weatherHeader}>
        <AppIcon iconName="partly-sunny-outline" iconSize={30} iconColor={appColors.weatherAccent} />
        <View style={documentStyles.flexText}>
          <DocumentLine segments={headline} textStyle={documentStyles.weatherHeadline} renderSegments={renderSegments} textColor={appColors.weatherAccent} />
        </View>
      </View>
      {bodyLines.map((documentLine, lineIndex) => {
        const labeledLine = splitLabeledLine(documentLine);
        if (!labeledLine) {
          return <DocumentLine key={lineIndex} segments={documentLine} textStyle={[documentStyles.paperLine, documentStyles.weatherSubheading]} renderSegments={renderSegments} textColor={appColors.weatherText} />;
        }
        if (isWarningLabel(labeledLine.labelSegments)) {
          return (
            <View key={lineIndex} style={documentStyles.weatherWarning}>
              <AppIcon iconName="warning-outline" iconSize={24} iconColor={appColors.weatherAccent} />
              <View style={documentStyles.flexText}>
                <LabeledOrPlainLine segments={documentLine} textStyle={documentStyles.paperLine} renderSegments={renderSegments} textColor={appColors.weatherText} labelColor={appColors.weatherAccent} />
              </View>
            </View>
          );
        }
        return (
          <LabeledOrPlainLine key={lineIndex} segments={documentLine} textStyle={documentStyles.paperLine} renderSegments={renderSegments} textColor={appColors.weatherText} labelColor={appColors.weatherAccent} />
        );
      })}
    </View>
  );
}

/** Tourist information panel: dark brown sign with a frame; the line under the title is its subtitle. */
function InfoPanelDocument({ readingDocument, renderSegments }: DocumentProps) {
  const documentStyles = useDocumentStyles();
  const appColors = useAppColors();
  const [headline = [], ...bodyLines] = readingDocument.documentLines;
  return (
    <View style={documentStyles.infoPanel}>
      <View style={documentStyles.infoPanelHeader}>
        <AppIcon iconName="information-circle" iconSize={30} iconColor={appColors.infoPanelAccent} />
        <View style={documentStyles.flexText}>
          <DocumentLine segments={headline} textStyle={documentStyles.infoPanelHeadline} renderSegments={renderSegments} textColor={appColors.infoPanelAccent} />
        </View>
      </View>
      {bodyLines.map((documentLine, lineIndex) =>
        lineIndex === 0 && documentLine.length > 0 && !splitLabeledLine(documentLine) ? (
          <DocumentLine key={lineIndex} segments={documentLine} textStyle={[documentStyles.paperLine, documentStyles.infoPanelSubtitle]} renderSegments={renderSegments} textColor={appColors.infoPanelText} />
        ) : (
          <LabeledOrPlainLine key={lineIndex} segments={documentLine} textStyle={documentStyles.paperLine} renderSegments={renderSegments} textColor={appColors.infoPanelText} labelColor={appColors.infoPanelAccent} />
        ),
      )}
    </View>
  );
}

/** Handwritten card or postcard: cream paper and blue ink; place and date and the signature on the right. */
function HandwrittenCardDocument({ readingDocument, renderSegments }: DocumentProps) {
  const documentStyles = useDocumentStyles();
  const appColors = useAppColors();
  const signatureIndex = signatureLineIndex(readingDocument.documentLines);
  return (
    <View style={documentStyles.handwrittenCard}>
      <View style={documentStyles.handwrittenPen}>
        <AppIcon iconName="create-outline" iconSize={22} iconColor={appColors.cardInk} />
      </View>
      {readingDocument.documentLines.map((documentLine, lineIndex) => {
        const isRightAligned = lineIndex === signatureIndex || isPlaceAndDateLine(documentLine);
        return (
          <LabeledOrPlainLine
            key={lineIndex}
            segments={documentLine}
            textStyle={isRightAligned ? [documentStyles.handwrittenLine, documentStyles.rightAligned] : documentStyles.handwrittenLine}
            renderSegments={renderSegments}
            textColor={appColors.cardInk}
            labelColor={appColors.cardInk}
          />
        );
      })}
    </View>
  );
}

/** Newspaper clipping: masthead between rules, a headline in capitals, serif body text. */
function NewspaperClippingDocument({ readingDocument, renderSegments }: DocumentProps) {
  const documentStyles = useDocumentStyles();
  const appColors = useAppColors();
  const [masthead = [], ...bodyLines] = readingDocument.documentLines;
  return (
    <View style={documentStyles.newspaper}>
      <View style={documentStyles.newspaperMasthead}>
        <AppIcon iconName="newspaper-outline" iconSize={22} iconColor={appColors.newspaperText} />
        <View style={documentStyles.flexText}>
          <DocumentLine segments={masthead} textStyle={documentStyles.newspaperMastheadText} renderSegments={renderSegments} textColor={appColors.newspaperText} />
        </View>
      </View>
      {bodyLines.map((documentLine, lineIndex) =>
        isSectionHeading(documentLine) ? (
          <DocumentLine key={lineIndex} segments={documentLine} textStyle={documentStyles.newspaperHeadline} renderSegments={renderSegments} textColor={appColors.newspaperText} />
        ) : (
          <DocumentLine key={lineIndex} segments={documentLine} textStyle={documentStyles.newspaperLine} renderSegments={renderSegments} textColor={appColors.newspaperText} />
        ),
      )}
    </View>
  );
}

/** Three or more columns as a real table: bold header, a rule under every row, wrapped cells. */
function DocumentTable({ headerCells, rows, renderSegments, textColor }: { headerCells: DocumentSegment[][]; rows: DocumentSegment[][][]; renderSegments: RenderSegments; textColor: string }) {
  const documentStyles = useDocumentStyles();
  const columnWeights = tableColumnWeights(headerCells, rows);
  const renderRow = (rowCells: DocumentSegment[][], isHeader: boolean, rowKey: string) => (
    <View key={rowKey} style={[documentStyles.tableRow, isHeader && documentStyles.tableHeaderRow]}>
      {rowCells.map((cellSegments, cellIndex) => (
        <Text
          key={cellIndex}
          accessibilityLanguage="fr-FR"
          // If a word still does not fit, Android breaks it with a hyphen instead of cutting it silently.
          android_hyphenationFrequency="normal"
          style={[
            documentStyles.tableCell,
            cellIndex === 0 && documentStyles.tableFirstCell,
            isHeader && documentStyles.tableHeaderCell,
            { flex: columnWeights[cellIndex] ?? 1, color: textColor },
          ]}
        >
          {renderSegments(cellSegments, textColor)}
        </Text>
      ))}
    </View>
  );
  return (
    <View style={documentStyles.table}>
      {renderRow(headerCells, true, 'header')}
      {rows.map((rowCells, rowIndex) => renderRow(rowCells, false, `row-${rowIndex}`))}
    </View>
  );
}

/** A table on a narrow screen: one card per row, the first cell as title and the others as «Header : value». */
function DocumentTableAsCards({ headerCells, rows, renderSegments, textColor }: { headerCells: DocumentSegment[][]; rows: DocumentSegment[][][]; renderSegments: RenderSegments; textColor: string }) {
  const documentStyles = useDocumentStyles();
  return (
    <View style={documentStyles.tableCards}>
      {/* The first header («Pièce») stays visible above the cards: it can be a word to tap. */}
      <Text accessibilityLanguage="fr-FR" style={[documentStyles.tableCardsHeading, { color: textColor }]}>
        {renderSegments(headerCells[0] ?? [], textColor)}
      </Text>
      {rows.map((rowCells, rowIndex) => {
        const [titleCell = [], ...valueCells] = rowCells;
        return (
          <View key={rowIndex} style={documentStyles.tableCard}>
            <Text accessibilityLanguage="fr-FR" style={[documentStyles.tableCardTitle, { color: textColor }]}>
              {renderSegments(titleCell, textColor)}
            </Text>
            {valueCells.map((valueSegments, valueIndex) => (
              <Text key={valueIndex} accessibilityLanguage="fr-FR" android_hyphenationFrequency="normal" style={[documentStyles.tableCardLine, { color: textColor }]}>
                <Text style={documentStyles.tableCardLabel}>{renderSegments(headerCells[valueIndex + 1] ?? [], textColor)}</Text>
                {' : '}
                {renderSegments(valueSegments, textColor)}
              </Text>
            ))}
          </View>
        );
      })}
    </View>
  );
}

/** Two cells side by side («Locataire : …   Propriétaire : …»); they wrap under each other when narrow. */
function DocumentPair({ cells, renderSegments, textColor, labelColor }: { cells: DocumentSegment[][]; renderSegments: RenderSegments; textColor: string; labelColor: string }) {
  const documentStyles = useDocumentStyles();
  return (
    <View style={documentStyles.pairRow}>
      {cells.map((cellSegments, cellIndex) => (
        <View key={cellIndex} style={documentStyles.pairCell}>
          <LabeledOrPlainLine segments={cellSegments} textStyle={documentStyles.paperLine} renderSegments={renderSegments} textColor={textColor} labelColor={labelColor} />
        </View>
      ))}
    </View>
  );
}

/** La Poste price list: yellow band, a table of weights and prices, ticks for what is included. */
function PriceTableDocument({ readingDocument, renderSegments }: DocumentProps) {
  const documentStyles = useDocumentStyles();
  const appColors = useAppColors();
  const [headline = [], ...bodyLines] = readingDocument.documentLines;
  return (
    <View style={documentStyles.priceList}>
      <View style={documentStyles.postBand}>
        <AppIcon iconName="cube-outline" iconSize={28} iconColor={appColors.onPostBand} />
        <View style={documentStyles.flexText}>
          <DocumentLine segments={headline} textStyle={documentStyles.postBandHeadline} renderSegments={renderSegments} textColor={appColors.onPostBand} />
        </View>
      </View>
      <View style={documentStyles.priceListBody}>
        {groupColumnBlocks(bodyLines).map((columnBlock, blockIndex) => {
          if (columnBlock.kind === 'table') {
            return <DocumentTable key={blockIndex} headerCells={columnBlock.headerCells} rows={columnBlock.rows} renderSegments={renderSegments} textColor={appColors.paperText} />;
          }
          if (columnBlock.kind === 'pair') {
            return <DocumentPair key={blockIndex} cells={columnBlock.cells} renderSegments={renderSegments} textColor={appColors.paperText} labelColor={appColors.paperText} />;
          }
          const includedService = splitCheckmarkLine(columnBlock.segments);
          if (includedService) {
            return (
              <View key={blockIndex} style={documentStyles.checkmarkRow}>
                <AppIcon iconName="checkmark-circle" iconSize={22} iconColor={appColors.goodWordText} />
                <View style={documentStyles.flexText}>
                  <DocumentLine segments={includedService} textStyle={documentStyles.paperLine} renderSegments={renderSegments} textColor={appColors.paperText} />
                </View>
              </View>
            );
          }
          return (
            <LabeledOrPlainLine key={blockIndex} segments={columnBlock.segments} textStyle={documentStyles.paperLine} renderSegments={renderSegments} textColor={appColors.paperText} labelColor={appColors.paperText} />
          );
        })}
      </View>
    </View>
  );
}

/** «État des lieux»: a printed form with the rooms as a table (one card per room on a narrow screen) and the signatures at the bottom. */
function InventoryReportDocument({ readingDocument, renderSegments }: DocumentProps) {
  const documentStyles = useDocumentStyles();
  const appColors = useAppColors();
  const [headline = [], ...bodyLines] = readingDocument.documentLines;
  const { width: windowWidth, fontScale: systemFontScale } = useWindowDimensions();
  const learnerFontScale = useFontScale();
  return (
    <View style={documentStyles.reportSheet}>
      <View style={documentStyles.reportHeader}>
        <AppIcon iconName="clipboard-outline" iconSize={26} iconColor={appColors.paperText} />
        <View style={documentStyles.flexText}>
          <DocumentLine segments={headline} textStyle={documentStyles.reportHeadline} renderSegments={renderSegments} textColor={appColors.paperText} />
        </View>
      </View>
      {groupColumnBlocks(bodyLines).map((columnBlock, blockIndex) => {
        if (columnBlock.kind === 'table') {
          const TableView = showsTableRowsAsCards(windowWidth, learnerFontScale * systemFontScale, columnBlock.headerCells.length) ? DocumentTableAsCards : DocumentTable;
          return <TableView key={blockIndex} headerCells={columnBlock.headerCells} rows={columnBlock.rows} renderSegments={renderSegments} textColor={appColors.paperText} />;
        }
        if (columnBlock.kind === 'pair') {
          return <DocumentPair key={blockIndex} cells={columnBlock.cells} renderSegments={renderSegments} textColor={appColors.paperText} labelColor={appColors.paperText} />;
        }
        return (
          <LabeledOrPlainLine key={blockIndex} segments={columnBlock.segments} textStyle={documentStyles.paperLine} renderSegments={renderSegments} textColor={appColors.paperText} labelColor={appColors.paperText} />
        );
      })}
    </View>
  );
}

/** Group chat: the group name and its members on top, then every message with its sender. */
function GroupChatDocument(documentProps: DocumentProps) {
  const documentStyles = useDocumentStyles();
  const appColors = useAppColors();
  const groupChat = documentProps.readingDocument.groupChat;
  if (!groupChat) return <MessageDocument {...documentProps} />;
  return (
    <View style={documentStyles.chatWindow}>
      <View style={documentStyles.chatHeader}>
        <AppIcon iconName="people-circle-outline" iconSize={34} iconColor={appColors.primary} />
        <View style={documentStyles.flexText}>
          <Text style={documentStyles.chatGroupName} accessibilityLanguage="fr-FR">
            {groupChat.groupName}
          </Text>
          <Text style={documentStyles.chatMemberCount}>{text.groupMemberCount(groupChat.memberCount)}</Text>
        </View>
      </View>
      <View style={documentStyles.chatMessages}>
        {groupChat.messages.map((chatMessage, messageIndex) => (
          <MessageBubble key={messageIndex} senderName={chatMessage.senderName}>
            {chatMessage.lines.map((messageLine, lineIndex) => (
              <DocumentLine key={lineIndex} segments={messageLine} textStyle={documentStyles.messageLine} renderSegments={documentProps.renderSegments} textColor={appColors.messageBubbleText} />
            ))}
          </MessageBubble>
        ))}
      </View>
    </View>
  );
}

const useDocumentStyles = createThemedStyles((appColors) => ({
  flexText: { flex: 1 },
  paperLine: { fontSize: 19, lineHeight: 28 },
  bulletRow: { flexDirection: 'row', gap: 8 },
  bulletText: { flex: 1 },

  noticeSheet: {
    backgroundColor: appColors.paperBackground,
    borderRadius: 4,
    paddingTop: 26,
    paddingBottom: 20,
    paddingHorizontal: 18,
    borderWidth: 1,
    borderColor: appColors.border,
    boxShadow: '0px 3px 10px rgba(0, 0, 0, 0.14)',
    gap: 2,
  },
  pin: { position: 'absolute', top: 8, alignSelf: 'center', width: 14, height: 14, borderRadius: 7, backgroundColor: appColors.accentEnd },
  noticeHeadline: { fontSize: 21, fontWeight: '800', letterSpacing: 0.5, textAlign: 'center', marginBottom: 6 },

  chalkboardFrame: { borderRadius: 10, padding: 8, backgroundColor: appColors.controlBorder },
  chalkboard: { backgroundColor: appColors.chalkboardBackground, borderRadius: 4, paddingVertical: 18, paddingHorizontal: 18, gap: 2 },
  chalkLine: { fontSize: 21, lineHeight: 32, fontWeight: '600', letterSpacing: 0.4 },
  chalkIcon: { alignItems: 'flex-end', marginTop: 4 },

  messageLine: { fontSize: 20, lineHeight: 29 },

  emailSheet: { backgroundColor: appColors.paperBackground, borderRadius: 10, paddingVertical: 16, paddingHorizontal: 18, borderWidth: 1, borderColor: appColors.border, gap: 2 },
  emailHeaderRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  emailHeaderTexts: { flex: 1, gap: 2 },
  emailHeader: { fontSize: 17, color: appColors.mutedText },
  emailSubject: { fontWeight: '700', color: appColors.paperText },
  emailDivider: { height: 1, backgroundColor: appColors.border, marginVertical: 10 },

  board: { backgroundColor: appColors.boardBackground, borderRadius: 10, padding: 14, gap: 4, borderWidth: 3, borderColor: 'rgba(255, 255, 255, 0.14)' },
  boardHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingBottom: 8 },
  boardHeadline: { fontSize: 19, fontWeight: '800', letterSpacing: 1 },
  departure: { borderTopWidth: 1, borderTopColor: 'rgba(255, 255, 255, 0.14)', paddingVertical: 8, gap: 2 },
  departureRow: { flexDirection: 'row', alignItems: 'baseline', gap: 12 },
  boardTime: { fontSize: 22, fontWeight: '800', fontVariant: ['tabular-nums'], minWidth: 64 },
  boardDestination: { flex: 1, fontSize: 21, fontWeight: '800', letterSpacing: 0.5 },
  boardLine: { fontSize: 18, lineHeight: 26 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  boardStatus: { fontWeight: '700' },

  packageBox: { borderRadius: 10, borderWidth: 2, borderColor: appColors.packageBand, backgroundColor: appColors.paperBackground, overflow: 'hidden' },
  packageBand: { backgroundColor: appColors.packageBand, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, paddingHorizontal: 14 },
  packageHeadline: { fontSize: 20, lineHeight: 27, fontWeight: '800' },
  packageBody: { padding: 16, gap: 4 },

  prescriptionSheet: {
    backgroundColor: appColors.paperBackground,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: appColors.border,
    borderLeftWidth: 5,
    borderLeftColor: appColors.masculine,
    paddingVertical: 16,
    paddingHorizontal: 16,
    gap: 6,
  },
  prescriptionHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: 1, borderBottomColor: appColors.border, paddingBottom: 10, marginBottom: 4 },
  prescriptionHeadline: { fontWeight: '800' },

  menuOuter: { backgroundColor: appColors.menuBackground, borderRadius: 6, borderWidth: 2, borderColor: appColors.menuAccent, padding: 5 },
  menuInner: { borderWidth: 1, borderColor: appColors.menuAccent, borderRadius: 3, paddingVertical: 18, paddingHorizontal: 14, alignItems: 'center', gap: 2 },
  menuHeadline: { fontFamily: appFonts.display, fontSize: 21, lineHeight: 30, textAlign: 'center', marginBottom: 4 },
  menuSectionRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6 },
  menuRule: { height: 1, width: 28, backgroundColor: appColors.menuAccent },
  menuSection: { fontFamily: appFonts.displaySemiBold, fontSize: 19, letterSpacing: 2 },
  menuLine: { fontSize: 19, lineHeight: 28, textAlign: 'center' },

  receipt: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: 420,
    backgroundColor: appColors.paperBackground,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: appColors.controlBorder,
    paddingVertical: 16,
    paddingHorizontal: 16,
    alignItems: 'center',
    gap: 2,
  },
  receiptHeadline: { fontWeight: '800', textAlign: 'center' },
  receiptRule: { alignSelf: 'stretch', borderTopWidth: 1, borderStyle: 'dashed', borderColor: appColors.controlBorder, marginVertical: 8 },
  receiptRow: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  receiptAmount: { fontFamily: 'monospace', fontVariant: ['tabular-nums'], textAlign: 'right' },
  receiptTotalRow: { borderTopWidth: 1, borderStyle: 'dashed', borderColor: appColors.controlBorder, paddingTop: 6, marginTop: 4 },
  receiptTotal: { fontWeight: '800', fontSize: 20 },
  receiptFooter: { alignSelf: 'stretch', textAlign: 'center' },

  poster: { backgroundColor: appColors.posterBackground, borderRadius: 12, paddingVertical: 20, paddingHorizontal: 18, gap: 4, alignItems: 'stretch' },
  posterIcon: { alignItems: 'center' },
  posterHeadline: { fontFamily: appFonts.display, fontSize: 22, lineHeight: 32, textAlign: 'center', marginBottom: 4 },
  posterSubheading: { fontSize: 19, lineHeight: 28, fontWeight: '800', marginTop: 4 },
  posterLine: { fontSize: 19, lineHeight: 28 },

  lineLabel: { fontWeight: '800' },
  rightAligned: { textAlign: 'right' },

  recipeCard: { backgroundColor: appColors.paperBackground, borderRadius: 12, borderWidth: 2, borderColor: appColors.menuAccent, paddingVertical: 16, paddingHorizontal: 16, gap: 6 },
  recipeHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: 1, borderBottomColor: appColors.border, paddingBottom: 10, marginBottom: 2 },
  recipeHeadline: { fontFamily: appFonts.displaySemiBold, fontSize: 20, lineHeight: 28 },
  recipeStepRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  recipeStepBadge: { minWidth: 30, height: 30, borderRadius: 15, backgroundColor: appColors.menuAccent, alignItems: 'center', justifyContent: 'center', marginTop: 0 },
  recipeStepNumber: { fontSize: 18, fontWeight: '800', color: appColors.onAccentText },
  recipeTip: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, borderWidth: 1.5, borderColor: appColors.menuAccent, borderStyle: 'dashed', borderRadius: 10, padding: 10, marginTop: 4 },

  weatherCard: { backgroundColor: appColors.weatherBackground, borderRadius: 14, paddingVertical: 16, paddingHorizontal: 16, gap: 4 },
  weatherHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingBottom: 4 },
  weatherHeadline: { fontSize: 20, lineHeight: 28, fontWeight: '800', letterSpacing: 0.5 },
  weatherSubheading: { fontWeight: '800' },
  weatherWarning: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, borderLeftWidth: 4, borderLeftColor: appColors.weatherAccent, paddingLeft: 8, marginVertical: 4 },

  infoPanel: { backgroundColor: appColors.infoPanelBackground, borderRadius: 8, borderWidth: 3, borderColor: appColors.infoPanelAccent, paddingVertical: 16, paddingHorizontal: 16, gap: 4 },
  infoPanelHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  infoPanelHeadline: { fontFamily: appFonts.display, fontSize: 20, lineHeight: 28 },
  infoPanelSubtitle: { fontStyle: 'italic', marginBottom: 4 },

  handwrittenCard: {
    backgroundColor: appColors.cardPaperBackground,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: appColors.border,
    paddingVertical: 20,
    paddingHorizontal: 18,
    boxShadow: '0px 3px 10px rgba(0, 0, 0, 0.14)',
    gap: 2,
  },
  handwrittenPen: { position: 'absolute', top: 8, right: 10 },
  handwrittenLine: { fontFamily: 'serif', fontStyle: 'italic', fontSize: 20, lineHeight: 30 },

  newspaper: { backgroundColor: appColors.newspaperBackground, borderRadius: 2, paddingVertical: 14, paddingHorizontal: 16, gap: 2, borderWidth: 1, borderColor: appColors.border },
  newspaperMasthead: { flexDirection: 'row', alignItems: 'center', gap: 8, borderTopWidth: 2, borderBottomWidth: 2, borderColor: appColors.newspaperText, paddingVertical: 4, marginBottom: 6 },
  newspaperMastheadText: { fontFamily: 'serif', fontSize: 18, fontWeight: '700', letterSpacing: 1 },
  newspaperHeadline: { fontFamily: 'serif', fontSize: 25, lineHeight: 32, fontWeight: '900', textAlign: 'center', marginVertical: 4 },
  newspaperLine: { fontFamily: 'serif', fontSize: 19, lineHeight: 28 },

  table: { borderTopWidth: 1, borderColor: appColors.controlBorder, marginVertical: 4 },
  tableRow: { flexDirection: 'row', gap: 8, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: appColors.border },
  tableHeaderRow: { borderBottomWidth: 2, borderBottomColor: appColors.controlBorder },
  tableCell: { flex: 1, fontSize: 18, lineHeight: 25 },
  tableFirstCell: { fontWeight: '700' },
  tableHeaderCell: { fontWeight: '800' },
  tableCards: { gap: 10, marginVertical: 4 },
  tableCardsHeading: { fontSize: 18, fontWeight: '800', borderBottomWidth: 2, borderBottomColor: appColors.controlBorder, paddingBottom: 4 },
  tableCard: { borderWidth: 1, borderColor: appColors.controlBorder, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, gap: 4 },
  tableCardTitle: { fontSize: 19, lineHeight: 26, fontWeight: '800' },
  tableCardLine: { fontSize: 18, lineHeight: 25 },
  tableCardLabel: { fontWeight: '700' },
  pairRow: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16 },
  pairCell: { flexGrow: 1, flexBasis: 140 },

  priceList: { borderRadius: 10, borderWidth: 1, borderColor: appColors.controlBorder, backgroundColor: appColors.paperBackground, overflow: 'hidden' },
  postBand: { backgroundColor: appColors.postBand, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, paddingHorizontal: 14 },
  postBandHeadline: { fontSize: 19, lineHeight: 26, fontWeight: '800' },
  priceListBody: { padding: 14, gap: 4 },
  checkmarkRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },

  reportSheet: { backgroundColor: appColors.paperBackground, borderRadius: 4, borderWidth: 1, borderColor: appColors.controlBorder, paddingVertical: 16, paddingHorizontal: 14, gap: 4 },
  reportHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: 3, borderBottomColor: appColors.paperText, paddingBottom: 8, marginBottom: 4 },
  reportHeadline: { fontSize: 20, lineHeight: 27, fontWeight: '900', letterSpacing: 1 },

  chatWindow: { borderRadius: 14, borderWidth: 1, borderColor: appColors.border, backgroundColor: appColors.cardBackground, overflow: 'hidden' },
  chatHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 14, borderBottomWidth: 1, borderBottomColor: appColors.border },
  chatGroupName: { fontSize: 19, fontWeight: '800', color: appColors.text },
  chatMemberCount: { fontSize: 18, color: appColors.mutedText },
  chatMessages: { padding: 12, gap: 12 },

  tappableWord: { textDecorationLine: 'underline', fontStyle: 'italic', fontWeight: '700' },
  shownWord: {
    textDecorationLine: 'underline',
    fontStyle: 'italic',
    fontWeight: '700',
    color: appColors.text,
    textDecorationColor: appColors.text,
    backgroundColor: appColors.selectedBackground,
  },
  glossarySheetBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0, 0, 0, 0.12)' },
  glossarySheetDismissArea: { flex: 1 },
  glossarySheet: { paddingHorizontal: 12, paddingTop: 4, paddingBottom: 12 },
  glossaryCard: { backgroundColor: appColors.cardBackground, borderRadius: 14, borderWidth: 2, borderColor: appColors.primary, padding: 14, gap: 8 },
  glossaryFrench: { fontSize: 22, fontWeight: '700', color: appColors.text },
  glossaryGerman: { fontSize: 19, color: appColors.mutedText },
}));
