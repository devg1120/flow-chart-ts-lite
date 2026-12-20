# FlowLite DSL 文法マニュアル (`flow-chart-ts`)

**FlowLite** は、括弧の形で図形を直感的に表しながら、ノードの定義と接続を1行でつなげて書けるモダンなフローチャート記述用 DSL です。

---

## 1. 基本ルール

- **インライン宣言と接続**: ノードの形・ラベル・状態・リンクを書きながら、`->` または `-->` でそのまま次のノードへつなげられます。
- **ノードの再利用**: 1度定義したノードは、2回目以降は **ノードIDだけ**（例: `ed` や `op1`）を書いて接続できます。
- **コメントと空行**: 行頭が `#` または `//` の行はコメントとして無視されます（空行も無視されます）。

```text
# コメント行
st([開始]) -> op1[処理ステップ] -> ed([終了])
```

---

## 2. ノードの書式と図形一覧

ノードは次の書式で記述します（`#状態名` と `@リンクURL` は省略可能）。

```text
ノードID<図形括弧> #状態名 @リンクURL[blank]
```

### 全9種類の図形括弧

| 図形種別 | 括弧の書式 | 形状 | 記述例 |
| :--- | :--- | :--- | :--- |
| `start` / `end` | `id([ラベル])` | 角丸ピル型（終端ノードなら `end`、それ以外は `start` に自動判別） | `st([開始])` / `ed([終了])` |
| `operation` | `id[ラベル]` | 標準の角丸長方形 | `op1[データ整形]` |
| `condition` | `id{ラベル}` | ひし形（条件分岐） | `cond{在庫あり？}` |
| `inputoutput` | `id[/ラベル/]` | 平行四辺形（入出力全般） | `io[/API 通信/]` |
| `input` | `id[/ラベル\]` | 上辺が右上がりの台形（入力） | `inp[/ユーザー入力\]` |
| `output` | `id[\ラベル/]` | 上辺が右下がりの台形（出力） | `out[\レポート出力/]` |
| `subroutine` | `id[[ラベル]]` | 左右に縦線入りの二重枠矩形 | `sub[[共通検証]]` |
| `parallel` | `id[=ラベル=]` | 上下に横線入りの矩形（並列分岐） | `para[=並列ジョブ=]` |

### 複数行ラベルの書き方
括弧内での **実際の改行** または **`\n`** のどちらでも複数行テキストにできます。

```text
# 実際の改行
cond{承認条件を
満たしますか？}

# \n による改行
op1[1行目\n2行目]
```

### 状態別カラーリング（`#状態名`）
ノードの後ろに `#状態名` を付けると、組み込みのカラーテーマが適用されます。

| 指定 | 意味 | 配色イメージ |
| :--- | :--- | :--- |
| `#past` | 完了済み | グレー系 |
| `#current` | 現在実行中 | イエロー系（太枠） |
| `#future` | 未実行・予定 | ホワイト（標準枠） |
| `#request` | 待機・リクエスト中 | ブルー系 |
| `#approved` | 承認・正常完了 | グリーン系 |
| `#rejected` | 却下・差し戻し | ローズピンク系 |
| `#invalid` | エラー・不備 | レッド系 |

```text
st([申請受付]) #past -> rev[内容審査] #current -> app[承認完了] #approved
```

### 外部リンク設定（`@URL`）
ノードの後ろに `@URL` を付けるとクリックで遷移します。末尾に `[blank]` を付けると新しいタブで開きます。

```text
st([公式サイト]) @https://solidjs.com[blank] -> doc[ドキュメント] @https://vite.dev
```

---

## 3. 接続と分岐・ポート方向指定

### 基本の矢印
- ラベルなしの接続には `->` または `-->` を使います。

```text
st([Start]) -> op1[Step 1] -> op2[Step 2] -> ed([End])
```

### 分岐ラベル・カスタム表示名・ポート方向（`-- オプション -->`）
矢印に条件や方向を指定したい場合は、`-- ... -->` の間に記述します。

```text
ノードA -- 分岐キー:表示テキスト @ポート方向 --> ノードB
```

- **分岐キー**: `yes` / `no` / `path1` / `path2` / `path3` など。
  - `condition`（ひし形）では `yes` が下（`bottom`）、`no` が右（`right`）へ自動展開されます。
  - `parallel`（並列）では `path1` が下、`path2` が右、`path3` が左へ自動展開されます。
- **`:表示テキスト`（任意）**: コロンに続けて任意のラベル文字（日本語可）を指定できます。
- **`@ポート方向`（任意）**: `@top` / `@bottom` / `@left` / `@right` で出発辺を明示的に指定します。

```text
# 条件分岐とカスタムラベル・方向指定
stock{在庫あり？}
stock -- yes:在庫OK --> pay{決済成功？}
stock -- no:欠品 @right --> backorder[入荷待ち登録]

# 分岐名なしでポート方向だけを指定
sub1[[サブルーチン]] -- @left --> op1
```

---

## 4. パス強調スタイル（`!色,太さ,線種`）

接続チェーンの行末に `!` を付けてカンマ区切りでスタイルを指定すると、その経路の線と矢印マーカーを強調できます（既存の接続経路に対する後付け上書きも可能です）。

```text
始点 -> 中継 -> 終点 !色,太さ,線種
```

| パラメータ | 説明 | 指定例 |
| :--- | :--- | :--- |
| **色** | CSS カラー名または HEX カラーコード | `#16a34a`, `red`, `blue` |
| **太さ** | 線の太さ（数値・px） | `3`, `4`, `6` |
| **線種** | `dashed`（破線）または `dotted`（点線） | `dashed`, `dotted` |

```text
# 正常ルートを緑色の太線（4px）で強調
st -> stock -> pay -> ship -> ed !#16a34a,4

# 特定の分岐（no）だけを赤色の破線（3px）で強調
pay -- no --> cancel !#dc2626,3,dashed
```

---

## 5. 総合サンプルコード

```text
# フロー定義
st([注文受信]) #past -> stock{在庫あり？}

stock -- yes:在庫OK --> pay{決済成功？}
stock -- no:欠品 @right --> backorder[入荷待ち登録] #request -> ed([処理終了])

pay -- yes:決済完了 --> ship[出荷手配] #approved -> ed
pay -- no:エラー @right --> cancel[注文キャンセル] #invalid -> ed

# パス強調
st -> stock -> pay -> ship -> ed !#16a34a,4
pay -- no --> cancel !#dc2626,3,dashed
```



---

# `flowchart.js` 標準構文 と `FlowLite` 構文の比較ガイド

`flow-chart-ts` では、従来の `flowchart.js` 互換構文と、より直感的に記述できる独自構文 **FlowLite** の両方をサポートしています（自動判定対応）。

---

## 1. 設計思想と主な特徴の違い

| 比較項目 | `flowchart.js` 標準構文 | `FlowLite` 構文（新提案DSL） |
| :--- | :--- | :--- |
| **基本スタイル** | **宣言と接続の分離型**<br>前半で全ノードの型を宣言（`=>`）し、後半で接続（`->`）を書く | **インライン記述型**<br>ノードの形を括弧で表しながら、その場で矢印（`->` / `-->`）で繋げて書く |
| **図形の指定方法** | キーワード文字列で指定<br>（`operation`, `condition`, `subroutine` 等） | **括弧の見た目**で直感的に指定<br>（`[処理]`, `{判定}`, `[[サブルーチン]]` 等） |
| **記述量・可読性** | ノード数が増えると宣言部と接続部を行き来する必要がある | **約半分〜3分の2の行数**で上から下へストーリー通りに読める |
| **ノードの再利用** | 定義済みの ID を接続部で何度でも参照可能 | 1回目に括弧付きで定義し、2回目以降は **ID のみ** で参照可能 |
| **状態テーマ指定** | ラベル末尾にパイプ区切りで記述<br>（例: `op1=>operation: 処理\|current`） | ノードの後ろにハッシュタグ形式で記述<br>（例: `op1[処理] #current`） |
| **ハイパーリンク** | `:>` 記号で指定<br>（例: `: >https://example.com[blank]`） | `@` 記号で指定<br>（例: `@https://example.com[blank]`） |
| **分岐・方向指定** | 出発ノードの後ろに括弧で記述<br>（例: `cond(yes@OK, right)->next`） | 矢印の途中に `-- ... -->` で記述<br>（例: `cond -- yes:OK @right --> next`） |
| **パス強調スタイル** | `@>` チェーンと JSON 文字列で指定<br>（例: `a@>b({"stroke":"red","stroke-width":4})`） | 行末に `!` とカンマ区切りパラメータで指定<br>（例: `a -> b !red,4`） |
| **得意な用途** | ・既存 `flowchart.js` 資産のそのままの移行<br>・ノード一覧を冒頭にまとめて管理したい場合 | ・新規フローチャートの素早い作成・手書き編集<br>・Mermaid に近い感覚で直感的に書きたい場合 |

---

## 2. 構文対照表（チートシート）

### ① 図形（ノード種別）の書き方

| 図形種別 | `flowchart.js` 標準構文 | `FlowLite` 構文 |
| :--- | :--- | :--- |
| **開始（ピル型）** | `st=>start: 開始` | `st([開始])` |
| **終了（ピル型）** | `ed=>end: 終了` | `ed([終了])` *(※終端ノードなら自動判定)* |
| **通常処理（矩形）** | `op=>operation: 処理` | `op[処理]` |
| **条件分岐（ひし形）** | `cond=>condition: 判定？` | `cond{判定？}` |
| **入出力（平行四辺形）** | `io=>inputoutput: 入出力` | `io[/入出力/]` |
| **入力（右上がり台形）** | `inp=>input: 入力` | `inp[/入力\]` |
| **出力（右下がり台形）** | `out=>output: 出力` | `out[\出力/]` |
| **サブルーチン（二重枠）** | `sub=>subroutine: 共通処理` | `sub[[共通処理]]` |
| **並列処理（上下二重線）** | `para=>parallel: 並列ジョブ` | `para[=並列ジョブ=]` |

### ② 修飾子・接続・スタイル強調の書き方

| 機能 | `flowchart.js` 標準構文 | `FlowLite` 構文 |
| :--- | :--- | :--- |
| **状態カラー** | `op=>operation: 審査\|current` | `op[審査] #current` |
| **外部リンク（新規タブ）** | `st=>start: Top:>https://example.com[blank]` | `st([Top]) @https://example.com[blank]` |
| **基本接続** | `st->op->ed` | `st([Start]) -> op[Step] -> ed([End])` |
| **条件分岐（yes / no）** | `cond(yes)->op1`<br>`cond(no)->op2` | `cond -- yes --> op1`<br>`cond -- no --> op2` |
| **カスタム分岐ラベル** | `cond(yes@在庫あり)->pay` | `cond -- yes:在庫あり --> pay` |
| **ポート方向指定** | `cond(no, right)->err`<br>`sub(left)->op1` | `cond -- no @right --> err`<br>`sub -- @left --> op1` |
| **パス強調（色・太さ・破線）** | `a@>b({"stroke":"#dc2626","stroke-width":3,"stroke-dasharray":"6 4"})` | `a -> b !#dc2626,3,dashed` |

---

## 3. 同一フローの書き比べサンプル

まったく同じ業務フロー（注文受付〜在庫・決済判定〜パス強調）を両方の構文で記述した例です。

### `flowchart.js` 標準構文での記述（15行）
```text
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
```

### `FlowLite` 構文での記述（8行）
```text
st([注文受信]) #past -> stock{在庫あり？}

stock -- yes:在庫OK --> pay{決済成功？}
stock -- no:欠品 @right --> backorder[入荷待ち登録] #request -> ed([処理終了])

pay -- yes:決済完了 --> ship[出荷手配] #approved -> ed
pay -- no:エラー @right --> cancel[注文キャンセル] #invalid -> ed

st -> stock -> pay -> ship -> ed !#16a34a,4
pay -- no --> cancel !#dc2626,3,dashed
```



