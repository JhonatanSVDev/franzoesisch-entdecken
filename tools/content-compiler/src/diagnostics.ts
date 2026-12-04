/** A compile error with its position in the source file (1-based line and column). */
export interface ContentDiagnostic {
  filePath: string;
  line: number;
  column: number;
  message: string;
}

export function formatDiagnostic(diagnostic: ContentDiagnostic): string {
  return `${diagnostic.filePath}:${diagnostic.line}:${diagnostic.column} — ${diagnostic.message}`;
}

export class ContentCompileError extends Error {
  constructor(readonly diagnostics: ContentDiagnostic[]) {
    super(`${diagnostics.length} error(es) en el contenido:\n${diagnostics.map(formatDiagnostic).join('\n')}`);
  }
}
