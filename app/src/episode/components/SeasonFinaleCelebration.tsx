/**
 * Stars that rise and fade once above the season finale. With «reduce motion» switched on in
 * Android they simply stand still. Decorative only: hidden from TalkBack.
 */
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, View } from 'react-native';
import { AppIcon } from '../../ui/AppIcon';
import { createThemedStyles, useAppColors } from '../../ui/ThemeContext';
import { CELEBRATION_RISE_MILLISECONDS, celebrationStars } from '../celebration';

const CELEBRATION_HEIGHT = 130;
const STARS = celebrationStars();

export function SeasonFinaleCelebration() {
  const celebrationStyles = useCelebrationStyles();
  const appColors = useAppColors();
  const starColors = [appColors.primary, appColors.accentStart, appColors.accentEnd];
  // Created once; Animated.Value is mutable on purpose and never replaced.
  const [progressValues] = useState(() => STARS.map(() => new Animated.Value(0)));
  const [isMotionReduced, setIsMotionReduced] = useState<boolean | null>(null);

  useEffect(() => {
    let isMounted = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((isReduced) => {
      if (isMounted) setIsMotionReduced(isReduced);
    });
    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    if (isMotionReduced !== false) return;
    const riseAnimation = Animated.parallel(
      STARS.map((star, starIndex) =>
        Animated.timing(progressValues[starIndex]!, {
          toValue: 1,
          duration: CELEBRATION_RISE_MILLISECONDS,
          delay: star.delayMilliseconds,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
      ),
    );
    riseAnimation.start();
    return () => riseAnimation.stop();
  }, [isMotionReduced, progressValues]);

  if (isMotionReduced === null) return <View style={celebrationStyles.area} />;

  return (
    <View style={celebrationStyles.area} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {STARS.map((star, starIndex) => {
        const starColor = starColors[star.colorIndex] ?? appColors.primary;
        if (isMotionReduced) {
          // Still picture: the stars rest in a loose arc.
          return (
            <View key={starIndex} style={[celebrationStyles.star, { left: `${star.leftPercent}%`, top: 20 + ((starIndex * 23) % 70) }]}>
              <AppIcon iconName="star" iconSize={star.sizePoints} iconColor={starColor} />
            </View>
          );
        }
        const progress = progressValues[starIndex]!;
        return (
          <Animated.View
            key={starIndex}
            style={[
              celebrationStyles.star,
              {
                left: `${star.leftPercent}%`,
                bottom: 0,
                opacity: progress.interpolate({ inputRange: [0, 0.15, 0.7, 1], outputRange: [0, 1, 1, 0] }),
                transform: [
                  { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [0, -CELEBRATION_HEIGHT] }) },
                  { translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [0, star.driftPoints] }) },
                  { scale: progress.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.6, 1.1, 0.9] }) },
                ],
              },
            ]}
          >
            <AppIcon iconName="star" iconSize={star.sizePoints} iconColor={starColor} />
          </Animated.View>
        );
      })}
    </View>
  );
}

const useCelebrationStyles = createThemedStyles(() => ({
  area: { height: CELEBRATION_HEIGHT, overflow: 'hidden', alignSelf: 'stretch' },
  star: { position: 'absolute' },
}));
