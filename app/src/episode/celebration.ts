/**
 * Season finale (PRD v7.1): a mild celebration — a few stars rise once and then rest in an arc, no
 * sound, no flashing. Positions are fixed (not random) so the animation looks the same every time.
 */
export interface CelebrationStar {
  /** Horizontal position in percent of the width. */
  leftPercent: number;
  delayMilliseconds: number;
  sizePoints: number;
  /** Sideways drift while rising, in points (negative = left). */
  driftPoints: number;
  colorIndex: number;
}

export const CELEBRATION_STAR_COUNT = 14;
export const CELEBRATION_RISE_MILLISECONDS = 1800;
export const CELEBRATION_COLOR_COUNT = 3;

export function celebrationStars(starCount = CELEBRATION_STAR_COUNT): CelebrationStar[] {
  return Array.from({ length: starCount }, (_star, starIndex) => ({
    leftPercent: 4 + ((starIndex * 37) % 88),
    delayMilliseconds: (starIndex * 113) % 700,
    sizePoints: 18 + ((starIndex * 7) % 14),
    driftPoints: ((starIndex % 5) - 2) * 9,
    colorIndex: starIndex % CELEBRATION_COLOR_COUNT,
  }));
}

/** Top offset (points) of a resting star: a loose arc inside the 130-point area. */
export function restingStarTop(starIndex: number): number {
  return 20 + ((starIndex * 23) % 70);
}

/**
 * Still stars when Android asks for less motion, and also once the rise is over: the stars stay
 * instead of fading out and leaving an empty area above «Ende der Staffel».
 */
export function showsRestingStars(isMotionReduced: boolean, hasFinishedRising: boolean): boolean {
  return isMotionReduced || hasFinishedRising;
}
