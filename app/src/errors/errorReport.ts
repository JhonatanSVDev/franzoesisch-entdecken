/**
 * «Fehlerbericht senden» (PRD 6.7): a plain-text report the learner shares through Android's share
 * menu (WhatsApp, e-mail). Pure text building here; the screen collects the data and shares it.
 */
import type { ErrorLogEntry } from '../persistence/errorLogRepository';

export const MAXIMUM_REPORTED_ERRORS = 40;
const MAXIMUM_REPORTED_DETAILS_CHARACTERS = 600;

export interface ErrorReportContext {
  appVersion: string;
  contentVersion: string | null;
  deviceDescription: string;
  generatedAt: Date;
}

export function buildErrorReportText(errorEntries: readonly ErrorLogEntry[], reportContext: ErrorReportContext): string {
  const headerLines = [
    'Französisch entdecken – Fehlerbericht',
    `Erstellt: ${reportContext.generatedAt.toISOString()}`,
    `App: ${reportContext.appVersion}`,
    `Inhalte: ${reportContext.contentVersion ?? '—'}`,
    `Gerät: ${reportContext.deviceDescription}`,
    `Einträge: ${errorEntries.length}`,
  ];
  if (errorEntries.length === 0) return [...headerLines, '', 'Keine Fehler gespeichert.'].join('\n');
  const entryBlocks = errorEntries.slice(0, MAXIMUM_REPORTED_ERRORS).map((errorEntry) => {
    const entryLines = [
      `#${errorEntry.entryId} ${errorEntry.createdAt} [${errorEntry.errorSource}] App ${errorEntry.appVersion} · Inhalte ${errorEntry.contentVersion ?? '—'}`,
      errorEntry.message,
    ];
    if (errorEntry.details) entryLines.push(errorEntry.details.slice(0, MAXIMUM_REPORTED_DETAILS_CHARACTERS));
    return entryLines.join('\n');
  });
  return [...headerLines, '', ...entryBlocks].join('\n\n');
}
