/**
 * Parses a YAML source file and maps object paths back to line/column, so zod issues and markup
 * errors can be reported where the author wrote the text.
 */
import { isScalar, LineCounter, parseDocument, Scalar, type Document } from 'yaml';
import type { ContentDiagnostic } from './diagnostics';

export type SourcePath = readonly (string | number)[];

export class YamlSource {
  private readonly lineCounter = new LineCounter();
  readonly document: Document;
  readonly diagnostics: ContentDiagnostic[] = [];
  /** Problems that do not stop the build (e.g. a lesson without «Hören zuerst»). */
  readonly warnings: ContentDiagnostic[] = [];

  constructor(
    sourceText: string,
    readonly filePath: string,
  ) {
    this.document = parseDocument(sourceText, { lineCounter: this.lineCounter, prettyErrors: false, uniqueKeys: true });
    for (const yamlError of [...this.document.errors, ...this.document.warnings]) {
      const errorOffset = yamlError.pos[0];
      this.diagnostics.push({ ...this.positionOfOffset(errorOffset), filePath, message: `YAML no válido: ${yamlError.message.split('\n')[0]}` });
    }
  }

  get hasSyntaxErrors(): boolean {
    return this.document.errors.length > 0;
  }

  toPlainObject(): unknown {
    return this.document.toJS();
  }

  private positionOfOffset(offset: number): { line: number; column: number } {
    const linePosition = this.lineCounter.linePos(offset);
    return { line: linePosition.line, column: linePosition.col };
  }

  /** Position of the value at `path`, or of its closest existing ancestor; `columnInText` points inside a string. */
  locate(path: SourcePath, columnInText?: number): { line: number; column: number } {
    for (let pathLength = path.length; pathLength >= 0; pathLength -= 1) {
      const node: unknown = pathLength === 0 ? this.document.contents : this.document.getIn(path.slice(0, pathLength), true);
      const nodeRange = (node as { range?: [number, number, number] } | undefined)?.range;
      if (!nodeRange) continue;
      let offset = nodeRange[0];
      if (columnInText !== undefined && pathLength === path.length && isScalar(node)) {
        const isQuoted = node.type === Scalar.QUOTE_DOUBLE || node.type === Scalar.QUOTE_SINGLE;
        const isBlock = node.type === Scalar.BLOCK_LITERAL || node.type === Scalar.BLOCK_FOLDED;
        if (!isBlock) offset += (isQuoted ? 1 : 0) + columnInText;
      }
      return this.positionOfOffset(offset);
    }
    return { line: 1, column: 1 };
  }

  report(path: SourcePath, message: string, columnInText?: number): void {
    this.diagnostics.push({ filePath: this.filePath, ...this.locate(path, columnInText), message });
  }

  warn(path: SourcePath, message: string): void {
    this.warnings.push({ filePath: this.filePath, ...this.locate(path), message });
  }
}
