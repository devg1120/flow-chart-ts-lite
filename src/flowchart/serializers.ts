import type {
  DiagramEdge,
  DiagramNode,
  DslFormat,
  ParsedDiagram,
} from './types';

export type TargetDslFormat = Exclude<DslFormat, 'auto'>;

/**
 * 共通AST（ParsedDiagram）を指定されたDSL形式のテキストへ変換する
 */
export function serializeDiagram(
  diagram: ParsedDiagram,
  targetFormat: TargetDslFormat
): string {
  switch (targetFormat) {
    case 'json':
      return serializeToJson(diagram);
    case 'flowchartjs':
      return serializeToFlowchartJs(diagram);
    case 'flowlite':
    default:
      return serializeToFlowLite(diagram);
  }
}

/**
 * 1. JSON 形式へシリアライズ
 */
export function serializeToJson(diagram: ParsedDiagram): string {
  const nodes = Array.from(diagram.nodes.values()).map((n) => {
    const item: Record<string, unknown> = {
      id: n.id,
      kind: n.kind,
      label: n.label,
    };
    if (n.state) item.state = n.state;
    if (n.href) item.href = n.href;
    if (n.target) item.target = n.target;
    return item;
  });

  const edges = diagram.edges.map((e) => {
    const item: Record<string, unknown> = {
      from: e.from,
      to: e.to,
    };
    if (e.branch) item.branch = e.branch;
    if (e.customText) item.label = e.customText;
    if (e.side) item.side = e.side;
    if (e.style) {
      const styleObj: Record<string, unknown> = {};
      if (e.style.stroke) styleObj.stroke = e.style.stroke;
      if (e.style.strokeWidth !== undefined) styleObj.strokeWidth = e.style.strokeWidth;
      if (e.style.strokeDasharray) styleObj.strokeDasharray = e.style.strokeDasharray;
      if (Object.keys(styleObj).length > 0) item.style = styleObj;
    }
    return item;
  });

  return JSON.stringify({ nodes, edges }, null, 2);
}

/**
 * 2. flowchart.js 標準構文へシリアライズ
 */
export function serializeToFlowchartJs(diagram: ParsedDiagram): string {
  const lines: string[] = [];

  // ノード定義部
  for (const node of diagram.nodes.values()) {
    const escapedLabel = node.label.replace(/\n/g, '\\n');
    let line = `${node.id}=>${node.kind}: ${escapedLabel}`;
    if (node.state) {
      line += `|${node.state}`;
    }
    if (node.href) {
      line += `:>${node.href}${node.target === '_blank' ? '[blank]' : ''}`;
    }
    lines.push(line);
  }

  if (lines.length > 0 && diagram.edges.length > 0) {
    lines.push('');
  }

  // エッジ接続部
  for (const edge of diagram.edges) {
    const specs: string[] = [];
    if (edge.branch && edge.customText) {
      specs.push(`${edge.branch}@${edge.customText}`);
    } else if (edge.branch) {
      specs.push(edge.branch);
    } else if (edge.customText) {
      specs.push(`@${edge.customText}`);
    }
    if (edge.side) {
      specs.push(edge.side);
    }

    const fromToken = specs.length > 0 ? `${edge.from}(${specs.join(', ')})` : edge.from;
    lines.push(`${fromToken}->${edge.to}`);
  }

  // スタイル強調部（@>）
  const styledEdges = diagram.edges.filter((e) => e.style);
  if (styledEdges.length > 0) {
    lines.push('');
    for (const edge of styledEdges) {
      if (!edge.style) continue;
      const jsonStyle: Record<string, unknown> = {};
      if (edge.style.stroke) jsonStyle.stroke = edge.style.stroke;
      if (edge.style.strokeWidth !== undefined) {
        jsonStyle['stroke-width'] = edge.style.strokeWidth;
      }
      if (edge.style.strokeDasharray) {
        jsonStyle['stroke-dasharray'] = edge.style.strokeDasharray;
      }
      const fromPart = edge.branch ? `${edge.from}(${edge.branch})` : edge.from;
      lines.push(`${fromPart}@>${edge.to}(${JSON.stringify(jsonStyle)})`);
    }
  }

  return lines.join('\n');
}
/**
 * 3. FlowLite 構文へシリアライズ
 */
function formatFlowLiteNode(node: DiagramNode): string {
  const escapedLabel = node.label.replace(/\n/g, '\\n');
  let shaped: string;

  switch (node.kind) {
    case 'start':
    case 'end':
      shaped = `${node.id}([${escapedLabel}])`;
      break;
    case 'condition':
      shaped = `${node.id}{${escapedLabel}}`;
      break;
    case 'inputoutput':
      shaped = `${node.id}[/${escapedLabel}/]`;
      break;
    case 'input':
      shaped = `${node.id}[/${escapedLabel}\\]`;
      break;
    case 'output':
      shaped = `${node.id}[\\${escapedLabel}/]`;
      break;
    case 'subroutine':
      shaped = `${node.id}[[${escapedLabel}]]`;
      break;
    case 'parallel':
      shaped = `${node.id}[=${escapedLabel}=]`;
      break;
    case 'operation':
    default:
      shaped = `${node.id}[${escapedLabel}]`;
      break;
  }

  if (node.state) {
    shaped += ` #${node.state}`;
  }
  if (node.href) {
    shaped += ` @${node.href}${node.target === '_blank' ? '[blank]' : ''}`;
  }

  return shaped;
}
function formatFlowLiteConnector(edge: DiagramEdge): string {
  const parts: string[] = [];

  if (edge.branch && edge.customText) {
    parts.push(`${edge.branch}:${edge.customText}`);
  } else if (edge.branch) {
    parts.push(edge.branch);
  } else if (edge.customText) {
    parts.push(`:${edge.customText}`);
  }

  if (edge.side) {
    parts.push(`@${edge.side}`);
  }

  return parts.length > 0 ? `-- ${parts.join(' ')} -->` : '->';
}

function formatFlowLiteHighlight(edge: DiagramEdge): string {
  if (!edge.style) return '';

  const tokens: string[] = [];
  if (edge.style.stroke) {
    tokens.push(edge.style.stroke);
  }
  if (edge.style.strokeWidth !== undefined) {
    tokens.push(String(edge.style.strokeWidth));
  }
  if (edge.style.strokeDasharray) {
    tokens.push(edge.style.strokeDasharray === '2 4' ? 'dotted' : 'dashed');
  }

  return tokens.length > 0 ? ` !${tokens.join(',')}` : '';
}
export function serializeToFlowLite(diagram: ParsedDiagram): string {
  const lines: string[] = [];
  const definedIds = new Set<string>();

  const refNode = (id: string): string => {
    const node = diagram.nodes.get(id);
    if (!node) return id;
    if (!definedIds.has(id)) {
      definedIds.add(id);
      return formatFlowLiteNode(node);
    }
    return id;
  };

  for (const edge of diagram.edges) {
    const fromStr = refNode(edge.from);
    const connStr = formatFlowLiteConnector(edge);
    const toStr = refNode(edge.to);
    const highlightStr = formatFlowLiteHighlight(edge);

    lines.push(`${fromStr} ${connStr} ${toStr}${highlightStr}`);
  }

  // エッジに一度も含まれていない孤立ノードがあれば末尾に出力
  for (const [id, node] of diagram.nodes) {
    if (!definedIds.has(id)) {
      definedIds.add(id);
      lines.push(formatFlowLiteNode(node));
    }
  }

  return lines.join('\n');
}
