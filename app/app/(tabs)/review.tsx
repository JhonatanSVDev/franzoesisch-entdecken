/** «Wiederholen»: how much is due today and how the words are doing. The cards themselves: /review-session. */
import { useRouter } from 'expo-router';
import { DebugPanel } from '../../src/debug/DebugPanel';
import { germanTexts } from '../../src/i18n/de';
import { daysBetween, type CalendarDay } from '../../src/review/leitner';
import { useTodayReview } from '../../src/review/useTodayReview';
import { ActionButton } from '../../src/ui/ActionButton';
import { Text } from '../../src/ui/AppText';
import { BodyText, Card, QuestionText, Screen } from '../../src/ui/Screen';
import { createThemedStyles } from '../../src/ui/ThemeContext';

const text = germanTexts.review;

function describeDay(day: CalendarDay, today: CalendarDay): string {
  const [, monthText, dayText] = day.split('-');
  return text.relativeDay(daysBetween(today, day), Number(dayText), Number(monthText));
}

export default function ReviewOverviewScreen() {
  const reviewStyles = useReviewStyles();
  const router = useRouter();
  const todayReview = useTodayReview();
  if (!todayReview) {
    return (
      <Screen isAboveTabBar>
        <BodyText isMuted>{text.loading}</BodyText>
      </Screen>
    );
  }
  const { cardCount, totalItemCount, boxOverview, nextDueDay, isDailyLimitReached, today } = todayReview;
  return (
    <Screen
      isAboveTabBar
      footer={cardCount > 0 ? <ActionButton buttonSize="big" buttonLabel={text.start} iconName="play" onPress={() => router.push('/review-session')} /> : undefined}
    >
      {totalItemCount === 0 ? (
        <BodyText>{text.nothingYet}</BodyText>
      ) : cardCount > 0 ? (
        <QuestionText>{text.intro(cardCount)}</QuestionText>
      ) : (
        <>
          <QuestionText>{isDailyLimitReached ? text.dailyLimitReached : text.nothingDueToday}</QuestionText>
          {nextDueDay ? <BodyText>{text.nextReviewOn(describeDay(nextDueDay, today))}</BodyText> : null}
        </>
      )}
      {totalItemCount > 0 ? (
        <Card>
          <Text style={reviewStyles.sectionTitle}>{text.boxOverviewTitle}</Text>
          {boxOverview.map(({ box, itemCount }) => (
            <Text key={box} style={reviewStyles.boxLine}>
              {text.boxCount(text.boxNames[box], itemCount)}
            </Text>
          ))}
        </Card>
      ) : null}
      <DebugPanel location="practice" extraLines={[`today ${today} · items ${totalItemCount}`]} />
    </Screen>
  );
}

const useReviewStyles = createThemedStyles((appColors) => ({
  sectionTitle: { fontSize: 18, fontWeight: '700', color: appColors.text },
  boxLine: { fontSize: 18, color: appColors.text },
}));
