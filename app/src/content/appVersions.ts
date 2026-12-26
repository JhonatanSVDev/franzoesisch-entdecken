/** Compares app versions («1.0.10» is newer than «1.0.9»). */
function versionParts(versionText: string): number[] {
  return versionText
    .trim()
    .replace(/^v/i, '')
    .split(/[.+-]/)
    .slice(0, 3)
    .map((versionPart) => {
      const parsedPart = Number.parseInt(versionPart, 10);
      return Number.isFinite(parsedPart) ? parsedPart : 0;
    });
}

/** Negative when first < second, 0 when equal, positive when first > second ("1.0.10" > "1.0.9"). */
export function compareAppVersions(firstVersion: string, secondVersion: string): number {
  const firstParts = versionParts(firstVersion);
  const secondParts = versionParts(secondVersion);
  for (let partIndex = 0; partIndex < 3; partIndex++) {
    const difference = (firstParts[partIndex] ?? 0) - (secondParts[partIndex] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
}
