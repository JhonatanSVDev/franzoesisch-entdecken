import { useCallback, useState } from 'react';
import { shouldOfferContinue, type FeedbackResultType } from '../scoring/resultMapping';
import { continueOfferMessages } from './feedbackTemplates';

/** Counts attempts per card and decides when to offer „Weiter" with praise. */
export function useAttemptTracker() {
  const [attemptCount, setAttemptCount] = useState(0);
  const [latestResultType, setLatestResultType] = useState<FeedbackResultType | null>(null);

  const registerAttempt = useCallback((resultType: FeedbackResultType) => {
    setAttemptCount((previousCount) => previousCount + 1);
    setLatestResultType(resultType);
  }, []);

  const resetAttempts = useCallback(() => {
    setAttemptCount(0);
    setLatestResultType(null);
  }, []);

  const continueOfferMessage =
    attemptCount > 0 && shouldOfferContinue(attemptCount, latestResultType)
      ? continueOfferMessages[attemptCount % continueOfferMessages.length] ?? null
      : null;

  return { attemptCount, registerAttempt, resetAttempts, continueOfferMessage };
}
