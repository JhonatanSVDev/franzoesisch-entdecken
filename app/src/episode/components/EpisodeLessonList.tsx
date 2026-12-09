/**
 * The lessons of one episode as numbered "stations" (home screen and episode overview). Status is
 * always text + symbol, never colour alone.
 */
import type { Lesson } from '@franzoesisch/content-schema';
import { useRouter } from 'expo-router';
import { View } from 'react-native';
import { germanTexts } from '../../i18n/de';
import { useLessonProgress } from '../../lesson/LessonProgressContext';
import { describeLessonStatus, type LessonDisplayStatus } from '../../lesson/lessonSteps';
import { ActionButton } from '../../ui/ActionButton';
import { AppIcon, type AppIconName } from '../../ui/AppIcon';
import { Text } from '../../ui/AppText';
import { Card } from '../../ui/Screen';
import { appFonts } from '../../ui/theme';
import { createThemedStyles, useAppColors } from '../../ui/ThemeContext';

const text = germanTexts.home;

const STATUS_TEXT: Record<LessonDisplayStatus, string> = {
  notStarted: text.lessonNotStarted,
  inProgress: text.lessonInProgress,
  completed: text.lessonCompleted,
  skipped: text.lessonSkipped,
};
const STATUS_ICON: Record<LessonDisplayStatus, AppIconName> = {
  notStarted: 'ellipse-outline',
  inProgress: 'time-outline',
  completed: 'checkmark-circle',
  skipped: 'checkmark-done-circle',
};
const BUTTON_ICON: Record<LessonDisplayStatus, AppIconName> = {
  notStarted: 'play',
  inProgress: 'play-forward',
  completed: 'refresh',
  skipped: 'refresh',
};

function lessonButtonLabel(displayStatus: LessonDisplayStatus): string {
  if (displayStatus === 'inProgress') return text.continueLesson;
  return displayStatus === 'completed' || displayStatus === 'skipped' ? text.repeatLesson : text.startLesson;
}

/** Round "station" with the lesson number; a finished lesson shows a check instead. */
function LessonMedallion({ lessonOrder, isFinished }: { lessonOrder: number; isFinished: boolean }) {
  const lessonListStyles = useLessonListStyles();
  const appColors = useAppColors();
  return (
    <View
      style={[lessonListStyles.medallion, isFinished && lessonListStyles.finishedMedallion]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {isFinished ? (
        <AppIcon iconName="checkmark" iconSize={26} iconColor={appColors.onAccentText} />
      ) : (
        <Text style={lessonListStyles.medallionNumber}>{String(lessonOrder)}</Text>
      )}
    </View>
  );
}

export function EpisodeLessonList({ lessons }: { lessons: readonly Lesson[] }) {
  const lessonListStyles = useLessonListStyles();
  const appColors = useAppColors();
  const router = useRouter();
  const { progressByLessonId } = useLessonProgress();
  return (
    <>
      {lessons.map((lesson) => {
        const lessonProgress = progressByLessonId.get(lesson.id);
        const displayStatus = describeLessonStatus(lessonProgress?.status, lessonProgress?.resumeStepKey);
        const isFinished = displayStatus === 'completed' || displayStatus === 'skipped';
        return (
          <Card key={lesson.id}>
            <View style={lessonListStyles.lessonHeader}>
              <LessonMedallion lessonOrder={lesson.order} isFinished={isFinished} />
              <View style={lessonListStyles.lessonTexts}>
                <Text style={lessonListStyles.lessonLabel}>{text.lessonLabel(lesson.order).toUpperCase()}</Text>
                <Text style={lessonListStyles.lessonTitle}>{lesson.titleGerman}</Text>
              </View>
            </View>
            <View style={lessonListStyles.statusRow}>
              <AppIcon iconName={STATUS_ICON[displayStatus]} iconSize={18} iconColor={isFinished ? appColors.goodWordText : appColors.mutedText} />
              <Text style={[lessonListStyles.status, isFinished && lessonListStyles.finishedStatus]}>{STATUS_TEXT[displayStatus]}</Text>
            </View>
            <ActionButton
              buttonSize={isFinished ? 'normal' : 'big'}
              buttonLabel={lessonButtonLabel(displayStatus)}
              iconName={BUTTON_ICON[displayStatus]}
              accessibilityLabel={text.lessonButtonAccessibility(lessonButtonLabel(displayStatus), lesson.titleGerman)}
              onPress={() => router.push({ pathname: '/lesson/[lessonId]', params: { lessonId: lesson.id } })}
            />
          </Card>
        );
      })}
    </>
  );
}

const useLessonListStyles = createThemedStyles((appColors) => ({
  lessonHeader: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  lessonTexts: { flex: 1, gap: 2 },
  medallion: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: appColors.heroBackground,
    borderWidth: 2,
    borderColor: appColors.primary,
  },
  finishedMedallion: { backgroundColor: appColors.primary },
  medallionNumber: { fontFamily: appFonts.display, fontSize: 22, color: appColors.titleText },
  lessonLabel: { fontSize: 16, fontWeight: '800', letterSpacing: 1.2, color: appColors.primary },
  lessonTitle: { fontSize: 21, fontWeight: '700', color: appColors.text },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  status: { fontSize: 18, color: appColors.mutedText, flexShrink: 1 },
  finishedStatus: { color: appColors.goodWordText, fontWeight: '600' },
}));
