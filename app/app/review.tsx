import { germanTexts } from '../src/i18n/de';
import { BodyText, Heading, Screen } from '../src/ui/Screen';

/** Daily review with the 4-box Leitner system arrives in Milestone 4. */
export default function ReviewScreen() {
  return (
    <Screen>
      <Heading>{germanTexts.review.title}</Heading>
      <BodyText>{germanTexts.review.comingSoon}</BodyText>
    </Screen>
  );
}
