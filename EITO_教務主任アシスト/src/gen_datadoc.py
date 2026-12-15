"""生成したブックから docs/データ構造定義.md を作る（列の一覧が実物とずれないように）。

    python3 src/gen_datadoc.py
"""
from __future__ import annotations

import pathlib
import sys
from collections import defaultdict

import openpyxl

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))
import xl_common as X  # noqa: E402
from build_engine import calc_columns  # noqa: E402

BOOK = ROOT / "output" / "EITO_教務主任アシスト.xlsx"
OUT = ROOT / "docs" / "データ構造定義.md"

INPUT_SHEETS = ["03", "04", "05", "06", "07", "08", "10", "11", "12", "39", "40"]


def main():
    wb = openpyxl.load_workbook(BOOK)
    L = []
    w = L.append
    w("# データ構造定義\n")
    w("このファイルは `src/gen_datadoc.py` が、生成したブックから自動で作ります（手で直さない）。\n")
    w("## 基本の考え方\n")
    w("- 教員・学級・教科・教室・グループは **ID** で参照します。氏名・学級名・教科名を変えても参照は壊れません。")
    w("- **08 基本時間割は書き換えません**。日々の変更は 12 に1行ずつ追加し、計算シートが「基本＋変更＋行事」で確定日課を作ります。")
    w("- 同じ情報を2か所に入力しません。表示用の名前（灰色の列）はすべて数式で引きます。")
    w("- 入力表は5行目が見出し、6行目からデータです。各列は「名前の定義」（例：`T_ID`）で範囲が固定されています。\n")
    w("## 容量（上限）\n")
    w("| 対象 | 上限 | 定数（src/xl_common.py） |")
    w("|---|---:|---|")
    for lab, nm in [("教員", "NT"), ("学級", "NC"), ("教科", "NS"), ("教室", "NR"), ("基本時間割の行", "NB"),
                    ("日課変更の行", "NCH"), ("不在・校務の行", "NAB"), ("勤務条件の行", "NWC"), ("学校行事", "NEV"),
                    ("日付別日課", "NDP"), ("日課パターン行", "NPT"), ("特別支援条件", "NSP"), ("グループ", "NG"),
                    ("授業実績の行", "NLOG")]:
        w(f"| {lab} | {getattr(X, nm):,} | `{nm}` |")
    w("\n**容量を増やすとき**：`src/xl_common.py` の定数を変えて `python3 src/build_xlsx.py` で作り直します。"
      "Excel 上で行を挿入して範囲を広げる方法は、名前の定義・入力規則・計算シートの行数がずれるので使いません。"
      "学級を 40 より増やすと `_計算` の行数（学級×42）が増え、再計算が遅くなります。\n")

    w("## 入力シートの列\n")
    w("「入力」＝人が入れる列、「計算」＝数式（触らない）。\n")
    for no in INPUT_SHEETS:
        ws = next(s for s in wb.worksheets if s.title.startswith(no + "_"))
        w(f"### {ws.title}\n")
        if ws["A2"].value:
            w(f"{ws['A2'].value}\n")
        w("| 列 | 見出し | 種類 |")
        w("|---|---|---|")
        for c in ws[5]:
            if c.value is None or str(c.value).startswith("="):
                continue
            if c.column > 28 and no == "12":
                break  # 12 の右側はコマ交換シミュレーター
            v = ws.cell(6, c.column).value
            kind = "計算" if isinstance(v, str) and v.startswith("=") else "入力"
            w(f"| {c.column_letter} | {c.value} | {kind} |")
        w("")

    w("## 02 学校基本設定（名前の定義つきの設定値）\n")
    ws = next(s for s in wb.worksheets if s.title.startswith("02_"))
    w("| セル | 項目 | 説明 |")
    w("|---|---|---|")
    for r in range(5, 40):
        a, c = ws.cell(r, 1).value, ws.cell(r, 3).value
        if a:
            w(f"| B{r} | {a} | {c or ''} |")
    w("")

    w("## 計算シート `_計算`（1行＝1学級×1コマ、学級40×42コマ＝1,680行）\n")
    w("各列は `X_<名前>` の名前の定義で参照できます。\n")
    w("| 名前 | 内容 |")
    w("|---|---|")
    for n, h, _ in calc_columns():
        w(f"| `X_{n}` | {h} |")
    w("")
    w("## 状態コード（`_教員状態`）\n")
    w("| コード | 意味 | 画面の表示 |")
    w("|---:|---|---|")
    for code, m, d in [(0, "校時なし", "—"), (1, "空き", "空き"), (2, "授業", "学級・教科"), (3, "補助（TT）", "補助"),
                       (5, "校務・会議", "◇校務"), (6, "不在（年休・出張など）", "×不在"), (7, "勤務時間外", "－勤務外"),
                       (9, "同時刻の重複", "✖")]:
        w(f"| {code} | {m} | {d} |")
    w("")
    w("## 名前の定義（一覧）\n")
    groups = defaultdict(list)
    for nm in sorted(wb.defined_names):
        groups[nm.split("_")[0] if "_" in nm else nm].append(nm)
    w("| 接頭辞 | 名前 |")
    w("|---|---|")
    for k in sorted(groups):
        w(f"| {k} | {'、'.join('`' + n + '`' for n in groups[k])} |")
    w("")
    OUT.write_text("\n".join(L), encoding="utf-8")
    print("wrote", OUT)


if __name__ == "__main__":
    main()
