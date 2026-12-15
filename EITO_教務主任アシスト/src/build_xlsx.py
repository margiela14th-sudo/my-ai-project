"""EITO 教務主任アシスト（マクロ不要版 .xlsx）を生成する。

使い方:
    cd src && python3 build_xlsx.py [出力パス]
生成後、tests/run_tests.py が LibreOffice で再計算して検証する。
"""
from __future__ import annotations

import datetime as dt
import json
import os
import sys

from openpyxl import Workbook

import demo_data as D
import build_inputs as BI
import build_engine as BE
import build_views as BV
import build_outputs as BO

VERSION = "v1.0.0（2026-12-15）"
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)


def demo_inputs(base):
    d0 = D.SCHOOL["対象日"]          # 2026-12-17（木）
    mon = d0 - dt.timedelta(days=d0.weekday())
    T = dt.time
    absences = [
        ("T16", "年休", d0, None, "終日", None, None, None, None, None, "（デモ）"),
        ("T18", "出張", d0, None, "午前", None, None, None, None, None, "（デモ）研修会"),
        ("T24", "時間休", d0, None, "時間指定", None, None, T(14, 0), T(16, 0), None, "（デモ）"),
        ("T29", "研修", d0 + dt.timedelta(days=1), None, "終日", None, None, None, None, None, "（デモ）"),
    ]
    for t, kind, dow, p1, p2, memo in D.WEEKLY_DUTIES:
        absences.append((t, kind, None, None, "校時指定", p1, p2, None, None, dow, memo))
    # 承認済みの補欠1件と案1件（田中(一)の木曜の授業）
    occ = set()
    for c, d, p, s, m, sub, room, g, lock, _ in base:
        if m:
            occ.add((m, d, p))
        if sub:
            occ.add((sub, d, p))
    lessons = [(c, p, s) for c, d, p, s, m, *_ in base if d == "木" and m == "T16"]
    lessons.sort(key=lambda x: x[1])
    changes = []
    now = dt.datetime(2026, 12, 16, 16, 30)
    if lessons:
        c, p, s = lessons[0]
        cand = [t for t in ("T15", "T17", "T11") if (t, "木", p) not in occ]
        if cand:
            changes.append((1, now, d0, c, p, "補欠", None, cand[0], None, None, None, "承認", None, "年休（内部用）",
                            "プリント学習の続き", "教務主任", None))
    if len(lessons) > 1:
        c, p, s = lessons[1]
        cand = [t for t in ("T15", "T17", "T11", "T02") if (t, "木", p) not in occ]
        if cand:
            changes.append((2, now, d0, c, p, "補欠" if cand[0] != "T02" else "自習監督", None, cand[0], None, None, None,
                            "案", "A", "年休（内部用）", "", "教務主任", None))
    events = [(d0 + dt.timedelta(days=1), "全校集会", "全校", 6, 6, "全校集会", "体育館")]
    date_patterns = [(d0 + dt.timedelta(days=1), "S6", None, "短縮日課（午後 職員研修）")]
    # 授業実績（デモ）：月〜水を確定済みとして基本時間割から作る
    logrows = []
    for k, dow in enumerate(["月", "火", "水"]):
        day = mon + dt.timedelta(days=k)
        for c, d, p, s, m, *_ in base:
            if d == dow and s:
                logrows.append((day, c, p, s, m, "授業", "", dt.datetime.combine(day, dt.time(17, 0))))
    return absences, changes, events, date_patterns, logrows


def load_tests():
    path = os.path.join(ROOT, "tests", "test_results.json")
    if os.path.exists(path):
        with open(path, encoding="utf-8") as f:
            return [tuple(x) for x in json.load(f)]
    return [(i, "（テスト未実行）", "未検証", "", "") for i in range(1, 26)]


def build(out_path):
    base = D.base_rows()
    absences, changes, events, date_patterns, logrows = demo_inputs(base)
    wb = Workbook()
    wb.remove(wb.active)
    BV.build_home(wb, D.SCHOOL["対象日"])
    BI.build_settings(wb)
    BI.build_teachers(wb)
    BI.build_classes(wb)
    BI.build_subjects(wb)
    BI.build_worktime(wb)
    BI.build_support(wb, base)
    BI.build_base(wb, base)
    BV.build_week_edit(wb)
    BI.build_absence(wb, absences)
    BI.build_events(wb, events, date_patterns)
    ws12 = BI.build_changes(wb, changes)
    BV.add_swap_tool(wb, ws12)
    BV.build_substitute(wb)
    BV.build_autofix(wb)
    BV.build_school_day(wb)
    BV.build_school_week(wb)
    BV.build_grade(wb)
    BV.build_subject_teachers(wb)
    BV.build_all_teachers_day(wb)
    BV.build_all_teachers_week(wb)
    BV.build_class_week(wb)
    BV.build_teacher_week(wb)
    BV.build_free(wb)
    BV.build_special(wb)
    BV.build_rooms(wb)
    BV.build_compare(wb)
    BV.build_errors(wb)
    BO.build_hours(wb)
    BO.build_load(wb)
    BO.build_history(wb)
    BO.build_print_school(wb)
    BO.build_print_class(wb)
    BO.build_print_teacher(wb)
    BO.build_print_substitute(wb)
    BO.build_print_changes(wb)
    BO.build_manual(wb)
    BO.build_needs(wb)
    BO.build_version(wb, VERSION, load_tests())
    BI.build_log(wb, logrows)
    BI.build_import(wb)
    BE.build_slots(wb)
    BE.build_calc(wb)
    BE.build_teacher_state(wb)
    # 24 特別支援日課一覧を表示順の位置へ（作成順の都合で後ろにあるため）
    order = [ws.title for ws in wb.worksheets]
    wb._sheets.sort(key=lambda ws: (ws.title.startswith("_"), ws.title))
    wb.active = 0
    wb.calculation.fullCalcOnLoad = True
    wb.save(out_path)
    return out_path


if __name__ == "__main__":
    out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, "output", "EITO_教務主任アシスト.xlsx")
    build(out)
    print("saved", out)
