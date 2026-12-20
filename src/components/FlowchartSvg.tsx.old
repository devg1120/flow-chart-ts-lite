
// ファイル先頭の import を以下に更新
import { For, Show, createEffect, createMemo, createUniqueId } from 'solid-js';

import type { JSX } from '@solidjs/web';
import { computeFlowchartLayout } from '../flowchart/layout';
import { parseDiagram } from '../flowchart/parsers';
import type {
  DslFormat,
  LayoutEdge,
  LayoutNode,
  LayoutOptions,
  Point,
} from '../flowchart/types';

// FlowchartSvgProps に format と onFormatDetected を追加
export interface FlowchartSvgProps {
  /** DSL テキスト */
  code: string;
  /** DSL フォーマット指定（デフォルト: 'auto' 自動判定） */
  format?: DslFormat;
  /** 自動判定されたフォーマットを通知するコールバック */
  onFormatDetected?: (format: Exclude<DslFormat, 'auto'>) => void;
  /** レイアウト計算オプションの上書き */
  layoutOptions?: Partial<LayoutOptions>;
  /** 状態名（|past, |current 等）ごとのカスタム配色 */
  flowstates?: Record<string, Partial<NodeVisualStyle>>;
  /** 線の基本色 */
  lineColor?: string;
  /** 線の太さ */
  lineWidth?: number;
  /** フォントサイズ */
  fontSize?: number;
  /** 行間 */
  lineHeight?: number;
  /** フォントファミリー */
  fontFamily?: string;
  /** ノードクリック時のコールバック */
  onNodeClick?: (node: LayoutNode, event: MouseEvent) => void;
  /** SVG 要素に付与するクラス名 */
  class?: string;
}


const DEFAULT_BASE_STYLE: Required<NodeVisualStyle> = {
  fill: '#ffffff',
  stroke: '#1e293b',
  textColor: '#0f172a',
  strokeWidth: 2,
};

const BUILTIN_FLOWSTATES: Record<string, Partial<NodeVisualStyle>> = {
  past: { fill: '#e2e8f0', stroke: '#64748b', textColor: '#334155' },
  current: { fill: '#fef08a', stroke: '#ca8a04', textColor: '#713f12', strokeWidth: 2.5 },
  future: { fill: '#ffffff', stroke: '#334155', textColor: '#0f172a' },
  request: { fill: '#dbeafe', stroke: '#2563eb', textColor: '#1e3a8a' },
  invalid: { fill: '#fee2e2', stroke: '#dc2626', textColor: '#7f1d1d' },
  approved: { fill: '#dcfce7', stroke: '#16a34a', textColor: '#14532d' },
  rejected: { fill: '#ffe4e6', stroke: '#e11d48', textColor: '#881337' },
};

function resolveNodeStyle(
  node: LayoutNode,
  customStates?: Record<string, Partial<NodeVisualStyle>>
): Required<NodeVisualStyle> {
  const builtin = node.state ? BUILTIN_FLOWSTATES[node.state] : undefined;
  const custom = node.state ? customStates?.[node.state] : undefined;

  return {
    fill: custom?.fill ?? builtin?.fill ?? DEFAULT_BASE_STYLE.fill,
    stroke: custom?.stroke ?? builtin?.stroke ?? DEFAULT_BASE_STYLE.stroke,
    textColor: custom?.textColor ?? builtin?.textColor ?? DEFAULT_BASE_STYLE.textColor,
    strokeWidth: custom?.strokeWidth ?? builtin?.strokeWidth ?? DEFAULT_BASE_STYLE.strokeWidth,
  };
}
interface NodeShapeProps {
  node: LayoutNode;
  style: Required<NodeVisualStyle>;
}

function NodeShape(props: NodeShapeProps): JSX.Element {
  const w = () => props.node.width;
  const h = () => props.node.height;
  const fill = () => props.style.fill;
  const stroke = () => props.style.stroke;
  const sw = () => props.style.strokeWidth;

  switch (props.node.kind) {
    case 'start':
    case 'end': {
      // ピル型（左右が半円の角丸長方形）
      const radius = () => Math.min(h() / 2, 24);
      return (
        <rect
          x={0}
          y={0}
          width={w()}
          height={h()}
          rx={radius()}
          ry={radius()}
          fill={fill()}
          stroke={stroke()}
          stroke-width={sw()}
        />
      );
    }

    case 'condition': {
      // ひし形（上・右・下・左の4頂点）
      const pts = () =>
        `${w() / 2},0 ${w()},${h() / 2} ${w() / 2},${h()} 0,${h() / 2}`;
      return (
        <polygon
          points={pts()}
          fill={fill()}
          stroke={stroke()}
          stroke-width={sw()}
          stroke-linejoin="round"
        />
      );
    }

    case 'inputoutput': {
      // 平行四辺形（右上へ傾いた左右辺）
      const skew = () => Math.min(18, w() * 0.16);
      const pts = () =>
        `${skew()},0 ${w()},0 ${w() - skew()},${h()} 0,${h()}`;
      return (
        <polygon
          points={pts()}
          fill={fill()}
          stroke={stroke()}
          stroke-width={sw()}
          stroke-linejoin="round"
        />
      );
    }

    case 'input': {
      // 上辺が右上がりに傾斜した台形（flowchart.js の input 形状）
      const slant = () => Math.min(12, h() * 0.24);
      const pts = () =>
        `0,${slant()} ${w()},0 ${w()},${h()} 0,${h()}`;
      return (
        <polygon
          points={pts()}
          fill={fill()}
          stroke={stroke()}
          stroke-width={sw()}
          stroke-linejoin="round"
        />
      );
    }

    case 'output': {
      // 上辺が右下がりに傾斜した台形（flowchart.js の output 形状）
      const slant = () => Math.min(12, h() * 0.24);
      const pts = () =>
        `0,0 ${w()},${slant()} ${w()},${h()} 0,${h()}`;
      return (
        <polygon
          points={pts()}
          fill={fill()}
          stroke={stroke()}
          stroke-width={sw()}
          stroke-linejoin="round"
        />
      );
    }

    case 'subroutine': {
      // 左右に内側の縦線が入った二重枠矩形
      const inset = 10;
      return (
        <g>
          <rect
            x={0}
            y={0}
            width={w()}
            height={h()}
            rx={2}
            ry={2}
            fill={fill()}
            stroke={stroke()}
            stroke-width={sw()}
          />
          <line
            x1={inset}
            y1={0}
            x2={inset}
            y2={h()}
            stroke={stroke()}
            stroke-width={sw()}
          />
          <line
            x1={w() - inset}
            y1={0}
            x2={w() - inset}
            y2={h()}
            stroke={stroke()}
            stroke-width={sw()}
          />
        </g>
      );
    }

    case 'parallel': {
      // 上下に内側の横線が入った並列処理矩形
      const inset = 7;
      return (
        <g>
          <rect
            x={0}
            y={0}
            width={w()}
            height={h()}
            rx={2}
            ry={2}
            fill={fill()}
            stroke={stroke()}
            stroke-width={sw()}
          />
          <line
            x1={0}
            y1={inset}
            x2={w()}
            y2={inset}
            stroke={stroke()}
            stroke-width={sw()}
          />
          <line
            x1={0}
            y1={h() - inset}
            x2={w()}
            y2={h() - inset}
            stroke={stroke()}
            stroke-width={sw()}
          />
        </g>
      );
    }

    case 'operation':
    default: {
      // 標準の角丸長方形
      return (
        <rect
          x={0}
          y={0}
          width={w()}
          height={h()}
          rx={4}
          ry={4}
          fill={fill()}
          stroke={stroke()}
          stroke-width={sw()}
        />
      );
    }
  }
}
interface MultilineLabelProps {
  text: string;
  width: number;
  height: number;
  color: string;
  fontSize: number;
  lineHeight: number;
  fontFamily: string;
}

function MultilineLabel(props: MultilineLabelProps): JSX.Element {
  const lines = createMemo(() => (props.text || ' ').split('\n'));

  const startY = createMemo(() => {
    const count = lines().length;
    const totalTextHeight = (count - 1) * props.lineHeight;
    return props.height / 2 - totalTextHeight / 2;
  });

  return (
    <text
      x={props.width / 2}
      y={startY()}
      text-anchor="middle"
      dominant-baseline="central"
      fill={props.color}
      font-size={props.fontSize}
      font-family={props.fontFamily}
      style={{ 'pointer-events': 'none', 'user-select': 'none' }}
    >
      <For each={lines()}>
        {(line, idx) => (
          <tspan x={props.width / 2} dy={idx() === 0 ? 0 : props.lineHeight}>
            {line || '\u00A0'}
          </tspan>
        )}
      </For>
    </text>
  );
}

interface FlowchartNodeItemProps {
  node: LayoutNode;
  flowstates?: Record<string, Partial<NodeVisualStyle>>;
  fontSize: number;
  lineHeight: number;
  fontFamily: string;
  onNodeClick?: (node: LayoutNode, event: MouseEvent) => void;
}

function FlowchartNodeItem(props: FlowchartNodeItemProps): JSX.Element {
  const style = createMemo(() => resolveNodeStyle(props.node, props.flowstates));
  const isInteractive = () => Boolean(props.node.href || props.onNodeClick);

  const navigateIfNeeded = () => {
    const href = props.node.href;
    if (!href) return;
    if (props.node.target === '_blank') {
      window.open(href, '_blank', 'noopener,noreferrer');
    } else {
      window.location.assign(href);
    }
  };

  const handleClick = (event: MouseEvent) => {
    props.onNodeClick?.(props.node, event);
    if (!event.defaultPrevented) {
      navigateIfNeeded();
    }
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      navigateIfNeeded();
    }
  };

  return (
    <g
      transform={`translate(${props.node.x}, ${props.node.y})`}
      role={props.node.href ? 'link' : undefined}
      tabIndex={props.node.href ? 0 : undefined}
      style={{ cursor: isInteractive() ? 'pointer' : 'default' }}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
    >
      <NodeShape node={props.node} style={style()} />
      <MultilineLabel
        text={props.node.label || props.node.id}
        width={props.node.width}
        height={props.node.height}
        color={style().textColor}
        fontSize={props.fontSize}
        lineHeight={props.lineHeight}
        fontFamily={props.fontFamily}
      />
    </g>
  );
}



function pointsToSvgString(points: Point[]): string {
  return points.map((p) => `${p.x},${p.y}`).join(' ');
}

interface FlowchartEdgeItemProps {
  edge: LayoutEdge;
  getMarkerIdForColor: (color: string) => string;
  defaultLineColor: string;
  defaultLineWidth: number;
  fontSize: number;
  fontFamily: string;
}

function FlowchartEdgeItem(props: FlowchartEdgeItemProps): JSX.Element {
  const labelText = () => props.edge.customText ?? props.edge.branch;
  const strokeColor = () => props.edge.style?.stroke ?? props.defaultLineColor;
  const strokeWidth = () => props.edge.style?.strokeWidth ?? props.defaultLineWidth;
  const markerId = () => props.getMarkerIdForColor(strokeColor());

  return (
    <g>
      <polyline
        points={pointsToSvgString(props.edge.points)}
        fill="none"
        stroke={strokeColor()}
        stroke-width={strokeWidth()}
        stroke-dasharray={props.edge.style?.strokeDasharray}
        stroke-linejoin="round"
        stroke-linecap="round"
        marker-end={`url(#${markerId()})`}
      />
      <Show when={labelText() && props.edge.labelPosition}>
        {(pos) => (
          <text
            x={pos().x}
            y={pos().y}
            font-size={Math.max(11, props.fontSize - 2)}
            font-family={props.fontFamily}
            fill={props.edge.style?.stroke ?? '#334155'}
            font-weight={props.edge.style?.stroke ? '700' : '500'}
            style={{ 'user-select': 'none' }}
          >
            {labelText()}
          </text>
        )}
      </Show>
    </g>
  );
}

export function FlowchartSvg(props: FlowchartSvgProps): JSX.Element {
  const baseMarkerId = `fc-arrow-${createUniqueId()}`;

  const defaultLineColor = () => props.lineColor ?? '#334155';
  const defaultLineWidth = () => props.lineWidth ?? 2;
  const fontSize = () => props.fontSize ?? 14;
  const lineHeight = () => props.lineHeight ?? 20;
  const fontFamily = () =>
    props.fontFamily ?? 'system-ui, -apple-system, sans-serif';

// 2) FlowchartSvg コンポーネント内の layout メモを純粋な計算にし、createEffect で通知する

  const parsedResult = createMemo(() =>
    parseDiagram(props.code, props.format ?? 'auto')
  );

  createEffect(
    () => parsedResult().resolvedFormat,
    (fmt) => {
      props.onFormatDetected?.(fmt);
    }
  );

  const layout = createMemo(() => {
    return computeFlowchartLayout(parsedResult().diagram, {
      ...props.layoutOptions,
      fontSize: fontSize(),
      lineHeight: lineHeight(),
      fontFamily: fontFamily(),
    });
  });

  // 使用されている全ストローク色（デフォルト + @> 強調色）を収集してマーカーを生成
  const markerEntries = createMemo(() => {
    const colors = new Set<string>([defaultLineColor()]);
    for (const edge of layout().edges) {
      if (edge.style?.stroke) {
        colors.add(edge.style.stroke);
      }
    }
    return Array.from(colors).map((color, index) => ({
      color,
      id: `${baseMarkerId}-${index}`,
    }));
  });

  const markerIdByColor = createMemo(() => {
    const map = new Map<string, string>();
    for (const entry of markerEntries()) {
      map.set(entry.color, entry.id);
    }
    return map;
  });

  const getMarkerIdForColor = (color: string) =>
    markerIdByColor().get(color) ?? `${baseMarkerId}-0`;

  return (
    <svg
      class={props.class}
      width={layout().width}
      height={layout().height}
      viewBox={`0 0 ${layout().width} ${layout().height}`}
      role="img"
      aria-label="Flowchart diagram"
      style={{ 'max-width': '100%', height: 'auto', display: 'block' }}
    >
      <defs>
        <For each={markerEntries()}>
          {(entry) => (
            <marker
              id={entry.id}
              viewBox="0 0 10 10"
              refX="8.5"
              refY="5"
              markerWidth="7"
              markerHeight="7"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.2 L 9.5 5 L 0 8.8 z" fill={entry.color} />
            </marker>
          )}
        </For>
      </defs>

      <g class="flowchart-edges">
        <For each={layout().edges}>
          {(edge) => (
            <FlowchartEdgeItem
              edge={edge}
              getMarkerIdForColor={getMarkerIdForColor}
              defaultLineColor={defaultLineColor()}
              defaultLineWidth={defaultLineWidth()}
              fontSize={fontSize()}
              fontFamily={fontFamily()}
            />
          )}
        </For>
      </g>

      <g class="flowchart-nodes">
        <For each={layout().nodes}>
          {(node) => (
            <FlowchartNodeItem
              node={node}
              flowstates={props.flowstates}
              fontSize={fontSize()}
              lineHeight={lineHeight()}
              fontFamily={fontFamily()}
              onNodeClick={props.onNodeClick}
            />
          )}
        </For>
      </g>
    </svg>
  );
}

