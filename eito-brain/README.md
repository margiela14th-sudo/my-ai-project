# EITO BRAIN ∞

PLAUD NotePin で録音した **本人の思考ログ** を、公式 PLAUD CLI で取得し、安全検査のうえで Google スプレッドシートに蓄積・構造化し、毎朝 LINE にレポートを届ける仕組み。将来は蓄積したナレッジを参照する AI クローン（Phase 5）に使う。

- 現在の段階：**Phase 0 完了（調査・計画）**。詳細は [docs/PHASE0_REPORT.md](docs/PHASE0_REPORT.md)
- 本人の承認があるまで、**全録音の一括取得と本番の自動実行はしない**。
- 非公式の PLAUD API、Zapier などの有料自動化サービスは使わない。

## 安全の原則（GREEN ONLY）

| 判定 | 条件 | 扱い |
|---|---|---|
| GREEN | タイトル先頭が「EITO思考ログ」／話者ラベルが1種類／ローカル検査で個人情報・学校の機密に当たる語なし | RAW_LOG に保存し、AI 分析に送る |
| YELLOW | 判定できない（話者不明・語句が疑わしい） | 外部AIに送らない。SYSTEM_LOG に「除外・理由」だけ記録 |
| RED | 第三者の発言、生徒・保護者・教職員の個人情報、学校の機密 | 外部AIに送らない。原文は保存しない |

- 安全検査は **外部に何かを送る前に Mac 上で** 行う。
- 本人の発言（区分＝本人明言）と AI の推論（区分＝AI推論）を分けて記録する。AI 推論は必ず「未承認」で入り、本人が「承認」にしたものだけを確定した価値観・スキルとして扱う。
- 重複キー：**発言ID＝`録音ID_開始秒_終了秒`**。分析シートの「録音ID＋根拠発言ID」から元の発言をたどれる。
- 音声ファイルは取得・保存しない。

## 構成

| 場所 | 役割 | 時刻（日本時間） |
|---|---|---|
| Mac（launchd → Node スクリプト） | PLAUD CLI で取得 → 安全検査 → RAW_LOG → AI 分析 → 各シート → SYSTEM_LOG | 00:30 |
| Google スプレッドシート | データベース（12シート） | — |
| Google Apps Script（時間トリガー） | 日次レポート作成 → LINE へ1通 | 04:00 |

## 設定方法

> 秘密情報（API キー・トークン・サービスアカウント鍵・シートID）は **リポジトリに入れない**。すべて `~/.config/eito-brain/` に置き、`chmod 600` にする。

### 1. PLAUD CLI（Mac）
```bash
brew install node            # Node.js 20 以上
npm install -g @plaud-ai/cli
plaud login                  # ブラウザで OAuth
export PLAUD_TELEMETRY_DISABLED=1 DO_NOT_TRACK=1   # CLI の利用統計送信を止める
plaud me                     # ログイン確認
```
PLAUD アプリで、本人だけが話した安全な録音1件のタイトル先頭を「EITO思考ログ」に変更しておく。

### 2. 環境チェック（読み取りのみ・何も送信しない）
```bash
mkdir -p ~/.config/eito-brain && chmod 700 ~/.config/eito-brain
cp .env.example ~/.config/eito-brain/.env && chmod 600 ~/.config/eito-brain/.env
bash scripts/phase0_check.sh
```

### 3. Google Sheets API
1. Google Cloud コンソールでプロジェクトを作り、「Google Sheets API」を有効にする。
2. サービスアカウントを作り、鍵（JSON）を `~/.config/eito-brain/service-account.json` に保存して `chmod 600`。
3. スプレッドシートをサービスアカウントのメールアドレスに「編集者」で共有する。
4. `~/.config/eito-brain/.env` の `EITO_SHEET_ID` にシートIDを書く。

### 4. AI API（OpenAI）
1. OpenAI の API 管理画面（platform）で API キーを作る。プロジェクト単位のキーにし、権限は必要最小限にする。
2. `~/.config/eito-brain/.env` の `OPENAI_API_KEY` に書く（リポジトリには書かない）。
3. 管理画面で **月の利用上限（予算）とアラート** を設定する。

### 5. LINE Messaging API（Phase 4）
1. LINE Developers で Messaging API チャネルを作り、チャネルアクセストークン（長期）を発行。
2. 公式アカウントを自分の LINE で友だち追加し、自分の userId を確認。
3. シートの「拡張機能 → Apps Script」→「プロジェクトの設定 → スクリプトプロパティ」に `LINE_TOKEN` と `LINE_USER_ID` を保存（コードには書かない）。

### 6. 定期実行（Phase 4、承認後に設定）
- Mac：`~/Library/LaunchAgents/` に plist を置き、`StartCalendarInterval` を 0時30分に設定 → `launchctl bootstrap gui/$(id -u) <plist>`。スリープ中だった場合は復帰時に1回実行される。
- GAS：時間主導型トリガーを「午前4時〜5時」に設定し、スクリプト内で 04:00 以降に送信。

## 運用方法

| 頻度 | すること |
|---|---|
| 録音のたび | 本人だけの思考を録ったら、PLAUD アプリでタイトル先頭を「EITO思考ログ」にする。他人の声が入ったものは付けない |
| 毎朝 | LINE のレポートを読む |
| 週1回 | 各シートの「未承認」を見て、承認／却下を選ぶ。SKILLS は承認済みの根拠だけから作る |
| 月1回 | SYSTEM_LOG のエラー件数、AI の利用料金を確認 |

## トラブル時の復旧手順

| 症状 | 確認 | 対処 |
|---|---|---|
| LINE が届かない | SYSTEM_LOG の 04:00 前後、GAS の「実行数」 | トークン期限切れなら再発行してスクリプトプロパティを更新 → GAS で手動実行 |
| 00:30 の処理が動いていない | `launchctl print gui/$(id -u)/<ラベル>`、`~/Library/Logs/eito-brain/` | Mac の電源・スリープを確認。手動で1回実行（重複キーがあるので二重登録されない） |
| `plaud` が認証エラー | `plaud me` | `plaud login` をやり直す |
| PLAUD CLI の更新で出力が変わった | `plaud version`、`plaud --help` | `npm install -g @plaud-ai/cli@<動いていた版>` で戻し、スクリプトを修正 |
| Sheets に書けない（403） | サービスアカウントへの共有、鍵ファイルの場所 | 共有し直す。鍵を作り直した場合は古い鍵を削除 |
| AI がエラー・上限超過 | SYSTEM_LOG の結果列、AI 側の利用状況 | RAW_LOG は保存済みなので、翌回に未分析分だけ再実行される |
| 誤って記録された（第三者・個人情報） | RAW_LOG と、その録音IDを持つ全シートの行 | 該当行を手で削除し、SYSTEM_LOG に「手動削除・理由」を記録。安全検査の語句リストに追加 |
| キーが漏れた疑い | Git の履歴、共有先 | すぐにキーを無効化・再発行。リポジトリに入っていたら履歴からの削除も行う |

## フォルダ構成
```
eito-brain/
  README.md              この文書
  .env.example           設定項目の見本（値は書かない）
  .gitignore             .env・鍵・データ・ログを除外
  docs/PHASE0_REPORT.md  Phase 0 調査報告・計画
  scripts/phase0_check.sh 環境チェック（読み取りのみ）
```
