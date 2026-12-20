import type { DslFormat } from './types';

export interface FlowchartSample {
  id: string;
  format: Exclude<DslFormat, 'auto'>;
  title: string;
  description: string;
  code: string;
}

const COMP_FLOWLITE: FlowchartSample = {
  id: 'comp1',
  format: 'flowlite',
  title: '[FlowLite] 同一フローの書き比べサンプル',
  description: '括弧で形を指定しながら1行で繋げられます。([開始]) と ([終了]) は自動判別されます。',
  code: `
st([注文受信]) #past -> stock{在庫あり？}

stock -- yes:在庫OK --> pay{決済成功？}
stock -- no:欠品 @right --> backorder[入荷待ち登録] #request -> ed([処理終了])

pay -- yes:決済完了 --> ship[出荷手配] #approved -> ed
pay -- no:エラー @right --> cancel[注文キャンセル] #invalid -> ed

st -> stock -> pay -> ship -> ed !#16a34a,4
pay -- no --> cancel !#dc2626,3,dashed
  `,
};

const COMP_FLOWCHART: FlowchartSample = {
  id: 'comp2',
  format: 'flowchartjs',
  title: '[Flowchartjs] 同一フローの書き比べサンプル',
  description: '括弧で形を指定しながら1行で繋げられます。([開始]) と ([終了]) は自動判別されます。',
  code: `
st=>start: 注文受信|past
stock=>condition: 在庫あり？
pay=>condition: 決済成功？
ship=>operation: 出荷手配|approved
backorder=>operation: 入荷待ち登録|request
cancel=>operation: 注文キャンセル|invalid
ed=>end: 処理終了

st->stock
stock(yes@在庫OK)->pay
stock(no@欠品, right)->backorder->ed
pay(yes@決済完了)->ship->ed
pay(no@エラー, right)->cancel->ed

st@>stock({"stroke":"#16a34a","stroke-width":4})@>pay({"stroke":"#16a34a","stroke-width":4})@>ship({"stroke":"#16a34a","stroke-width":4})@>ed({"stroke":"#16a34a","stroke-width":4})
pay(no)@>cancel({"stroke":"#dc2626","stroke-width":3,"stroke-dasharray":"6 4"})
  `,
};


const FLOWLITE_BASIC: FlowchartSample = {
  id: 'fl-basic',
  format: 'flowlite',
  title: '[FlowLite] 1. 基本フローとループ（超シンプル記法）',
  description: '括弧で形を指定しながら1行で繋げられます。([開始]) と ([終了]) は自動判別されます。',
  code: `st([開始]) #past -> op1[データ読込] #current -> cond{有効データ？}
cond -- yes --> ed([完了])
cond -- no --> op1`,
};

const FLOWLITE_ORDER_HIGHLIGHT: FlowchartSample = {
  id: 'fl-highlight',
  format: 'flowlite',
  title: '[FlowLite] 2. 注文フロー & パス強調・カスタムラベル',
  description: 'yes:在庫OK のように分岐ラベルを書き、末尾の !色,太さ,dashed で経路を強調します。',
  code: `st([注文受信]) #past -> stock{在庫あり？}

stock -- yes:在庫OK --> pay{決済成功？}
stock -- no:欠品 @right --> backorder[入荷待ち登録] #request -> ed([処理終了])

pay -- yes:決済完了 --> ship[出荷手配] #approved -> ed
pay -- no:エラー @right --> cancel[注文キャンセル] #invalid -> ed

# 正常ルートを緑の太線で強調
st -> stock -> pay -> ship -> ed !#16a34a,4
# エラー分岐を赤の破線で強調
pay -- no --> cancel !#dc2626,3,dashed`,
};

const FLOWLITE_ALL_SHAPES: FlowchartSample = {
  id: 'fl-shapes',
  format: 'flowlite',
  title: '[FlowLite] 3. 全9種類の図形 & 並列処理・外部リンク',
  description: '[/入力\\], [/入出力/], [[サブルーチン]], [=並列=], [\\出力/] と @URL[blank] を網羅しています。',
  code: `st([Start]) @https://solidjs.com[blank] -> inp[/ユーザー入力\\] -> io[/API 通信/] -> op[データ整形] -> sub[[共通検証]] -> cond{正常？}
cond -- yes --> para[=並列ジョブ=]
cond -- no @right --> out[\\レポート出力/] -> ed([End]) @https://vite.dev[blank]
para -- path1 @bottom --> out
para -- path2 @right --> op`,
};

const FLOWLITE_SAMPLE1: FlowchartSample = {
  id: 'fl-shapes1',
  format: 'flowlite',
  title: '[FlowLite] SAMPLE1',
  description: 'FLOWLITE SAMPLE1',
  code: `
st([Start]) #past @http://google.com[blank] -> op1[My Operation] #past -- @right --> cond{Yes\nor No?} #approved @http://google.com

cond -- yes @right --> c2{Good idea} #rejected
cond -- no --> sub1[[My Subroutine]] #invalid -- @left --> op1

c2 -- yes --> io[/catch something.../] #future -> e([End]) #future @http://google.com
c2 -- no --> op2[Stuff] #current -> e


`,
};
const FLOWLITE_SAMPLE1a: FlowchartSample = {
  id: 'fl-shapes1a',
  format: 'flowlite',
  title: '[FlowLite] SAMPLE1a',
  description: 'FLOWLITE SAMPLE1a',
  code: `
st([申請受付]) #past -> rev[内容審査] #current -> cond{承認条件を満たすか？}

cond -- yes --> app[承認通知を送信] #approved -> ed([完了]) #future
cond -- no @right --> rej[却下理由を記録] #rejected -> ed
rev -- @left --> err[書類不備アラート] #invalid


`,
};

const FLOWLITE_SAMPLE2: FlowchartSample = {
  id: 'fl-shapes2',
  format: 'flowlite',
  title: '[FlowLite] SAMPLE2',
  description: 'FLOWLITE SAMPLE2',
  code: `
st([Start]) @http://google.com[blank] -> op1[My Operation] -> cond{Yes
or No?} @http://google.com

cond -- yes --> io[/catch something.../] -> e([End]) @http://google.com
cond -- no --> para[=parallel tasks=]

para -- path1 @bottom --> sub1[[My Subroutine]] -- @right --> op1
para -- path2 @top --> op1
para -- path3 @right --> in[/some in\] -> out[\some out/] -> e


`,
};
const FLOWLITE_SAMPLE3: FlowchartSample = {
  id: 'fl-shapes3',
  format: 'flowlite',
  title: '[FlowLite] SAMPLE3',
  description: 'FLOWLITE SAMPLE3',
  code: `
st([Need something to be translated!]) @https://www.localistars.com[blank] -> cond{Are you a client
or a translator?}

cond -- no:client --> subc[[Why should you choose a localistar?]] @https://www.localistars.com/for-clients.html -> op[Check out how it works!] @https://www.localistars.com/how-it-works.html
cond -- yes:translator --> subt[[Why should you become a localistar?]] @https://www.localistars.com/for-translators.html -> op

op -> io[/Work together with your partner!/] @https://www.localistars.app/login -> e([Be happy!]) @https://youtu.be/e6Ede8hdU8c


`,
};
const ORIGINAL_1: FlowchartSample = {
  id: 'original_1',
  format: 'flowchartjs',
  title: '[flowchart.js] ORIGINAL 1',
  description: '従来の flowchart.js 構文（全図形・並列分岐・ループ）',
  code: `st=>start: Start:>http://google.com[blank]
e=>end:>http://google.com
op1=>operation: My Operation
sub1=>subroutine: My Subroutine
cond=>condition: Yes
or No?:>http://google.com
io=>inputoutput: catch something...
para=>parallel: parallel tasks
in=>input: some in
out=>output: some out

st->op1->cond
cond(yes)->io->e
cond(no)->para
para(path1, bottom)->sub1(right)->op1
para(path2, top)->op1
para(path3, right)->in->out->e`,
};

const ORIGINAL_2: FlowchartSample = {
  id: 'original_2',
  format: 'flowchartjs',
  title: '[flowchart.js] ORIGINAL 2',
  description: '従来の flowchart.js 構文（flowstate 状態配色）',
  code: `st=>start: Start|past:>http://google.com[blank]
e=>end: End|future:>http://google.com
op1=>operation: My Operation|past
op2=>operation: Stuff|current
sub1=>subroutine: My Subroutine|invalid
cond=>condition: Yes
or No?|approved:>http://google.com
c2=>condition: Good idea|rejected
io=>inputoutput: catch something...|future

st->op1(right)->cond
cond(yes, right)->c2
cond(no)->sub1(left)->op1
c2(yes)->io->e
c2(no)->op2->e`,
};

const ORIGINAL_3: FlowchartSample = {
  id: 'original_3',
  format: 'flowchartjs',
  title: '[flowchart.js] ORIGINAL 3',
  description: '従来の flowchart.js 構文（カスタム分岐ラベル・外部リンク）',
  code: `st=>start: Need something to be translated!:>https://localistars.com[blank]
e=>end: Be happy!:>https://youtu.be
cond=>condition: Are you a client
or a translator?
subc=>subroutine: Why should you choose a localistar?:>https://localistars.com
subt=>subroutine: Why should you become a localistar?:>https://localistars.com
op=>operation: Check out how it works!:>https://localistars.com
io=>inputoutput: Work together with your partner!:>https://localistars.app

st->cond
cond(no@client)->subc->op
cond(yes@translator)->subt->op
op->io->e`,
};

const SAMPLE_BASIC: FlowchartSample = {
  id: 'basic',
  title: '1. 基本フローと条件分岐ループ',
  description: '開始・処理・条件分岐（yes / no）・戻りループを含む最小構成です。',
  code: `begin=>start: Begin|past
step1=>operation: Load Data|current
check=>condition: Valid?
done=>end: Finish

begin->step1->check
check(yes)->done
check(no)->step1`,
};

const SAMPLE_FLOWSTATES: FlowchartSample = {
  id: 'flowstates',
  title: '2. 状態別カラーリング（flowstate）',
  description: '|past / |current / |approved / |rejected / |invalid の組み込みテーマを確認できます。',
  code: `st=>start: 申請受付|past
rev=>operation: 内容審査|current
cond=>condition: 承認条件を満たすか？
app=>operation: 承認通知を送信|approved
rej=>operation: 却下理由を記録|rejected
err=>operation: 書類不備アラート|invalid
ed=>end: 完了|future

st->rev->cond
cond(yes)->app->ed
cond(no, right)->rej->ed
rev(left)->err`,
};
const SAMPLE_ALL_SHAPES: FlowchartSample = {
  id: 'all-shapes',
  title: '3. 全9種類のノード図形 & 並列分岐',
  description: 'start / end / operation / inputoutput / input / output / subroutine / condition / parallel を網羅しています。',
  code: `st=>start: Start
inp=>input: ユーザー入力
io=>inputoutput: API リクエスト
op=>operation: データ整形
sub=>subroutine: 共通バリデーション
cond=>condition: 正常終了？
para=>parallel: 並列ジョブ実行
out=>output: レポート出力
ed=>end: End

st->inp->io->op->sub->cond
cond(yes)->para
cond(no, right)->out->ed
para(path1, bottom)->out
para(path2, right)->op`,
};
const SAMPLE_HIGHLIGHT_PATHS: FlowchartSample = {
  id: 'highlight-paths',
  title: '4. @> パス強調 & カスタム分岐ラベル',
  description: '特定の経路を太線・色付き・破線で強調し、yes@ラベル名 で分岐テキストをカスタマイズします。',
  code: `st=>start: 注文受信|past
stock=>condition: 在庫あり？
pay=>condition: 決済成功？
ship=>operation: 出荷手配|approved
backorder=>operation: 入荷待ち登録|request
cancel=>operation: 注文キャンセル|invalid
ed=>end: 処理終了

st->stock
stock(yes@在庫OK)->pay
stock(no@欠品, right)->backorder->ed
pay(yes@決済完了)->ship->ed
pay(no@エラー, right)->cancel->ed

st@>stock({"stroke":"#16a34a","stroke-width":4})@>pay({"stroke":"#16a34a","stroke-width":4})@>ship({"stroke":"#16a34a","stroke-width":4})@>ed({"stroke":"#16a34a","stroke-width":4})
pay(no)@>cancel({"stroke":"#dc2626","stroke-width":3,"stroke-dasharray":"6 4"})`,
};
const SAMPLE_MULTI_PORT_AND_LINKS: FlowchartSample = {
  id: 'multi-port-links',
  title: '5. 複数エッジ集中（ポート分散）& 外部リンク',
  description: '同一辺に複数本の矢印が集中しても自動オフセットで重なりを防ぎます。ノードクリックでリンク遷移も可能です。',
  code: `st=>start: Start:>https://solidjs.com[blank]
op1=>operation: 前処理
cond=>condition: 分岐判定
p1=>operation: ルートA
p2=>operation: ルートB
done=>end: 集約完了:>https://vite.dev[blank]

st->op1->cond
cond(yes)->p1->done
cond(no)->p2->done
op1(right)->done`,
};
const JSON_ORDER_SAMPLE: FlowchartSample = {
  id: 'json-order',
  format: 'json',
  title: '[JSON] 構造化データによる注文フロー & 経路強調',
  description: 'nodes / edges 配列で全図形・状態カラー・分岐ラベル・太線強調を指定する JSON 形式です。',
  code: `{
  "nodes": [
    { "id": "st", "kind": "start", "label": "注文受信", "state": "past" },
    { "id": "stock", "kind": "condition", "label": "在庫あり？" },
    { "id": "pay", "kind": "condition", "label": "決済成功？" },
    { "id": "ship", "kind": "operation", "label": "出荷手配", "state": "approved" },
    { "id": "backorder", "kind": "operation", "label": "入荷待ち登録", "state": "request" },
    { "id": "cancel", "kind": "operation", "label": "注文キャンセル", "state": "invalid" },
    { "id": "ed", "kind": "end", "label": "処理終了" }
  ],
  "edges": [
    { "from": "st", "to": "stock", "style": { "stroke": "#16a34a", "strokeWidth": 4 } },
    { "from": "stock", "to": "pay", "branch": "yes", "label": "在庫OK", "style": { "stroke": "#16a34a", "strokeWidth": 4 } },
    { "from": "stock", "to": "backorder", "branch": "no", "label": "欠品", "side": "right" },
    { "from": "backorder", "to": "ed" },
    { "from": "pay", "to": "ship", "branch": "yes", "label": "決済完了", "style": { "stroke": "#16a34a", "strokeWidth": 4 } },
    { "from": "pay", "to": "cancel", "branch": "no", "label": "エラー", "side": "right", "style": { "stroke": "#dc2626", "strokeWidth": 3, "strokeDasharray": "6 4" } },
    { "from": "ship", "to": "ed", "style": { "stroke": "#16a34a", "strokeWidth": 4 } },
    { "from": "cancel", "to": "ed" }
  ]
}`,
};

export const FLOWCHART_SAMPLES: readonly FlowchartSample[] = [
  JSON_ORDER_SAMPLE,
  COMP_FLOWCHART,
  COMP_FLOWLITE,
  FLOWLITE_BASIC,
  FLOWLITE_ORDER_HIGHLIGHT,
  FLOWLITE_ALL_SHAPES,
  FLOWLITE_SAMPLE1,
  FLOWLITE_SAMPLE1a,
  FLOWLITE_SAMPLE2,
  FLOWLITE_SAMPLE3,
  ORIGINAL_1,
  ORIGINAL_2,
  ORIGINAL_3,
  SAMPLE_BASIC,
  SAMPLE_FLOWSTATES,
  SAMPLE_ALL_SHAPES,
  SAMPLE_HIGHLIGHT_PATHS,
  SAMPLE_MULTI_PORT_AND_LINKS,
];
