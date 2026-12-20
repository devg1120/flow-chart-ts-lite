import type {
  DiagramEdge,
  DiagramNode,
  DiagramParser,
  EdgeHighlightStyle,
  ParsedDiagram,
  PortSide,
  SymbolKind,
} from '../types';

export interface JsonNodeInput {
  id: string;
  kind?: string;
  type?: string;
  label?: string;
  text?: string;
  state?: string;
  href?: string;
  url?: string;
  target?: string;
}

export interface JsonEdgeStyleInput {
  stroke?: string;
  color?: string;
  strokeWidth?: number | string;
  'stroke-width'?: number | string;
  strokeDasharray?: string;
  'stroke-dasharray'?: string;
}

export interface JsonEdgeInput {
  from: string;
  to: string;
  branch?: string;
  label?: string;
  customText?: string;
  side?: string;
  style?: JsonEdgeStyleInput;
}

export interface JsonDiagramInput {
  nodes?: unknown[];
  edges?: unknown[];
}

const VALID_KINDS: ReadonlySet<string> = new Set<SymbolKind>([
  'start',
  'end',
  'operation',
  'inputoutput',
  'input',
  'output',
  'subroutine',
  'condition',
  'parallel',
]);

const VALID_SIDES: ReadonlySet<string> = new Set<PortSide>([
  'top',
  'bottom',
  'left',
  'right',
]);
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeNode(raw: unknown): DiagramNode | null {
  if (!isRecord(raw)) return null;

  const id = typeof raw.id === 'string' ? raw.id.trim() : '';
  if (!id) return null;

  const rawKind =
    typeof raw.kind === 'string'
      ? raw.kind.trim()
      : typeof raw.type === 'string'
        ? raw.type.trim()
        : 'operation';

  const kind: SymbolKind = VALID_KINDS.has(rawKind)
    ? (rawKind as SymbolKind)
    : 'operation';

  const rawLabel =
    typeof raw.label === 'string'
      ? raw.label
      : typeof raw.text === 'string'
        ? raw.text
        : '';

  const defaultLabel =
    kind === 'start' ? 'Start' : kind === 'end' ? 'End' : id;
  const label = rawLabel.replace(/\\n/g, '\n').trim() || defaultLabel;

  const state =
    typeof raw.state === 'string' && raw.state.trim()
      ? raw.state.trim()
      : undefined;

  const rawHref =
    typeof raw.href === 'string'
      ? raw.href.trim()
      : typeof raw.url === 'string'
        ? raw.url.trim()
        : '';

  let href = rawHref || undefined;
  let target =
    typeof raw.target === 'string' && raw.target.trim()
      ? raw.target.trim()
      : undefined;

  if (href?.endsWith('[blank]')) {
    href = href.slice(0, -'[blank]'.length).trim() || undefined;
    target = target ?? '_blank';
  }

  return {
    id,
    kind,
    label,
    state,
    href,
    target,
  };
}

function normalizeEdgeStyle(raw: unknown): EdgeHighlightStyle | undefined {
  if (!isRecord(raw)) return undefined;

  const style: EdgeHighlightStyle = {};

  const stroke =
    typeof raw.stroke === 'string'
      ? raw.stroke.trim()
      : typeof raw.color === 'string'
        ? raw.color.trim()
        : '';
  if (stroke) {
    style.stroke = stroke;
  }

  const rawWidth = raw.strokeWidth ?? raw['stroke-width'];
  if (typeof rawWidth === 'number' && !Number.isNaN(rawWidth)) {
    style.strokeWidth = rawWidth;
  } else if (typeof rawWidth === 'string' && rawWidth.trim() !== '') {
    const parsed = Number(rawWidth);
    if (!Number.isNaN(parsed)) {
      style.strokeWidth = parsed;
    }
  }

  const rawDash = raw.strokeDasharray ?? raw['stroke-dasharray'];
  if (typeof rawDash === 'string' && rawDash.trim()) {
    style.strokeDasharray = rawDash.trim();
  }

  return Object.keys(style).length > 0 ? style : undefined;
}
function normalizeEdge(raw: unknown): DiagramEdge | null {
  if (!isRecord(raw)) return null;

  const from = typeof raw.from === 'string' ? raw.from.trim() : '';
  const to = typeof raw.to === 'string' ? raw.to.trim() : '';
  if (!from || !to) return null;

  const branch =
    typeof raw.branch === 'string' && raw.branch.trim()
      ? raw.branch.trim()
      : undefined;

  const rawCustom =
    typeof raw.customText === 'string'
      ? raw.customText
      : typeof raw.label === 'string'
        ? raw.label
        : '';
  const customText = rawCustom.trim() || undefined;

  const rawSide = typeof raw.side === 'string' ? raw.side.trim().toLowerCase() : '';
  const side: PortSide | undefined = VALID_SIDES.has(rawSide)
    ? (rawSide as PortSide)
    : undefined;

  const style = normalizeEdgeStyle(raw.style);

  return {
    from,
    to,
    branch,
    customText,
    side,
    style,
  };
}

export function parseJsonDiagram(source: string): ParsedDiagram {
  const nodes = new Map<string, DiagramNode>();
  const edges: DiagramEdge[] = [];

  const trimmed = source.trim();
  if (!trimmed) {
    return { nodes, edges };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return { nodes, edges };
  }

  if (!isRecord(parsed)) {
    return { nodes, edges };
  }

  if (Array.isArray(parsed.nodes)) {
    for (const item of parsed.nodes) {
      const node = normalizeNode(item);
      if (node) {
        nodes.set(node.id, node);
      }
    }
  }

  if (Array.isArray(parsed.edges)) {
    for (const item of parsed.edges) {
      const edge = normalizeEdge(item);
      if (!edge) continue;

      if (!nodes.has(edge.from)) {
        nodes.set(edge.from, {
          id: edge.from,
          kind: 'operation',
          label: edge.from,
        });
      }
      if (!nodes.has(edge.to)) {
        nodes.set(edge.to, {
          id: edge.to,
          kind: 'operation',
          label: edge.to,
        });
      }

      edges.push(edge);
    }
  }

  return { nodes, edges };
}
export const jsonDiagramParser: DiagramParser = {
  id: 'json',
  name: 'JSON 形式（構造化データ）',
  description: '{ "nodes": [...], "edges": [...] } の JSON 配列からフローチャートを生成します',
  detect(source: string): boolean {
    const trimmed = source.trim();
    return trimmed.startsWith('{') && trimmed.endsWith('}');
  },
  parse: parseJsonDiagram,
};
