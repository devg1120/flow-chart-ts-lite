import type {
  DiagramEdge,
  DiagramNode,
  DiagramParser,
  EdgeHighlightStyle,
  ParsedDiagram,
  PortSide,
  SymbolKind,
} from '../types';

const VALID_SIDES: ReadonlySet<string> = new Set<PortSide>([
  'top',
  'bottom',
  'left',
  'right',
]);

interface PendingPillNode {
  id: string;
  explicitKind?: SymbolKind;
}

/**
 * FlowLite DSL パーサー
 * 例:
 *   st([開始]) #past -> op1[データ取得] #current -> cond{在庫あり？}
 *   cond -- yes:在庫OK --> ship[出荷] #approved -> ed([完了])
 *   cond -- no:欠品 @right --> back[入荷待ち] #request -> ed
 *   st -> op1 -> cond -> ship -> ed !#16a34a,4
 */



export function parseFlowLite(source: string): ParsedDiagram {
  const nodes = new Map<string, DiagramNode>();
  const edges: DiagramEdge[] = [];
  const pillNodes: PendingPillNode[] = [];
  const highlightLines: Array<{ chainText: string; style: EdgeHighlightStyle }> = [];

  // 括弧（{...}, [...], (...)）が閉じられる前の改行を論理行として結合する
  const logicalLines: string[] = [];
  let openBrackets = 0;

  for (const rawLine of source.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    if (openBrackets === 0 && (trimmed.startsWith('#') || trimmed.startsWith('//'))) {
      continue;
    }

    if (openBrackets > 0 && logicalLines.length > 0) {
      logicalLines[logicalLines.length - 1] += '\n' + trimmed;
    } else {
      logicalLines.push(trimmed);
    }

    for (const ch of trimmed) {
      if (ch === '{' || ch === '[' || ch === '(') openBrackets++;
      else if (ch === '}' || ch === ']' || ch === ')') {
        openBrackets = Math.max(0, openBrackets - 1);
      }
    }
  }

  for (const line of logicalLines) {
    // 末尾のパス強調指定（例: "a -> b -> c !red,4,dashed"）を抽出
    const { bodyLine, highlightStyle } = extractTrailingHighlight(line);
    if (!bodyLine) continue;

    // 矢印（-> または -->）でチェーン要素とコネクタラベルに分割
    const tokens = tokenizeChainLine(bodyLine);

    if (tokens.nodes.length === 1) {
      // 単体ノード定義行（例: "op1[データ処理] #current @https://example.com"）
      registerNodeToken(tokens.nodes[0], nodes, pillNodes);
      continue;
    }

    const stepNodeIds: string[] = [];
    for (const nodeToken of tokens.nodes) {
      const id = registerNodeToken(nodeToken, nodes, pillNodes);
      if (id) stepNodeIds.push(id);
    }

    if (highlightStyle && stepNodeIds.length >= 2) {
      highlightLines.push({ chainText: bodyLine, style: highlightStyle });
    }

    for (let i = 0; i < stepNodeIds.length - 1; i++) {
      const fromId = stepNodeIds[i];
      const toId = stepNodeIds[i + 1];
      const connector = tokens.connectors[i] ?? {};

      // すでに同一エッジがあり、今回はパス強調専用の行である場合はスタイルのみマージ
      const existing = edges.find(
        (e) =>
          e.from === fromId &&
          e.to === toId &&
          (!connector.branch || e.branch === connector.branch)
      );

      if (existing && highlightStyle && !connector.branch && !connector.side) {
        existing.style = { ...existing.style, ...highlightStyle };
      } else if (!existing) {
        edges.push({
          from: fromId,
          to: toId,
          branch: connector.branch,
          customText: connector.customText,
          side: connector.side,
          style: highlightStyle ? { ...highlightStyle } : undefined,
        });
      } else if (highlightStyle) {
        existing.style = { ...existing.style, ...highlightStyle };
      }
    }
  }

  // ([...]) で定義されたピル型ノードについて、出次数0なら 'end'、それ以外は 'start' に確定
  const outgoingCount = new Map<string, number>();
  for (const edge of edges) {
    outgoingCount.set(edge.from, (outgoingCount.get(edge.from) ?? 0) + 1);
  }
  for (const pill of pillNodes) {
    if (pill.explicitKind) continue;
    const node = nodes.get(pill.id);
    if (!node) continue;
    const out = outgoingCount.get(pill.id) ?? 0;
    node.kind = out === 0 ? 'end' : 'start';
  }

  return { nodes, edges };
}

/**
 * 行末の " !color,width,dashed" を分離する
 */
function extractTrailingHighlight(line: string): {
  bodyLine: string;
  highlightStyle?: EdgeHighlightStyle;
} {
  // 括弧内の "!" を誤検知しないよう、最後の閉じ括弧または矢印以降にある " !" を探す
  const match = line.match(/^(.*?)\s+!([^\s]+)\s*$/);
  if (!match) return { bodyLine: line };

  const [, bodyLine, spec] = match;
  const parts = spec.split(',').map((s) => s.trim()).filter(Boolean);
  const style: EdgeHighlightStyle = {};

  for (const part of parts) {
    if (part === 'dashed' || part === 'dash') {
      style.strokeDasharray = '6 4';
    } else if (part === 'dotted' || part === 'dot') {
      style.strokeDasharray = '2 4';
    } else if (/^\d+(\.\d+)?$/.test(part)) {
      style.strokeWidth = Number(part);
    } else {
      style.stroke = part;
    }
  }

  return {
    bodyLine: bodyLine.trim(),
    highlightStyle: Object.keys(style).length > 0 ? style : undefined,
  };
}

interface ParsedConnector {
  branch?: string;
  customText?: string;
  side?: PortSide;
}

/**
 * "a([開始]) -- yes:OK @right --> b{判定} -> c[完了]" のような行を
 * ノードトークン配列とコネクタ配列に分解する
 */
function tokenizeChainLine(line: string): {
  nodes: string[];
  connectors: ParsedConnector[];
} {
  const nodes: string[] = [];
  const connectors: ParsedConnector[] = [];

  // コネクタパターン:
  // 1) "-- ラベル等 -->" 形式
  // 2) "->" または "-->" 形式
  const connectorRegex = /\s*(?:--\s*(.+?)\s*-->|-->|->)\s*/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = connectorRegex.exec(line)) !== null) {
    const nodePart = line.slice(lastIndex, match.index).trim();
    if (nodePart) nodes.push(nodePart);

    const rawLabel = match[1]?.trim();
    connectors.push(parseConnectorLabel(rawLabel));
    lastIndex = match.index + match[0].length;
  }

  const tail = line.slice(lastIndex).trim();
  if (tail) nodes.push(tail);

  return { nodes, connectors };
}

/**
 * コネクタ内の "yes:在庫OK @right" や "no"、"@left" を解析する
 */
function parseConnectorLabel(raw?: string): ParsedConnector {
  if (!raw) return {};

  let rest = raw;
  let side: PortSide | undefined;

  // "@right" などのポート方向指定を抽出
  const sideMatch = rest.match(/(?:^|\s)@(top|bottom|left|right)(?=\s|$)/i);
  if (sideMatch) {
    const candidate = sideMatch[1].toLowerCase();
    if (VALID_SIDES.has(candidate)) {
      side = candidate as PortSide;
      rest = (
        rest.slice(0, sideMatch.index) +
        rest.slice((sideMatch.index ?? 0) + sideMatch[0].length)
      ).trim();
    }
  }

  if (!rest) return { side };

  // "yes:在庫OK" のようにコロンがあれば 左側を分岐キー、右側を表示ラベルにする
  const colonIdx = rest.indexOf(':');
  if (colonIdx >= 0) {
    const branch = rest.slice(0, colonIdx).trim() || undefined;
    const customText = rest.slice(colonIdx + 1).trim() || undefined;
    return { branch, customText, side };
  }

  return { branch: rest, side };
}

/**
 * ノードトークン（例: "cond{在庫あり？} #current @https://example.com[blank]"）を解析して登録
 */
function registerNodeToken(
  token: string,
  nodes: Map<string, DiagramNode>,
  pillNodes: PendingPillNode[]
): string {
  // 末尾の修飾子（#state や @url[blank]）を括弧の外側から切り離す
  let core = token.trim();
  let state: string | undefined;
  let href: string | undefined;
  let target: string | undefined;

  // リンク修飾子（@http... または @/...）を抽出
  const linkMatch = core.match(/\s+@((?:https?:\/\/|\/)[^\s]+)\s*$/);
  if (linkMatch) {
    const rawUrl = linkMatch[1];
    if (rawUrl.endsWith('[blank]')) {
      href = rawUrl.slice(0, -'[blank]'.length);
      target = '_blank';
    } else {
      href = rawUrl;
    }
    core = core.slice(0, linkMatch.index).trim();
  }

  // 状態修飾子（#past, #current, #approved 等）を抽出
  const stateMatch = core.match(/\s+#([a-zA-Z0-9_-]+)\s*$/);
  if (stateMatch) {
    state = stateMatch[1];
    core = core.slice(0, stateMatch.index).trim();
  }

  // ID と図形括弧の解析
  const parsedShape = parseNodeShapeAndLabel(core);
  const { id, kind, label, isPill } = parsedShape;
  if (!id) return '';

  const existing = nodes.get(id);
  if (existing) {
    // 2回目以降の参照でラベルや状態が追記されていればマージ
    if (parsedShape.hasExplicitShape) {
      existing.kind = kind;
      existing.label = label;
    }
    if (state) existing.state = state;
    if (href) {
      existing.href = href;
      existing.target = target;
    }
  } else {
    nodes.set(id, {
      id,
      kind,
      label: label || id,
      state,
      href,
      target,
    });
    if (isPill) {
      pillNodes.push({ id });
    }
  }

  return id;
}

function parseNodeShapeAndLabel(core: string): {
  id: string;
  kind: SymbolKind;
  label: string;
  hasExplicitShape: boolean;
  isPill: boolean;
} {
  // 1. ピル型: id([ラベル])
  let m = core.match(/^([a-zA-Z0-9_-]+)\(\[([\s\S]*)\]\)$/);
  if (m) {
    return {
      id: m[1],
      kind: 'start',
      label: m[2].replace(/\\n/g, '\n').trim(),
      hasExplicitShape: true,
      isPill: true,
    };
  }

  // 2. サブルーチン（二重枠）: id[[ラベル]]
  m = core.match(/^([a-zA-Z0-9_-]+)\[\[([\s\S]*)\]\]$/);
  if (m) {
    return {
      id: m[1],
      kind: 'subroutine',
      label: m[2].replace(/\\n/g, '\n').trim(),
      hasExplicitShape: true,
      isPill: false,
    };
  }

  // 3. 並列処理: id[=ラベル=]
  m = core.match(/^([a-zA-Z0-9_-]+)\[=([\s\S]*)=\]$/);
  if (m) {
    return {
      id: m[1],
      kind: 'parallel',
      label: m[2].replace(/\\n/g, '\n').trim(),
      hasExplicitShape: true,
      isPill: false,
    };
  }

  // 4. 入出力（平行四辺形）: id[/ラベル/]
  m = core.match(/^([a-zA-Z0-9_-]+)\[\/([\s\S]*)\/\]$/);
  if (m) {
    return {
      id: m[1],
      kind: 'inputoutput',
      label: m[2].replace(/\\n/g, '\n').trim(),
      hasExplicitShape: true,
      isPill: false,
    };
  }

  // 5. 入力（台形）: id[/ラベル\]
  m = core.match(/^([a-zA-Z0-9_-]+)\[\/([\s\S]*)\\\]$/);
  if (m) {
    return {
      id: m[1],
      kind: 'input',
      label: m[2].replace(/\\n/g, '\n').trim(),
      hasExplicitShape: true,
      isPill: false,
    };
  }

  // 6. 出力（台形）: id[\ラベル/]
  m = core.match(/^([a-zA-Z0-9_-]+)\[\\([\s\S]*)\/\]$/);
  if (m) {
    return {
      id: m[1],
      kind: 'output',
      label: m[2].replace(/\\n/g, '\n').trim(),
      hasExplicitShape: true,
      isPill: false,
    };
  }

  // 7. 条件分岐（ひし形）: id{ラベル}
  m = core.match(/^([a-zA-Z0-9_-]+)\{([\s\S]*)\}$/);
  if (m) {
    return {
      id: m[1],
      kind: 'condition',
      label: m[2].replace(/\\n/g, '\n').trim(),
      hasExplicitShape: true,
      isPill: false,
    };
  }

  // 8. 通常処理（長方形）: id[ラベル]
  m = core.match(/^([a-zA-Z0-9_-]+)\[([\s\S]*)\]$/);
  if (m) {
    return {
      id: m[1],
      kind: 'operation',
      label: m[2].replace(/\\n/g, '\n').trim(),
      hasExplicitShape: true,
      isPill: false,
    };
  }

  // 9. 括弧なし参照（既存ノードの再利用、または未定義ならデフォルト operation）
  return {
    id: core,
    kind: 'operation',
    label: core,
    hasExplicitShape: false,
    isPill: false,
  };
}

export const flowLiteParser: DiagramParser = {
  id: 'flowlite',
  name: 'FlowLite（直感インライン構文）',
  description: 'st([開始]) -> op[処理] -> cond{判定} のように括弧で形を表し、1行で繋げられる新構文',
  detect(source: string): boolean {
    if (/=>/.test(source)) return false;
    return /[a-zA-Z0-9_-]+(\(\[|\[\[|\[\/|\[\\|\[=|\{|\[)/.test(source) || /-->/.test(source);
  },
  parse: parseFlowLite,
};
