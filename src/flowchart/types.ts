export type SymbolKind =
  | 'start'
  | 'end'
  | 'operation'
  | 'inputoutput'
  | 'input'
  | 'output'
  | 'subroutine'
  | 'condition'
  | 'parallel';

export type PortSide = 'top' | 'bottom' | 'left' | 'right';

export interface Point {
  x: number;
  y: number;
}

export interface DiagramNode {
  id: string;
  kind: SymbolKind;
  label: string;
  state?: string;
  href?: string;
  target?: string;
}

export interface EdgeHighlightStyle {
  stroke?: string;
  strokeWidth?: number;
  strokeDasharray?: string;
}

export interface DiagramEdge {
  from: string;
  to: string;
  branch?: string;
  customText?: string;
  side?: PortSide;
  style?: EdgeHighlightStyle;
}

export interface ParsedDiagram {
  nodes: Map<string, DiagramNode>;
  edges: DiagramEdge[];
}

//export type DslFormat = 'auto' | 'flowlite' | 'flowchartjs';
export type DslFormat = 'auto' | 'flowlite' | 'flowchartjs' | 'json';

export interface DiagramParser {
  readonly id: Exclude<DslFormat, 'auto'>;
  readonly name: string;
  readonly description: string;
  detect(source: string): boolean;
  parse(source: string): ParsedDiagram;
}

export interface LayoutOptions {
  paddingX: number;
  paddingY: number;
  colGap: number;
  rowGap: number;
  fontSize: number;
  lineHeight: number;
  fontFamily: string;
  stubLength: number;
}

export interface LayoutNode extends DiagramNode {
  col: number;
  row: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface LayoutEdge extends DiagramEdge {
  key: string;
  points: Point[];
  labelPosition?: Point;
}

export interface LayoutResult {
  width: number;
  height: number;
  nodes: LayoutNode[];
  edges: LayoutEdge[];
}
