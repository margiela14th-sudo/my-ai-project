# エイト先生の思い出動画メーカー Ver.1.0
**EIGHT SCHOOL MOVIE MAKER** ／ EIGHT TEACHER TOOLS

> 写真を入れるだけ。学校の思い出が、一本の映画になる。

学校の先生が、動画編集の知識なしに、学校行事や学期末の振り返り動画を作れるブラウザアプリです。

- **無料・登録不要・インストール不要**（ブラウザで開くだけ）
- **写真・音楽・動画は外部に送信されません**（処理はすべて端末内。通信そのものをブラウザの設定で禁止しています）
- **動画ファイルを作らずに、ブラウザでそのまま全画面上映**できます（プロジェクター・大型モニター向け）
- 5ステップ：用途を選ぶ → 写真を入れる → デザインを選ぶ → 設定 → 上映する
- 15種類の学校行事テンプレート、5種類のデザイン、BGM
- 必要な人だけ：動画ファイル（MP4、非対応ブラウザでは WebM）として保存するオプション
- 一度開いたあとは、インターネットを切っても上映できます（1ファイルのオフライン版もあります）

## 使い方
- 先生向けの説明書：[docs/user-guide.md](docs/user-guide.md)
- おすすめ：Windows の Google Chrome / Microsoft Edge（最新版）

### 開き方
| 方法 | ファイル |
| --- | --- |
| オフライン（1ファイル） | `dist/eight-school-movie-maker.html` をダブルクリック |
| Web 公開 | `dist/web/` の中身を GitHub Pages などの静的ホスティングに置く |
| 開発中 | `index.html` をブラウザで開く |

## 開発者向け
外部ライブラリは使っていません（HTML / CSS / JavaScript のみ）。以下は開発時だけ必要です。

```bash
npm test                # 単体テスト（Node.js 18 以上）
npm run test:screening  # 上映モードの E2E（約1分）：全画面上映・操作・くり返し・オフライン・通信なし
npm run test:e2e        # E2E すべて：上映＋動画保存（ffprobe で検証）約17分、Playwright と ffmpeg が必要
npm run build           # dist/ に単一HTML版と Web 公開用を作成
npm run frames          # 5デザインの代表コマを tests/output/ に画像で出力
```

| ドキュメント | 内容 |
| --- | --- |
| [docs/specification.md](docs/specification.md) | 開発仕様書（方式・構成・デザイン・個人情報保護・実装状況） |
| [docs/test-report.md](docs/test-report.md) | テスト結果報告書（検証した環境・未検証の環境） |
| [docs/improvements.md](docs/improvements.md) | 今後の改善項目 |
| [AGENTS.md](AGENTS.md) / [CLAUDE.md](CLAUDE.md) | AI 開発エージェント向けのルール |

### 設定
`js/config.js` に Instagram・公式LINE の URL を入れると、フッターにリンクが出ます（空欄なら非表示）。

---
学び続ける人を、応援します。 — **EIGHT**
