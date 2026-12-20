import { DIAGRAM_PARSERS, detectDslFormat, parseDiagram } from './flowchart/parsers';
import { serializeDiagram } from './flowchart/serializers';
import type { TargetDslFormat } from './flowchart/serializers';

import { For, createMemo, createSignal } from 'solid-js';
import { FlowchartSvg } from './components/FlowchartSvg';
//import { DIAGRAM_PARSERS, detectDslFormat } from './flowchart/parsers';
import { FLOWCHART_SAMPLES } from './flowchart/samples';
import type { DslFormat } from './flowchart/types';

export default function App() {
  const [format, setFormat] = createSignal<DslFormat>('auto');
  const [selectedId, setSelectedId] = createSignal(FLOWCHART_SAMPLES[0].id);
  const [dsl, setDsl] = createSignal(FLOWCHART_SAMPLES[0].code);

  // createEffect による中継をやめ、dsl から直接派生する createMemo にする
  const detectedFormat = createMemo(() => detectDslFormat(dsl()));

  const currentSample = createMemo(
    () => FLOWCHART_SAMPLES.find((s) => s.id === selectedId()) ?? FLOWCHART_SAMPLES[0]
  );

  const activeParserMeta = createMemo(() => {
    const id = format() === 'auto' ? detectedFormat() : format();
    return DIAGRAM_PARSERS.find((p) => p.id === id) ?? DIAGRAM_PARSERS[0];
  });

  const handleSelectSample = (nextId: string) => {
    const found = FLOWCHART_SAMPLES.find((s) => s.id === nextId);
    if (!found) return;
    setSelectedId(found.id);
    setDsl(found.code);
  };

  const handleFormatChange = (nextFormat: DslFormat) => {
    setFormat(nextFormat);
    if (nextFormat !== 'auto' && currentSample().format !== nextFormat) {
      const firstMatch = FLOWCHART_SAMPLES.find((s) => s.format === nextFormat);
      if (firstMatch) {
        setSelectedId(firstMatch.id);
        setDsl(firstMatch.code);
      }
    }
  };

  const handleReset = () => {
    setDsl(currentSample().code);
  };


  const [copied, setCopied] = createSignal(false);

  const handleConvertFormat = (targetFormat: TargetDslFormat) => {
    const { diagram } = parseDiagram(dsl(), format());
    if (diagram.nodes.size === 0) return;
    const converted = serializeDiagram(diagram, targetFormat);
    setDsl(converted);
    if (format() !== 'auto') {
      setFormat(targetFormat);
    }
  };

  const handleCopy = async () => {
    await navigator.clipboard.writeText(dsl());
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div
      style={{
        display: 'flex',
        'flex-direction': 'column',
        gap: '12px',
        padding: '16px',
        'max-width': '1400px',
        margin: '0 auto',
      }}
    >
      {/* ヘッダー・DSLモード＆サンプルセレクタ */}
      <div
        style={{
          display: 'flex',
          'flex-wrap': 'wrap',
          'align-items': 'center',
          gap: '12px',
          padding: '10px 14px',
          background: '#f8fafc',
          border: '1px solid #e2e8f0',
          'border-radius': '8px',
        }}
      >
        <label style={{ display: 'flex', 'align-items': 'center', gap: '6px', 'font-weight': '600' }}>
          <span>構文:</span>
          <select
            value={format()}
            onChange={(e) => handleFormatChange(e.currentTarget.value as DslFormat)}
            style={{
              padding: '6px 10px',
              'border-radius': '6px',
              border: '1px solid #cbd5e1',
              background: '#ffffff',
              'font-size': '13px',
            }}
          >
            <option value="auto">自動判定 (Auto)</option>
            <For each={DIAGRAM_PARSERS}>
              {(parser) => <option value={parser.id}>{parser.name}</option>}
            </For>
          </select>
        </label>

        <span
          style={{
            padding: '3px 8px',
            'border-radius': '999px',
            background: detectedFormat() === 'flowlite' ? '#dbeafe' : '#e2e8f0',
            color: detectedFormat() === 'flowlite' ? '#1e40af' : '#334155',
            'font-size': '12px',
            'font-weight': '600',
          }}
        >
          適用中: {activeParserMeta().name}
        </span>

        <label style={{ display: 'flex', 'align-items': 'center', gap: '6px', 'font-weight': '600' }}>
          <span>サンプル:</span>
          <select
            value={selectedId()}
            onChange={(e) => handleSelectSample(e.currentTarget.value)}
            style={{
              padding: '6px 10px',
              'border-radius': '6px',
              border: '1px solid #cbd5e1',
              background: '#ffffff',
              'font-size': '13px',
            }}
          >
            <For each={FLOWCHART_SAMPLES}>
              {(sample) => <option value={sample.id}>{sample.title}</option>}
            </For>
          </select>
        </label>

        <button
          type="button"
          onClick={handleReset}
          style={{
            padding: '6px 12px',
            'border-radius': '6px',
            border: '1px solid #cbd5e1',
            background: '#ffffff',
            cursor: 'pointer',
            'font-size': '13px',
          }}
        >
          初期状態に戻す
        </button>
        <div style={{ display: 'flex', 'align-items': 'center', gap: '6px' }}>
          <span style={{ 'font-size': '13px', 'font-weight': '600', color: '#334155' }}>
            形式変換:
          </span>
          <For
            each={[
              { id: 'flowlite' as const, label: 'FlowLite' },
              { id: 'flowchartjs' as const, label: 'flowchart.js' },
              { id: 'json' as const, label: 'JSON' },
            ]}
          >
            {(item) => (
              <button
                type="button"
                onClick={() => handleConvertFormat(item.id)}
                disabled={detectedFormat() === item.id}
                style={{
                  padding: '5px 10px',
                  'border-radius': '6px',
                  border: '1px solid #cbd5e1',
                  background: detectedFormat() === item.id ? '#e2e8f0' : '#ffffff',
                  color: detectedFormat() === item.id ? '#64748b' : '#0f172a',
                  cursor: detectedFormat() === item.id ? 'default' : 'pointer',
                  'font-size': '12px',
                  'font-weight': '500',
                }}
              >
                → {item.label}
              </button>
            )}
          </For>

          <button
            type="button"
            onClick={handleCopy}
            style={{
              padding: '5px 10px',
              'border-radius': '6px',
              border: '1px solid #cbd5e1',
              background: '#ffffff',
              cursor: 'pointer',
              'font-size': '12px',
            }}
          >
            {copied() ? 'コピー完了!' : 'コピー'}
          </button>
        </div>
        <span style={{ color: '#475569', 'font-size': '13px', width: '100%' }}>
          {currentSample().description}
        </span>
      </div>

      {/* エディタ & プレビュー */}
      <div
        style={{
          display: 'grid',
          'grid-template-columns': 'minmax(320px, 1fr) minmax(400px, 1.4fr)',
          gap: '16px',
          'align-items': 'start',
        }}
      >
        <textarea
          rows={18}
          value={dsl()}
          onInput={(e) => setDsl(e.currentTarget.value)}
          spellcheck={false}
          style={{
            width: '100%',
            'box-sizing': 'border-box',
            padding: '12px',
            'font-family': 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
            'font-size': '13px',
            'line-height': '1.5',
            'border-radius': '8px',
            border: '1px solid #cbd5e1',
            resize: 'vertical',
          }}
        />

        <div
          style={{
            padding: '16px',
            background: '#ffffff',
            border: '1px solid #e2e8f0',
            'border-radius': '8px',
            overflow: 'auto',
          }}
        >
          <FlowchartSvg code={dsl()} format={format()} />
        </div>
      </div>
    </div>
  );
}
