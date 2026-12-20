# Flowchart DSL 文法マニュアル (`flow-chart-ts`)

本ドキュメントは、`flow-chart-ts` でサポートしているフローチャート記述用 DSL（`flowchart.js` 互換）の文法リファレンスです。

---

## 1. 基本構造

DSL は大きく分けて **「1. ノード（図形）の定義（`=>`）」「2. ノード間の接続（`->`）」「3. パスの強調スタイル（`@>`）」** の3種類の文で構成されます。記述順序は自由ですが、先にノードを定義し、その後に接続を書くのが一般的です。

### コメントと空行
- `#` または `//` で始まる行はコメントとして無視されます。
- 空行は自動的に無視されます。

```text
# これはコメントです
// これもコメントです
```

---

## 2. ノード定義（`=>`）

ノードは次の書式で定義します。

```text
ノードID=>図形種別: 表示ラベル|状態名:>リンクURL[blank]
```

- **ノードID**: 英数字やアンダースコアなどで構成される一意の識別子（例: `st`, `op1`, `check_valid`）。
- **図形種別**: 以下の全9種類から指定します（省略または未知の種別を指定した場合は `operation` になります）。
- **表示ラベル**: 図形内に表示されるテキスト。`:` とラベルを省略した場合、`start` は `"Start"`、`end` は `"End"`、それ以外はノードIDがデフォルト表示されます。
- **`|状態名`（任意）**: 組み込みテーマまたはカスタム配色を適用します。
- **`:>リンクURL`（任意）**: ノードをクリックした際の遷移先 URL を指定します。末尾に `[blank]` を付けると新しいタブで開きます。

### 全9種類の図形種別

| 図形種別 | 形状 | 主な用途 | 記述例 |
| :--- | :--- | :--- | :--- |
| `start` | 角丸ピル型 | フローの開始地点 | `st=>start: 開始` |
| `end` | 角丸ピル型 | フローの終了地点 | `ed=>end: 終了` |
| `operation` | 長方形（角丸） | 通常の処理・作業ステップ | `op1=>operation: データ取得` |
| `condition` | ひし形 | 条件分岐（Yes / No など） | `cond=>condition: 在庫あり？` |
| `inputoutput` | 平行四辺形 | データの入出力全般 | `io=>inputoutput: API通信` |
| `input` | 上辺が右上がりの台形 | ユーザー入力・データ読込 | `in=>input: フォーム入力` |
| `output` | 上辺が右下がりの台形 | レポート・画面出力 | `out=>output: 結果出力` |
| `subroutine` | 左右に縦線入りの二重枠矩形 | サブルーチン・共通処理呼び出し | `sub=>subroutine: 共通検証` |
| `parallel` | 上下に横線入りの矩形 | 並列処理の分岐点 | `para=>parallel: 並列ジョブ` |
### 複数行テキストの記述
ラベル内で改行したい場合は、**実際の改行** または **`\n`** のどちらも使用できます。

```text
# 実際の改行による複数行ラベル
cond=>condition: 承認条件を
満たしますか？

# エスケープシーケンス（\n）による複数行ラベル
op1=>operation: 1行目\n2行目
```

### 状態別カラーリング（`flowstate`）
ラベルの後ろに `|状態名` を付けると、ノードの背景色・枠線色・文字色が切り替わります。

| 状態名 | テーマの意味 | デフォルト配色イメージ |
| :--- | :--- | :--- |
| `past` | 完了済みステップ | グレー系 |
| `current` | 現在実行中のステップ | イエロー系（太枠） |
| `future` | 未実行・予定ステップ | ホワイト（標準枠） |
| `request` | 待機・リクエスト中 | ブルー系 |
| `approved` | 承認・正常完了 | グリーン系 |
| `rejected` | 却下・差し戻し | ローズピンク系 |
| `invalid` | エラー・不備 | レッド系 |

```text
st=>start: 申請受付|past
rev=>operation: 内容審査|current
app=>operation: 承認完了|approved
err=>operation: 書類不備|invalid
```

### ハイパーリンク設定（`:>`）
```text
# 同じタブで開く
doc=>operation: ドキュメント参照:>https://example.com

# 新しいタブ（target="_blank"）で開く
ext=>start: 公式サイトへ:>https://solidjs.com[blank]
```
---

## 3. ノード間の接続（`->`）

定義したノードIDを `->` でつないで矢印を引きます。3つ以上のノードを1行で連続してつなぐことも可能です。

```text
# 連続接続
st->op1->cond

# 分岐ごとの接続
cond(yes)->app->ed
cond(no)->err->ed
```

### 接続オプションの指定 `ノードID(オプション)`
出発側ノードの後ろに括弧 `(...)` を付けることで、**分岐条件**・**カスタムラベル**・**出発辺（方向）** を指定できます（カンマ区切りで併用可能）。

#### ① 出発辺（ポート方向）の明示指定
`top` / `bottom` / `left` / `right` を指定すると、指定した辺から矢印が出発します。

```text
op1(right)->cond
rev(left)->err
```

#### ② 条件分岐（`condition`）のデフォルト方向
`condition` ノードは、方向を省略した場合に以下のルールで自動配置されます。
- `yes` / `true`（またはその他）: **下辺（`bottom`）** から出発
- `no` / `false`: **右辺（`right`）** から出発（※ただし、他方の分岐が明示的に `right` を使用している場合は自動的に `bottom` へ逃がします）

```text
# yes は下へ、no は右へ自動展開
cond(yes)->next_step
cond(no)->retry_step

# 明示的に方向を入れ替える場合
cond(yes, right)->branch_a
cond(no)->branch_b
```

#### ③ 並列処理（`parallel`）の分岐指定
`parallel` ノードでは `path1` / `path2` / `path3` を指定でき、省略時は以下のデフォルト方向になります。
- `path1`: 下辺（`bottom`）
- `path2`: 右辺（`right`）
- `path3`: 左辺（`left`）

```text
para(path1, bottom)->sub1
para(path2, top)->op1
para(path3, right)->in_node
```

#### ④ カスタム分岐ラベル（`分岐名@表示テキスト`）
ルーティング用の分岐識別子（`yes` / `no` / `path1` 等）の後ろに `@表示テキスト` を付けると、矢印の近くに任意の日本語やテキストを表示できます。

```text
stock(yes@在庫OK)->pay
stock(no@欠品, right)->backorder
```
---

## 4. 特定パスのスタイル強調（`@>`）

`->` で定義した接続経路に対して、`@>` と JSON 形式のスタイル指定を使うことで、特定のパスだけ色・太さ・破線を個別に変更できます（矢印先端のマーカー色も自動的に連動します）。

### 書式
```text
始点ノード@>次ノード({"stroke":"色","stroke-width":太さ,"stroke-dasharray":"破線パターン"})@>さらに次のノード({...})
```

### 指定可能な JSON プロパティ

| プロパティ名 | 型 | 説明 | 例 |
| :--- | :--- | :--- | :--- |
| `stroke` | `string` | 線の色（CSSカラー名、HEXコード等） | `"#16a34a"`, `"Red"` |
| `stroke-width` | `number` | 線の太さ（px） | `4` |
| `stroke-dasharray` | `string` | 破線のパターン（SVG `stroke-dasharray` 準拠） | `"6 4"` |

### 記述例
```text
# 正常ルートを緑色の太線で強調
st@>stock({"stroke":"#16a34a","stroke-width":4})@>pay({"stroke":"#16a34a","stroke-width":4})@>ship({"stroke":"#16a34a","stroke-width":4})

# 条件分岐の特定ブランチ（no）だけを赤色の破線で強調
pay(no)@>cancel({"stroke":"#dc2626","stroke-width":3,"stroke-dasharray":"6 4"})
```

---

## 5. 総合サンプルコード

```text
# ノード定義
st=>start: 注文受信|past
stock=>condition: 在庫あり？
pay=>condition: 決済成功？
ship=>operation: 出荷手配|approved
backorder=>operation: 入荷待ち登録|request
cancel=>operation: 注文キャンセル|invalid
ed=>end: 処理終了

# 接続定義
st->stock
stock(yes@在庫OK)->pay
stock(no@欠品, right)->backorder->ed
pay(yes@決済完了)->ship->ed
pay(no@エラー, right)->cancel->ed

# パス強調
st@>stock({"stroke":"#16a34a","stroke-width":4})@>pay({"stroke":"#16a34a","stroke-width":4})@>ship({"stroke":"#16a34a","stroke-width":4})@>ed({"stroke":"#16a34a","stroke-width":4})
pay(no)@>cancel({"stroke":"#dc2626","stroke-width":3,"stroke-dasharray":"6 4"})
```
