# CLAUDE.md（EITO 教務主任アシスト）

このフォルダのシステムを改修するときのルールです。リポジトリ全体のルール（`../AGENTS.md`）も守ります。

## 絶対に守ること

- **Excel を手で直さない**。ブックは `src/build_xlsx.py` が作る。直すのはスクリプト。
- **基本時間割（08）を書き換える仕組みを作らない**。変更は 12 に行を足し、状態（案／承認／取消）で扱う。行は消さない。
- **ID で参照する**。名前（氏名・学級名・教科名）で `MATCH` しない（表示用を除く）。
- **二重入力を作らない**。同じ情報を2か所に入れさせない。表示用の名前は数式で引く。
- **色だけで状態を示さない**。記号（✖ △ ★ ◆ — 空き ×不在 －勤務外 ◇校務）を必ず併記する。
- **個人情報**：障害名・診断名を扱う列を作らない。不在の理由は内部用の列だけ（31〜35 の印刷物に出さない）。外部送信・外部 AI・API を使わない。
- **架空のデータだけ**を使う。実在の学校・人物の名前を入れない。
- **検証していないものを合格にしない**。テストは「合格／不合格／未検証」で記録する。
- マクロのセキュリティ設定を変える手順を書かない。シートの保護は誤操作防止であって、セキュリティ対策と書かない。

## 数式のルール

- 使う：`INDEX`・`MATCH`・`COUNTIFS`・`SUMIFS`・`SUMPRODUCT`・`IFERROR`・`TEXT`・`_xlfn.MAXIFS`・`_xlfn.MINIFS`（prefix 必須）。
- 使わない：`XLOOKUP`・`FILTER`・`LET`・`SORT`・`UNIQUE`・`SEQUENCE`・`AGGREGATE` の配列形式（LibreOffice で検証できない／スピル情報が書けない）。
- 時刻は**整数の分**で比べる（`ROUND(時刻*1440,0)`）。`"<"&時刻` の文字列条件は使わない。
- 一覧の並べ替え・絞り込みは「`COUNTIFS` で順位の列を作る → `MATCH(k,順位,0)`」。
- 列の範囲は名前の定義（`T_ID`、`X_NERR` など）で参照する。容量は `src/xl_common.py` の定数。

## ファイルの役割

| ファイル | 役割 |
|---|---|
| `src/xl_common.py` | 容量・色・フォント・名前の定義・数式テンプレート（`[[COL]]` 記法）の補助 |
| `src/demo_data.py` | 架空のデモデータと、基本時間割のソルバー（MRV 貪欲法＋再試行） |
| `src/build_inputs.py` | 入力シート（02〜08、10〜12、39、40） |
| `src/build_engine.py` | 計算シート `_日課`・`_計算`（`calc_columns()`）・`_教員状態` |
| `src/build_views.py` | 表示シート（01、09、13〜27）とコマ交換シミュレーター |
| `src/build_outputs.py` | 印刷（28〜35）・マニュアル（36）・ニーズ調査（37）・検証結果（38） |
| `src/build_xlsx.py` | 全体の組み立て、デモの入力、保存 |
| `src/gen_datadoc.py` | `docs/データ構造定義.md` を生成 |
| `tests/ref_engine.py` | 数式と独立に書いた Python の参照実装（確定日課・エラー判定） |
| `tests/lo_recalc.py` | LibreOffice で再計算 |
| `tests/run_tests.py` | 必須テスト25項目 → `tests/test_results.json`・`docs/テスト結果.md` |
| `vba/utf8/*.bas` | Pro 版 VBA（編集用 UTF-8）。`python3 vba/make_bas.py` で `vba/*.bas`（CP932・CRLF）を作る |

## データの流れ

マスタ・08・10・11・12 → `_日課`（対象週 42 コマ）→ `_計算`（学級×42 コマ＝1,680 行：確定日課＋エラー）→ `_教員状態`（教員×42 コマの状態コード）→ 表示・印刷。
列の一覧は `docs/データ構造定義.md`（自動生成）。

## 改修の手順

1. スクリプトを直す。
2. 作る：`python3 src/build_xlsx.py`
3. 数式エラーの確認：xlsx スキルの `recalc.py`（エラー 0 件であること）
4. テスト：`python3 tests/run_tests.py`（約 5 分。参照実装との差 0 件、25 項目の結果）
5. もう一度作る（シート 38 にテスト結果が入る）：`python3 src/build_xlsx.py`
6. データ構造が変わったら：`python3 src/gen_datadoc.py`
7. VBA を直したら：`python3 vba/lint_vba.py` と `python3 vba/make_bas.py`
8. `CHANGELOG.md` に書く。

`_計算` の列を足したり判定を変えたりしたら、**`tests/ref_engine.py` にも同じ規則を書き**、参照実装との差が 0 件になることを確かめる。
