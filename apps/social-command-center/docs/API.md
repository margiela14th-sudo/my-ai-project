# API仕様（Ver.1.0）

すべて管理者ログインが必要（Cookie `scc_session`）。未ログインは `401 {"error":"unauthorized"}`。
対象データは Cookie `scc_mode`（`live`＝既定／`demo`）で決まる。レスポンスや CSV に `mode`／`data_mode` を必ず含める。
POST は同じオリジンからのみ受け付ける（別オリジンの `Origin` ヘッダーは `403`）。

## 認証

### POST /api/auth/login
- 本文：`{"password": "..."}`
- 200 `{"ok":true}` ＋ `Set-Cookie: scc_session`（HttpOnly, SameSite=Lax, 12時間）
- 401 パスワード違い／429 試行回数超過（15分に10回）／503 `ADMIN_PASSWORD_HASH`・`SESSION_SECRET` 未設定

### POST /api/auth/logout
- 200。Cookie を消す。

## CSV取込

### POST /api/v1/import
- 本文：`{"kind": "account_metrics" | "posts" | "conversions", "csv": "<CSV本文>", "commit": false, "filename": "任意"}`
- `commit:false`＝プレビュー（保存しない）。`commit:true`＝本取込（エラー行以外を保存。致命的エラーなら何も保存しない）
- 上限：2MB・5,000行。UTF-8（BOM可）。画面からは Shift_JIS も自動判別。
- 200：
```json
{
  "mode": "live",
  "preview": true,
  "report": {
    "kind": "account_metrics",
    "totalRows": 3,
    "counts": { "insert": 2, "update": 0, "unchanged": 0, "error": 1, "skipped": 0 },
    "rows": [{ "line": 4, "status": "error", "label": "2026-11-02 @acc", "messages": ["ファイル内で重複しています（3行目と同じアカウント・日付）"] }],
    "fatal": null,
    "unobtainedCells": 1
  }
}
```
- 400 リクエスト不正／422 本取込で致命的エラー（必須列なし等）

列（日本語の見出しも可。詳細は `GET /api/v1/import/template`）：

| kind | 必須列 | 任意列 | 重複判定 |
|---|---|---|---|
| account_metrics | date, account | followers, reach, views, profile_visits, link_clicks | アカウント×日付×指標 |
| posts | posted_at, account, format, url か external_id | genre, title, measured_on, views, reach, likes, comments, saves, shares, profile_visits, follows | 投稿（external_id／URL）×計測日×指標 |
| conversions | date, campaign, stage, count | revenue_jpy, measurement, note | 日付×キャンペーン×段階×実測/推定×取得元 |

セルの規則：空欄・`-`・`未取得` は**未取得として取り込まない**（0 なら 0 と書く）。負の数・数値以外はエラー行。
`posted_at` は東京時間（`2026-11-27 07:00`）。タイムゾーンのない ISO 形式は曖昧なのでエラー。

### GET /api/v1/import/template?kind=...
- テンプレートCSV（UTF-8 BOM付き、見出し＋例1行）。

## エクスポート

### GET /api/v1/export?type=posts|daily|conversions&from=YYYY-MM-DD&to=YYYY-MM-DD
- CSV（UTF-8 BOM付き）。既定の期間は「昨日までの28日」。
- 全行に `data_mode` 列。未取得は `未取得`、算出できない率は `算出不可`。

## Server Actions（画面から呼ぶ内部API）

`src/app/actions.ts`。すべて `requireAdmin()` で認証、zod で検証、`mutate()` で直列化して保存し、監査ログを残す。
戻り値は `{ ok: true, message? } | { ok: false, error }`。

| 関数 | 内容 |
|---|---|
| setModeAction(mode) | 実データ／DEMO の切り替え |
| resetDemoAction() | デモデータを作り直す（実データは変更しない） |
| saveAccountAction / toggleAccountHiddenAction / moveAccountAction | アカウントの追加・編集・非表示・並べ替え |
| saveDailyMetricsAction | 日次KPIの手入力（空欄＝未取得、同じ日は上書き） |
| savePostAction / deletePostAction | 投稿と指標（計測日ごと） |
| savePlanAction / movePlanAction / deletePlanAction | 企画。投稿URLなしでは「公開済み」にできない |
| saveCampaignAction / saveConversionAction | キャンペーン（UTM）とコンバージョン |
| saveTargetAction | 月の目標 |
| generateInsightsAction / decideInsightAction | AI編集長の分析作成、承認（→企画中に追加）・却下 |
