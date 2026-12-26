/**
 * «Was bedeuten die Farben?» (PRD v7 2.5): a panel that explains in German the gender colours, the
 * grey silent letters and the liaison arc, with a tappable example of each.
 * - It opens once by itself, as a mini tutorial, the first time marks appear in a lesson.
 * - The «?» button on vocabulary cards and dialogues and the button in the settings open it any time.
 * One panel for the whole app: MarkingsLegendProvider renders it, useMarkingsLegend() opens it.
 */
import type { MarkedSentence } from '@franzoesisch/content-schema';
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { Modal, Pressable, View } from 'react-native';
import { speakFrench } from '../audio/audioPlayback';
import { germanTexts } from '../i18n/de';
import { useAppConfig } from '../practice/AppConfigContext';
import { useSettings } from '../settings/SettingsContext';
import { ActionButton } from '../ui/ActionButton';
import { AppIcon } from '../ui/AppIcon';
import { Text } from '../ui/AppText';
import { MarkedSentenceView } from '../ui/MarkedSentenceView';
import { BodyText, Card, Heading, Screen, SectionHeader } from '../ui/Screen';
import { MINIMUM_TOUCH_SIZE } from '../ui/theme';
import { createThemedStyles, useAppColors } from '../ui/ThemeContext';
import { LEGEND_SECTIONS, type LegendSection } from './legendExamples';

const text = germanTexts.markings;

interface MarkingsLegendContextValue {
  openMarkingsLegend: () => void;
  /** Opens the panel as a mini tutorial, only if she has never seen it. */
  showMarkingsTutorialOnce: () => void;
}

const MarkingsLegendContext = createContext<MarkingsLegendContextValue | null>(null);

const SECTION_TEXTS: Record<LegendSection['sectionKey'], { title: string; body: string }> = {
  gender: { title: text.genderTitle, body: text.genderText },
  silentLetters: { title: text.silentTitle, body: text.silentText },
  liaison: { title: text.liaisonTitle, body: text.liaisonText },
};

function TappableExample({ example }: { example: MarkedSentence }) {
  const legendStyles = useLegendStyles();
  const appColors = useAppColors();
  const { appConfig } = useAppConfig();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={text.exampleAccessibility(example.cleanText)}
      accessibilityLanguage="fr-FR"
      onPress={() => void speakFrench(example.cleanText, 'normal', appConfig.voices.claire)}
      style={({ pressed }) => [legendStyles.example, pressed && legendStyles.pressedExample]}
    >
      <View style={legendStyles.exampleSentence} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <MarkedSentenceView sentence={example} textSize="large" isWordLookupEnabled={false} />
      </View>
      <AppIcon iconName="volume-high" iconSize={22} iconColor={appColors.primary} />
    </Pressable>
  );
}

function MarkingsLegendPanel({ onClose }: { onClose: () => void }) {
  const legendStyles = useLegendStyles();
  return (
    <Screen footer={<ActionButton buttonLabel={text.closeLegend} buttonSize="big" iconName="checkmark" onPress={onClose} />}>
      <Heading>{text.legendTitle}</Heading>
      <BodyText>{text.legendIntro}</BodyText>
      {LEGEND_SECTIONS.map((legendSection) => (
        <Card key={legendSection.sectionKey}>
          <Text accessibilityRole="header" style={legendStyles.sectionTitle}>
            {SECTION_TEXTS[legendSection.sectionKey].title}
          </Text>
          <BodyText>{SECTION_TEXTS[legendSection.sectionKey].body}</BodyText>
          <View style={legendStyles.exampleList}>
            {legendSection.examples.map((example) => (
              <TappableExample key={example.cleanText} example={example} />
            ))}
          </View>
          <BodyText isMuted>{text.examplePlayHint}</BodyText>
        </Card>
      ))}
      <Card>
        <SectionHeader iconName="information-circle">{text.lightMarkupTitle}</SectionHeader>
        <BodyText>{text.lightMarkupText}</BodyText>
      </Card>
    </Screen>
  );
}

export function MarkingsLegendProvider({ children }: { children: ReactNode }) {
  const { appSettings, updateSetting } = useSettings();
  const [isLegendVisible, setIsLegendVisible] = useState(false);
  /** The tutorial opens at most once per app start, even before the setting is saved. */
  const hasShownTutorialRef = useRef(false);

  const openMarkingsLegend = useCallback(() => setIsLegendVisible(true), []);
  const showMarkingsTutorialOnce = useCallback(() => {
    if (appSettings.hasSeenMarkingsLegend || hasShownTutorialRef.current) return;
    hasShownTutorialRef.current = true;
    setIsLegendVisible(true);
  }, [appSettings.hasSeenMarkingsLegend]);
  const closeMarkingsLegend = useCallback(() => {
    setIsLegendVisible(false);
    if (!appSettings.hasSeenMarkingsLegend) updateSetting('hasSeenMarkingsLegend', true);
  }, [appSettings.hasSeenMarkingsLegend, updateSetting]);

  const contextValue = useMemo(() => ({ openMarkingsLegend, showMarkingsTutorialOnce }), [openMarkingsLegend, showMarkingsTutorialOnce]);
  return (
    <MarkingsLegendContext.Provider value={contextValue}>
      {children}
      <Modal visible={isLegendVisible} animationType="slide" onRequestClose={closeMarkingsLegend}>
        {isLegendVisible ? <MarkingsLegendPanel onClose={closeMarkingsLegend} /> : null}
      </Modal>
    </MarkingsLegendContext.Provider>
  );
}

export function useMarkingsLegend(): MarkingsLegendContextValue {
  const contextValue = useContext(MarkingsLegendContext);
  if (!contextValue) throw new Error('useMarkingsLegend must be used inside MarkingsLegendProvider');
  return contextValue;
}

/** The round «?» next to the title of vocabulary cards and dialogues. */
export function MarkingsHelpButton() {
  const legendStyles = useLegendStyles();
  const appColors = useAppColors();
  const { openMarkingsLegend } = useMarkingsLegend();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={text.openLegend}
      onPress={openMarkingsLegend}
      hitSlop={8}
      style={({ pressed }) => [legendStyles.helpButton, pressed && legendStyles.pressedExample]}
    >
      <AppIcon iconName="help" iconSize={24} iconColor={appColors.primary} />
    </Pressable>
  );
}

/** A step title with the «?» button at its right. */
export function HeadingWithMarkingsHelp({ children }: { children: string }) {
  const legendStyles = useLegendStyles();
  return (
    <View style={legendStyles.headingRow}>
      <View style={legendStyles.headingText}>
        <Heading>{children}</Heading>
      </View>
      <MarkingsHelpButton />
    </View>
  );
}

const useLegendStyles = createThemedStyles((appColors) => ({
  sectionTitle: { fontSize: 20, fontWeight: '700', color: appColors.text },
  exampleList: { gap: 10 },
  example: {
    minHeight: MINIMUM_TOUCH_SIZE,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: appColors.controlBorder,
    backgroundColor: appColors.feedbackBackground,
  },
  pressedExample: { opacity: 0.7 },
  exampleSentence: { flex: 1 },
  helpButton: {
    width: MINIMUM_TOUCH_SIZE,
    height: MINIMUM_TOUCH_SIZE,
    borderRadius: MINIMUM_TOUCH_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: appColors.controlBorder,
    backgroundColor: appColors.feedbackBackground,
  },
  headingRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  headingText: { flex: 1 },
}));
