# EIGHT ブランドCM 制作システム

教育アカウント「エイト先生」のブランドCM「学び続ける人を、応援します。」を、
同じ原稿とデザインから **Instagram カルーセル（4:5）** と **リール素材（9:16）** の2種類で書き出します。

## 完成物

| 版 | 保存場所 | 枚数 | サイズ |
| --- | --- | --- | --- |
| カルーセル投稿 | `outputs/carousel/01.png`〜`18.png` | 18枚 | 1080×1350（4:5）、右下にページ番号 |
| リール素材 | `outputs/reel/01.png`〜`18.png` | 18枚 | 1080×1920（9:16）、ページ番号なし |
| リールの表示時間 | `outputs/reel/timeline.csv` | — | CapCut に並べるときの秒数（合計90秒） |

## 使い方

```bash
npm install                      # 初回のみ（Playwright）
npx playwright install chromium  # 初回のみ（ブラウザ本体）
npm run preview                  # → http://127.0.0.1:5180/ をブラウザで開く
npm run export                   # 36枚をまとめて書き出し＋検査（はみ出し・重なり・枚数・サイズ）
```

プレビュー画面でできること：一覧／1枚表示、前へ・次へ（←→キー）、カルーセル／リールの切り替え、
原稿の編集（1行ずつ）、文字サイズ・文字間隔・行間・チョーク質感、シーンごとの大きさと位置、
リールの表示時間、フェード／一行ずつ浮かぶ の再生プレビュー、1枚ずつのPNG書き出し、全ページ一括書き出し、安全範囲の表示。

- 編集内容はブラウザに下書きとして自動保存されます。「原稿を保存」で `content/scenes.json` に書き込みます。
- PNG はプレビューと同じ描画関数（`app.js` の `renderFrame`）を Playwright で原寸撮影するので、編集内容がそのまま反映されます。
- 書き出しボタンは `npm run preview` で起動したときだけ動きます（index.html を直接開いた場合は不可）。

## 構成

```
content/scenes.json  原稿（lines）とデザイン（layout・lineStyles・settings）
index.html           プレビュー画面とチョーク質感の SVG フィルター
styles.css           デザインシステム（背景 #080808／文字 #F5F5F5）
app.js               描画（renderFrame・fitFrame）、検査、プレビュー、再生
scripts/server.mjs   プレビュー用サーバー（保存・書き出しAPI）
scripts/export.mjs   一括書き出しと検証（CLI）
scripts/lib.mjs      共通処理（静的配信・Playwright 書き出し）
assets/fonts/        Klee One（Regular／SemiBold）、Yomogi と各ライセンス
```

### 次のCMに使い回すとき
`content/scenes.json` の `scenes` を差し替えるだけです。各シーンの項目：

- `lines` … 原稿（1要素＝1行）。`signature` … 最後に置くブランド名（例：EIGHT）
- `layout.x` … `left`／`center`／`right`、`layout.y` … 安全範囲内の縦位置（0＝上、1＝下）、`layout.lineHeight` … そのシーンだけの行間
- `lineStyles[i].scale` … その行の大きさ（倍率）、`lineStyles[i].gap` … その行の前の空き（文字の高さの何倍か）
- `scale` … シーン全体の大きさ、`duration` … リールでの表示秒数

文字が安全範囲に収まらないときは自動で縮小し、プレビューに縮小率を表示します。

## デザインの決まり
- 背景 #080808、文字 #F5F5F5、アクセントカラーなし。人物・イラスト・アイコン・枠線は使わない。
- 文字の大きさと配置だけで感情の強弱をつける（SCENE 10・15・18 は余白を大きく）。
- 安全範囲：カルーセルは上150／左右130／下170px（グリッド表示の 3:4 切り抜きにも配慮）。
  リールは上290／左120／右170／下540px（アカウント名・いいね等のボタン・キャプションを避ける）。
- すべての文字は HTML のテキストとして描画（画像生成AIは使っていません）。

## フォント
- Klee One（Fontworks）、Yomogi（さつやこ）… いずれも SIL Open Font License 1.1。商用利用・画像への使用が可能です（`assets/fonts/OFL-*.txt`）。
- チョークのかすれは SVG フィルター（feTurbulence＋feDisplacementMap）で再現しています。

## 音源について
BGM（小田和正「言葉にできない」予定）は取得・複製・埋め込みをしていません。
Instagram のリール編集画面、または CapCut で、利用許諾のある音源を後から追加してください。

## CapCut での組み立て（目安）
1. `outputs/reel/01.png`〜`18.png` を順に並べる。
2. `timeline.csv` の秒数（初期値：01〜09=5秒、10=4秒、11〜14=5秒、15=4秒、16〜17=5秒、18=7秒、計90秒）に合わせる。
3. 切り替えは「ディゾルブ（クロスフェード）」0.5〜1秒程度。ズーム・回転などの強い効果は使わない。
