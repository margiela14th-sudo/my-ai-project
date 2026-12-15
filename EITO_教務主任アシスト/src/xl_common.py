"""共通：容量・スタイル・名前付き範囲・数式テンプレートの補助関数。"""
from __future__ import annotations

import re

from openpyxl.formatting.rule import FormulaRule
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from openpyxl.workbook.defined_name import DefinedName
from openpyxl.worksheet.datavalidation import DataValidation

# ------------------------------------------------------------------ 容量（上限行数）
NT = 150     # 教員
NC = 40      # 学級
NS = 30      # 教科
NR = 30      # 教室
NB = 1800    # 基本時間割の行
NCH = 500    # 日課変更
NAB = 400    # 不在・校務
NWC = 200    # 勤務条件
NEV = 200    # 学校行事
NDP = 200    # 日付別日課
NPT = 120    # 日課パターン行
NSP = 200    # 特別支援条件
NG = 60      # グループ
NLOG = 20000 # 授業実績
NDAY = 6     # 曜日（月〜土）
NPER = 7     # 校時
NSLOT = NDAY * NPER   # 42
NCALC = NC * NSLOT    # 1680
FIRST = 6    # 入力表のデータ開始行（5行目が見出し）

DOWS = ["月", "火", "水", "木", "金", "土"]

# ------------------------------------------------------------------ 色・フォント
NAVY = "1F3864"
NAVY2 = "2F5597"
GOLD = "C9A227"
GOLD_L = "F3E7B8"
GRAY_L = "F2F2F2"
GRAY_M = "D9D9D9"
GRAY_D = "7F7F7F"
WHITE = "FFFFFF"
GREEN_L = "E2F0D9"
BLUE_L = "DDEBF7"
RED_L = "F8CBAD"
RED = "C00000"
ORANGE_L = "FCE4D6"
YELLOW_L = "FFF2CC"
PURPLE_L = "E4DFEC"
FONT = "BIZ UDPゴシック"

TAB = {"A": NAVY, "B": "2E75B6", "C": "548235", "D": "C55A11", "E": "7030A0", "F": GOLD, "Z": GRAY_D}


def fill(c):
    return PatternFill("solid", start_color=c, end_color=c)


def font(size=10, bold=False, color="000000", italic=False):
    return Font(name=FONT, size=size, bold=bold, color=color, italic=italic)


THIN = Side(style="thin", color="BFBFBF")
MED = Side(style="medium", color=NAVY)
BORDER = Border(left=THIN, right=THIN, top=THIN, bottom=THIN)
CENTER = Alignment(horizontal="center", vertical="center", wrap_text=True)
LEFT = Alignment(horizontal="left", vertical="center", wrap_text=True)
LEFT_TOP = Alignment(horizontal="left", vertical="top", wrap_text=True)

CL = get_column_letter


def qs(name):
    """シート名を数式用に引用する。"""
    return "'" + name.replace("'", "''") + "'"


def rng(sheet, col, r1, r2=None, col2=None):
    col2 = col2 or col
    r2 = r2 or r1
    return f"{qs(sheet)}!${col}${r1}:${col2}${r2}"


def define(wb, name, ref):
    wb.defined_names[name] = DefinedName(name, attr_text=ref)


# ------------------------------------------------------------------ 数式テンプレート
_TOK = re.compile(r"\[\[(\w+)(?::(\w+))?\]\]")


def render(tpl, colmap, r, first=FIRST):
    """[[COL]] -> 同じ行のセル, [[COL:prev]] -> 1行上, [[COL:above]] -> 見出し行から1行上までの範囲,
    [[COL:next]] -> 1行下"""
    def sub(m):
        c = colmap[m.group(1)]
        k = m.group(2)
        if k is None:
            return f"{c}{r}"
        if k == "prev":
            return f"{c}{r-1}"
        if k == "next":
            return f"{c}{r+1}"
        if k == "above":
            return f"${c}${first-1}:{c}{r-1}"
        if k == "col":
            return c
        raise ValueError(k)
    return _TOK.sub(sub, tpl)


# ------------------------------------------------------------------ シートの体裁
def title(ws, text, sub="", group="A", width_cols=12, home=True):
    ws.sheet_properties.tabColor = TAB[group]
    ws.sheet_view.showGridLines = False
    ws["A1"] = text
    ws["A1"].font = Font(name=FONT, size=16, bold=True, color=WHITE)
    for c in range(1, width_cols + 1):
        ws.cell(1, c).fill = fill(NAVY)
        ws.cell(2, c).fill = fill(GOLD_L)
    ws.row_dimensions[1].height = 30
    ws["A2"] = sub
    ws["A2"].font = font(10, color="404040")
    ws["A2"].alignment = Alignment(vertical="center")
    if home and ws.title != "01_ホーム":
        ws["A3"] = '=HYPERLINK("#\'01_ホーム\'!A1","◀ ホームへ戻る")'
        ws["A3"].font = font(10, True, NAVY2)


def header_row(ws, row, headers, start_col=1, calc_from=None, height=32):
    """見出し。calc_from 以降の列は計算列（灰色）として塗る。"""
    for i, h in enumerate(headers):
        c = ws.cell(row, start_col + i, h)
        is_calc = calc_from is not None and (start_col + i) >= calc_from
        c.fill = fill(GRAY_D if is_calc else NAVY)
        c.font = font(10, True, WHITE)
        c.alignment = CENTER
        c.border = BORDER
    ws.row_dimensions[row].height = height


def style_range(ws, r1, r2, c1, c2, calc=False, align=CENTER, size=10, border=True):
    f = fill(GRAY_L) if calc else None
    for r in range(r1, r2 + 1):
        for c in range(c1, c2 + 1):
            cell = ws.cell(r, c)
            cell.font = font(size, color="595959" if calc else "000000")
            cell.alignment = align
            if border:
                cell.border = BORDER
            if f:
                cell.fill = f


def widths(ws, spec):
    for col, w in spec.items():
        ws.column_dimensions[col].width = w


def list_validation(ws, ref, formula, prompt=None, allow_blank=True):
    dv = DataValidation(type="list", formula1=formula, allow_blank=allow_blank, showDropDown=False)
    dv.error = "一覧から選んでください（マスタに登録されている値）。"
    dv.errorTitle = "入力値の確認"
    dv.showErrorMessage = True
    if prompt:
        dv.prompt = prompt
        dv.showInputMessage = True
    ws.add_data_validation(dv)
    dv.add(ref)
    return dv


def legend(ws, row, col=1):
    items = [("入力セル", WHITE, NAVY), ("計算セル（触らない）", GRAY_L, GRAY_D)]
    ws.cell(row, col, "凡例：").font = font(9, True)
    for i, (t, f, h) in enumerate(items):
        c = ws.cell(row, col + 1 + i * 2, t)
        c.fill = fill(f)
        c.font = font(9)
        c.border = BORDER
        c.alignment = CENTER


def status_cf(ws, ref, first_cell):
    """表示用グリッドの状態色（記号＋色。色だけに頼らない）。"""
    f = first_cell
    rules = [
        (f'LEFT({f},1)="✖"', RED_L, RED, True),
        (f'LEFT({f},1)="★"', YELLOW_L, "7F6000", True),
        (f'LEFT({f},1)="△"', ORANGE_L, "843C0C", False),
        (f'LEFT({f},1)="◆"', PURPLE_L, "3F3151", False),
        (f'LEFT({f},1)="—"', GRAY_M, GRAY_D, False),
        (f'{f}="空き"', BLUE_L, "1F4E79", False),
        (f'LEFT({f},1)="×"', GRAY_M, "404040", True),
        (f'LEFT({f},1)="－"', GRAY_M, GRAY_D, False),
        (f'LEFT({f},1)="◇"', GRAY_L, "404040", False),
        (f'LEFT({f},2)="自習"', YELLOW_L, "7F6000", False),
        (f'LEN({f})>0', GREEN_L, "000000", False),
    ]
    for formula, bg, fg, bold in rules:
        ws.conditional_formatting.add(
            ref, FormulaRule(formula=[formula], fill=fill(bg), font=Font(name=FONT, color=fg, bold=bold), stopIfTrue=True))


def protect_view(ws, unlocked_cells=()):
    from openpyxl.styles import Protection
    for ref in unlocked_cells:
        ws[ref].protection = Protection(locked=False)
    ws.protection.sheet = True
    ws.protection.formatCells = False
    ws.protection.formatColumns = False
    ws.protection.formatRows = False
    ws.protection.selectLockedCells = False
    ws.protection.selectUnlockedCells = False
    ws.protection.autoFilter = False
    ws.protection.sort = False


def selector(ws, ref, value, label_ref=None, label=None):
    if label_ref:
        ws[label_ref] = label
        ws[label_ref].font = font(10, True, NAVY)
        ws[label_ref].alignment = Alignment(horizontal="right", vertical="center")
    c = ws[ref]
    c.value = value
    c.fill = fill(YELLOW_L)
    c.font = font(11, True)
    c.border = Border(left=MED, right=MED, top=MED, bottom=MED)
    c.alignment = CENTER


def print_setup(ws, area, landscape=True, paper="A4", title_rows=None, fit_width=1):
    ws.print_area = area
    ws.page_setup.orientation = "landscape" if landscape else "portrait"
    ws.page_setup.paperSize = ws.PAPERSIZE_A3 if paper == "A3" else ws.PAPERSIZE_A4
    ws.sheet_properties.pageSetUpPr.fitToPage = True
    ws.page_setup.fitToWidth = fit_width
    ws.page_setup.fitToHeight = 0
    ws.page_margins.left = ws.page_margins.right = 0.4
    ws.page_margins.top = 0.6
    ws.page_margins.bottom = 0.6
    ws.print_options.horizontalCentered = True
    if title_rows:
        ws.print_title_rows = title_rows
    ws.oddHeader.left.text = "EITO 教務主任アシスト"
    ws.oddHeader.left.size = 8
    ws.oddHeader.right.text = "印刷 &D &T"
    ws.oddHeader.right.size = 8
    ws.oddFooter.center.text = "&P / &N"
    ws.oddFooter.center.size = 8
