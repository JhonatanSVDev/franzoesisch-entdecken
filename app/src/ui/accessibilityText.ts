/**
 * What TalkBack reads (PRD 9). Visible symbols such as ✓, ✗, ○, ◐ or ⓘ help the eye, so colour is
 * never the only signal, but read aloud they become «Häkchen», «weißer Kreis» …: the spoken label
 * leaves them out. The meaning is always in the words next to them.
 */
const DECORATIVE_SYMBOLS = /[✓✗○◐●ⓘ→·•↺▶■]/gu;

export function spokenLabel(visibleText: string): string {
  return visibleText.replace(DECORATIVE_SYMBOLS, ' ').replace(/\s+/g, ' ').trim();
}

/** Only for plain string children: a label is needed only when the visible text contains a symbol. */
export function spokenLabelIfDifferent(visibleText: unknown): string | undefined {
  if (typeof visibleText !== 'string') return undefined;
  const label = spokenLabel(visibleText);
  return label !== visibleText.trim() && label.length > 0 ? label : undefined;
}
