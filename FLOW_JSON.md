# JSON 形式ダイアグラム仕様マニュアル (`flow-chart-ts`)

本ドキュメントは、`flow-chart-ts` の JSON パーサー（`jsonDiagram.ts`）が受け付ける構造化データのスキーマおよびプロパティ一覧です。プログラムからの自動生成や API 連携でのフローチャート描画に適しています。

---

## 1. ルート構造

全体を JSON オブジェクト `{ ... }` で記述し、トップレベルに **`nodes`** と **`edges`** の 2 つの配列を持たせます。

```json
{
  "nodes": [
    { "id": "st", "kind": "start", "label": "開始" },
    { "id": "op1", "kind": "operation", "label": "処理" },
    { "id": "ed", "kind": "end", "label": "終了" }
  ],
  "edges": [
    { "from": "st", "to": "op1" },
    { "from": "op1", "to": "ed" }
  ]
}
```

- **自動判定条件**: 文字列の先頭が `{` で始まり、末尾が `}` で終わる場合に自動的に JSON 形式として認識されます。
- **エラー耐性**: 編集途中で JSON の括弧が閉じていない等、構文エラーがある間は安全に空の図として扱われ、アプリは停止しません。

---

## 2. `nodes` 配列（ノード定義オブジェクト）

各ノード要素で指定可能なプロパティは以下の通りです。

| プロパティ名 | 別名（エイリアス） | 型 | 必須 | 説明 |
| :--- | :--- | :--- | :---: | :--- |
| `id` | — | `string` | **必須** | ノードを一意に識別する ID（空文字不可） |
| `kind` | `type` | `string` | 任意 | 図形種別（全9種類。省略時は `"operation"`） |
| `label` | `text` | `string` | 任意 | 図形内に表示するテキスト。`\n` で複数行表示が可能（省略時は `start`→`"Start"`、`end`→`"End"`、その他→`id`） |
| `state` | — | `string` | 任意 | ノードの状態テーマ名（`past` / `current` / `future` / `request` / `approved` / `rejected` / `invalid` またはカスタム名） |
| `href` | `url` | `string` | 任意 | ノードクリック時の遷移先 URL（末尾に `[blank]` を付けると新規タブで開く） |
| `target` | — | `string` | 任意 | リンクの開き方（`"_blank"` など） |

### 指定可能な `kind`（図形種別）一覧

| 値 | 形状 | 主な用途 |
| :--- | :--- | :--- |
| `"start"` | 角丸ピル型 | フローの開始地点 |
| `"end"` | 角丸ピル型 | フローの終了地点 |
| `"operation"` | 角丸長方形 | 通常の処理・作業ステップ（デフォルト） |
| `"condition"` | ひし形 | 条件分岐（Yes / No など） |
| `"inputoutput"` | 平行四辺形 | データの入出力全般 |
| `"input"` | 上辺右上がりの台形 | ユーザー入力・データ読込 |
| `"output"` | 上辺右下がりの台形 | レポート・画面出力 |
| `"subroutine"` | 左右二重縦線付きの矩形 | サブルーチン・共通処理 |
| `"parallel"` | 上下二重横線付きの矩形 | 並列処理の分岐点 |

### 指定可能な `state`（組み込み状態テーマ）

| 値 | 意味 | 配色イメージ |
| :--- | :--- | :--- |
| `"past"` | 完了済み | グレー系 |
| `"current"` | 現在実行中 | イエロー系（太枠） |
| `"future"` | 未実行・予定 | ホワイト（標準枠） |
| `"request"` | 待機・リクエスト中 | ブルー系 |
| `"approved"` | 承認・正常完了 | グリーン系 |
| `"rejected"` | 却下・差し戻し | ローズピンク系 |
| `"invalid"` | エラー・不備 | レッド系 |

---

## 3. `edges` 配列（接続エッジ定義オブジェクト）

各エッジ要素で指定可能なプロパティは以下の通りです（`edges` 内に `nodes` で未定義の ID が含まれている場合は、自動的に `"operation"` ノードとして補完されます）。

| プロパティ名 | 別名（エイリアス） | 型 | 必須 | 説明 |
| :--- | :--- | :--- | :---: | :--- |
| `from` | — | `string` | **必須** | 出発元ノードの `id` |
| `to` | — | `string` | **必須** | 到着先ノードの `id` |
| `branch` | — | `string` | 任意 | 分岐キー（`"yes"`, `"no"`, `"path1"`, `"path2"`, `"path3"` 等）。`condition` / `parallel` の自動ルーティング方向判定にも使用されます |
| `label` | `customText` | `string` | 任意 | 矢印付近に表示するカスタムラベル（省略時は `branch` の値を表示） |
| `side` | — | `string` | 任意 | 出発ポート辺の明示指定（`"top"` / `"bottom"` / `"left"` / `"right"`） |
| `style` | — | `object` | 任意 | このエッジ専用の線・矢印スタイル設定 |

### `edge.style` オブジェクトのプロパティ

| プロパティ名 | 別名（エイリアス） | 型 | 説明 | 指定例 |
| :--- | :--- | :--- | :--- | :--- |
| `stroke` | `color` | `string` | 線と矢印マーカーの色 | `"#16a34a"`, `"red"` |
| `strokeWidth` | `"stroke-width"` | `number \| string` | 線の太さ（px） | `4` |
| `strokeDasharray` | `"stroke-dasharray"` | `string` | 破線パターン（SVG 準拠） | `"6 4"`, `"2 4"` |

---

## 4. 総合サンプルコード

全図形・複数行ラベル・状態カラー・外部リンク・ポート方向・カスタム分岐ラベル・パス強調を組み合わせた例です。

```json
{
  "nodes": [
    {
      "id": "st",
      "kind": "start",
      "label": "注文受信",
      "state": "past",
      "href": "https://solidjs.com",
      "target": "_blank"
    },
    {
      "id": "stock",
      "kind": "condition",
      "label": "在庫あり？\n（倉庫確認）"
    },
    {
      "id": "pay",
      "kind": "condition",
      "label": "決済成功？"
    },
    {
      "id": "ship",
      "kind": "operation",
      "label": "出荷手配",
      "state": "approved"
    },
    {
      "id": "backorder",
      "kind": "subroutine",
      "label": "入荷待ち登録",
      "state": "request"
    },
    {
      "id": "cancel",
      "kind": "operation",
      "label": "注文キャンセル",
      "state": "invalid"
    },
    {
      "id": "ed",
      "kind": "end",
      "label": "処理終了"
    }
  ],
  "edges": [
    {
      "from": "st",
      "to": "stock",
      "style": { "stroke": "#16a34a", "strokeWidth": 4 }
    },
    {
      "from": "stock",
      "to": "pay",
      "branch": "yes",
      "label": "在庫OK",
      "style": { "stroke": "#16a34a", "strokeWidth": 4 }
    },
    {
      "from": "stock",
      "to": "backorder",
      "branch": "no",
      "label": "欠品",
      "side": "right"
    },
    {
      "from": "backorder",
      "to": "ed"
    },
    {
      "from": "pay",
      "to": "ship",
      "branch": "yes",
      "label": "決済完了",
      "style": { "stroke": "#16a34a", "strokeWidth": 4 }
    },
    {
      "from": "pay",
      "to": "cancel",
      "branch": "no",
      "label": "エラー",
      "side": "right",
      "style": {
        "stroke": "#dc2626",
        "strokeWidth": 3,
        "strokeDasharray": "6 4"
      }
    },
    {
      "from": "ship",
      "to": "ed",
      "style": { "stroke": "#16a34a", "strokeWidth": 4 }
    },
    {
      "from": "cancel",
      "to": "ed"
    }
  ]
}
```
