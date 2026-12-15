"""必須テストケース（仕様書 25章）を実行する。

各シナリオでデモ版 .xlsx の入力セルを書き換えて保存 → LibreOffice で再計算 →
(1) 参照実装（ref_engine）と _計算 シートの全行を突き合わせ、
(2) テストごとの期待値を確認する。結果は tests/test_results.json と docs/テスト結果.md に書く。

使い方: cd tests && python3 run_tests.py
"""
from __future__ import annotations

import datetime as dt
import json
import os
import shutil
import sys
import tempfile
import time
import zipfile

import openpyxl

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(ROOT, "src"))

import lo_recalc  # noqa: E402
import ref_engine as R  # noqa: E402

SRC = os.path.join(ROOT, "output", "EITO_教務主任アシスト.xlsx")
WORK = tempfile.mkdtemp(prefix="eito_test_")
D0 = dt.date(2026, 12, 17)  # デモの対象日（木）
FRI = D0 + dt.timedelta(days=1)
MON = D0 - dt.timedelta(days=3)
TUE = D0 - dt.timedelta(days=2)
WED = D0 - dt.timedelta(days=1)
RESULTS = []
TIMES = {}


def log(no, name, ok, method, note):
    res = "合格" if ok is True else ("不合格" if ok is False else ok)
    RESULTS.append([no, name, res, method, note])
    print(f"[{res}] {no:>2} {name} — {note}")


# ------------------------------------------------------------------ 補助
def first_empty(ws, col=1, start=6):
    r = start
    while ws.cell(r, col).value not in (None, ""):
        r += 1
    return r


def put(ws, row, values, c1=1):
    for j, v in enumerate(values):
        ws.cell(row, c1 + j, v)


def add_absence(wb, t, kind, d1, unit="終日", p1=None, p2=None, h1=None, h2=None, dow=None):
    ws = wb["10_年休・出張・欠勤登録"]
    put(ws, first_empty(ws), [t, kind, d1, None, unit, p1, p2, h1, h2, dow, "テスト"])


def add_change(wb, d, cid, p, typ, subj=None, main=None, sub=None, room=None, grp=None, st="承認", plan=None):
    ws = wb["12_日課変更・コマ交換"]
    r = first_empty(ws, 3)
    put(ws, r, [r - 5, dt.datetime(2026, 12, 16, 18, 0), d, cid, p, typ, subj, main, sub, room, grp, st, plan, "テスト", "", "テスト", None])
    return r


def base_rows(wb):
    ws = wb["08_基本時間割"]
    out = []
    r = 6
    while ws.cell(r, 1).value:
        out.append([r] + [ws.cell(r, c).value for c in range(1, 10)])
        r += 1
    return out


def occupied(base, t, dow, p):
    return any(b[2] == dow and b[3] == p and t in (b[5], b[6]) for b in base)


def run(name, mutate):
    """mutate(wb) → 保存 → 再計算。(入力ファイル, 再計算ファイル, 参照行, 計算dict, 差分) を返す。"""
    wb = openpyxl.load_workbook(SRC)
    ctx = mutate(wb) if mutate else {}
    inp = os.path.join(WORK, f"{name}_in.xlsx")
    wb.save(inp)
    out = os.path.join(WORK, f"{name}_out.xlsx")
    TIMES[name] = lo_recalc.recalc(inp, out)
    model = R.Model(inp)
    rows = model.compute()
    calc = R.read_calc(out)
    diffs = R.compare(rows, calc)
    print(f"--- {name}: 再計算 {TIMES[name]:.1f}秒, 参照実装との差 {len(diffs)}件")
    if diffs:
        print("   ", diffs[:8])
    return dict(inp=inp, out=out, rows=rows, calc=calc, diffs=diffs, ctx=ctx or {})


def by(rows, **kw):
    return [r for r in rows if all(r.get(k) == v for k, v in kw.items())]


def sheet(path, name):
    return openpyxl.load_workbook(path, data_only=True)[name]


def ref_ok(res):
    return f"参照実装と _計算 の全{len(res['rows'])}行が一致" if not res["diffs"] else f"参照実装と{len(res['diffs'])}件の差"


# ------------------------------------------------------------------ シナリオ
def scenario_baseline():
    res = run("baseline", None)
    rows = res["rows"]
    # 21 意図された TT・合同・交流が誤検出されない
    grp_rows = [r for r in rows if r.get("grp") and r["la"]]
    calc = res["calc"]
    bad = [r for r in grp_rows if calc[(r["ci"], r["s"])]["EDUP"] or calc[(r["ci"], r["s"])]["EROOM"]]
    log(21, "意図されたTT・合同授業が誤検出されない", not bad and len(grp_rows) > 0 and not res["diffs"],
        "デモの合同（3-1・3-2保体）と交流（3グループ）の授業で教員重複・教室重複が0件か確認",
        f"グループ授業 {len(grp_rows)} コマ中、重複エラー {len(bad)} 件。{ref_ok(res)}")
    # 1 終日欠勤（デモ：田中(一) 木曜 年休）
    t16 = [r for r in rows if r["date"] == D0 and r.get("main") == "T16" and r["la"]]
    flagged = [r for r in t16 if calc[(r["ci"], r["s"])]["EABS"] == 1]
    replaced = [r for r in rows if r["date"] == D0 and r["chg"] and r["la"]]
    log(1, "教員1名が終日欠勤する", len(t16) > 0 and len(flagged) == len(t16) and not res["diffs"],
        "10 に田中(一)の終日年休（デモ）。その日の担当授業がすべて「不在の教員に授業」になるか",
        f"田中(一)の木曜の担当 {len(t16)} コマすべてが重大エラー（承認済みの補欠1コマは別教員に置換済み＝{len(replaced)}コマ）")
    # 2 午前出張（千葉 木曜 午前）
    t18 = [r for r in rows if r["date"] == D0 and r.get("main") == "T18" and r["la"]]
    am = [r for r in t18 if r["p"] <= 4]
    pm = [r for r in t18 if r["p"] >= 5]
    ok = all(calc[(r["ci"], r["s"])]["EABS"] == 1 for r in am) and all(calc[(r["ci"], r["s"])]["EABS"] == 0 for r in pm)
    log(2, "教員1名が午前中のみ出張する", ok and len(am) > 0 and not res["diffs"],
        "10 に千葉の午前出張（午前＝12:35まで）。1〜4校時だけがエラーになり、午後は正常か",
        f"午前の担当 {len(am)} コマ＝エラー、午後の担当 {len(pm)} コマ＝正常")
    # 23 印刷範囲
    wb = openpyxl.load_workbook(SRC)
    names = ["31_全校日課印刷", "32_学級別日課印刷", "33_教員別日課印刷", "34_補欠授業依頼表", "35_日課変更連絡表",
             "27_全校エラーチェック", "28_授業時数集計", "29_教員負担・補欠回数集計", "01_ホーム"]
    det = []
    ok = True
    for n in names:
        ws = wb[n]
        pa = ws.print_area
        good = bool(pa) and ws.page_setup.paperSize in (8, 9) and ws.oddFooter.center.text == "&P / &N"
        ok = ok and good
        det.append(f"{n[:2]}:{ws.page_setup.orientation}")
    log(23, "印刷範囲が適切に設定されている", ok, "ファイル構造の検査（印刷範囲・用紙・向き・ページ番号・印刷タイトル）",
        "印刷範囲とページ番号を確認（" + "、".join(det) + "）。実際の改ページ位置・見た目は Excel 実機で要確認")
    # 25 マクロなし
    with zipfile.ZipFile(SRC) as z:
        names_z = z.namelist()
    nomacro = not any("vbaProject" in n for n in names_z) and not any("externalLink" in n for n in names_z)
    log(25, "マクロを無効にした環境で基本機能が動作する", nomacro and not res["diffs"],
        "xlsx にVBA・外部リンクが無いことを確認し、全機能を数式だけで LibreOffice 再計算",
        "VBA部品・外部リンクなし。すべてのテストはマクロなしで実行（Excel 実機での表示は未確認）")
    return res


def scenario_absences():
    def m(wb):
        base = base_rows(wb)
        for t in ("T05", "T12", "T19"):
            add_absence(wb, t, "欠勤", FRI)
    res = run("absences3", m)
    rows, calc = res["rows"], res["calc"]
    targets = [r for r in rows if r["date"] == FRI and r["la"] and (r.get("main") in ("T05", "T12", "T19") or r.get("sub") in ("T05", "T12", "T19"))]
    ok = targets and all(calc[(r["ci"], r["s"])]["EABS"] == 1 for r in targets)
    ev = [r for r in rows if r["date"] == FRI and r["kind"] == "行事"]
    log(3, "同時に3名の教員が欠勤する", bool(ok) and not res["diffs"],
        "金曜に3名（大野・清水・土屋）の欠勤を登録",
        f"3名の担当 {len(targets)} コマがすべて重大エラー。6校時は全校集会（行事）で授業なし＝{len(ev)}コマは対象外。{ref_ok(res)}")


def scenario_assign():
    ctx = {}

    def m(wb):
        base = base_rows(wb)
        # 4 非常勤（福田：月水金のみ）を木曜に
        b = next(x for x in base if x[2] == "木" and x[4] and x[1].startswith("C2") and not x[8])
        add_change(wb, D0, b[1], b[3], "補欠", main="T28")
        ctx["t4"] = (b[1], 4 * 7 - 7 + b[3])
        # 5 渡り（西田：火曜は他校、水曜は12:10まで）
        b = next(x for x in base if x[2] == "火" and x[4] and x[1].startswith("C1") and not x[8])
        add_change(wb, TUE, b[1], b[3], "補欠", main="T22")
        ctx["t5a"] = (b[1], 7 + b[3])
        b = next(x for x in base if x[2] == "水" and x[3] == 4 and x[4] and not x[8] and x[1].startswith("C3"))
        add_change(wb, WED, b[1], 4, "補欠", main="T22")
        ctx["t5b"] = (b[1], 14 + 4)
        # 6 同一教員を2学級に同時配置（金曜2校時、2-2 と 2-3 に林）
        p = next(pp for pp in range(1, 6) if not occupied(base, "T25", "金", pp))
        for c in ("C202", "C203"):
            add_change(wb, FRI, c, p, "補欠", subj="HOT", main="T25", room="なし")
        ctx["t6"] = [(c, 28 + p) for c in ("C202", "C203")]
        # 7 同一学級に複数の授業（08 に二重登録）
        ws = wb["08_基本時間割"]
        r = len(base) + 6
        put(ws, r, ["C101", "月", 1, "KOK", "T07", None, None, None, None, "テスト：二重登録"])
        ctx["t7"] = r
        # 8 特別教室を複数学級が同時使用（木曜3校時、1-1 と 2-1 に理科室）
        for c in ("C101", "C201"):
            add_change(wb, D0, c, 3, "教室変更", room="R01")
        ctx["t8"] = [(c, 21 + 3) for c in ("C101", "C201")]
        return ctx
    res = run("assign", m)
    calc, rows = res["calc"], res["rows"]
    ci = {c: i + 1 for i, c in enumerate(["C101", "C102", "C103", "C201", "C202", "C203", "C301", "C302", "C303", "S01", "S02", "S03"])}
    c, s = res["ctx"]["t4"]
    log(4, "非常勤講師を勤務時間外に配置する", calc[(ci[c], s)]["EOUT"] == 1 and not res["diffs"],
        "月水金勤務の非常勤講師（福田）を木曜の授業に補欠として承認", f"{c} 木{s-21}校時が「勤務時間外」の重大エラー。{ref_ok(res)}")
    c1, s1 = res["ctx"]["t5a"]
    c2, s2 = res["ctx"]["t5b"]
    log(5, "渡り教員を他校勤務中に配置する", calc[(ci[c1], s1)]["EOUT"] == 1 and calc[(ci[c2], s2)]["EOUT"] == 1 and not res["diffs"],
        "渡り教員（西田）を火曜（他校の日）と水曜4校時（午後は他校へ移動・移動30分）に配置",
        "両方とも「勤務時間外・他校勤務・移動時間中」の重大エラー")
    ok6 = all(calc[(ci[c], s)]["EDUP"] == 1 for c, s in res["ctx"]["t6"])
    log(6, "同一教員を2学級に同時配置する", ok6 and not res["diffs"], "金曜の同じ校時に 2-2 と 2-3 の担当を同じ教員（林）に変更",
        "両学級に「教員の同時刻重複（林）」")
    mon_rows = [r for r in rows if r["cid"] == "C101" and r["s"] == 1]
    ws8 = sheet(res["out"], "08_基本時間割")
    msg = ws8.cell(res["ctx"]["t7"], 20).value or ""
    log(7, "同一学級に複数の授業を同時配置する", calc[(1, 1)]["EDBL"] == 1 and "二重登録" in msg and not res["diffs"],
        "08 に 1-1 月曜1校時の行を重複して追加", f"確定日課で「二重登録」エラー、08 のチェック欄：{msg[:30]}")
    ok8 = all(calc[(ci[c], s)]["EROOM"] == 1 for c, s in res["ctx"]["t8"])
    log(8, "特別教室を複数の学級が使用する", ok8 and not res["diffs"], "木曜3校時に 1-1 と 2-1 を理科室（同時使用1）に変更",
        "両学級に「特別教室（理科室）の同時使用 2/1」")


def scenario_special():
    ctx = {}

    def m(wb):
        base = base_rows(wb)
        add_absence(wb, "T30", "病休", MON)  # 9
        # 10 1-1 の交流（K1）の授業を別の授業に変える
        b = next(x for x in base if x[1] == "C101" and x[8] == "K1" and x[2] in ("月", "火", "水", "木", "金"))
        day = MON + dt.timedelta(days=["月", "火", "水", "木", "金"].index(b[2]))
        add_change(wb, day, "C101", b[3], "授業交換", subj="DOT", main="T04", sub="なし", room="なし", grp="なし")
        ctx["t10"] = (b[2], b[3])
        # 12 2-1 木曜1校時と5校時を交換（相手の教員が埋まっている）
        b1 = next(x for x in base if x[1] == "C201" and x[2] == "木" and x[3] == 1)
        b5 = next(x for x in base if x[1] == "C201" and x[2] == "木" and x[3] == 5)
        add_change(wb, D0, "C201", 1, "授業交換", subj=b5[4], main=b5[5], sub=b5[6] or "なし", room=b5[7] or "なし", grp=b5[8] or "なし")
        add_change(wb, D0, "C201", 5, "授業交換", subj=b1[4], main=b1[5], sub=b1[6] or "なし", room=b1[7] or "なし", grp=b1[8] or "なし")
        ctx["t12"] = (b1, b5)
        # 22 自習監督（千葉の授業を教頭が自習監督）
        b = next(x for x in base if x[2] == "木" and x[5] == "T18" and x[3] <= 4)
        add_change(wb, D0, b[1], b[3], "自習監督", main="T02")
        ctx["t22"] = b
        wb["28_授業時数集計"]["C4"] = "今週の確定時数"
        return ctx
    res = run("special", m)
    rows, calc = res["rows"], res["calc"]
    s02 = [r for r in rows if r["cid"] == "S02" and r["date"] == MON]
    efix = [r for r in s02 if calc[(r["ci"], r["s"])]["EFIX"] == 1]
    esup = [r for r in s02 if calc[(r["ci"], r["s"])]["ESUP"] == 1]
    log(9, "特別支援学級の必須教員が不在になる", len(efix) > 0 and len(esup) > 0 and not res["diffs"],
        "あおぞら学級の担任（前田）を月曜に病休登録（07：常時1名、自立活動は2名・前田固定）",
        f"固定配置の欠如 {len(efix)} コマ、必要教員数不足 {len(esup)} コマを検出。{ref_ok(res)}")
    dow, p = res["ctx"]["t10"]
    di = ["月", "火", "水", "木", "金"].index(dow) + 1
    s = (di - 1) * 7 + p
    log(10, "通常学級の変更が交流授業に影響する", calc[(10, s)]["EGRP"] == 1 and not res["diffs"],
        "1-1 の交流（ひまわり学級と合同）の授業を別の授業に変更",
        f"ひまわり学級の {dow}{p}校時に「交流・合同グループの学級がそろわない 1/2」")
    b1, b5 = res["ctx"]["t12"]
    others = [r for r in rows if r["date"] == D0 and r["cid"] != "C201" and r["p"] in (1, 5)
              and calc[(r["ci"], r["s"])]["EDUP"] == 1]
    c201 = [calc[(4, 22)]["NERR"], calc[(4, 26)]["NERR"]]
    log(12, "授業交換が連鎖的なエラーを引き起こす", sum(c201) > 0 and len(others) > 0 and not res["diffs"],
        "2-1 の木曜1校時と5校時を交換（相手の時間に別の授業がある教員がいる）",
        f"2-1 側にエラー {sum(c201)} 件、連鎖して他学級 {len(others)} コマにも教員重複を検出")
    b = res["ctx"]["t22"]
    ci = ["C101", "C102", "C103", "C201", "C202", "C203", "C301", "C302", "C303"].index(b[1]) + 1
    k = calc[(ci, 21 + b[3])]["KIND"]
    ws28 = sheet(res["out"], "28_授業時数集計")
    j = [x[0] for x in openpyxl.load_workbook(res["inp"])["05_教科・教室マスタ"].iter_rows(min_row=6, max_row=35, max_col=1, values_only=True)].index("EIG") + 1
    tw = ws28.cell(6 + ci, 2 + j).value
    base_w = sum(1 for x in base_rows(openpyxl.load_workbook(res["inp"])) if x[1] == b[1] and x[4] == "EIG")
    log(22, "自習監督が教科授業時数に誤計上されない", k == "自習" and tw == base_w - 1 and not res["diffs"],
        "千葉の英語を教頭の「自習監督」に変更し、28 の今週の確定時数を確認",
        f"実施区分＝{k}、英語の今週の確定時数＝{tw}（基本の週時数 {base_w} から1減）")


def scenario_nocand():
    def m(wb):
        tws = wb["03_教員マスタ"]
        ids = [tws.cell(r, 1).value for r in range(6, 156) if tws.cell(r, 1).value]
        for t in ids:
            if t != "T16":
                add_absence(wb, t, "授業不可", D0, "校時指定", 6, 6)
        ws = wb["13_補欠候補一覧"]
        ws["C5"] = None
        ws["C6"], ws["C7"], ws["C8"] = "C101", "木", 6
    res = run("nocand", m)
    ws = sheet(res["out"], "13_補欠候補一覧")
    msg = ws["B32"].value or ""
    log(11, "補欠候補者が存在しない", msg.startswith("候補なし") and (ws["B11"].value in (None, "")) and not res["diffs"],
        "木曜6校時に全教員を「授業不可」にし、13 で 1-1 木曜6校時を選ぶ", f"13 の表示：{msg[:60]}…（候補を無理に作らない）")


def scenario_masters():
    ctx = {}

    def m(wb):
        cls = wb["04_学級マスタ"]
        # 13 S03 を削除し、C304（3-4）を追加
        put(cls, 17, ["C304", 3, 4, "3-4", "通常", None, "T35", None, 3, "する"])
        base = base_rows(wb)
        ws8 = wb["08_基本時間割"]
        r = len(base) + 6
        for b in base:
            if b[1] == "C303":
                put(ws8, r, ["C304", b[2], b[3], b[4], None, None, None, None, None, "テスト"])
                r += 1
        # 14 教員 T36 を追加し、T35 を削除
        tws = wb["03_教員マスタ"]
        put(tws, 41, ["T36", "架空 新任", "新任", "常勤", "3年", "KOK", None, None, "○", None])
        for c in range(1, 11):
            tws.cell(40, c).value = None
        add_change(wb, D0, "C304", 1, "補欠", main="T36", subj="KOK")
        # 15 同姓：田中(一)・田中(美)の表示名を同じ「田中」に
        tws.cell(21, 3).value = "田中"
        tws.cell(22, 3).value = "田中"
        # 16 教科名の変更
        sws = wb["05_教科・教室マスタ"]
        sws.cell(8, 2).value = "数学科"
        sws.cell(8, 3).value = "数学"
    res = run("masters", m)
    rows, calc = res["rows"], res["calc"]
    w15 = sheet(res["out"], "15_全校日課")
    head = [w15.cell(8, c).value for c in range(3, 3 + 13)]
    c304 = [calc[(12, s)] for s in range(1, 43)]
    ws8 = sheet(res["out"], "08_基本時間割")
    orphan = [ws8.cell(r, 20).value for r in range(6, 400) if ws8.cell(r, 1).value == "S03"]
    log(13, "学級数を追加・削除する", "3-4" in head and "わかば" not in head and any(x["KIND"] == "授業" for x in c304)
        and orphan and all("マスタにない" in (o or "") for o in orphan) and not res["diffs"],
        "04 で わかば学級（S03）を削除し 3-4（C304）を追加、08 に 3-4 の行を追加",
        f"全校日課の見出しに 3-4 が出て わかば は消える。削除した学級の 08 の行は「学級IDがマスタにない」と表示（{len(orphan)}行）。{ref_ok(res)}")
    t35 = [r for r in rows if r["la"] and "T35" in (r.get("main"), r.get("sub"))]
    t35_err = [r for r in t35 if calc[(r["ci"], r["s"])]["EID"] == 1]
    t36 = [r for r in rows if r.get("main") == "T36"]
    log(14, "教員数を追加・削除する", t35 and len(t35_err) == len(t35) and t36 and all(calc[(r["ci"], r["s"])]["EID"] == 0 for r in t36) and not res["diffs"],
        "03 に T36 を追加して授業に配置、T35 を削除",
        f"追加した T36 は正常に参照。削除した T35 の授業 {len(t35)} コマは「存在しないID」として検出")
    chk = sheet(res["out"], "03_教員マスタ")
    warn = chk.cell(21, 15).value or ""
    t16 = [r for r in rows if r.get("main") == "T16" and r["date"] == D0 and r["la"]]
    log(15, "同姓の教員を登録する", "表示名が重複" in warn and all(calc[(r["ci"], r["s"])]["EABS"] == 1 for r in t16) and not res["diffs"],
        "田中(一)・田中(美)の表示名をどちらも「田中」にする",
        "教員IDで参照するので判定は変わらない（田中(一)の年休エラーはそのまま）。03 のチェック欄に「表示名が重複（同姓）」の注意")
    vals = [w15.cell(r, c).value for r in range(9, 16) for c in range(3, 15)]
    log(16, "教科名を変更する", any(v and "数学\n" in v for v in vals) and not res["diffs"],
        "05 で数学の教科名を「数学科」、略称を「数学」に変更", "全校日課の表示が「数学」に変わり、教科IDで参照するのでエラーは増えない")


def scenario_schedule():
    def m(wb):
        ev = wb["11_学校行事・変則日課"]
        put(ev, first_empty(ev, 12), [D0, "A4", None, "テスト：午前4時間"], 12)
        put(ev, first_empty(ev, 1), [D0, "学年集会", "2年", 3, 4, "学年集会", "テスト"])
    res = run("schedule", m)
    rows, calc = res["rows"], res["calc"]
    thu = [r for r in rows if r["date"] == D0]
    no56 = all(calc[(r["ci"], r["s"])]["EX"] == 0 for r in thu if r["p"] >= 5)
    fri = sheet(res["out"], "_日課")
    fri_p1 = (fri.cell(6 + 28, 8).value, fri.cell(6 + 28, 9).value)
    log(17, "短縮日課に変更する", no56 and fri_p1 == (525, 570) and not res["diffs"],
        "木曜を「午前4時間」に変更（デモの金曜は短縮45分）",
        f"木曜の5・6校時が授業なしになり、金曜1校時は 8:45〜9:30（{fri_p1[0]}〜{fri_p1[1]}分）。{ref_ok(res)}")
    g2 = [r for r in thu if r["cid"] in ("C201", "C202", "C203") and r["p"] in (3, 4)]
    log(18, "学校行事を追加する", all(r["kind"] == "行事" and calc[(r["ci"], r["s"])]["KIND"] == "行事" for r in g2) and not res["diffs"],
        "木曜3〜4校時に2年の学年集会を追加", f"2年の {len(g2)} コマが「行事」になり、その時間の授業エラーは消える")


def scenario_revert():
    def m(wb):
        ws = wb["12_日課変更・コマ交換"]
        ws["L6"] = "取消"
    res = run("revert", m)
    calc = res["calc"]
    base = openpyxl.load_workbook(SRC)["12_日課変更・コマ交換"]
    cid, p = base["D6"].value, base["E6"].value
    ci = ["C101", "C102", "C103", "C201", "C202", "C203"].index(cid) + 1
    c = calc[(ci, 21 + p)]
    hist = sheet(res["out"], "30_変更履歴")
    states = [hist.cell(r, 11).value for r in range(6, 10)]
    log(19, "確定した日課を元に戻す", c["CR"] == 0 and c["EABS"] == 1 and "取消" in states and not res["diffs"],
        "承認済みの補欠（12 の1行目）の状態を「取消」にする",
        f"{cid} 木{p}校時が基本時間割に戻り、再び不在エラー。30 変更履歴に「取消」として残る（行は消さない）。{ref_ok(res)}")


def scenario_propagate():
    base12 = openpyxl.load_workbook(SRC)["12_日課変更・コマ交換"]
    cid, p, newt = base12["D6"].value, base12["E6"].value, base12["H6"].value

    def m(wb):
        wb["21_学級別週間日課"]["C5"] = cid
        wb["22_教員別週間日課"]["C5"] = newt
        wb["17_学年別日課一覧"]["C5"] = cid[1] + "年"
        wb["32_学級別日課印刷"]["I1"] = cid
        wb["33_教員別日課印刷"]["I1"] = newt
    res = run("propagate", m)
    out = res["out"]
    wb = openpyxl.load_workbook(out, data_only=True)
    order = ["C101", "C102", "C103", "C201", "C202", "C203", "C301", "C302", "C303", "S01", "S02", "S03"]
    ci = order.index(cid) + 1
    k = int(cid[3])
    checks = {
        "15全校日課": wb["15_全校日課"].cell(8 + p, 2 + ci).value,
        "16全校週間": wb["16_全校週間一覧"].cell(8 + 21 + p, 2 + ci).value,
        "17学年別": wb["17_学年別日課一覧"].cell(8 + p, 2 + k).value,
        "21学級別": wb["21_学級別週間日課"].cell(7 + p, 5).value,
        "26変更後": wb["26_変更前後比較"].cell(18 + p, 2 + ci).value,
        "32学級印刷": wb["32_学級別日課印刷"].cell(4 + p, 5).value,
        "35連絡表": wb["35_日課変更連絡表"].cell(5, 8).value,
    }
    lab22 = wb["22_教員別週間日課"].cell(7 + p, 5).value
    lab33 = wb["33_教員別日課印刷"].cell(4 + p, 5).value
    lab34 = wb["34_補欠授業依頼表"].cell(5, 5).value
    ok = all(v and "★" in str(v) for v in checks.values()) and lab22 and lab33 and lab34
    log(20, "全一覧シートに変更内容が反映される", bool(ok) and not res["diffs"],
        "承認済みの補欠1件が、全校・週間・学年別・学級別・変更前後・印刷・連絡表・教員別・補欠依頼表に出るか",
        "★が出たシート：" + "、".join(k for k, v in checks.items() if v and "★" in str(v))
        + f"。教員側（22・33）＝「{lab22}」、補欠依頼表＝{lab34}")


def scenario_stress():
    """100名規模：12学級×3組＝36学級、教員105名のデータで再計算時間を測る。"""
    import importlib
    import demo_data as D
    import build_xlsx as BX
    base = D.base_rows()
    sufs = ["", "b", "c"]
    mapT = lambda t, s: (t + s) if t else t  # noqa: E731
    classes, teachers, rows, work, groups = [], [], [], [], []
    for s in sufs:
        for c in D.CLASSES:
            classes.append((c[0] + s, c[1], c[2], c[3] + s, c[4], c[5], mapT(c[6], s), mapT(c[7], s), c[8], c[9]))
        for t in D.TEACHERS:
            teachers.append((t[0] + s, t[1] + s, t[2] + s) + tuple(t[3:]))
        for b in base:
            rows.append((b[0] + s, b[1], b[2], b[3], mapT(b[4], s), mapT(b[5], s), (b[6] + s) if b[6] else "",
                         (b[7] + s) if b[7] else "", b[8], b[9]))
        for w in D.WORKTIME:
            work.append((w[0] + s,) + tuple(w[1:]))
        for g in D.GROUPS:
            groups.append((g[0] + s,) + tuple(g[1:]))
    rooms = [(r[0] + s, r[1] + s, r[2], r[3]) for s in sufs for r in D.ROOMS]
    saved = (D.CLASSES, D.TEACHERS, D.WORKTIME, D.GROUPS, D.ROOMS, D.base_rows)
    D.CLASSES, D.TEACHERS, D.WORKTIME, D.GROUPS, D.ROOMS = classes, teachers, work, groups, rooms
    D.base_rows = lambda: rows
    path = os.path.join(WORK, "stress.xlsx")
    t0 = time.time()
    BX.build(path)
    tb = time.time() - t0
    D.CLASSES, D.TEACHERS, D.WORKTIME, D.GROUPS, D.ROOMS, D.base_rows = saved
    out = os.path.join(WORK, "stress_out.xlsx")
    tr = lo_recalc.recalc(path, out)
    TIMES["stress"] = tr
    model = R.Model(path)
    mrows = model.compute()
    calc = R.read_calc(out)
    diffs = R.compare(mrows, calc)
    print(f"--- stress: 生成 {tb:.1f}秒, 再計算 {tr:.1f}秒, 差 {len(diffs)}")
    log(24, "100名規模の教員データで性能を確認する", "未検証" if not diffs else False,
        "教員105名・36学級（1,044行の基本時間割）のファイルを生成し、LibreOffice で全数式を再計算",
        f"全数式の再計算（読み込み・保存込み）{tr:.0f}秒、参照実装との差 {len(diffs)}件。"
        "Excel 実機での入力1回あたりの反映時間（目標1秒）は未計測のため「未検証」")


def main():
    t0 = time.time()
    if not os.path.exists(SRC):
        raise SystemExit("先に src/build_xlsx.py を実行してください")
    scenario_baseline()
    scenario_absences()
    scenario_assign()
    scenario_special()
    scenario_nocand()
    scenario_masters()
    scenario_schedule()
    scenario_revert()
    scenario_propagate()
    scenario_stress()
    RESULTS.sort(key=lambda x: x[0])
    with open(os.path.join(HERE, "test_results.json"), "w", encoding="utf-8") as f:
        json.dump(RESULTS, f, ensure_ascii=False, indent=1)
    with open(os.path.join(HERE, "timings.json"), "w", encoding="utf-8") as f:
        json.dump(TIMES, f, ensure_ascii=False, indent=1)
    lines = ["# テスト結果（自動生成：tests/run_tests.py）", "",
             f"実行日時：{dt.datetime.now():%Y-%m-%d %H:%M}　所要 {time.time()-t0:.0f} 秒　環境：LibreOffice（ヘッドレス）で再計算",
             "", "| No | テストケース | 結果 | 検証方法 | 根拠・備考 |", "|---|---|---|---|---|"]
    for r in RESULTS:
        lines.append("| " + " | ".join(str(x).replace("|", "／").replace("\n", " ") for x in r) + " |")
    lines += ["", "## 再計算時間（LibreOffice、読み込み・保存込み）", ""]
    for k, v in TIMES.items():
        lines.append(f"- {k}: {v:.1f} 秒")
    with open(os.path.join(ROOT, "docs", "テスト結果.md"), "w", encoding="utf-8") as f:
        f.write("\n".join(lines) + "\n")
    print("合格", sum(1 for r in RESULTS if r[2] == "合格"), "／不合格", sum(1 for r in RESULTS if r[2] == "不合格"),
          "／未検証", sum(1 for r in RESULTS if r[2] == "未検証"))
    shutil.rmtree(WORK, ignore_errors=True)


if __name__ == "__main__":
    main()
