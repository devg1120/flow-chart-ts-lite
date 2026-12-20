import type { ParsedDiagram } from './types';

import type {
  DiagramEdge,
  DiagramNode,
  LayoutEdge,
  LayoutNode,
  LayoutOptions,
  LayoutResult,
  Point,
  PortSide,
} from './types';

export const DEFAULT_LAYOUT_OPTIONS: LayoutOptions = {
  paddingX: 20,
  paddingY: 14,
  colGap: 64,
  rowGap: 56,
  fontSize: 14,
  lineHeight: 20,
  fontFamily: 'system-ui, -apple-system, sans-serif',
  stubLength: 22,
};

interface MeasuredNode extends DiagramNode {
  width: number;
  height: number;
  col: number;
  row: number;
}

interface GridCell {
  col: number;
  row: number;
}

interface PortSlot {
  index: number;
  total: number;
}

interface ResolvedEdgeEnds {
  edgeIndex: number;
  edge: DiagramEdge;
  fromNode: LayoutNode;
  toNode: LayoutNode;
  exitSide: PortSide;
  entrySide: PortSide;
}

/**
 * テキストの描画サイズを計測する（SSRやテスト環境では文字数ベースでフォールバック）
 */
function measureTextBlock(
  text: string,
  options: LayoutOptions
): { textWidth: number; textHeight: number } {
  const lines = (text || ' ').split('\n');
  let maxWidth = 0;

  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.font = `${options.fontSize}px ${options.fontFamily}`;
      for (const line of lines) {
        maxWidth = Math.max(maxWidth, ctx.measureText(line).width);
      }
    }
  }

  if (maxWidth === 0) {
    for (const line of lines) {
      let units = 0;
      for (const ch of line) {
        units += ch.charCodeAt(0) > 0xff ? 1.0 : 0.55;
      }
      maxWidth = Math.max(maxWidth, units * options.fontSize);
    }
  }

  return {
    textWidth: Math.ceil(maxWidth),
    textHeight: Math.max(options.lineHeight, lines.length * options.lineHeight),
  };
}

/**
 * ノード種別（ひし形・平行四辺形など）ごとの外接矩形サイズを計算
 */
function computeNodeBoxSize(
  node: DiagramNode,
  options: LayoutOptions
): { width: number; height: number } {
  const { textWidth, textHeight } = measureTextBlock(node.label || node.id, options);
  const baseW = textWidth + options.paddingX * 2;
  const baseH = textHeight + options.paddingY * 2;

  switch (node.kind) {
    case 'condition':
      return {
        width: Math.max(110, Math.ceil(baseW * 1.45)),
        height: Math.max(68, Math.ceil(baseH * 1.55)),
      };
    case 'inputoutput':
    case 'input':
    case 'output':
      return {
        width: Math.max(100, baseW + 24),
        height: Math.max(46, baseH),
      };
    case 'subroutine':
      return {
        width: Math.max(100, baseW + 20),
        height: Math.max(46, baseH),
      };
    case 'start':
    case 'end':
      return {
        width: Math.max(96, baseW + 12),
        height: Math.max(44, baseH),
      };
    default:
      return {
        width: Math.max(96, baseW),
        height: Math.max(44, baseH),
      };
  }
}
/**
 * 出発ポートのデフォルト方向を決定（flowchart.js 互換）
 */
function resolveDefaultExitSide(
  node: DiagramNode,
  edge: DiagramEdge,
  siblingEdges: readonly DiagramEdge[] = []
): PortSide {
  if (edge.side) return edge.side;

  if (node.kind === 'condition') {
    const b = edge.branch?.toLowerCase();
    // 他の分岐が明示的に right を使っている場合、残りは bottom に逃がす
    const otherUsesRight = siblingEdges.some(
      (other) => other !== edge && other.side === 'right'
    );
    const otherUsesBottom = siblingEdges.some(
      (other) => other !== edge && other.side === 'bottom'
    );

    if (b === 'no' || b === 'false') {
      if (otherUsesRight && !otherUsesBottom) return 'bottom';
      return 'right';
    }
    if (otherUsesBottom && !otherUsesRight) return 'right';
    return 'bottom';
  }

  if (node.kind === 'parallel') {
    if (edge.branch === 'path2') return 'right';
    if (edge.branch === 'path3') return 'left';
    return 'bottom';
  }

  return 'bottom';
}

function resolveDefaultExitSide__(node: DiagramNode, edge: DiagramEdge): PortSide {
  if (edge.side) return edge.side;

  if (node.kind === 'condition') {
    const b = edge.branch?.toLowerCase();
    if (b === 'no' || b === 'false') return 'right';
    return 'bottom';
  }

  if (node.kind === 'parallel') {
    if (edge.branch === 'path2') return 'right';
    if (edge.branch === 'path3') return 'left';
    return 'bottom';
  }

  return 'bottom';
}

/**
 * 2次元グリッド上にノードを配置する
 */

function assignGridPositions(
  nodes: Map<string, DiagramNode>,
  edges: DiagramEdge[]
): Map<string, GridCell> {
  const placed = new Map<string, GridCell>();
  const occupied = new Set<string>();
  const keyOf = (c: number, r: number) => `${c},${r}`;

  const outgoing = new Map<string, DiagramEdge[]>();
  const incomingCount = new Map<string, number>();

  for (const id of nodes.keys()) {
    outgoing.set(id, []);
    incomingCount.set(id, 0);
  }
  for (const edge of edges) {
    if (!nodes.has(edge.from) || !nodes.has(edge.to)) continue;
    outgoing.get(edge.from)!.push(edge);
    incomingCount.set(edge.to, (incomingCount.get(edge.to) ?? 0) + 1);
  }

  // 複数の経路から合流する終端ノード（end種別 or 出次数0かつ入次数>=2）は最後に最下行へ配置する
  const deferredTerminalIds = new Set<string>();
  for (const [id, node] of nodes) {
    const outLen = outgoing.get(id)?.length ?? 0;
    const inLen = incomingCount.get(id) ?? 0;
    if (outLen === 0 && (node.kind === 'end' || inLen >= 2)) {
      deferredTerminalIds.add(id);
    }
  }

  // 開始ノード候補（start種別 -> 入次数0 -> 定義順の先頭）
  const roots: string[] = [];
  for (const [id, node] of nodes) {
    if (node.kind === 'start') roots.push(id);
  }
  if (roots.length === 0) {
    for (const [id, count] of incomingCount) {
      if (count === 0 && !deferredTerminalIds.has(id)) roots.push(id);
    }
  }
  if (roots.length === 0 && nodes.size > 0) {
    roots.push(nodes.keys().next().value!);
  }

  const findNearestFreeCell = (startCol: number, startRow: number, dir: PortSide): GridCell => {
    let c = startCol;
    let r = startRow;

    if (dir === 'bottom') r += 1;
    else if (dir === 'top') r -= 1;
    else if (dir === 'right') c += 1;
    else if (dir === 'left') c -= 1;

    let guard = 0;
    while (occupied.has(keyOf(c, r)) && guard < 200) {
      if (dir === 'right' || dir === 'left') {
        r += 1;
      } else {
        c += 1;
      }
      guard++;
    }
    return { col: c, row: r };
  };

  const traverse = (startId: string, origin: GridCell) => {
    if (placed.has(startId)) return;

    const queue: Array<{ id: string; cell: GridCell }> = [{ id: startId, cell: origin }];
    placed.set(startId, origin);
    occupied.add(keyOf(origin.col, origin.row));

    while (queue.length > 0) {
      const current = queue.shift()!;
      const node = nodes.get(current.id)!;
      const nextEdges = outgoing.get(current.id) ?? [];

      const sortedEdges = [...nextEdges].sort((a, b) => {
        //const sideA = resolveDefaultExitSide(node, a);
        //const sideB = resolveDefaultExitSide(node, b);
	const sideA = resolveDefaultExitSide(node, a, nextEdges);
        const sideB = resolveDefaultExitSide(node, b, nextEdges);

        if (sideA === sideB) return 0;
        if (sideA === 'bottom') return -1;
        if (sideB === 'bottom') return 1;
        return 0;
      });

      for (const edge of sortedEdges) {
        if (placed.has(edge.to) || deferredTerminalIds.has(edge.to)) continue;
        //const exitSide = resolveDefaultExitSide(node, edge);
	const exitSide = resolveDefaultExitSide(node, edge, nextEdges);

        const nextCell = findNearestFreeCell(current.cell.col, current.cell.row, exitSide);
        placed.set(edge.to, nextCell);
        occupied.add(keyOf(nextCell.col, nextCell.row));
        queue.push({ id: edge.to, cell: nextCell });
      }
    }
  };

  let nextRootCol = 0;
  for (const rootId of roots) {
    if (!placed.has(rootId)) {
      const cell = findNearestFreeCell(nextRootCol, -1, 'bottom');
      traverse(rootId, cell);
      nextRootCol += 2;
    }
  }

  for (const id of nodes.keys()) {
    if (!placed.has(id) && !deferredTerminalIds.has(id)) {
      const cell = findNearestFreeCell(nextRootCol, -1, 'bottom');
      traverse(id, cell);
      nextRootCol += 1;
    }
  }

  // 保留していた終端合流ノードを全体の最下行（maxRow + 1）に配置
  let currentMaxRow = 0;
  for (const cell of placed.values()) {
    currentMaxRow = Math.max(currentMaxRow, cell.row);
  }
  const terminalRow = placed.size > 0 ? currentMaxRow + 1 : 0;

  for (const termId of deferredTerminalIds) {
    if (placed.has(termId)) continue;
    // 接続元ノード群の平均列に近い空きセルを選択
    const sourceCols: number[] = [];
    for (const edge of edges) {
      if (edge.to === termId && placed.has(edge.from)) {
        sourceCols.push(placed.get(edge.from)!.col);
      }
    }
    const preferredCol =
      sourceCols.length > 0
        ? Math.round(sourceCols.reduce((a, b) => a + b, 0) / sourceCols.length)
        : 0;

    let c = preferredCol;
    while (occupied.has(keyOf(c, terminalRow))) {
      c += 1;
    }
    placed.set(termId, { col: c, row: terminalRow });
    occupied.add(keyOf(c, terminalRow));
  }

  // 負の列・行インデックスが発生した場合に 0 始まりへ正規化
  let minCol = Infinity;
  let minRow = Infinity;
  for (const cell of placed.values()) {
    minCol = Math.min(minCol, cell.col);
    minRow = Math.min(minRow, cell.row);
  }
  if (minCol !== 0 || minRow !== 0) {
    for (const [id, cell] of placed) {
      placed.set(id, { col: cell.col - minCol, row: cell.row - minRow });
    }
  }

  return placed;
}

function assignGridPositions__(
  nodes: Map<string, DiagramNode>,
  edges: DiagramEdge[]
): Map<string, GridCell> {
  const placed = new Map<string, GridCell>();
  const occupied = new Set<string>();
  const keyOf = (c: number, r: number) => `${c},${r}`;

  const outgoing = new Map<string, DiagramEdge[]>();
  const incomingCount = new Map<string, number>();

  for (const id of nodes.keys()) {
    outgoing.set(id, []);
    incomingCount.set(id, 0);
  }
  for (const edge of edges) {
    if (!nodes.has(edge.from) || !nodes.has(edge.to)) continue;
    outgoing.get(edge.from)!.push(edge);
    incomingCount.set(edge.to, (incomingCount.get(edge.to) ?? 0) + 1);
  }

  // 開始ノード候補（start種別 -> 入次数0 -> 定義順の先頭）
  const roots: string[] = [];
  for (const [id, node] of nodes) {
    if (node.kind === 'start') roots.push(id);
  }
  if (roots.length === 0) {
    for (const [id, count] of incomingCount) {
      if (count === 0) roots.push(id);
    }
  }
  if (roots.length === 0 && nodes.size > 0) {
    roots.push(nodes.keys().next().value!);
  }

  const findNearestFreeCell = (startCol: number, startRow: number, dir: PortSide): GridCell => {
    let c = startCol;
    let r = startRow;

    if (dir === 'bottom') r += 1;
    else if (dir === 'top') r -= 1;
    else if (dir === 'right') c += 1;
    else if (dir === 'left') c -= 1;

    let guard = 0;
    while (occupied.has(keyOf(c, r)) && guard < 200) {
      if (dir === 'right' || dir === 'left') {
        r += 1;
      } else {
        c += 1;
      }
      guard++;
    }
    return { col: c, row: r };
  };

  const traverse = (startId: string, origin: GridCell) => {
    if (placed.has(startId)) return;

    const queue: Array<{ id: string; cell: GridCell }> = [{ id: startId, cell: origin }];
    placed.set(startId, origin);
    occupied.add(keyOf(origin.col, origin.row));

    while (queue.length > 0) {
      const current = queue.shift()!;
      const node = nodes.get(current.id)!;
      const nextEdges = outgoing.get(current.id) ?? [];

      // bottom 方向のエッジを先に処理して主軸を縦に揃える
      const sortedEdges = [...nextEdges].sort((a, b) => {
        const sideA = resolveDefaultExitSide(node, a);
        const sideB = resolveDefaultExitSide(node, b);
        if (sideA === sideB) return 0;
        if (sideA === 'bottom') return -1;
        if (sideB === 'bottom') return 1;
        return 0;
      });

      for (const edge of sortedEdges) {
        if (placed.has(edge.to)) continue;
        const exitSide = resolveDefaultExitSide(node, edge);
        const nextCell = findNearestFreeCell(current.cell.col, current.cell.row, exitSide);
        placed.set(edge.to, nextCell);
        occupied.add(keyOf(nextCell.col, nextCell.row));
        queue.push({ id: edge.to, cell: nextCell });
      }
    }
  };

  let nextRootCol = 0;
  for (const rootId of roots) {
    if (!placed.has(rootId)) {
      const cell = findNearestFreeCell(nextRootCol, -1, 'bottom');
      traverse(rootId, cell);
      nextRootCol += 2;
    }
  }

  for (const id of nodes.keys()) {
    if (!placed.has(id)) {
      const cell = findNearestFreeCell(nextRootCol, -1, 'bottom');
      traverse(id, cell);
      nextRootCol += 1;
    }
  }

  // 負の列・行インデックスが発生した場合に 0 始まりへ正規化
  let minCol = Infinity;
  let minRow = Infinity;
  for (const cell of placed.values()) {
    minCol = Math.min(minCol, cell.col);
    minRow = Math.min(minRow, cell.row);
  }
  if (minCol !== 0 || minRow !== 0) {
    for (const [id, cell] of placed) {
      placed.set(id, { col: cell.col - minCol, row: cell.row - minRow });
    }
  }

  return placed;
}
/**
 * 終点ノードへの最適な入力ポートを選択
 */
function chooseEntrySide(from: LayoutNode, to: LayoutNode, exitSide: PortSide): PortSide {
  if (from.id === to.id) {
    return exitSide === 'right' ? 'top' : 'right';
  }
  // 同じ行で右隣へ進む場合（例: para(path3, right) -> in）は左辺へまっすぐ接続
  if (to.row === from.row && to.col > from.col) {
    return 'left';
  }
  // 同じ行で左隣へ戻る場合は右辺へ接続
  if (to.row === from.row && to.col < from.col) {
    return 'right';
  }
  // 下方向への順行
  if (to.row > from.row && to.col === from.col) {
    return 'top';
  }
  // 上方向への戻りループ（to.row < from.row）
  if (to.row < from.row) {
    // 左側（col 0 など）にある上位ノードへ戻る場合、右側にさらにノードがあれば左外周か上辺へ
    if (exitSide === 'left') return 'left';
    if (exitSide === 'right') return 'right';
    if (exitSide === 'top') return to.col < from.col ? 'right' : 'top';
    return 'right';
  }
  // 斜め下への遷移
  if (to.col > from.col) {
    return exitSide === 'right' ? 'top' : 'left';
  }
  return exitSide === 'left' ? 'top' : 'right';
}

function chooseEntrySide__(from: LayoutNode, to: LayoutNode, exitSide: PortSide): PortSide {
  if (from.id === to.id) {
    return exitSide === 'right' ? 'top' : 'right';
  }
  if (to.row > from.row && to.col === from.col) {
    return 'top';
  }
  if (to.row <= from.row) {
    if (exitSide === 'right' || to.col < from.col) return 'right';
    if (exitSide === 'left' || to.col > from.col) return 'left';
    return 'top';
  }
  if (to.col > from.col) {
    return exitSide === 'right' ? 'top' : 'left';
  }
  return exitSide === 'left' ? 'top' : 'right';
}

/**
 * 同一ノードの同一辺に集中するエッジを収集し、交差が少ない順にスロット番号を割り当てる
 */
function buildPortSlotMap(resolvedEdges: ResolvedEdgeEnds[]): {
  exitSlots: Map<number, PortSlot>;
  entrySlots: Map<number, PortSlot>;
} {
  type GroupItem = {
    edgeIndex: number;
    otherCenterX: number;
    otherCenterY: number;
  };

  const groups = new Map<string, GroupItem[]>();

  const pushToGroup = (
    nodeId: string,
    side: PortSide,
    edgeIndex: number,
    otherNode: LayoutNode
  ) => {
    const key = `${nodeId}:${side}`;
    const list = groups.get(key) ?? [];
    list.push({
      edgeIndex,
      otherCenterX: otherNode.x + otherNode.width / 2,
      otherCenterY: otherNode.y + otherNode.height / 2,
    });
    groups.set(key, list);
  };

  for (const item of resolvedEdges) {
    pushToGroup(item.fromNode.id, item.exitSide, item.edgeIndex, item.toNode);
    pushToGroup(item.toNode.id, item.entrySide, item.edgeIndex, item.fromNode);
  }

  const exitSlots = new Map<number, PortSlot>();
  const entrySlots = new Map<number, PortSlot>();

  for (const [key, list] of groups) {
    const side = key.split(':')[1] as PortSide;
    const isHorizontalSide = side === 'top' || side === 'bottom';

    // 上辺・下辺は相手ノードのX座標順、左辺・右辺は相手ノードのY座標順に並べて交差を減らす
    /*
    list.sort((a, b) =>
      isHorizontalSide
        ? a.otherCenterX - b.otherCenterX
        : a.otherCenterY - b.otherCenterY
    );
*/
    // 上辺・下辺は相手ノードのX座標順、同列なら終点からの距離（行差）で外側に逃がす
    list.sort((a, b) => {
      if (isHorizontalSide) {
        const diffX = a.otherCenterX - b.otherCenterX;
        if (Math.abs(diffX) > 1) return diffX;
        // 同列の複数ノードが top へ合流する場合：行番号が小さい（遠い）方を右側（外側）へ
        const edgeA = resolvedEdges[a.edgeIndex];
        const edgeB = resolvedEdges[b.edgeIndex];
        return edgeB.fromNode.row - edgeA.fromNode.row;
      }
      const diffY = a.otherCenterY - b.otherCenterY;
      if (Math.abs(diffY) > 1) return diffY;
      const edgeA = resolvedEdges[a.edgeIndex];
      const edgeB = resolvedEdges[b.edgeIndex];
      return edgeB.fromNode.col - edgeA.fromNode.col;
    });

    const total = list.length;
    list.forEach((entry, idx) => {
      const slot: PortSlot = { index: idx, total };
      const target = resolvedEdges[entry.edgeIndex];
      if (target.fromNode.id === key.split(':')[0] && target.exitSide === side) {
        exitSlots.set(entry.edgeIndex, slot);
      }
      if (target.toNode.id === key.split(':')[0] && target.entrySide === side) {
        entrySlots.set(entry.edgeIndex, slot);
      }
    });
  }

  return { exitSlots, entrySlots };
}

/**
 * スロット位置に応じて分散されたノード上の接続ポート座標を取得
 */
function getSlottedPortPoint(
  node: LayoutNode,
  side: PortSide,
  slot: PortSlot
): Point {
  const isHorizontalSide = side === 'top' || side === 'bottom';
  const span = isHorizontalSide ? node.width : node.height;

  // 辺の最大 60% の範囲内に収め、1スロットあたり最大 16px 間隔で中央対称に配置
  //const maxUsable = span * 0.6;
  //const step = slot.total > 1 ? Math.min(16, maxUsable / (slot.total - 1)) : 0;
  //const offset = (slot.index - (slot.total - 1) / 2) * step;

  // 辺の最大 70% の範囲内に収め、1スロットあたり最大 22px 間隔で中央対称に配置
  const maxUsable = span * 0.7;
  const step = slot.total > 1 ? Math.min(22, maxUsable / (slot.total - 1)) : 0;
  const offset = (slot.index - (slot.total - 1) / 2) * step;


  const cx = node.x + node.width / 2;
  const cy = node.y + node.height / 2;

  // ひし形（condition）は中央からずれるほど斜辺に沿って内側に後退させる
  if (node.kind === 'condition') {
    const ratio = Math.min(0.45, Math.abs(offset) / (span / 2));
    if (side === 'top') {
      return { x: cx + offset, y: node.y + (node.height / 2) * ratio };
    }
    if (side === 'bottom') {
      return { x: cx + offset, y: node.y + node.height - (node.height / 2) * ratio };
    }
    if (side === 'left') {
      return { x: node.x + (node.width / 2) * ratio, y: cy + offset };
    }
    return { x: node.x + node.width - (node.width / 2) * ratio, y: cy + offset };
  }

  switch (side) {
    case 'top':
      return { x: cx + offset, y: node.y };
    case 'bottom':
      return { x: cx + offset, y: node.y + node.height };
    case 'left':
      return { x: node.x, y: cy + offset };
    case 'right':
      return { x: node.x + node.width, y: cy + offset };
  }
}

/**
 * ポート方向へ突き出したスタブ先端座標を計算
 */
function offsetFromPort(pt: Point, side: PortSide, dist: number): Point {
  switch (side) {
    case 'top':
      return { x: pt.x, y: pt.y - dist };
    case 'bottom':
      return { x: pt.x, y: pt.y + dist };
    case 'left':
      return { x: pt.x - dist, y: pt.y };
    case 'right':
      return { x: pt.x + dist, y: pt.y };
  }
}
/**
 * 連続する同一直線上の冗長な中間点を間引く
 */
function simplifyOrthogonalPoints(points: Point[]): Point[] {
  if (points.length <= 2) return points;
  const result: Point[] = [points[0]];

  for (let i = 1; i < points.length - 1; i++) {
    const prev = result[result.length - 1];
    const curr = points[i];
    const next = points[i + 1];

    const sameX = Math.abs(prev.x - curr.x) < 0.5 && Math.abs(curr.x - next.x) < 0.5;
    const sameY = Math.abs(prev.y - curr.y) < 0.5 && Math.abs(curr.y - next.y) < 0.5;
    if (!sameX && !sameY) {
      result.push(curr);
    }
  }
  result.push(points[points.length - 1]);
  return result;
}

/**
 * 2ノード間の直交折れ線パスを計算する（ポート分散・スタブ長段階調整対応）
 */
function routeOrthogonalEdge(
  resolved: ResolvedEdgeEnds,
  exitSlot: PortSlot,
  entrySlot: PortSlot,
  allNodes: LayoutNode[],
  options: LayoutOptions
): { points: Point[]; labelPosition?: Point } {
  const { fromNode: from, toNode: to, edge, exitSide, entrySide } = resolved;

  const start = getSlottedPortPoint(from, exitSide, exitSlot);
  const end = getSlottedPortPoint(to, entrySide, entrySlot);

  const exitStubDist =
    options.stubLength + Math.abs(exitSlot.index - (exitSlot.total - 1) / 2) * 6;
  const entryStubDist =
    options.stubLength + Math.abs(entrySlot.index - (entrySlot.total - 1) / 2) * 6;

  const s1 = offsetFromPort(start, exitSide, exitStubDist);
  const e1 = offsetFromPort(end, entrySide, entryStubDist);

  const rawPoints: Point[] = [start, s1];

  const isExitHorizontal = exitSide === 'left' || exitSide === 'right';
  const isEntryHorizontal = entrySide === 'left' || entrySide === 'right';
  // 1. 戻りループ（下から上へ戻るエッジ）
  if (to.row <= from.row && from.id !== to.id) {
    const minCol = Math.min(from.col, to.col);
    const maxCol = Math.max(from.col, to.col);
    const relevantNodes = allNodes.filter((n) => n.col >= minCol && n.col <= maxCol);
    const slotGutterOffset = exitSlot.index * 10;

    if (exitSide === 'top' && entrySide === 'right' && to.col < from.col) {
      // 上辺から出て左上のノード右辺へ戻る（例: para(path2, top) -> op1）
      // 途中行に障害物がなければ s1.y の高さでそのまま左へ折れて e1.x へ接続
      rawPoints.push({ x: e1.x, y: s1.y }, { x: e1.x, y: e1.y });
    } else if (exitSide === 'right' || entrySide === 'right') {
      const maxRight = Math.max(...relevantNodes.map((n) => n.x + n.width));
      const gutterX = maxRight + options.colGap * 0.45 + slotGutterOffset;
      rawPoints.push({ x: gutterX, y: s1.y }, { x: gutterX, y: e1.y });
    } else if (exitSide === 'left' || entrySide === 'left') {
      const minLeft = Math.min(...relevantNodes.map((n) => n.x));
      const gutterX = Math.max(8, minLeft - options.colGap * 0.45 - slotGutterOffset);
      rawPoints.push({ x: gutterX, y: s1.y }, { x: gutterX, y: e1.y });
    } else {
      const maxRight = Math.max(...relevantNodes.map((n) => n.x + n.width));
      const gutterX = maxRight + options.colGap * 0.45 + slotGutterOffset;
      rawPoints.push({ x: gutterX, y: s1.y }, { x: gutterX, y: e1.y });
    }

  } else if (!isExitHorizontal && !isEntryHorizontal) {
    // 2. 縦出発 -> 縦到着（例: bottom -> top）
    // 途中行（from.row < r < to.row）の終点列にノードが存在する場合は垂直ガターへ迂回する
    const blockingNodes = allNodes.filter(
      (n) =>
        n.id !== from.id &&
        n.id !== to.id &&
        n.row > from.row &&
        n.row < to.row &&
        n.x - 8 <= e1.x &&
        n.x + n.width + 8 >= e1.x
    );

    if (blockingNodes.length > 0) {
      const goRight = from.col >= to.col;
      const slotOffset = (entrySlot.index - (entrySlot.total - 1) / 2) * 10;
      const laneX = goRight
        ? Math.max(...blockingNodes.map((n) => n.x + n.width)) +
          options.colGap * 0.4 +
          Math.abs(slotOffset)
        : Math.min(...blockingNodes.map((n) => n.x)) -
          options.colGap * 0.4 -
          Math.abs(slotOffset);

      // 水平折り返し高さ（approachY）をスロットごとに変えて他の縦線と重ならないようにする
      const approachY = e1.y - entrySlot.index * 8;
      rawPoints.push(
        { x: laneX, y: s1.y },
        { x: laneX, y: approachY },
        { x: e1.x, y: approachY }
      );
    } else {
      const midY = (s1.y + e1.y) / 2;
      rawPoints.push({ x: s1.x, y: midY }, { x: e1.x, y: midY });
    }
  } else if (isExitHorizontal && isEntryHorizontal) {
    // 3. 横出発 -> 横到着
    const midX = (s1.x + e1.x) / 2;
    rawPoints.push({ x: midX, y: s1.y }, { x: midX, y: e1.y });
  } else if (isExitHorizontal && !isEntryHorizontal) {
    // 4. 横出発 -> 縦到着（例: op1(right) -> top）
    const blockingOnDrop = allNodes.filter(
      (n) =>
        n.id !== from.id &&
        n.id !== to.id &&
        n.row >= from.row &&
        n.row < to.row &&
        n.x - 8 <= e1.x &&
        n.x + n.width + 8 >= e1.x
    );

    if (blockingOnDrop.length > 0) {
      const gutterX =
        exitSide === 'right'
          ? Math.max(s1.x, ...blockingOnDrop.map((n) => n.x + n.width + options.colGap * 0.4))
          : Math.min(s1.x, ...blockingOnDrop.map((n) => n.x - options.colGap * 0.4));
      rawPoints.push({ x: gutterX, y: s1.y }, { x: gutterX, y: e1.y });
    } else if (
      (exitSide === 'right' && e1.x >= s1.x) ||
      (exitSide === 'left' && e1.x <= s1.x)
    ) {
      rawPoints.push({ x: e1.x, y: s1.y });
    } else {
      const midY = (s1.y + e1.y) / 2;
      rawPoints.push({ x: s1.x, y: midY }, { x: e1.x, y: midY });
    }
  } else {
    // 5. 縦出発 -> 横到着（例: bottom -> left / right）
    const blockingOnVertical = allNodes.filter(
      (n) =>
        n.id !== from.id &&
        n.id !== to.id &&
        n.row > from.row &&
        n.row <= to.row &&
        n.x - 8 <= s1.x &&
        n.x + n.width + 8 >= s1.x
    );

    if (blockingOnVertical.length > 0) {
      const laneX =
        entrySide === 'left'
          ? Math.min(...blockingOnVertical.map((n) => n.x)) - options.colGap * 0.4
          : Math.max(...blockingOnVertical.map((n) => n.x + n.width)) + options.colGap * 0.4;
      rawPoints.push({ x: laneX, y: s1.y }, { x: laneX, y: e1.y });
    } else if (
      (exitSide === 'bottom' && e1.y >= s1.y) ||
      (exitSide === 'top' && e1.y <= s1.y)
    ) {
      rawPoints.push({ x: s1.x, y: e1.y });
    } else {
      const midX = (s1.x + e1.x) / 2;
      rawPoints.push({ x: midX, y: s1.y }, { x: midX, y: e1.y });
    }
  }

  rawPoints.push(e1, end);
  const points = simplifyOrthogonalPoints(rawPoints);
/*
  const labelText = edge.customText ?? edge.branch;
  let labelPosition: Point | undefined;
  if (labelText) {
    if (exitSide === 'right') {
      labelPosition = { x: start.x + 8, y: start.y - 8 };
    } else if (exitSide === 'left') {
      labelPosition = { x: start.x - 28, y: start.y - 8 };
    } else if (exitSide === 'top') {
      labelPosition = { x: start.x + 8, y: start.y - 10 };
    } else {
      labelPosition = { x: start.x + 8, y: start.y + 16 };
    }
  }
*/
  const labelText = edge.customText ?? edge.branch;
  let labelPosition: Point | undefined;
  if (labelText) {
    if (exitSide === 'right') {
      labelPosition = { x: start.x + 10, y: start.y - 10 };
    } else if (exitSide === 'left') {
      labelPosition = { x: start.x - 32, y: start.y - 10 };
    } else if (exitSide === 'top') {
      labelPosition = { x: start.x + 8, y: start.y - 10 };
    } else {
      labelPosition = { x: start.x + 8, y: start.y + 16 };
    }
  }

  return { points, labelPosition };
}


function routeOrthogonalEdge___(
  resolved: ResolvedEdgeEnds,
  exitSlot: PortSlot,
  entrySlot: PortSlot,
  allNodes: LayoutNode[],
  options: LayoutOptions
): { points: Point[]; labelPosition?: Point } {
  const { fromNode: from, toNode: to, edge, exitSide, entrySide } = resolved;

  const start = getSlottedPortPoint(from, exitSide, exitSlot);
  const end = getSlottedPortPoint(to, entrySide, entrySlot);

  const exitStubDist =
    options.stubLength + Math.abs(exitSlot.index - (exitSlot.total - 1) / 2) * 6;
  const entryStubDist =
    options.stubLength + Math.abs(entrySlot.index - (entrySlot.total - 1) / 2) * 6;

  const s1 = offsetFromPort(start, exitSide, exitStubDist);
  const e1 = offsetFromPort(end, entrySide, entryStubDist);

  const rawPoints: Point[] = [start, s1];

  const isExitHorizontal = exitSide === 'left' || exitSide === 'right';
  const isEntryHorizontal = entrySide === 'left' || entrySide === 'right';

  // 戻りループ（下から上へ戻るエッジ）は外側ガターを経由
  if (to.row <= from.row && from.id !== to.id) {
    const minCol = Math.min(from.col, to.col);
    const maxCol = Math.max(from.col, to.col);
    const relevantNodes = allNodes.filter((n) => n.col >= minCol && n.col <= maxCol);
    const slotGutterOffset = exitSlot.index * 10;

    if (exitSide === 'right' || entrySide === 'right') {
      const maxRight = Math.max(...relevantNodes.map((n) => n.x + n.width));
      const gutterX = maxRight + options.colGap * 0.5 + slotGutterOffset;
      rawPoints.push({ x: gutterX, y: s1.y }, { x: gutterX, y: e1.y });
    } else if (exitSide === 'left' || entrySide === 'left') {
      const minLeft = Math.min(...relevantNodes.map((n) => n.x));
      const gutterX = Math.max(8, minLeft - options.colGap * 0.5 - slotGutterOffset);
      rawPoints.push({ x: gutterX, y: s1.y }, { x: gutterX, y: e1.y });
    } else {
      const maxRight = Math.max(...relevantNodes.map((n) => n.x + n.width));
      const gutterX = maxRight + options.colGap * 0.5 + slotGutterOffset;
      rawPoints.push({ x: gutterX, y: s1.y }, { x: gutterX, y: e1.y });
    }
/*
  } else if (!isExitHorizontal && !isEntryHorizontal) {
    // 縦出発 -> 縦到着（例: bottom -> top）
    // 途中行（from.row < r < to.row）の終点列にノードが存在する場合は垂直ガターへ迂回する
    const blockingNodes = allNodes.filter(
      (n) =>
        n.id !== from.id &&
        n.id !== to.id &&
        n.row > from.row &&
        n.row < to.row &&
        n.x - 8 <= e1.x &&
        n.x + n.width + 8 >= e1.x
    );

    if (blockingNodes.length > 0) {
      const goRight = from.col >= to.col;
      const laneX = goRight
        ? Math.max(...blockingNodes.map((n) => n.x + n.width)) + options.colGap * 0.4
        : Math.min(...blockingNodes.map((n) => n.x)) - options.colGap * 0.4;
      rawPoints.push(
        { x: laneX, y: s1.y },
        { x: laneX, y: e1.y },
        { x: e1.x, y: e1.y }
      );
    } else {
      const midY = (s1.y + e1.y) / 2;
      rawPoints.push({ x: s1.x, y: midY }, { x: e1.x, y: midY });
    }
*/
  } else if (isExitHorizontal && !isEntryHorizontal) {
    // 横出発 -> 縦到着（例: op1(right) -> top）
    // 途中行（from.row <= r < to.row）の終点 X 付近に障害物ノードがあるか判定
    const blockingOnDrop = allNodes.filter(
      (n) =>
        n.id !== from.id &&
        n.id !== to.id &&
        n.row >= from.row &&
        n.row < to.row &&
        n.x - 8 <= e1.x &&
        n.x + n.width + 8 >= e1.x
    );

    if (blockingOnDrop.length > 0) {
      // 出発側の外側ガターを通って終点の上側水平通路（e1.y）まで降りてから横移動する
      const gutterX =
        exitSide === 'right'
          ? Math.max(s1.x, ...blockingOnDrop.map((n) => n.x + n.width + options.colGap * 0.4))
          : Math.min(s1.x, ...blockingOnDrop.map((n) => n.x - options.colGap * 0.4));
      rawPoints.push({ x: gutterX, y: s1.y }, { x: gutterX, y: e1.y });
    } else if (
      (exitSide === 'right' && e1.x >= s1.x) ||
      (exitSide === 'left' && e1.x <= s1.x)
    ) {
      rawPoints.push({ x: e1.x, y: s1.y });
    } else {
      const midY = (s1.y + e1.y) / 2;
      rawPoints.push({ x: s1.x, y: midY }, { x: e1.x, y: midY });
    }




  } else if (isExitHorizontal && isEntryHorizontal) {
    const midX = (s1.x + e1.x) / 2;
    rawPoints.push({ x: midX, y: s1.y }, { x: midX, y: e1.y });
  } else if (isExitHorizontal && !isEntryHorizontal) {
    if (
      (exitSide === 'right' && e1.x >= s1.x) ||
      (exitSide === 'left' && e1.x <= s1.x)
    ) {
      rawPoints.push({ x: e1.x, y: s1.y });
    } else {
      const midY = (s1.y + e1.y) / 2;
      rawPoints.push({ x: s1.x, y: midY }, { x: e1.x, y: midY });
    }
  } else {
    // 縦出発 -> 横到着（例: bottom -> left / right）
    // 水平移動する高さ s1.y の行、または垂直移動する e1.x 上に他ノードがないか確認
    const blockingOnVertical = allNodes.filter(
      (n) =>
        n.id !== from.id &&
        n.id !== to.id &&
        n.row > from.row &&
        n.row <= to.row &&
        n.x - 8 <= s1.x &&
        n.x + n.width + 8 >= s1.x
    );

    if (blockingOnVertical.length > 0) {
      const laneX =
        entrySide === 'left'
          ? Math.min(...blockingOnVertical.map((n) => n.x)) - options.colGap * 0.4
          : Math.max(...blockingOnVertical.map((n) => n.x + n.width)) + options.colGap * 0.4;
      rawPoints.push({ x: laneX, y: s1.y }, { x: laneX, y: e1.y });
    } else if (
      (exitSide === 'bottom' && e1.y >= s1.y) ||
      (exitSide === 'top' && e1.y <= s1.y)
    ) {
      rawPoints.push({ x: s1.x, y: e1.y });
    } else {
      const midX = (s1.x + e1.x) / 2;
      rawPoints.push({ x: midX, y: s1.y }, { x: midX, y: e1.y });
    }
  }

  rawPoints.push(e1, end);
  const points = simplifyOrthogonalPoints(rawPoints);

  const labelText = edge.customText ?? edge.branch;
  let labelPosition: Point | undefined;
  if (labelText) {
    if (exitSide === 'right') {
      labelPosition = { x: start.x + 8, y: start.y - 8 };
    } else if (exitSide === 'left') {
      labelPosition = { x: start.x - 28, y: start.y - 8 };
    } else if (exitSide === 'top') {
      labelPosition = { x: start.x + 8, y: start.y - 10 };
    } else {
      labelPosition = { x: start.x + 8, y: start.y + 16 };
    }
  }

  return { points, labelPosition };
}

function routeOrthogonalEdge__(
  resolved: ResolvedEdgeEnds,
  exitSlot: PortSlot,
  entrySlot: PortSlot,
  allNodes: LayoutNode[],
  options: LayoutOptions
): { points: Point[]; labelPosition?: Point } {
  const { fromNode: from, toNode: to, edge, exitSide, entrySide } = resolved;

  const start = getSlottedPortPoint(from, exitSide, exitSlot);
  const end = getSlottedPortPoint(to, entrySide, entrySlot);

  // 複数本が並行する際に中間線も重ならないようスタブ長を段階的にずらす
  const exitStubDist =
    options.stubLength + Math.abs(exitSlot.index - (exitSlot.total - 1) / 2) * 6;
  const entryStubDist =
    options.stubLength + Math.abs(entrySlot.index - (entrySlot.total - 1) / 2) * 6;

  const s1 = offsetFromPort(start, exitSide, exitStubDist);
  const e1 = offsetFromPort(end, entrySide, entryStubDist);

  const rawPoints: Point[] = [start, s1];

  const isExitHorizontal = exitSide === 'left' || exitSide === 'right';
  const isEntryHorizontal = entrySide === 'left' || entrySide === 'right';

  // 戻りループ（下から上へ戻るエッジ）は外側のガターを経由してノード重なりを防ぐ
  if (to.row <= from.row && from.id !== to.id) {
    const minCol = Math.min(from.col, to.col);
    const maxCol = Math.max(from.col, to.col);
    const relevantNodes = allNodes.filter((n) => n.col >= minCol && n.col <= maxCol);
    const slotGutterOffset = exitSlot.index * 10;

    if (exitSide === 'right' || entrySide === 'right') {
      const maxRight = Math.max(...relevantNodes.map((n) => n.x + n.width));
      const gutterX = maxRight + options.colGap * 0.5 + slotGutterOffset;
      rawPoints.push({ x: gutterX, y: s1.y }, { x: gutterX, y: e1.y });
    } else if (exitSide === 'left' || entrySide === 'left') {
      const minLeft = Math.min(...relevantNodes.map((n) => n.x));
      const gutterX = Math.max(8, minLeft - options.colGap * 0.5 - slotGutterOffset);
      rawPoints.push({ x: gutterX, y: s1.y }, { x: gutterX, y: e1.y });
    } else {
      const maxRight = Math.max(...relevantNodes.map((n) => n.x + n.width));
      const gutterX = maxRight + options.colGap * 0.5 + slotGutterOffset;
      rawPoints.push({ x: gutterX, y: s1.y }, { x: gutterX, y: e1.y });
    }
  } else if (isExitHorizontal && isEntryHorizontal) {
    const midX = (s1.x + e1.x) / 2;
    rawPoints.push({ x: midX, y: s1.y }, { x: midX, y: e1.y });
  } else if (!isExitHorizontal && !isEntryHorizontal) {
    const midY = (s1.y + e1.y) / 2;
    rawPoints.push({ x: s1.x, y: midY }, { x: e1.x, y: midY });
  } else if (isExitHorizontal && !isEntryHorizontal) {
    if (
      (exitSide === 'right' && e1.x >= s1.x) ||
      (exitSide === 'left' && e1.x <= s1.x)
    ) {
      rawPoints.push({ x: e1.x, y: s1.y });
    } else {
      const midY = (s1.y + e1.y) / 2;
      rawPoints.push({ x: s1.x, y: midY }, { x: e1.x, y: midY });
    }
  } else {
    if (
      (exitSide === 'bottom' && e1.y >= s1.y) ||
      (exitSide === 'top' && e1.y <= s1.y)
    ) {
      rawPoints.push({ x: s1.x, y: e1.y });
    } else {
      const midX = (s1.x + e1.x) / 2;
      rawPoints.push({ x: midX, y: s1.y }, { x: midX, y: e1.y });
    }
  }

  rawPoints.push(e1, end);
  const points = simplifyOrthogonalPoints(rawPoints);

  // 分岐ラベルは分散後の出発ポート付近に配置
  const labelText = edge.customText ?? edge.branch;
  let labelPosition: Point | undefined;
  if (labelText) {
    if (exitSide === 'right') {
      labelPosition = { x: start.x + 8, y: start.y - 8 };
    } else if (exitSide === 'left') {
      labelPosition = { x: start.x - 28, y: start.y - 8 };
    } else if (exitSide === 'top') {
      labelPosition = { x: start.x + 8, y: start.y - 10 };
    } else {
      labelPosition = { x: start.x + 8, y: start.y + 16 };
    }
  }

  return { points, labelPosition };
}

/**
 * パース済みダイアグラムから全体の座標・ルーティング結果を生成するエントリーポイント
 */
export function computeFlowchartLayout(
  parsed: ParsedDiagram,
  userOptions: Partial<LayoutOptions> = {}
): LayoutResult {
  const options: LayoutOptions = { ...DEFAULT_LAYOUT_OPTIONS, ...userOptions };
  const margin = 32;

  if (parsed.nodes.size === 0) {
    return { width: 320, height: 160, nodes: [], edges: [] };
  }

  const gridCells = assignGridPositions(parsed.nodes, parsed.edges);

  let maxCol = 0;
  let maxRow = 0;
  const measured: MeasuredNode[] = [];

  for (const [id, node] of parsed.nodes) {
    const cell = gridCells.get(id) ?? { col: 0, row: 0 };
    const size = computeNodeBoxSize(node, options);
    maxCol = Math.max(maxCol, cell.col);
    maxRow = Math.max(maxRow, cell.row);
    measured.push({
      ...node,
      col: cell.col,
      row: cell.row,
      width: size.width,
      height: size.height,
    });
  }

  const colWidths = new Array<number>(maxCol + 1).fill(96);
  const rowHeights = new Array<number>(maxRow + 1).fill(44);

  for (const m of measured) {
    colWidths[m.col] = Math.max(colWidths[m.col], m.width);
    rowHeights[m.row] = Math.max(rowHeights[m.row], m.height);
  }

  const colOffsets = new Array<number>(maxCol + 1).fill(0);
  const rowOffsets = new Array<number>(maxRow + 1).fill(0);

  let cursorX = margin;
  for (let c = 0; c <= maxCol; c++) {
    colOffsets[c] = cursorX;
    cursorX += colWidths[c] + options.colGap;
  }

  let cursorY = margin;
  for (let r = 0; r <= maxRow; r++) {
    rowOffsets[r] = cursorY;
    cursorY += rowHeights[r] + options.rowGap;
  }

  const layoutNodes: LayoutNode[] = measured.map((m) => ({
    id: m.id,
    kind: m.kind,
    label: m.label,
    state: m.state,
    href: m.href,
    target: m.target,
    col: m.col,
    row: m.row,
    width: m.width,
    height: m.height,
    x: colOffsets[m.col] + (colWidths[m.col] - m.width) / 2,
    y: rowOffsets[m.row] + (rowHeights[m.row] - m.height) / 2,
  }));

  const nodeById = new Map(layoutNodes.map((n) => [n.id, n]));

  // 全エッジの接続辺を先に確定させ、同一辺上のポートスロットを計算
  /*
  const resolvedEdges: ResolvedEdgeEnds[] = [];
  parsed.edges.forEach((edge, idx) => {
    const fromNode = nodeById.get(edge.from);
    const toNode = nodeById.get(edge.to);
    if (!fromNode || !toNode) return;

    const exitSide = resolveDefaultExitSide(fromNode, edge);
    const entrySide = chooseEntrySide(fromNode, toNode, exitSide);
    resolvedEdges.push({
      edgeIndex: idx,
      edge,
      fromNode,
      toNode,
      exitSide,
      entrySide,
    });
  });
  */

const edgesByFrom = new Map<string, DiagramEdge[]>();
for (const edge of parsed.edges) {
  const list = edgesByFrom.get(edge.from) ?? [];
  list.push(edge);
  edgesByFrom.set(edge.from, list);
}

const resolvedEdges: ResolvedEdgeEnds[] = [];
parsed.edges.forEach((edge, idx) => {
  const fromNode = nodeById.get(edge.from);
  const toNode = nodeById.get(edge.to);
  if (!fromNode || !toNode) return;

  const exitSide = resolveDefaultExitSide(fromNode, edge, edgesByFrom.get(edge.from));
  const entrySide = chooseEntrySide(fromNode, toNode, exitSide);
  resolvedEdges.push({
    edgeIndex: idx,
    edge,
    fromNode,
    toNode,
    exitSide,
    entrySide,
  });
});

  const { exitSlots, entrySlots } = buildPortSlotMap(resolvedEdges);
  const defaultSlot: PortSlot = { index: 0, total: 1 };

  const layoutEdges: LayoutEdge[] = resolvedEdges.map((resolved) => {
    const exitSlot = exitSlots.get(resolved.edgeIndex) ?? defaultSlot;
    const entrySlot = entrySlots.get(resolved.edgeIndex) ?? defaultSlot;
    const routed = routeOrthogonalEdge(
      resolved,
      exitSlot,
      entrySlot,
      layoutNodes,
      options
    );

    return {
      ...resolved.edge,
      key: `${resolved.edge.from}->${resolved.edge.to}#${resolved.edgeIndex}`,
      points: routed.points,
      labelPosition: routed.labelPosition,
    };
  });

  let totalWidth = cursorX - options.colGap + margin;
  let totalHeight = cursorY - options.rowGap + margin;

  for (const edge of layoutEdges) {
    for (const pt of edge.points) {
      totalWidth = Math.max(totalWidth, pt.x + margin);
      totalHeight = Math.max(totalHeight, pt.y + margin);
    }
  }

  return {
    width: Math.ceil(totalWidth),
    height: Math.ceil(totalHeight),
    nodes: layoutNodes,
    edges: layoutEdges,
  };
}
