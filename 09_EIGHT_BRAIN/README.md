# EIGHT BRAIN（MVP）

0→1LAB「オンライン副担任」用の知識基盤。PLAUD NotePin の録音から、本人の教育観・判断基準・実践・発信の特徴・価値観の変化を抽出し（Clone AI）、根拠・矛盾・偏り・反証を検証し（Critic AI）、**本人が承認したものだけ**を会員の質問に使う。小学校モード／中学校モードを切り替えられる。

設計の詳細は [docs/DESIGN.md](docs/DESIGN.md)。

## 動かし方（Node.js 20 以上・追加インストール不要）

```bash
cd 09_EIGHT_BRAIN
```

```bash
npm run demo
```

端末で 取込 → 承認 → 分析・検証 → 回答 → 削除 の流れを表示する。

```bash
npm start
```

ブラウザで http://127.0.0.1:8787 を開く。画面上部で利用者（本人・運営・会員）とモード（小学校・中学校）を切り替える。

1. 「1 取込」：本人としてテスト録音を取り込む（PLAUD-TEST-9001 は本人の録音ではないので拒否される）
2. 「2 分析・承認」：分析する → 発言を承認 → もう一度分析（発信の特徴を集計）→ 抽出結果を承認
3. 「3 質問」：会員に切り替えて質問。本人の実践／外部資料／AIの提案 に分かれて表示される
4. 「運営」：原文を含まないメタデータと監査ログ

```bash
npm test
```

```bash
npm run eval
```

検証用50問を実行し、`eval/report.md` に結果を書き出す。

## Claude エンジン（任意）

既定はオフラインの規則エンジン。Claude を使う場合：

```bash
npm install @anthropic-ai/sdk
```

```bash
EIGHT_BRAIN_ENGINE=claude ANTHROPIC_API_KEY=... npm start
```

モデルは `claude-opus-5-5`（`EIGHT_BRAIN_MODEL` で変更可）。安全分類で応答が断られたときのサーバー側フォールバック（`fallbacks: "default"`）を有効にしている。

## フォルダ

| パス | 内容 |
|---|---|
| src/brain.js | 本体（取込・分析・承認・削除・検索・回答） |
| src/ingest/plaud.js | PLAUD 公式エクスポートの読み込み、Developer Platform 用の雛形 |
| src/guard.js | 取り込みの宣言の確認、学校機密の検出、個人情報の伏せ字 |
| src/clone.js / src/critic.js | Clone AI ／ Critic AI |
| src/access.js | 権限 |
| src/search.js | 知識検索（文字バイグラム TF-IDF） |
| src/llm.js | Claude エンジン（任意） |
| src/server.js / public/index.html | API サーバーと画面 |
| test-data/ | 架空のテストデータ（録音5件＋拒否用1件、外部資料5件） |
| eval/ | 検証用50問と実行スクリプト |

## 取り込みのきまり

- 取り込めるのは**本人が話者として参加した録音だけ**。他の参加者には録音と利用目的を伝える。
- 学校機密（人事・職員会議の内容・個別の生徒指導など）や児童生徒の成績・個人情報は取り込まない。検出したものは隔離して原文を保存しない。
- 他者の発言は「他者」として区別し、会員には公開しない。
