import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";
import { Text } from "../src/ui/AppText";
import { AppUpdateNoticeCard } from "../src/content/AppUpdateNoticeCard";
import { useContent, useContentLibrary } from "../src/content/ContentContext";
import { DebugPanel } from "../src/debug/DebugPanel";
import { describeEpisodeCompletion } from "../src/episode/episodeClosing";
import { germanTexts } from "../src/i18n/de";
import { useLessonProgress } from "../src/lesson/LessonProgressContext";
import {
  describeLessonStatus,
  type LessonDisplayStatus,
} from "../src/lesson/lessonSteps";
import { useTodayReviewCount } from "../src/review/useTodayReviewCount";
import { ActionButton, ButtonRow } from "../src/ui/ActionButton";
import { Card, NoticeText, Screen } from "../src/ui/Screen";
import { appColors } from "../src/ui/theme";

const text = germanTexts.home;

const STATUS_TEXT: Record<LessonDisplayStatus, string> = {
  notStarted: text.lessonNotStarted,
  inProgress: text.lessonInProgress,
  completed: text.lessonCompleted,
  skipped: text.lessonSkipped,
};
/** Never colour alone: every status also has a symbol and a text. */
const STATUS_SYMBOL: Record<LessonDisplayStatus, string> = {
  notStarted: "○",
  inProgress: "◐",
  completed: "✓",
  skipped: "✓",
};

function lessonButtonLabel(displayStatus: LessonDisplayStatus): string {
  if (displayStatus === "inProgress") return text.continueLesson;
  return displayStatus === "completed" || displayStatus === "skipped"
    ? text.repeatLesson
    : text.startLesson;
}

export default function HomeScreen() {
  const router = useRouter();
  const contentLibrary = useContentLibrary();
  const { progressByLessonId } = useLessonProgress();
  const todayReviewCount = useTodayReviewCount();
  const { appUpdateNotice, hasFreshContentNotice, dismissFreshContentNotice } =
    useContent();

  return (
    <Screen>
      <AppUpdateNoticeCard appUpdateNotice={appUpdateNotice} />
      {hasFreshContentNotice ? (
        <View style={homeStyles.freshContent} accessibilityLiveRegion="polite">
          <NoticeText>{`ⓘ  ${germanTexts.content.freshContentNotice}`}</NoticeText>
          <ActionButton
            buttonLabel={germanTexts.content.closeNotice}
            onPress={dismissFreshContentNotice}
          />
        </View>
      ) : null}
      {contentLibrary.episodes.map(({ episode, lessons }) => {
        const episodeCompletion = describeEpisodeCompletion(
          episode.lessonIds,
          progressByLessonId,
        );
        return (
          <View key={episode.id} style={homeStyles.episode}>
            <Text style={homeStyles.episodeLabel}>
              {text.episodeLabel(episode.order)}
            </Text>
            <Text
              accessibilityRole="header"
              style={homeStyles.episodeTitle}
              accessibilityLanguage="fr-FR"
            >
              {episode.titleFrench}
            </Text>
            <Text style={homeStyles.episodeSubtitle}>
              {episode.titleGerman}
            </Text>
            <Text style={homeStyles.episodeProgress}>
              {text.episodeProgress(
                episodeCompletion.finishedLessonCount,
                episodeCompletion.lessonCount,
              )}
            </Text>
            {episodeCompletion.isComplete ? (
              <Card>
                <Text style={homeStyles.episodeCompleted}>
                  {text.episodeCompleted}
                </Text>
                <ActionButton
                  buttonLabel={text.showEpisodeClosing}
                  onPress={() =>
                    router.push({
                      pathname: "/episode/[episodeId]",
                      params: { episodeId: episode.id },
                    })
                  }
                />
              </Card>
            ) : null}
            {lessons.map((lesson) => {
              const lessonProgress = progressByLessonId.get(lesson.id);
              const displayStatus = describeLessonStatus(
                lessonProgress?.status,
                lessonProgress?.resumeStepKey,
              );
              const isFinished =
                displayStatus === "completed" || displayStatus === "skipped";
              return (
                <Card key={lesson.id}>
                  <Text style={homeStyles.lessonLabel}>
                    {text.lessonLabel(lesson.order)}
                  </Text>
                  <Text style={homeStyles.lessonTitle}>
                    {lesson.titleGerman}
                  </Text>
                  <Text
                    style={[
                      homeStyles.status,
                      isFinished && homeStyles.finishedStatus,
                    ]}
                  >{`${STATUS_SYMBOL[displayStatus]}  ${STATUS_TEXT[displayStatus]}`}</Text>
                  <ActionButton
                    buttonSize={
                      displayStatus === "completed" ||
                      displayStatus === "skipped"
                        ? "normal"
                        : "big"
                    }
                    buttonLabel={lessonButtonLabel(displayStatus)}
                    accessibilityLabel={text.lessonButtonAccessibility(
                      lessonButtonLabel(displayStatus),
                      lesson.titleGerman,
                    )}
                    onPress={() =>
                      router.push({
                        pathname: "/lesson/[lessonId]",
                        params: { lessonId: lesson.id },
                      })
                    }
                  />
                </Card>
              );
            })}
          </View>
        );
      })}
      <ButtonRow>
        <ActionButton
          buttonLabel={germanTexts.review.homeButton(todayReviewCount)}
          onPress={() => router.push("/review")}
        />
        <ActionButton
          buttonLabel={text.aiPracticeButton}
          onPress={() => router.push("/ai-practice")}
        />
        <ActionButton
          buttonLabel={text.settingsButton}
          onPress={() => router.push("/settings")}
        />
      </ButtonRow>
      <DebugPanel
        extraLines={[`contentVersion ${contentLibrary.contentVersion}`]}
      />
    </Screen>
  );
}

const homeStyles = StyleSheet.create({
  episode: { gap: 12 },
  freshContent: { gap: 8 },
  episodeLabel: {
    fontSize: 15,
    fontWeight: "600",
    color: appColors.mutedText,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  episodeTitle: { fontSize: 28, fontWeight: "700", color: appColors.text },
  episodeSubtitle: { fontSize: 18, color: appColors.mutedText, marginTop: -6 },
  episodeProgress: { fontSize: 16, color: appColors.mutedText },
  episodeCompleted: {
    fontSize: 20,
    fontWeight: "700",
    color: appColors.goodWordText,
  },
  lessonLabel: { fontSize: 15, color: appColors.mutedText },
  lessonTitle: { fontSize: 21, fontWeight: "700", color: appColors.text },
  status: { fontSize: 16, color: appColors.mutedText },
  finishedStatus: { color: appColors.goodWordText, fontWeight: "600" },
});
