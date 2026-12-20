export interface FlowchartSample {
  id: string;
  title: string;
  description: string;
  code: string;
}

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

const ORIGINAL_1: FlowchartSample = {
  id: 'original_',
  title: 'ORIGINAL 1',
  description: '',
  code: `
st=>start: Start:>http://www.google.com[blank]
e=>end:>http://www.google.com
op1=>operation: My Operation
sub1=>subroutine: My Subroutine
cond=>condition: Yes
or No?:>http://www.google.com
io=>inputoutput: catch something...
para=>parallel: parallel tasks
in=>input: some in
out=>output: some out

st->op1->cond
cond(yes)->io->e
cond(no)->para
para(path1, bottom)->sub1(right)->op1
para(path2, top)->op1
para(path3, right)->in->out->e
`,
};

const ORIGINAL_2: FlowchartSample = {
  id: 'original_2',
  title: 'ORIGINAL 2',
  description: '',
  code: `

st=>start: Start|past:>http://www.google.com[blank]
e=>end: End|future:>http://www.google.com
op1=>operation: My Operation|past
op2=>operation: Stuff|current
sub1=>subroutine: My Subroutine|invalid
cond=>condition: Yes
or No?|approved:>http://www.google.com
c2=>condition: Good idea|rejected
io=>inputoutput: catch something...|future

st->op1(right)->cond
cond(yes, right)->c2
cond(no)->sub1(left)->op1
c2(yes)->io->e
c2(no)->op2->e
`,
};


const ORIGINAL_3: FlowchartSample = {
  id: 'original_3',
  title: 'ORIGINAL 3',
  description: '',
  code: `
st=>start: Need something to be translated!:>https://www.localistars.com[blank]
e=>end: Be happy!:>https://youtu.be/e6Ede8hdU8c
cond=>condition: Are you a client
or a translator?
subc=>subroutine: Why should you choose a localistar?:>https://www.localistars.com/for-clients.html
subt=>subroutine: Why should you become a localistar?:>https://www.localistars.com/for-translators.html
op=>operation: Check out how it works!:>https://www.localistars.com/how-it-works.html
io=>inputoutput: Work together with your partner!:>https://www.localistars.app/login

st->cond
cond(no@client)->subc->op->io->e
cond(yes@translator)->subt->op
`,
};


export const FLOWCHART_SAMPLES: readonly FlowchartSample[] = [
  ORIGINAL_1,
  ORIGINAL_2,
  ORIGINAL_3,
  SAMPLE_BASIC,
  SAMPLE_FLOWSTATES,
  SAMPLE_ALL_SHAPES,
  SAMPLE_HIGHLIGHT_PATHS,
  SAMPLE_MULTI_PORT_AND_LINKS,
];
