import type {
  DiagramEdge,
  DiagramNode,
  DiagramParser,
  EdgeHighlightStyle,
  ParsedDiagram,
  PortSide,
  SymbolKind,
} from '../types';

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

export function parseFlowchartJs(source: string): ParsedDiagram {
  const nodes = new Map<string, DiagramNode>();
  const edges: DiagramEdge[] = [];
  const highlightLines: string[] = [];

  const logicalLines: string[] = [];
  for (const rawLine of source.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    if (trimmed.startsWith('#') || trimmed.startsWith('//')) continue;

    const isNewStatement =
      trimmed.includes('=>') ||
      trimmed.includes('->') ||
      trimmed.includes('@>');

    if (
      !isNewStatement &&
      logicalLines.length > 0 &&
      logicalLines[logicalLines.length - 1].includes('=>')
    ) {
      logicalLines[logicalLines.length - 1] += '\n' + trimmed;
    } else {
      logicalLines.push(trimmed);
    }
  }

  for (const line of logicalLines) {
    if (line.includes('=>')) {
      const arrowIdx = line.indexOf('=>');
      const id = line.slice(0, arrowIdx).trim();
      const rest = line.slice(arrowIdx + 2);

      const linkIdxInRest = rest.indexOf(':>');
      const colonIdx = rest.indexOf(':');
      const hasLabelColon =
        colonIdx >= 0 && (linkIdxInRest < 0 || colonIdx < linkIdxInRest);

      const rawKind = (
        hasLabelColon
          ? rest.slice(0, colonIdx)
          : linkIdxInRest >= 0
            ? rest.slice(0, linkIdxInRest)
            : rest
      ).trim();

      const kind: SymbolKind = VALID_KINDS.has(rawKind)
        ? (rawKind as SymbolKind)
        : 'operation';

      const body = hasLabelColon
        ? rest.slice(colonIdx + 1).trim()
        : linkIdxInRest >= 0
          ? rest.slice(linkIdxInRest).trim()
          : '';

      const linkIdx = body.indexOf(':>');
      const textWithState = linkIdx >= 0 ? body.slice(0, linkIdx) : body;
      const linkPart = linkIdx >= 0 ? body.slice(linkIdx + 2).trim() : undefined;

      const pipeIdx = textWithState.indexOf('|');
      const rawLabel =
        pipeIdx >= 0 ? textWithState.slice(0, pipeIdx) : textWithState;
      const state =
        pipeIdx >= 0 ? textWithState.slice(pipeIdx + 1).trim() : undefined;

      const isBlank = Boolean(linkPart?.endsWith('[blank]'));
      const href = linkPart?.replace(/\[blank\]$/, '').trim() || undefined;

      const defaultLabel =
        kind === 'start' ? 'Start' : kind === 'end' ? 'End' : id;
      const resolvedLabel =
        rawLabel.replace(/\\n/g, '\n').trim() || defaultLabel;

      if (id) {
        nodes.set(id, {
          id,
          kind,
          label: resolvedLabel,
          state: state || undefined,
          href,
          target: isBlank ? '_blank' : undefined,
        });
      }
    } else if (line.includes('@>')) {
      highlightLines.push(line);
    } else if (line.includes('->')) {
      const chain = line
        .split('->')
        .map((s) => s.trim())
        .filter(Boolean);
      for (let i = 0; i < chain.length - 1; i++) {
        const parsedFrom = parseEndpoint(chain[i]);
        const parsedTo = parseEndpoint(chain[i + 1]);
        edges.push({
          from: parsedFrom.id,
          to: parsedTo.id,
          branch: parsedFrom.branch,
          customText: parsedFrom.customText,
          side: parsedFrom.side,
        });
      }
    }
  }

  for (const hLine of highlightLines) {
    applyHighlightChain(hLine, edges);
  }

  return { nodes, edges };
}

function parseEndpoint(token: string): {
  id: string;
  branch?: string;
  customText?: string;
  side?: PortSide;
} {
  const match = token.match(/^([^\s(]+)(?:\(([^)]+)\))?$/);
  if (!match) return { id: token };

  const [, id, specStr] = match;
  if (!specStr) return { id };

  const parts = specStr.split(',').map((s) => s.trim());
  let side: PortSide | undefined;
  let branch: string | undefined;
  let customText: string | undefined;

  for (const part of parts) {
    if (VALID_SIDES.has(part)) {
      side = part as PortSide;
    } else if (part.includes('@')) {
      const [b, custom] = part.split('@');
      branch = b.trim() || undefined;
      customText = custom.trim() || undefined;
    } else if (part) {
      branch = part;
    }
  }

  return { id, branch, customText, side };
}

function applyHighlightChain(line: string, edges: DiagramEdge[]): void {
  const segments = line
    .split('@>')
    .map((s) => s.trim())
    .filter(Boolean);
  if (segments.length < 2) return;

  const parsedSegments = segments.map(parseHighlightSegment);

  for (let i = 0; i < parsedSegments.length - 1; i++) {
    const fromSeg = parsedSegments[i];
    const toSeg = parsedSegments[i + 1];
    const style = toSeg.style;
    if (!style) continue;

    const matched = edges.filter(
      (e) =>
        e.from === fromSeg.id &&
        e.to === toSeg.id &&
        (!fromSeg.branch || e.branch === fromSeg.branch)
    );

    if (matched.length > 0) {
      for (const edge of matched) {
        edge.style = { ...edge.style, ...style };
      }
    } else {
      edges.push({
        from: fromSeg.id,
        to: toSeg.id,
        branch: fromSeg.branch,
        side: fromSeg.side,
        style,
      });
    }
  }
}

function parseHighlightSegment(segment: string): {
  id: string;
  branch?: string;
  side?: PortSide;
  style?: EdgeHighlightStyle;
} {
  const jsonStart = segment.indexOf('({');
  let head = segment;
  let jsonStr: string | undefined;

  if (jsonStart >= 0 && segment.endsWith(')')) {
    head = segment.slice(0, jsonStart).trim();
    jsonStr = segment.slice(jsonStart + 1, -1).trim();
  }

  const endpoint = parseEndpoint(head);
  const style = jsonStr ? parseJsonStyle(jsonStr) : undefined;

  return {
    id: endpoint.id,
    branch: endpoint.branch,
    side: endpoint.side,
    style,
  };
}

function parseJsonStyle(raw: string): EdgeHighlightStyle | undefined {
  try {
    const obj = JSON.parse(raw) as Record<string, unknown>;
    const style: EdgeHighlightStyle = {};

    if (typeof obj.stroke === 'string') {
      style.stroke = obj.stroke;
    }
    const rawWidth = obj['stroke-width'] ?? obj.strokeWidth;
    if (typeof rawWidth === 'number') {
      style.strokeWidth = rawWidth;
    } else if (typeof rawWidth === 'string' && !Number.isNaN(Number(rawWidth))) {
      style.strokeWidth = Number(rawWidth);
    }
    const rawDash = obj['stroke-dasharray'] ?? obj.strokeDasharray;
    if (typeof rawDash === 'string') {
      style.strokeDasharray = rawDash;
    }

    return Object.keys(style).length > 0 ? style : undefined;
  } catch {
    return undefined;
  }
}

export const flowchartJsParser: DiagramParser = {
  id: 'flowchartjs',
  name: 'flowchart.js 標準構文',
  description: '従来の node=>type: label と node1->node2 を使う互換構文',
  detect(source: string): boolean {
    return /=>/.test(source) || /@>/.test(source);
  },
  parse: parseFlowchartJs,
};
