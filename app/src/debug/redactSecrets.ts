/**
 * The debug panel and «Share full JSON» never show the shared token or any key: values under a
 * key that names a secret, and any text containing a known secret, are replaced before display.
 */
export const REDACTED_TEXT = '[redacted]';

const SECRET_KEY_PATTERN = /token|authorization|api[-_]?key|secret|password|credential/i;

export function redactSecretsForDebug(value: unknown, knownSecrets: readonly string[]): unknown {
  const secretsToHide = knownSecrets.filter((knownSecret) => knownSecret.length > 0);
  const redactValue = (currentValue: unknown): unknown => {
    if (typeof currentValue === 'string') {
      return secretsToHide.reduce((redactedText, knownSecret) => redactedText.split(knownSecret).join(REDACTED_TEXT), currentValue);
    }
    if (Array.isArray(currentValue)) return currentValue.map(redactValue);
    if (currentValue !== null && typeof currentValue === 'object') {
      return Object.fromEntries(
        Object.entries(currentValue).map(([entryKey, entryValue]) => [entryKey, SECRET_KEY_PATTERN.test(entryKey) ? REDACTED_TEXT : redactValue(entryValue)]),
      );
    }
    return currentValue;
  };
  return redactValue(value);
}
