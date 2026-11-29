# 0→1LAB SNS戦略編集室 Ver.1.0（EIGHT SOCIAL COMMAND CENTER）

複数のSNSアカウントの数値・投稿・集客・収益・制作状況を一括で管理する、管理者専用の日本語Webアプリ。
フォロワー数だけでなく、**投稿 → 専用リンク → 無料教材 → LINE → オンライン副担任 → 売上** の経路を見える化する。
毎朝アプリを開くと、前日までの実績・今日やること・AI編集長の提案が分かる。

- 既存の EIGHT BRAIN・オンライン副担任とは**独立したモジュール**（このフォルダだけで完結）
- スマホ優先のレスポンシブ。PCでは詳細な表とグラフ
- 日時は Asia/Tokyo、通貨は日本円
- デモ・手入力・CSVで**完全に動作**。SNS連携・本番DB・生成AIは設定待ち

## はじめかた

必要なもの：Node.js 20 以上

```bash
npm install
```

```bash
cp .env.example .env.local
```

管理者パスワードのハッシュを作って `.env.local` の `ADMIN_PASSWORD_HASH` に貼る（平文は保存しない）：

```bash
npm run hash-password -- '12文字以上のパスワード'
```

`SESSION_SECRET` に32文字以上のランダム文字列を設定する：

```bash
openssl rand -base64 48
```

起動（http://localhost:3100）：

```bash
npm run dev
```

本番起動：

```bash
npm run build && npm start
```

初回は「実データ」（初期3アカウント・数値なし＝すべて未取得）で開く。右上の **DEMO** で架空データに切り替えて操作を試せる。

## 画面

| 画面 | 内容 |
|---|---|
| HOME | アカウント別KPI・前日比/前週比・28日推移・今日やること・AI提案・集客要約 |
| ACCOUNTS | アカウントの追加/編集/非表示/並べ替え、日次KPIの手入力 |
| ANALYTICS | 日次・週次・月次の比較表、推移グラフ、指標の定義（分母・期間） |
| POSTS | 投稿ランキング（ER・保存率・再生など）、絞り込み、手入力、CSV出力 |
| EDITORIAL | カンバン（企画中→台本→素材→編集→確認待ち→投稿予定→公開済み）、カレンダー |
| FUNNEL | 専用リンク（UTM）、段階別の実測/推定、移行率 |
| AI EDITOR | 根拠つきの分析・改善提案（ルールベース）、承認して企画へ |
| REPORTS | 週間・月次報告書、CSV、印刷/PDF |
| SETTINGS | データ切替、CSV取込、目標、SNS連携状態、セキュリティ、操作ログ |

## 数値のルール（要約）

- **未取得と0を区別**。取れない値は空欄（画面では「未取得」）。
- 各指標の**定義・分母・測定期間**を画面に表示（`src/lib/definitions.ts`）。
- 異なるアカウント・媒体のリーチを**合算しない**。日次リーチの合計はユニーク人数ではない。
- 前日比・前週比・前月比は**比較できるデータがあるときだけ**表示。
- 集客は**実測と推定を分けて**記録し、合算しない。
- デモと実データは**別保存**。AI分析・CSV出力でも混ざらない。

詳しくは [docs/SPEC.md](docs/SPEC.md)。

## フォルダ

```
src/app/            画面（(main)/各画面）・API（api/）・Server Actions（actions.ts）
src/lib/            計算（metrics.ts）・定義（definitions.ts）・CSV（csv.ts）・日付（dates.ts）
src/lib/store/      保存（local.ts：demo.json / live.json）・一意キーと upsert（upsert.ts）
src/lib/demo/       デモデータ生成（固定シード。すべて source=demo）
src/lib/ai/         AI編集長（ルールベース）
supabase/migrations 本番DBのスキーマ（RLS・一意制約）
samples/            CSVのサンプル
tests/              単体テスト（Vitest）
e2e/                画面の通し確認（Playwright）
docs/               仕様書・API・運用手順・Instagram連携の準備
```

## テスト

```bash
npm test
```

```bash
npm run lint
```

画面の通し確認（スマホ・PCで全画面、横スクロールなし、未ログイン拒否、CSV取込と重複検知、カンバン）：

```bash
DATA_DIR=.data-e2e npm start
```

```bash
E2E_PASSWORD='設定したパスワード' npm run test:e2e
```

## 設定待ちの項目

| 項目 | 必要なもの | 未設定のときの動作 |
|---|---|---|
| Supabase（本番DB） | プロジェクト・URL・サービスロールキー | ローカルのJSONファイルに保存（1台のサーバー向け） |
| Instagram 連携 | Meta アプリ・本人の承認（[docs/INSTAGRAM_API.md](docs/INSTAGRAM_API.md)） | 手入力・CSV |
| AI編集長の生成AI | APIキー・利用上限・本人の承認 | ルールベース分析（外部送信なし） |
| LINE・Stripe 連携 | 本人の承認 | 手入力・CSV |

本番公開・SNS接続・課金・外部への投稿は、本人が明示的に承認するまで行わない。

## ドキュメント

- [仕様書・段階別実装計画](docs/SPEC.md)
- [API仕様](docs/API.md)
- [運用手順](docs/OPERATIONS.md)
- [Instagram連携の準備](docs/INSTAGRAM_API.md)
