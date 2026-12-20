import type { DiagramParser, DslFormat, ParsedDiagram } from '../types';
import { flowchartJsParser } from './flowchartJs';
import { flowLiteParser } from './flowLite';
import { jsonDiagramParser } from './jsonDiagram';

export const DIAGRAM_PARSERS: readonly DiagramParser[] = [
  jsonDiagramParser,
  flowLiteParser,
  flowchartJsParser,
];

const PARSER_MAP = new Map<Exclude<DslFormat, 'auto'>, DiagramParser>(
  DIAGRAM_PARSERS.map((p) => [p.id, p])
);

/**
 * 入力コードから最適なパーサーを自動判定する
 */
export function detectDslFormat(source: string): Exclude<DslFormat, 'auto'> {
  for (const parser of DIAGRAM_PARSERS) {
    if (parser.detect(source)) {
      return parser.id;
    }
  }
  return 'flowchartjs';
}

/**
 * 指定されたフォーマット（デフォルトは自動判定）でDSLをパースする
 */
export function parseDiagram(
  source: string,
  format: DslFormat = 'auto'
): { diagram: ParsedDiagram; resolvedFormat: Exclude<DslFormat, 'auto'> } {
  const resolvedFormat = format === 'auto' ? detectDslFormat(source) : format;
  const parser = PARSER_MAP.get(resolvedFormat) ?? flowchartJsParser;
  return {
    diagram: parser.parse(source),
    resolvedFormat,
  };
}
