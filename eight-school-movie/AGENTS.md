# AGENTS.md — エイト先生の思い出動画メーカー（共通ルール）

Claude Code と Codex の共通ルール。Claude Code は `CLAUDE.md` 経由で読み込む。

## プロダクト
- 正式名称：エイト先生の思い出動画メーカー（EIGHT SCHOOL MOVIE MAKER）／ブランド：EIGHT TEACHER TOOLS
- キャッチコピー：「写真を入れるだけ。学校の思い出が、一本の映画になる。」／ブランドメッセージ：「学び続ける人を、応援します。」
- 対象：動画編集が苦手な先生。操作は5ステップ（用途 → 写真 → デザイン → 設定 → プレビュー・保存）だけ

## 絶対に守ること
1. 追加費用0円・月額0円。有料API・動画生成AI・有料サーバーを使わない。課金が必要になりそうなら実行前に開発者へ確認
2. 写真・音楽・動画を外部へ送信しない。`index.html` の CSP `connect-src 'none'` を外さない
3. 顔認識・写真内容のAI解析・アクセス解析・広告を入れない
4. ユーザー登録・ログイン・バックエンド・データベースを作らない（静的ファイルのみ）
5. 写真の内容を解析していないので、写真に写る出来事を断定する文を自動生成しない
6. 拡張子だけを MP4 に変えない。保存形式は `MediaRecorder.isTypeSupported` で判定する
7. 外部ライブラリ・CDN を足すときは、ライセンス・容量・安全性を確認し、`docs/specification.md` に記録する（現状 0 個）
8. 初期版の対象外（docs/specification.md「対象外」）を勝手に追加しない
9. テストは架空の画像だけで行う。実行していないテストを合格と書かない。未検証の環境を検証済みと書かない

## 構成
| ファイル | 役割 |
| --- | --- |
| index.html / css/style.css | 画面（5ステップ） |
| js/templates.js | 15種類の行事テンプレート（原稿データ）と5種類のデザインの時間設定。行事の追加はここに1件足すだけ |
| js/timeline.js | 自動構成（長さの計算・複数枚表示・警告）。DOM 不要、Node でテスト可 |
| js/renderer.js | 1コマを描く共通エンジン（プレビューと書き出しで共用）。デザインの見た目は `STYLES` |
| js/image-manager.js | 写真の読み込み・縮小・EXIF日時・並べ替え・メモリ解放 |
| js/audio.js | BGM（音量・開始位置・フェード・ループ） |
| js/exporter.js | MediaRecorder での書き出し、形式の判定、WebM の長さ情報の補正 |
| js/app.js | 画面の操作 |
| js/config.js | Instagram・公式LINE の URL（空ならリンク非表示。架空の URL を入れない） |
| tools/build-single.js | dist/ に単一HTML版と Web 公開用を作る |
| tests/ | unit（Node 標準のテスト）・e2e（Playwright＋ffprobe） |

## コマンド（開発者のみ。利用者は何もインストール不要）
- 単体テスト：`npm test`
- E2E（約15分・実時間録画）：`npm run test:e2e`（ffmpeg と Playwright が必要）
- 配布用ファイル作成：`npm run build`
- デザインの見た目確認（コマ画像）：`npm run frames`

## 役割分担
- Claude Code：設計・UI・実装・映像演出・ドキュメント
- Codex：コードレビュー・動画処理の検証・テスト・セキュリティレビュー（接続できるときだけ。接続できなければ「Codex の確認は未実施」と記録）
- 指摘はそのまま適用せず、根拠を確認してから反映する

## 記録
- 実装済み・未実装・不具合と修正履歴：`docs/specification.md`、`docs/test-report.md`、`docs/improvements.md`
- 修正は差分で行い、大規模な再設計を繰り返さない
