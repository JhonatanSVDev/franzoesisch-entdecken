import { createContext, useCallback, useContext, useMemo, useRef, type ComponentRef, type ReactNode, type RefObject } from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppIcon, type AppIconName } from './AppIcon';
import { Text } from './AppText';
import { appFonts } from './theme';
import { createThemedStyles, useAppColors } from './ThemeContext';

/** Space kept above an element the screen scrolls to (e.g. the dialogue line that is playing). */
const SCROLL_TARGET_TOP_MARGIN = 24;

export interface ScreenScroll {
  /** Scrolls the page so that the element starts near the top. Does nothing outside a Screen. */
  scrollToElement: (elementRef: RefObject<ComponentRef<typeof View> | null>) => void;
}

const ScreenScrollContext = createContext<ScreenScroll>({ scrollToElement: () => undefined });

export function useScreenScroll(): ScreenScroll {
  return useContext(ScreenScrollContext);
}

/** Scrollable page with the app's background and an optional fixed footer (e.g. the big «Weiter»). */
export function Screen({ children, footer, isAboveTabBar = false }: { children: ReactNode; footer?: ReactNode; /** The bar already keeps the space of Android's buttons free. */ isAboveTabBar?: boolean }) {
  const screenStyles = useScreenStyles();
  const scrollViewRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const scrollToElement = useCallback((elementRef: RefObject<ComponentRef<typeof View> | null>) => {
    const scrollView = scrollViewRef.current;
    const scrollContent = scrollView?.getInnerViewRef();
    if (!scrollView || !scrollContent || !elementRef.current) return;
    elementRef.current.measureLayout(scrollContent, (_elementX, elementY) => {
      scrollView.scrollTo({ y: Math.max(0, elementY - SCROLL_TARGET_TOP_MARGIN), animated: true });
    });
  }, []);
  const screenScroll = useMemo<ScreenScroll>(() => ({ scrollToElement }), [scrollToElement]);
  return (
    <SafeAreaView style={screenStyles.safeArea} edges={isAboveTabBar ? ['left', 'right'] : ['bottom', 'left', 'right']}>
      <ScreenScrollContext.Provider value={screenScroll}>
        <ScrollView ref={scrollViewRef} contentContainerStyle={screenStyles.content} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      </ScreenScrollContext.Provider>
      {footer ? <View style={screenStyles.footer}>{footer}</View> : null}
    </SafeAreaView>
  );
}

export function Card({ children }: { children: ReactNode }) {
  const screenStyles = useScreenStyles();
  return <View style={screenStyles.card}>{children}</View>;
}

/** The most important block of a screen: warm background, gold outline and a soft glow. */
export function HeroCard({ children }: { children: ReactNode }) {
  const screenStyles = useScreenStyles();
  return <View style={[screenStyles.card, screenStyles.heroCard]}>{children}</View>;
}

/** Serif title (Cinzel) in pale gold. */
export function Heading({ children }: { children: ReactNode }) {
  const screenStyles = useScreenStyles();
  return (
    <Text accessibilityRole="header" style={screenStyles.heading}>
      {children}
    </Text>
  );
}

/** A question or instruction (whole sentences): bold and large, in the readable system font. */
export function QuestionText({ children }: { children: ReactNode }) {
  const screenStyles = useScreenStyles();
  return (
    <Text selectable accessibilityRole="header" style={screenStyles.question}>
      {children}
    </Text>
  );
}

/** Small gold label in spaced capitals above a title («✦ EPISODE 1»). */
export function Eyebrow({ children, iconName = 'sparkles' }: { children: string; iconName?: AppIconName }) {
  const screenStyles = useScreenStyles();
  const appColors = useAppColors();
  return (
    <View style={screenStyles.eyebrowRow}>
      <AppIcon iconName={iconName} iconSize={15} iconColor={appColors.primary} />
      <Text style={screenStyles.eyebrow}>{children.toUpperCase()}</Text>
    </View>
  );
}

/** Title of a block with its icon (settings sections, lesson steps). */
export function SectionHeader({ children, iconName }: { children: string; iconName: AppIconName }) {
  const screenStyles = useScreenStyles();
  const appColors = useAppColors();
  return (
    <View style={screenStyles.sectionRow}>
      <View style={screenStyles.sectionIcon}>
        <AppIcon iconName={iconName} iconSize={20} iconColor={appColors.primary} />
      </View>
      <Text accessibilityRole="header" style={screenStyles.sectionTitle}>
        {children}
      </Text>
    </View>
  );
}

export function BodyText({ children, isMuted = false }: { children: ReactNode; isMuted?: boolean }) {
  const screenStyles = useScreenStyles();
  return <Text selectable style={[screenStyles.bodyText, isMuted && screenStyles.mutedText]}>{children}</Text>;
}

export function NoticeText({ children }: { children: ReactNode }) {
  const screenStyles = useScreenStyles();
  return <Text selectable style={screenStyles.notice}>{children}</Text>;
}

/** Gold progress bar; the words next to it say the same for TalkBack. */
export function ProgressBar({ progressFraction }: { progressFraction: number }) {
  const screenStyles = useScreenStyles();
  const percent = Math.round(Math.min(1, Math.max(0, progressFraction)) * 100);
  return (
    <View style={screenStyles.progressTrack} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={[screenStyles.progressFill, { width: `${percent}%` }]} />
    </View>
  );
}

const useScreenStyles = createThemedStyles((appColors) => ({
  safeArea: { flex: 1, backgroundColor: appColors.background },
  content: { padding: 16, gap: 16, paddingBottom: 36 },
  footer: { padding: 16, paddingTop: 10, backgroundColor: appColors.background, borderTopWidth: 1, borderTopColor: appColors.border },
  card: { backgroundColor: appColors.cardBackground, borderRadius: 20, padding: 18, gap: 12, borderWidth: 1, borderColor: appColors.border },
  heroCard: {
    backgroundColor: appColors.heroBackground,
    borderColor: appColors.controlBorder,
    borderWidth: 1.5,
    boxShadow: `0px 0px 28px ${appColors.heroGlow}`,
  },
  heading: { fontFamily: appFonts.display, fontSize: 25, lineHeight: 33, color: appColors.titleText, letterSpacing: 0.4 },
  question: { fontSize: 23, lineHeight: 31, fontWeight: '700', color: appColors.text },
  eyebrowRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  eyebrow: { flexShrink: 1, fontSize: 16, fontWeight: '800', letterSpacing: 1.6, color: appColors.primary },
  sectionRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  sectionIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: appColors.feedbackBackground,
    borderWidth: 1,
    borderColor: appColors.controlBorder,
  },
  sectionTitle: { fontFamily: appFonts.displaySemiBold, fontSize: 19, color: appColors.titleText, flexShrink: 1 },
  bodyText: { fontSize: 18, lineHeight: 27, color: appColors.text },
  mutedText: { color: appColors.mutedText, fontSize: 18, lineHeight: 26 },
  notice: {
    fontSize: 18,
    lineHeight: 26,
    color: appColors.text,
    backgroundColor: appColors.noticeBackground,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: appColors.border,
  },
  progressTrack: { height: 10, borderRadius: 5, backgroundColor: appColors.noticeBackground, borderWidth: 1, borderColor: appColors.controlBorder, overflow: 'hidden' },
  progressFill: { height: '100%', backgroundColor: appColors.primary, borderRadius: 5 },
}));
