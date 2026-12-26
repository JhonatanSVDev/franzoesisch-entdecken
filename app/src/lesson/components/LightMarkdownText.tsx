import { View, type StyleProp, type TextStyle } from 'react-native';
import { Text } from '../../ui/AppText';
import { createThemedStyles } from '../../ui/ThemeContext';
import { parseMarkdownBlocks, type TextRun } from '../lightMarkdown';

function TextRuns({ textRuns }: { textRuns: readonly TextRun[] }) {
  const markdownStyles = useMarkdownStyles();
  return textRuns.map((textRun, runIndex) => (
    <Text key={runIndex} style={[textRun.isBold && markdownStyles.bold, textRun.isItalic && markdownStyles.italic]}>
      {textRun.text}
    </Text>
  ));
}

/**
 * Light markdown as text (micro explanations, tips, «Gut zu wissen»). A table row reads
 * «Deutsch → Français»: real columns would not fit at large text sizes.
 */
export function LightMarkdownText({ markdownText, paragraphStyle }: { markdownText: string; paragraphStyle?: StyleProp<TextStyle> }) {
  const markdownStyles = useMarkdownStyles();
  return (
    <View style={markdownStyles.blocks}>
      {parseMarkdownBlocks(markdownText).map((markdownBlock, blockIndex) => {
        if (markdownBlock.kind === 'listItem') {
          return (
            <View key={blockIndex} style={markdownStyles.listItem}>
              <Text style={[markdownStyles.paragraph, paragraphStyle, markdownStyles.listMarker]}>{markdownBlock.marker}</Text>
              <Text selectable style={[markdownStyles.paragraph, paragraphStyle, markdownStyles.listText]}>
                <TextRuns textRuns={markdownBlock.textRuns} />
              </Text>
            </View>
          );
        }
        if (markdownBlock.kind === 'tableRow') {
          return (
            <Text selectable key={blockIndex} style={[markdownStyles.paragraph, paragraphStyle, markdownBlock.isHeader ? markdownStyles.tableHeader : markdownStyles.tableRow]}>
              {markdownBlock.cells.map((cellRuns, cellIndex) => (
                <Text key={cellIndex}>
                  {cellIndex > 0 ? '  →  ' : ''}
                  <TextRuns textRuns={cellRuns} />
                </Text>
              ))}
            </Text>
          );
        }
        return (
          <Text selectable key={blockIndex} style={[markdownStyles.paragraph, paragraphStyle]}>
            <TextRuns textRuns={markdownBlock.textRuns} />
          </Text>
        );
      })}
    </View>
  );
}

const useMarkdownStyles = createThemedStyles((appColors) => ({
  blocks: { gap: 8 },
  paragraph: { fontSize: 18, lineHeight: 27, color: appColors.text },
  bold: { fontWeight: '700' },
  italic: { fontStyle: 'italic', color: appColors.masculine },
  listItem: { flexDirection: 'row', gap: 8, paddingLeft: 4 },
  listMarker: { minWidth: 18 },
  listText: { flex: 1 },
  tableHeader: { fontWeight: '700', color: appColors.mutedText },
  tableRow: { borderBottomWidth: 1, borderBottomColor: appColors.border, paddingBottom: 6 },
}));
