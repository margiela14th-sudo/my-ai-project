"""表示・操作シート（01、09、13〜35）。すべて内部計算シートを参照するだけで、データを持たない。"""
from __future__ import annotations

from openpyxl.formatting.rule import CellIsRule, DataBarRule, FormulaRule
from openpyxl.styles import Alignment, Border, Font, Side
from openpyxl.worksheet.pagebreak import Break

from build_inputs import SH
from xl_common import *  # noqa: F401,F403

V = {
    "home": "01_ホーム", "sub": "13_補欠候補一覧", "fix": "14_自動修正提案", "day": "15_全校日課", "wk": "16_全校週間一覧",
    "gr": "17_学年別日課一覧", "subj": "18_教科別教員一覧", "tday": "19_全教員日課", "twk": "20_全教員週間一覧",
    "cwk": "21_学級別週間日課", "tw1": "22_教員別週間日課", "free": "23_空き教員一覧", "sp": "24_特別支援日課一覧",
    "room": "25_特別教室使用一覧", "cmp": "26_変更前後比較", "err": "27_全校エラーチェック", "hrs": "28_授業時数集計",
    "load": "29_教員負担・補欠回数集計", "hist": "30_変更履歴", "p_day": "31_全校日課印刷", "p_cls": "32_学級別日課印刷",
    "p_t": "33_教員別日課印刷", "p_sub": "34_補欠授業依頼表", "p_ch": "35_日課変更連絡表",
}

MODE_CHOOSE = ("CHOOSE({m},INDEX(X_D1,{r}),INDEX(X_D4,{r}),INDEX(X_D2,{r}),INDEX(X_D3,{r}),INDEX(X_DE,{r}),INDEX(X_DC,{r}))")
DATE_TXT = 'TEXT(S_DATE,"m月d日")&"（"&CHOOSE(WEEKDAY(S_DATE,2),"月","火","水","木","金","土","日")&"）"'


def nm(wb, name, sheet, cell):
    define(wb, name, f"{qs(sheet)}!${cell[0]}${cell[1:]}" if cell[1].isdigit() else f"{qs(sheet)}!{cell}")


def _abs(cell):
    import re
    m = re.match(r"([A-Z]+)(\d+)", cell)
    return f"${m.group(1)}${m.group(2)}"


def name_cell(wb, name, sheet, cell):
    define(wb, name, f"{qs(sheet)}!{_abs(cell)}")


def date_banner(ws, cell="C4"):
    ws[cell] = '="対象日：" & ' + DATE_TXT + ' & "　（日付は 01 ホームで変更）"'
    ws[cell].font = font(11, True, NAVY)


def mode_selector(wb, ws, cell, vname, default="教科＋教員名", lst="=MODE_LIST", label="表示モード"):
    col = cell[0]
    lab_cell = chr(ord(col) - 1) + cell[1:]
    selector(ws, cell, default, lab_cell, label)
    list_validation(ws, cell, lst)
    name_cell(wb, vname, ws.title, cell)


def grid_style(ws, r1, r2, c1, c2, h=44, size=10):
    for r in range(r1, r2 + 1):
        ws.row_dimensions[r].height = h
        for c in range(c1, c2 + 1):
            cell = ws.cell(r, c)
            cell.alignment = CENTER
            cell.border = BORDER
            cell.font = font(size)


def head_cells(ws, r, c1, c2, color=NAVY, fg=WHITE, size=10):
    for c in range(c1, c2 + 1):
        cell = ws.cell(r, c)
        cell.fill = fill(color)
        cell.font = font(size, True, fg)
        cell.alignment = CENTER
        cell.border = BORDER


# ====================================================================== 01 ホーム
def build_home(wb, demo_date):
    ws = wb.create_sheet(V["home"], 0)
    title(ws, "EITO 教務主任アシスト", "教務主任の仕事を、作業から判断へ。　― 毎朝、ここを開いて日付を確かめるだけで全校の状況が分かります。", "A", 14, home=False)
    ws["A1"].font = Font(name=FONT, size=20, bold=True, color=WHITE)
    ws["L1"] = "EITO"
    ws["L1"].font = Font(name=FONT, size=18, bold=True, color=GOLD)
    selector(ws, "C4", demo_date, "B4", "対象日付")
    ws["C4"].number_format = "yyyy/m/d(aaa)"
    from openpyxl.worksheet.datavalidation import DataValidation
    dv = DataValidation(type="date", operator="greaterThan", formula1="36526", allow_blank=False)
    dv.error = "日付を入力してください（例：2026/12/17）"
    ws.add_data_validation(dv)
    dv.add("C4")
    name_cell(wb, "S_DATE", ws.title, "C4")
    ws["D4"] = ('="時間割："&INDEX(D_DOWE,(MIN(S_DT,6)-1)*7+1)&"曜日の時間割　日課："&INDEX(D_PNAME,(MIN(S_DT,6)-1)*7+1)'
                '&IF(S_DT>S_DAYS,"　※授業日ではありません","")')
    ws["D4"].font = font(10, True, NAVY2)
    selector(ws, "C5", "なし", "B5", "案のプレビュー")
    list_validation(ws, "C5", "=PREV_LIST", "「案」の変更を試しに反映して表示する（承認するまで確定しない）")
    name_cell(wb, "S_PREVIEW", ws.title, "C5")
    ws["D5"] = '=IF(S_PREVIEW="なし","表示中：確定日課（承認済みの変更のみ）","表示中：案「"&S_PREVIEW&"」を含むプレビュー（未確定）")'
    ws["D5"].font = font(10, True, RED)
    ws["H4"] = "本日の行事"
    ws["H4"].font = font(10, True, NAVY)
    ws["I4"] = ('=IFERROR(INDEX(E_NAME,MATCH(S_DATE&"|1",E_DK,0)),"なし")&IFERROR("・"&INDEX(E_NAME,MATCH(S_DATE&"|2",E_DK,0)),"")'
                '&IFERROR("・"&INDEX(E_NAME,MATCH(S_DATE&"|3",E_DK,0)),"")')
    ws.merge_cells("I4:M4")
    ws["I4"].font = font(11, True)
    # KPI
    tiles = [
        ("本日の不在教員", "=SUM(ST_ABST)", "名"),
        ("要調整授業（当日）", "=COUNTIFS(X_DI,S_DT,X_SEV,1)", "コマ"),
        ("未解決エラー（当日）", "=SUMIFS(X_NERR,X_DI,S_DT)", "件"),
        ("警告（当日）", "=SUMIFS(X_NWARN,X_DI,S_DT)", "件"),
        ("変更済み授業（当日）", "=COUNTIFS(X_DI,S_DT,X_CHG,1)", "コマ"),
        ("補欠・自習監督（当日）", '=COUNTIFS(CH_D,S_DATE,CH_ST,"承認",CH_TYPE,"補欠")+COUNTIFS(CH_D,S_DATE,CH_ST,"承認",CH_TYPE,"自習監督")', "件"),
        ("勤務時間外の配置", "=COUNTIFS(X_DI,S_DT,X_EOUT,1)", "件"),
        ("特別支援の要確認", "=SUMIFS(X_ESUP,X_DI,S_DT)+SUMIFS(X_EFIX,X_DI,S_DT)+SUMIFS(X_EGRP,X_DI,S_DT)", "件"),
        ("今週の未解決エラー", "=SUM(X_NERR)", "件"),
        ("教員の警告（今週）", "=SUM(ST_WF)", "名"),
        ("基本時間割の問題", "=SUM(B_BAD)", "行"),
        ("日課の確定状況", ('=IF(COUNTIF(L_D,S_DATE)>0,"確定済み",IF(SUMIFS(X_NERR,X_DI,S_DT)=0,"確定できます","未確定"))'), ""),
    ]
    for k, (label, f, unit) in enumerate(tiles):
        row = 7 + (k // 6) * 3
        col = 2 + (k % 6) * 2
        ws.merge_cells(start_row=row, start_column=col, end_row=row, end_column=col + 1)
        ws.merge_cells(start_row=row + 1, start_column=col, end_row=row + 1, end_column=col + 1)
        c = ws.cell(row, col, label)
        c.fill = fill(NAVY)
        c.font = font(10, True, WHITE)
        c.alignment = CENTER
        v = ws.cell(row + 1, col, f)
        v.font = Font(name=FONT, size=22, bold=True, color=NAVY)
        v.alignment = CENTER
        v.fill = fill(WHITE)
        v.number_format = f'0"{unit}"' if unit else "@"
        for cc in (col, col + 1):
            ws.cell(row, cc).border = Border(top=Side("medium", color=GOLD), left=THIN, right=THIN)
            ws.cell(row + 1, cc).border = Border(bottom=Side("medium", color=GOLD), left=THIN, right=THIN)
        ws.row_dimensions[row + 1].height = 38
        ref = f"{CL(col)}{row+1}"
        if k in (1, 2, 6, 7, 8, 10):
            ws.conditional_formatting.add(ref, CellIsRule(operator="greaterThan", formula=["0"], fill=fill(RED_L),
                                                          font=Font(name=FONT, size=22, bold=True, color=RED)))
        if k == 11:
            ws.conditional_formatting.add(ref, FormulaRule(formula=[f'{ref}="未確定"'], fill=fill(RED_L),
                                                           font=Font(name=FONT, size=18, bold=True, color=RED)))
            ws.conditional_formatting.add(ref, FormulaRule(formula=[f'{ref}<>"未確定"'], fill=fill(GREEN_L),
                                                           font=Font(name=FONT, size=18, bold=True, color="375623")))
    # 操作ボタン
    ws["B14"] = "メイン操作"
    ws["B14"].font = font(12, True, NAVY)
    btns = [
        ("① 不在情報を登録する", SH["abs"]), ("② 全校日課を見る", V["day"]), ("③ 学年別日課を見る", V["gr"]),
        ("④ 教科別日課を見る", V["subj"]), ("⑤ 全教員の日課を見る", V["tday"]), ("⑥ 空き教員を探す", V["free"]),
        ("⑦ 全校エラーをチェック", V["err"]), ("⑧ 修正案を見る", V["fix"]), ("⑨ 変更前後を比較する", V["cmp"]),
        ("⑩ 変更を登録・承認する", SH["ch"]), ("⑪ 日課表を印刷する", V["p_day"]), ("⑫ 補欠候補を探す", V["sub"]),
    ]
    for k, (label, sheet) in enumerate(btns):
        row = 15 + (k // 6) * 2
        col = 2 + (k % 6) * 2
        ws.merge_cells(start_row=row, start_column=col, end_row=row, end_column=col + 1)
        c = ws.cell(row, col, f'=HYPERLINK("#{qs(sheet)}!A1","{label}")')
        c.fill = fill(GOLD_L)
        c.font = font(11, True, NAVY)
        c.alignment = CENTER
        for cc in (col, col + 1):
            ws.cell(row, cc).border = Border(left=Side("thin", color=GOLD), right=Side("thin", color=GOLD),
                                             top=Side("medium", color=GOLD), bottom=Side("medium", color=GOLD))
        ws.row_dimensions[row].height = 30
    ws["B19"] = "Pro版（.xlsm）では、ここにマクロのボタン（コマ交換・自動修正・日課の確定・PDF出力）が追加されます。"
    ws["B19"].font = font(9, color=GRAY_D)
    # 当日の重大エラー一覧
    ws["B21"] = "本日の要調整授業（重大エラー）　― 下の No を 13 補欠候補一覧に入れると候補が出ます（14 の No と共通ではありません。14 では一括の推奨案を表示）"
    ws["B21"].font = font(12, True, RED)
    heads = ["No", "校時", "学級", "教科", "担当", "理由", "", "", "", "推奨する解決方法", "", "", "移動"]
    for j, h in enumerate(heads):
        ws.cell(22, 2 + j, h)
    head_cells(ws, 22, 2, 14)
    ws.merge_cells("G22:J22")
    ws.merge_cells("K22:M22")
    for k in range(1, 21):
        r = 22 + k
        rr = f"IFERROR(MATCH({k},X_RANKD,0),0)"
        ws.cell(r, 2, f'=IF({rr}=0,"",{k})')
        ws.cell(r, 3, f'=IF($B{r}="","",INDEX(X_P,{rr})&"校時")')
        ws.cell(r, 4, f'=IF($B{r}="","",INDEX(X_CNAME,{rr}))')
        ws.cell(r, 5, f'=IF($B{r}="","",INDEX(X_SAB,{rr}))')
        ws.cell(r, 6, f'=IF($B{r}="","",INDEX(X_TT,{rr}))')
        ws.cell(r, 7, f'=IF($B{r}="","",INDEX(X_MSG,{rr}))')
        ws.merge_cells(start_row=r, start_column=7, end_row=r, end_column=10)
        ws.cell(r, 11, f'=IF($B{r}="","",INDEX(X_HINT,{rr}))')
        ws.merge_cells(start_row=r, start_column=11, end_row=r, end_column=13)
        ws.cell(r, 14, f'=IF($B{r}="","",HYPERLINK("#{qs(V["sub"])}!A1","補欠候補へ"))')
        for c in range(2, 15):
            cell = ws.cell(r, c)
            cell.border = BORDER
            cell.font = font(10)
            cell.alignment = LEFT if c in (7, 11) else CENTER
        ws.row_dimensions[r].height = 30
    ws["B44"] = '=IF(COUNTIFS(X_DI,S_DT,X_SEV,1)>20,"※ 21件目以降は 27 全校エラーチェックで確認してください。","")'
    ws["B44"].font = font(10, True, RED)
    widths(ws, {"A": 2, "B": 10, "C": 13, "D": 11, "E": 11, "F": 13, "G": 11, "H": 11, "I": 11, "J": 11, "K": 11,
                "L": 11, "M": 11, "N": 11})
    protect_view(ws, ["C4", "C5"])
    ws.sheet_view.zoomScale = 100
    print_setup(ws, "A1:N44", True)
    return ws


# ====================================================================== 15 全校日課
def build_school_day(wb):
    ws = wb.create_sheet(V["day"])
    title(ws, "15 全校日課", "全学級の1日を横に並べて比較します。✖重大エラー ★変更 △警告 ◆行事 —校時なし（色と記号の両方で表示）", "C", 20)
    date_banner(ws)
    mode_selector(wb, ws, "M4", "V15_MODE")
    ws["O4"] = "=MATCH(V15_MODE,MODE_LIST,0)"
    name_cell(wb, "V15_M", ws.title, "O4")
    ws["O4"].font = font(8, color=WHITE)
    c1, c2 = 3, 2 + NC
    for k in range(NC):
        c = c1 + k
        L = CL(c)
        ws.cell(6, c, k + 1).font = font(7, color="BFBFBF")
        ws.cell(7, c, f'=IF(INDEX(C_ID,{L}$6)="","",IF({L}$6=1,INDEX(C_GKEY,{L}$6),IF(INDEX(C_GKEY,{L}$6)=INDEX(C_GKEY,{L}$6-1),"",INDEX(C_GKEY,{L}$6))))')
        ws.cell(8, c, f'=IF(INDEX(C_ID,{L}$6)="","",INDEX(C_NAME,{L}$6))')
        ws.column_dimensions[L].width = 11
    head_cells(ws, 7, c1, c2, GOLD_L, NAVY)
    head_cells(ws, 8, c1, c2)
    ws["A8"] = "校時"
    ws["B8"] = "時刻"
    head_cells(ws, 8, 1, 2)
    for p in range(1, NPER + 1):
        r = 8 + p
        ws.cell(r, 1, p)
        ws.cell(r, 2, f'=IF(S_DT>6,"",IFERROR(TEXT(INDEX(D_ST,(S_DT-1)*7+A{r}),"h:mm")&"-"&TEXT(INDEX(D_ET,(S_DT-1)*7+A{r}),"h:mm"),""))')
        for k in range(NC):
            c = c1 + k
            L = CL(c)
            rr = f"(({L}$6-1)*{NSLOT}+(S_DT-1)*7+$A{r})"
            ws.cell(r, c, f'=IF(OR(S_DT>6,INDEX(C_ID,{L}$6)=""),"",{MODE_CHOOSE.format(m="V15_M", r=rr)})')
    grid_style(ws, 9, 15, 3, c2, 48)
    grid_style(ws, 9, 15, 1, 2, 48)
    head_cells(ws, 9, 1, 1)
    for r in range(9, 16):
        head_cells(ws, r, 1, 1)
    status_cf(ws, f"C9:{CL(c2)}15", "C9")
    # 特別支援学級の見出しを紫に
    ws.conditional_formatting.add(f"C8:{CL(c2)}8", FormulaRule(formula=['INDEX(C_GKEY,C$6)="特支"'], fill=fill("7030A0")))
    widths(ws, {"A": 5, "B": 11})
    ws.freeze_panes = "C9"
    # 確定日課リスト（実績転記用）
    r0 = 18
    ws.cell(r0, 1, "確定日課リスト（39 授業実績データへの転記用）：日課を確定したら、下の表の A〜H 列を「値」で 39 に貼り付けます（Pro版はボタン1つで自動）。")
    ws.cell(r0, 1).font = font(11, True, NAVY)
    heads = ["日付", "学級ID", "校時", "教科ID", "主担当ID", "区分", "変更あり", "確定日時"]
    header_row(ws, r0 + 1, heads)
    n = NC * NPER
    for k in range(n):
        r = r0 + 2 + k
        ci = k // NPER + 1
        p = k % NPER + 1
        rr = f"(({ci}-1)*{NSLOT}+(S_DT-1)*7+{p})"
        ok = f'OR(S_DT>6,INDEX(X_CID,{rr})="",INDEX(X_EX,{rr})=0)'
        ws.cell(r, 1, f'=IF({ok},"",S_DATE)').number_format = "yyyy/m/d"
        ws.cell(r, 2, f'=IF({ok},"",INDEX(X_CID,{rr}))')
        ws.cell(r, 3, f'=IF({ok},"",{p})')
        ws.cell(r, 4, f'=IF({ok},"",INDEX(X_SUBJ,{rr}))')
        ws.cell(r, 5, f'=IF({ok},"",INDEX(X_MAIN,{rr}))')
        ws.cell(r, 6, f'=IF({ok},"",INDEX(X_KIND,{rr}))')
        ws.cell(r, 7, f'=IF({ok},"",IF(INDEX(X_CHG,{rr})=1,"○",""))')
        ws.cell(r, 8, "")
    style_range(ws, r0 + 2, r0 + 1 + n, 1, 8, calc=True, size=9)
    protect_view(ws, ["M4"])
    return ws


# ====================================================================== 16 全校週間一覧
def build_school_week(wb):
    ws = wb.create_sheet(V["wk"])
    title(ws, "16 全校週間一覧", "全学級の1週間（対象日を含む週）を比較します。見出しは固定されているので、スクロールしても位置を見失いません。", "C", 20)
    ws["C4"] = '="対象週："&TEXT(S_WS,"m/d")&"〜"&TEXT(S_WS+S_DAYS-1,"m/d")'
    ws["C4"].font = font(11, True, NAVY)
    mode_selector(wb, ws, "M4", "V16_MODE", "教科のみ")
    ws["O4"] = "=MATCH(V16_MODE,MODE_LIST,0)"
    ws["O4"].font = font(8, color=WHITE)
    name_cell(wb, "V16_M", ws.title, "O4")
    c1, c2 = 3, 2 + NC
    for k in range(NC):
        c = c1 + k
        L = CL(c)
        ws.cell(6, c, k + 1).font = font(7, color="BFBFBF")
        ws.cell(7, c, f'=IF(INDEX(C_ID,{L}$6)="","",IF({L}$6=1,INDEX(C_GKEY,{L}$6),IF(INDEX(C_GKEY,{L}$6)=INDEX(C_GKEY,{L}$6-1),"",INDEX(C_GKEY,{L}$6))))')
        ws.cell(8, c, f'=IF(INDEX(C_ID,{L}$6)="","",INDEX(C_NAME,{L}$6))')
        ws.column_dimensions[L].width = 9
    head_cells(ws, 7, c1, c2, GOLD_L, NAVY)
    head_cells(ws, 8, c1, c2)
    ws["A8"] = "曜日"
    ws["B8"] = "校時"
    head_cells(ws, 8, 1, 2)
    for s in range(1, NSLOT + 1):
        r = 8 + s
        d = (s - 1) // NPER + 1
        p = (s - 1) % NPER + 1
        ws.cell(r, 1, f'=IF({d}>S_DAYS,"",IF({p}=1,INDEX(D_DOWA,{s})&" "&TEXT(INDEX(D_DATE,{s}),"m/d"),""))')
        ws.cell(r, 2, f'=IF({d}>S_DAYS,"",{p})')
        for k in range(NC):
            c = c1 + k
            L = CL(c)
            rr = f"(({L}$6-1)*{NSLOT}+{s})"
            ws.cell(r, c, f'=IF(OR({d}>S_DAYS,INDEX(C_ID,{L}$6)=""),"",{MODE_CHOOSE.format(m="V16_M", r=rr)})')
    grid_style(ws, 9, 8 + NSLOT, 1, c2, 20, 9)
    for s in range(1, NSLOT + 1):
        r = 8 + s
        head_cells(ws, r, 1, 2, GOLD_L, NAVY, 9)
        if (s - 1) % NPER == 0:
            for c in range(1, c2 + 1):
                ws.cell(r, c).border = Border(top=Side("medium", color=NAVY), left=THIN, right=THIN, bottom=THIN)
    status_cf(ws, f"C9:{CL(c2)}{8+NSLOT}", "C9")
    ws.conditional_formatting.add(f"C8:{CL(c2)}8", FormulaRule(formula=['INDEX(C_GKEY,C$6)="特支"'], fill=fill("7030A0")))
    widths(ws, {"A": 9, "B": 5})
    ws.freeze_panes = "C9"
    protect_view(ws, ["M4"])


# ====================================================================== 17 学年別 / 24 特別支援
def _grade_view(wb, sheet, title_text, sub, gsel_cell_value, fixed_grade=None, prefix="V17"):
    ws = wb.create_sheet(sheet)
    title(ws, title_text, sub, "C", 14)
    date_banner(ws)
    if fixed_grade is None:
        selector(ws, "C5", gsel_cell_value, "B5", "学年")
        list_validation(ws, "C5", "=GSEL_LIST")
        name_cell(wb, prefix + "_G", sheet, "C5")
        gref = prefix + "_G"
    else:
        ws["C5"] = fixed_grade
        name_cell(wb, prefix + "_G", sheet, "C5")
        gref = prefix + "_G"
    mode_selector(wb, ws, "H5", prefix + "_MODE")
    ws["J5"] = f"=MATCH({prefix}_MODE,MODE_LIST,0)"
    ws["J5"].font = font(8, color=WHITE)
    name_cell(wb, prefix + "_M", sheet, "J5")
    K = 10
    for k in range(K):
        c = 3 + k
        L = CL(c)
        ws.cell(6, c, f'=IFERROR(MATCH({gref}&"|"&{k+1},C_GK,0),0)').font = font(7, color="BFBFBF")
        ws.cell(8, c, f'=IF({L}$6=0,"",INDEX(C_NAME,{L}$6))')
        ws.column_dimensions[L].width = 13
    ws["A7"] = "■ 1日"
    ws["A7"].font = font(11, True, NAVY)
    ws["A8"] = "校時"
    ws["B8"] = "時刻"
    head_cells(ws, 8, 1, 2 + K)
    for p in range(1, NPER + 1):
        r = 8 + p
        ws.cell(r, 1, p)
        ws.cell(r, 2, f'=IF(S_DT>6,"",IFERROR(TEXT(INDEX(D_ST,(S_DT-1)*7+A{r}),"h:mm"),""))')
        for k in range(K):
            L = CL(3 + k)
            rr = f"(({L}$6-1)*{NSLOT}+(S_DT-1)*7+$A{r})"
            ws.cell(r, 3 + k, f'=IF(OR(S_DT>6,{L}$6=0),"",{MODE_CHOOSE.format(m=prefix + "_M", r=rr)})')
    grid_style(ws, 9, 15, 1, 2 + K, 46)
    for r in range(9, 16):
        head_cells(ws, r, 1, 1)
    status_cf(ws, f"C9:{CL(2+K)}15", "C9")
    r0 = 18
    ws.cell(r0, 1, "■ 1週間").font = font(11, True, NAVY)
    ws.cell(r0 + 1, 1, "曜日")
    ws.cell(r0 + 1, 2, "校時")
    for k in range(K):
        L = CL(3 + k)
        ws.cell(r0 + 1, 3 + k, f"={L}8")
    head_cells(ws, r0 + 1, 1, 2 + K)
    for s in range(1, NSLOT + 1):
        r = r0 + 1 + s
        d = (s - 1) // NPER + 1
        p = (s - 1) % NPER + 1
        ws.cell(r, 1, f'=IF({d}>S_DAYS,"",IF({p}=1,INDEX(D_DOWA,{s})&" "&TEXT(INDEX(D_DATE,{s}),"m/d"),""))')
        ws.cell(r, 2, f'=IF({d}>S_DAYS,"",{p})')
        for k in range(K):
            L = CL(3 + k)
            rr = f"(({L}$6-1)*{NSLOT}+{s})"
            ws.cell(r, 3 + k, f'=IF(OR({d}>S_DAYS,{L}$6=0),"",{MODE_CHOOSE.format(m=prefix + "_M", r=rr)})')
    grid_style(ws, r0 + 2, r0 + 1 + NSLOT, 1, 2 + K, 30, 9)
    for s in range(1, NSLOT + 1):
        head_cells(ws, r0 + 1 + s, 1, 2, GOLD_L, NAVY, 9)
    status_cf(ws, f"C{r0+2}:{CL(2+K)}{r0+1+NSLOT}", f"C{r0+2}")
    widths(ws, {"A": 9, "B": 7})
    ws.freeze_panes = "C9"
    return ws


def build_grade(wb):
    ws = _grade_view(wb, V["gr"], "17 学年別日課一覧", "学年を選ぶと、その学年の全学級を横に並べます（同学年の授業交換・学年行事の調整用）。", "1年")
    protect_view(ws, ["C5", "H5"])


def build_special(wb):
    ws = _grade_view(wb, V["sp"], "24 特別支援日課一覧",
                     "特別支援学級の日課と、07 の条件（必要教員数・固定配置）を満たしているかを表示します。交流先の通常学級の変更もここでエラーになります。",
                     "特支", fixed_grade="特支", prefix="V24")
    r0 = 18 + 2 + NSLOT + 2
    ws.cell(r0, 1, "■ 当日の配置人数（配置／必要）").font = font(11, True, NAVY)
    ws.cell(r0 + 1, 1, "校時")
    for k in range(10):
        ws.cell(r0 + 1, 3 + k, f"={CL(3+k)}8")
    head_cells(ws, r0 + 1, 1, 12)
    for p in range(1, NPER + 1):
        r = r0 + 1 + p
        ws.cell(r, 1, p)
        for k in range(10):
            L = CL(3 + k)
            rr = f"(({L}$6-1)*{NSLOT}+(S_DT-1)*7+{p})"
            ws.cell(r, 3 + k, (f'=IF(OR(S_DT>6,{L}$6=0),"",IF(INDEX(X_EX,{rr})=0,"—",IF(INDEX(X_REQ,{rr})=0,"",'
                               f'IF(INDEX(X_ESUP,{rr})+INDEX(X_EFIX,{rr})+INDEX(X_EGRP,{rr})>0,"✖","")'
                               f'&INDEX(X_HAVE,{rr})&"／"&INDEX(X_REQ,{rr})&"名")))'))
    grid_style(ws, r0 + 2, r0 + 1 + NPER, 1, 12, 22)
    status_cf(ws, f"C{r0+2}:L{r0+1+NPER}", f"C{r0+2}")
    protect_view(ws, ["H5"])


# ====================================================================== 18 教科別教員一覧
def build_subject_teachers(wb):
    ws = wb.create_sheet(V["subj"])
    title(ws, "18 教科別教員一覧", "教科を選ぶと、その教科を担当できる教員の1日・1週間を並べます。同教科での補欠・コマ交換の相手がすぐ分かります。", "C", 16)
    date_banner(ws)
    selector(ws, "C5", "数学", "B5", "教科")
    list_validation(ws, "C5", "=DL_SNAME")
    name_cell(wb, "V18_SNAME", ws.title, "C5")
    selector(ws, "F5", "含む", "E5", "副教科")
    list_validation(ws, "F5", "=INC_LIST")
    name_cell(wb, "V18_INC", ws.title, "F5")
    ws["H5"] = '=IFERROR(INDEX(S_ID,MATCH(V18_SNAME,S_NAME,0)),"")'
    ws["H5"].font = font(8, color=WHITE)
    name_cell(wb, "V18_SUBJ", ws.title, "H5")
    heads = ["No", "教員", "区分", "主教科", "当日の授業"] + [f"{p}校時" for p in range(1, 8)] + ["今週の空き"]
    header_row(ws, 7, heads)
    W0 = 15
    for s in range(1, NSLOT + 1):
        c = W0 + s
        ws.cell(6, c, f'=IF({(s-1)//7+1}>S_DAYS,"",IF({(s-1)%7+1}=1,INDEX(D_DOWA,{s}),""))')
        ws.cell(7, c, (s - 1) % 7 + 1)
        ws.column_dimensions[CL(c)].width = 6.5
    head_cells(ws, 6, W0 + 1, W0 + NSLOT, GOLD_L, NAVY, 9)
    head_cells(ws, 7, W0 + 1, W0 + NSLOT, NAVY, WHITE, 9)
    ws.cell(5, W0 + 1, "■ 1週間（左＝1日）").font = font(10, True, NAVY)
    for k in range(1, 41):
        r = 7 + k
        ii = f"IFERROR(MATCH({k},ST_C18,0),0)"
        ws.cell(r, 1, f'=IF({ii}=0,"",{k})')
        ws.cell(r, 2, f'=IF($A{r}="","",INDEX(ST_SHOW,{ii}))')
        ws.cell(r, 3, f'=IF($A{r}="","",INDEX(ST_KIND,{ii}))')
        ws.cell(r, 4, f'=IF($A{r}="","",IFERROR(INDEX(S_AB,MATCH(INDEX(ST_S1,{ii}),S_ID,0)),""))')
        ws.cell(r, 5, f'=IF($A{r}="","",INDEX(ST_DLT,{ii}))')
        for p in range(1, 8):
            ws.cell(r, 5 + p, f'=IF(OR($A{r}="",S_DT>6),"",INDEX(ST_LAB,{ii},(S_DT-1)*7+{p}))')
        ws.cell(r, 13, f'=IF($A{r}="","",COUNTIF(INDEX(ST_CODE,{ii},0),1))')
        for s in range(1, NSLOT + 1):
            ws.cell(r, W0 + s, f'=IF(OR($A{r}="",{(s-1)//7+1}>S_DAYS),"",INDEX(ST_LAB,{ii},{s}))')
    grid_style(ws, 8, 47, 1, 13, 24)
    grid_style(ws, 8, 47, W0 + 1, W0 + NSLOT, 24, 8)
    status_cf(ws, "F8:L47", "F8")
    status_cf(ws, f"{CL(W0+1)}8:{CL(W0+NSLOT)}47", f"{CL(W0+1)}8")
    widths(ws, {"A": 4, "B": 11, "C": 11, "D": 7, "E": 7, "F": 10, "G": 10, "H": 10, "I": 10, "J": 10, "K": 10, "L": 10,
                "M": 8, "N": 2, "O": 2})
    ws.freeze_panes = "C8"
    protect_view(ws, ["C5", "F5"])


# ====================================================================== 19・20 全教員
def _teacher_filters(wb, ws, prefix):
    selector(ws, "C5", "すべて", "B5", "区分")
    list_validation(ws, "C5", "=FK_LIST")
    selector(ws, "E5", "すべて", "D5", "所属")
    list_validation(ws, "E5", "=FG_LIST")
    selector(ws, "G5", "すべて", "F5", "教科")
    list_validation(ws, "G5", "=V_SUBJSEL")
    selector(ws, "I5", "マスタ順", "H5", "並べ替え")
    list_validation(ws, "I5", "=SORT_LIST")
    selector(ws, "K5", "すべて表示", "J5", "表示")
    list_validation(ws, "K5", "=TMODE_LIST")
    ws["M5"] = f'=IF({prefix}_S="すべて","すべて",IFERROR(INDEX(S_ID,MATCH({prefix}_S,S_NAME,0)),""))'
    ws["M5"].font = font(8, color=WHITE)
    for n, c in (("_K", "C5"), ("_G", "E5"), ("_S", "G5"), ("_SORT", "I5"), ("_TM", "K5"), ("_SID", "M5")):
        name_cell(wb, prefix + n, ws.title, c)


def _tlab(prefix, ii, s_expr):
    lab = f"INDEX(ST_LAB,{ii},{s_expr})"
    return (f'IF({prefix}_TM="すべて表示",{lab},IF({prefix}_TM="空き時間のみ",IF({lab}="空き",{lab},""),'
            f'IF(OR(LEFT({lab},1)="×",LEFT({lab},1)="－"),{lab},"")))')


def build_all_teachers_day(wb):
    ws = wb.create_sheet(V["tday"])
    title(ws, "19 全教員日課", "常勤・非常勤・渡り・特別支援・管理職・支援職員を含む全教員の1日。「空き」と「補欠を頼める」は別です（補欠対応×・勤務外・校務を区別）。", "C", 17)
    date_banner(ws)
    _teacher_filters(wb, ws, "V19")
    heads = ["No", "教員", "区分", "所属", "主教科"] + [f"{p}校時" for p in range(1, 8)] + ["当日の授業", "最大連続", "今月の補欠", "警告"]
    header_row(ws, 7, heads)
    for k in range(1, NT + 1):
        r = 7 + k
        ii = f"IFERROR(MATCH({k},ST_R19,0),0)"
        ws.cell(r, 1, f'=IF({ii}=0,"",{k})')
        ws.cell(r, 2, f'=IF($A{r}="","",INDEX(ST_SHOW,{ii}))')
        ws.cell(r, 3, f'=IF($A{r}="","",INDEX(ST_KIND,{ii}))')
        ws.cell(r, 4, f'=IF($A{r}="","",INDEX(ST_GRADE,{ii}))')
        ws.cell(r, 5, f'=IF($A{r}="","",IFERROR(INDEX(S_AB,MATCH(INDEX(ST_S1,{ii}),S_ID,0)),""))')
        for p in range(1, 8):
            ws.cell(r, 5 + p, f'=IF(OR($A{r}="",S_DT>6),"",{_tlab("V19", ii, f"(S_DT-1)*7+{p}")})')
        ws.cell(r, 13, f'=IF($A{r}="","",INDEX(ST_DLT,{ii}))')
        ws.cell(r, 14, f'=IF($A{r}="","",INDEX(ST_MCT,{ii}))')
        ws.cell(r, 15, f'=IF($A{r}="","",INDEX(ST_SUBM,{ii}))')
        ws.cell(r, 16, f'=IF($A{r}="","",INDEX(ST_WMSG,{ii}))')
    grid_style(ws, 8, 7 + NT, 1, 16, 22, 9)
    for r in range(8, 8 + NT):
        ws.cell(r, 16).alignment = LEFT
    status_cf(ws, f"F8:L{7+NT}", "F8")
    ws.conditional_formatting.add(f"N8:N{7+NT}", FormulaRule(formula=["AND(ISNUMBER(N8),N8>S_CONSEC)"], fill=fill(ORANGE_L)))
    widths(ws, {"A": 4, "B": 11, "C": 11, "D": 6, "E": 6, "F": 10, "G": 10, "H": 10, "I": 10, "J": 10, "K": 10, "L": 10,
                "M": 7, "N": 7, "O": 7, "P": 30})
    ws.freeze_panes = "C8"
    protect_view(ws, ["C5", "E5", "G5", "I5", "K5"])


def build_all_teachers_week(wb):
    ws = wb.create_sheet(V["twk"])
    title(ws, "20 全教員週間一覧", "全教員の1週間を同時に比較します。区分・所属・教科で絞り込み、並べ替えできます。", "C", 17)
    ws["C4"] = '="対象週："&TEXT(S_WS,"m/d")&"〜"&TEXT(S_WS+S_DAYS-1,"m/d")'
    ws["C4"].font = font(11, True, NAVY)
    _teacher_filters(wb, ws, "V20")
    ws.cell(7, 1, "No")
    ws.cell(7, 2, "教員")
    ws.cell(7, 3, "区分")
    ws.cell(7, 4, "週の授業")
    head_cells(ws, 7, 1, 4)
    head_cells(ws, 6, 1, 4)
    W0 = 4
    for s in range(1, NSLOT + 1):
        c = W0 + s
        ws.cell(6, c, f'=IF({(s-1)//7+1}>S_DAYS,"",IF({(s-1)%7+1}=1,INDEX(D_DOWA,{s})&" "&TEXT(INDEX(D_DATE,{s}),"m/d"),""))')
        ws.cell(7, c, (s - 1) % 7 + 1)
        ws.column_dimensions[CL(c)].width = 7
    head_cells(ws, 6, W0 + 1, W0 + NSLOT, GOLD_L, NAVY, 9)
    head_cells(ws, 7, W0 + 1, W0 + NSLOT, NAVY, WHITE, 9)
    for k in range(1, NT + 1):
        r = 7 + k
        ii = f"IFERROR(MATCH({k},ST_R20,0),0)"
        ws.cell(r, 1, f'=IF({ii}=0,"",{k})')
        ws.cell(r, 2, f'=IF($A{r}="","",INDEX(ST_SHOW,{ii}))')
        ws.cell(r, 3, f'=IF($A{r}="","",INDEX(ST_KIND,{ii}))')
        ws.cell(r, 4, f'=IF($A{r}="","",INDEX(ST_WEEKL,{ii}))')
        for s in range(1, NSLOT + 1):
            ws.cell(r, W0 + s, f'=IF(OR($A{r}="",{(s-1)//7+1}>S_DAYS),"",{_tlab("V20", ii, s)})')
    grid_style(ws, 8, 7 + NT, 1, W0 + NSLOT, 20, 8)
    for s in range(1, NSLOT + 1):
        if (s - 1) % 7 == 0:
            c = W0 + s
            for r in range(6, 8 + NT):
                ws.cell(r, c).border = Border(left=Side("medium", color=NAVY), right=THIN, top=THIN, bottom=THIN)
    status_cf(ws, f"{CL(W0+1)}8:{CL(W0+NSLOT)}{7+NT}", f"{CL(W0+1)}8")
    widths(ws, {"A": 4, "B": 10, "C": 10, "D": 6})
    ws.freeze_panes = "E8"
    protect_view(ws, ["C5", "E5", "G5", "I5", "K5"])


# ====================================================================== 21・22 個別週間
def _week_grid(ws, r0, cell_formula, label_row_text=True, h=46):
    ws.cell(r0, 1, "校時")
    for d in range(1, NDAY + 1):
        ws.cell(r0, 1 + d, f'=IF({d}>S_DAYS,"",INDEX(D_DOWA,{(d-1)*7+1})&" "&TEXT(INDEX(D_DATE,{(d-1)*7+1}),"m/d"))')
    head_cells(ws, r0, 1, 1 + NDAY)
    for p in range(1, NPER + 1):
        r = r0 + p
        ws.cell(r, 1, p)
        for d in range(1, NDAY + 1):
            s = (d - 1) * 7 + p
            ws.cell(r, 1 + d, f'=IF({d}>S_DAYS,"",{cell_formula(s)})')
    grid_style(ws, r0 + 1, r0 + NPER, 1, 1 + NDAY, h)
    for r in range(r0 + 1, r0 + NPER + 1):
        head_cells(ws, r, 1, 1)
    status_cf(ws, f"B{r0+1}:{CL(1+NDAY)}{r0+NPER}", f"B{r0+1}")


def build_class_week(wb):
    ws = wb.create_sheet(V["cwk"])
    title(ws, "21 学級別週間日課", "学級を選ぶと、対象週の確定日課（変更を反映済み）を表示します。", "C", 8)
    date_banner(ws)
    selector(ws, "C5", "C101", "B5", "学級ID")
    list_validation(ws, "C5", "=DL_CID")
    name_cell(wb, "V21_C", ws.title, "C5")
    ws["D5"] = '=IFERROR(INDEX(C_NAME,MATCH(V21_C,C_ID,0)),"学級IDがありません")'
    ws["D5"].font = font(12, True, NAVY)
    mode_selector(wb, ws, "G5", "V21_MODE", "教科＋教員名＋教室")
    ws["H5"] = "=MATCH(V21_MODE,MODE_LIST,0)"
    ws["H5"].font = font(8, color=WHITE)
    name_cell(wb, "V21_M", ws.title, "H5")
    ci = "IFERROR(MATCH(V21_C,C_ID,0),0)"
    _week_grid(ws, 7, lambda s: f'IF({ci}=0,"",{MODE_CHOOSE.format(m="V21_M", r=f"(({ci}-1)*{NSLOT}+{s})")})', h=54)
    widths(ws, {"A": 6, "B": 16, "C": 16, "D": 16, "E": 16, "F": 16, "G": 16, "H": 6})
    protect_view(ws, ["C5", "G5"])


def build_teacher_week(wb):
    ws = wb.create_sheet(V["tw1"])
    title(ws, "22 教員別週間日課", "教員を選ぶと、その教員の対象週の授業・補助・空き・不在・勤務外・校務を表示します。", "C", 8)
    date_banner(ws)
    selector(ws, "C5", "T16", "B5", "教員ID")
    list_validation(ws, "C5", "=DL_TID")
    name_cell(wb, "V22_T", ws.title, "C5")
    ws["D5"] = '=IFERROR(INDEX(T_NAME,MATCH(V22_T,T_ID,0))&"（"&INDEX(T_KIND,MATCH(V22_T,T_ID,0))&"）","教員IDがありません")'
    ws["D5"].font = font(12, True, NAVY)
    ii = "IFERROR(MATCH(V22_T,T_ID,0),0)"
    _week_grid(ws, 7, lambda s: f'IF({ii}=0,"",INDEX(ST_LAB,{ii},{s}))', h=40)
    ws["A16"] = "週の授業数"
    ws["C16"] = f'=IF({ii}=0,"",INDEX(ST_WEEKL,{ii}))'
    ws["A17"] = "週の最大連続"
    ws["C17"] = f'=IF({ii}=0,"",INDEX(ST_MCW,{ii}))'
    ws["A18"] = "今月の補欠・自習監督"
    ws["C18"] = f'=IF({ii}=0,"",INDEX(ST_SUBM,{ii}))'
    ws["A19"] = "警告"
    ws["C19"] = f'=IF({ii}=0,"",INDEX(ST_WMSG,{ii}))'
    for r in range(16, 20):
        ws.merge_cells(start_row=r, start_column=1, end_row=r, end_column=2)
        ws.cell(r, 1).font = font(10, True, NAVY)
    widths(ws, {"A": 6, "B": 14, "C": 14, "D": 14, "E": 14, "F": 14, "G": 14})
    protect_view(ws, ["C5"])


# ====================================================================== 23 空き教員
def build_free(wb):
    ws = wb.create_sheet(V["free"])
    title(ws, "23 空き教員一覧", "対象日の校時ごとに、授業も校務もなく勤務時間内の教員を並べます。（補欠×）は空きでも補欠を頼まない教員です。", "C", 9)
    date_banner(ws)
    ws["A6"] = "校時"
    for p in range(1, 8):
        ws.cell(6, 1 + p, f"{p}校時")
    head_cells(ws, 6, 1, 8)
    ws["A7"] = "空き"
    ws["A8"] = "補欠可"
    for p in range(1, 8):
        s = f"(S_DT-1)*7+{p}"
        ws.cell(7, 1 + p, f'=IF(S_DT>6,"",MAX(INDEX(ST_FC,0,{p}))&"名")')
        ws.cell(8, 1 + p, f'=IF(S_DT>6,"",COUNTIFS(INDEX(ST_CODE,0,{s}),1,ST_SUBOK,"○")&"名")')
    grid_style(ws, 7, 8, 1, 8, 20)
    head_cells(ws, 7, 1, 1, GOLD_L, NAVY)
    head_cells(ws, 8, 1, 1, GOLD_L, NAVY)
    for k in range(1, 41):
        r = 8 + k
        ws.cell(r, 1, k)
        for p in range(1, 8):
            ii = f"IFERROR(MATCH({k},INDEX(ST_FC,0,{p}),0),0)"
            ws.cell(r, 1 + p, f'=IF(OR(S_DT>6,{ii}=0),"",INDEX(ST_SHOW,{ii})&IF(INDEX(ST_SUBOK,{ii})="○","","（補欠×）"))')
    grid_style(ws, 9, 48, 1, 8, 18, 9)
    ws.conditional_formatting.add("B9:H48", FormulaRule(formula=['ISNUMBER(SEARCH("補欠×",B9))'], fill=fill(GRAY_M)))
    ws.conditional_formatting.add("B9:H48", FormulaRule(formula=['LEN(B9)>0'], fill=fill(BLUE_L)))
    widths(ws, {"A": 6, "B": 14, "C": 14, "D": 14, "E": 14, "F": 14, "G": 14, "H": 14})
    ws.freeze_panes = "B9"
    protect_view(ws)


# ====================================================================== 25 特別教室
def build_rooms(wb):
    ws = wb.create_sheet(V["room"])
    title(ws, "25 特別教室使用一覧", "特別教室・体育館の使用状況。同時使用可能数を超えると ✖ になります（交流・合同のグループは1回と数えます）。", "C", 12)
    date_banner(ws)
    heads = ["教室", "上限"] + [f"{p}校時" for p in range(1, 8)]
    header_row(ws, 6, heads)

    def cellf(k, s):
        key = f'INDEX(R_ID,{k})&"|"&{s}'
        cnt = f"COUNTIF(X_KR,{key})"
        return (f'=IF(INDEX(R_ID,{k})="","",IF({cnt}=0,"",IF({cnt}>N(INDEX(R_CAP,{k})),"✖","")'
                f'&INDEX(X_TLAB,MATCH({key},X_KR,0))&IF({cnt}>1," 他"&({cnt}-1),"")))')
    for k in range(1, NR + 1):
        r = 6 + k
        ws.cell(r, 1, f'=IF(INDEX(R_ID,{k})="","",INDEX(R_NAME,{k}))')
        ws.cell(r, 2, f'=IF(INDEX(R_ID,{k})="","",INDEX(R_CAP,{k}))')
        for p in range(1, 8):
            ws.cell(r, 2 + p, f'=IF(S_DT>6,"",{cellf(k, f"(S_DT-1)*7+{p}")[1:]})')
    grid_style(ws, 7, 6 + NR, 1, 9, 22, 9)
    status_cf(ws, f"C7:I{6+NR}", "C7")
    r0 = 8 + NR
    ws.cell(r0, 1, "■ 1週間").font = font(11, True, NAVY)
    ws.cell(r0 + 1, 1, "教室")
    for s in range(1, NSLOT + 1):
        c = 1 + s
        ws.cell(r0, c, f'=IF({(s-1)//7+1}>S_DAYS,"",IF({(s-1)%7+1}=1,INDEX(D_DOWA,{s}),""))')
        ws.cell(r0 + 1, c, (s - 1) % 7 + 1)
    head_cells(ws, r0 + 1, 1, 1 + NSLOT, NAVY, WHITE, 8)
    for k in range(1, NR + 1):
        r = r0 + 1 + k
        ws.cell(r, 1, f'=IF(INDEX(R_ID,{k})="","",INDEX(R_NAME,{k}))')
        for s in range(1, NSLOT + 1):
            ws.cell(r, 1 + s, f'=IF({(s-1)//7+1}>S_DAYS,"",{cellf(k, s)[1:]})')
    grid_style(ws, r0 + 2, r0 + 1 + NR, 1, 1 + NSLOT, 18, 7)
    status_cf(ws, f"B{r0+2}:{CL(1+NSLOT)}{r0+1+NR}", f"B{r0+2}")
    widths(ws, {"A": 10, "B": 9})
    for c in range(3, 2 + NSLOT):
        if ws.column_dimensions[CL(c)].width is None or c > 9:
            ws.column_dimensions[CL(c)].width = 7
    for c in range(3, 10):
        ws.column_dimensions[CL(c)].width = 11
    ws.freeze_panes = "B7"
    protect_view(ws)


# ====================================================================== 26 変更前後比較
def build_compare(wb):
    ws = wb.create_sheet(V["cmp"])
    title(ws, "26 変更前後比較", "上＝基本時間割（変更前）、下＝確定日課（変更後）。変わったコマは上の表で黄色、下の表で ★ になります。", "C", 20)
    date_banner(ws)
    c1, c2 = 3, 2 + NC
    for k in range(NC):
        c = c1 + k
        L = CL(c)
        ws.cell(6, c, k + 1).font = font(7, color="BFBFBF")
        ws.column_dimensions[L].width = 10
    for blk, (r0, lab, col) in enumerate([(8, "変更前（基本時間割）", "X_BASED"), (18, "変更後（確定日課）", "X_D2"), (28, "差の判定（内部）", "X_DIFF")]):
        ws.cell(r0 - 1, 1, "■ " + lab).font = font(11, True, NAVY if blk < 2 else GRAY_D)
        for k in range(NC):
            L = CL(c1 + k)
            ws.cell(r0, c1 + k, f'=IF(INDEX(C_ID,{L}$6)="","",INDEX(C_NAME,{L}$6))')
        ws.cell(r0, 1, "校時")
        head_cells(ws, r0, 1, c2)
        for p in range(1, NPER + 1):
            r = r0 + p
            ws.cell(r, 1, p)
            for k in range(NC):
                L = CL(c1 + k)
                rr = f"(({L}$6-1)*{NSLOT}+(S_DT-1)*7+{p})"
                ws.cell(r, c1 + k, f'=IF(OR(S_DT>6,INDEX(C_ID,{L}$6)=""),"",INDEX({col},{rr}))')
        if blk < 2:
            grid_style(ws, r0 + 1, r0 + NPER, 1, c2, 40, 9)
        else:
            for r in range(r0 + 1, r0 + NPER + 1):
                for c in range(c1, c2 + 1):
                    ws.cell(r, c).font = font(8, color=GRAY_D)
    ws.conditional_formatting.add(f"C9:{CL(c2)}15", FormulaRule(formula=["C29=1"], fill=fill(YELLOW_L), font=Font(name=FONT, bold=True)))
    status_cf(ws, f"C19:{CL(c2)}25", "C19")
    ws["A37"] = '="当日の変更件数（承認済み）："&COUNTIFS(X_DI,S_DT,X_CHG,1)&" コマ　→ 一覧は 35 日課変更連絡表"'
    ws["A37"].font = font(11, True, NAVY)
    widths(ws, {"A": 5, "B": 2})
    ws.freeze_panes = "C9"
    protect_view(ws)


# ====================================================================== 27 エラーチェック
def build_errors(wb):
    ws = wb.create_sheet(V["err"])
    title(ws, "27 全校エラーチェック", "重大エラー（確定不可）と警告（要確認）を、理由と推奨する解決方法つきで一覧します。直すと自動で消えます。", "D", 28)
    ws["C4"] = '="対象週："&TEXT(S_WS,"m/d")&"〜"&TEXT(S_WS+S_DAYS-1,"m/d")'
    ws["C4"].font = font(11, True, NAVY)
    summary = [("重大エラーのコマ（今週）", "=SUM(X_SEV)"), ("警告のコマ（今週）", "=COUNTIFS(X_NWARN,\">0\")"),
               ("教員の警告", "=SUM(ST_WF)"), ("基本時間割の問題行", "=SUM(B_BAD)"),
               ("マスタの問題", ('=COUNTIF(T_CHK,"*✖*")+COUNTIF(C_CHK,"*✖*")')),
               ("不在登録の入力不備", f"=COUNTIF({qs(SH['abs'])}!$W${FIRST}:$W${FIRST+NAB-1},\"*✖*\")")]
    for k, (lab, f) in enumerate(summary):
        c = 2 + k * 2
        ws.cell(5, c, lab)
        ws.cell(6, c, f)
        ws.merge_cells(start_row=5, start_column=c, end_row=5, end_column=c + 1)
        ws.merge_cells(start_row=6, start_column=c, end_row=6, end_column=c + 1)
        ws.cell(5, c).fill = fill(NAVY)
        ws.cell(5, c).font = font(9, True, WHITE)
        ws.cell(5, c).alignment = CENTER
        ws.cell(6, c).font = Font(name=FONT, size=16, bold=True, color=NAVY)
        ws.cell(6, c).alignment = CENTER
        ws.conditional_formatting.add(f"{CL(c)}6", CellIsRule(operator="greaterThan", formula=["0"], font=Font(name=FONT, size=16, bold=True, color=RED)))
    ws["A8"] = "■ 授業のエラー・警告（今週・日付と校時の順）"
    ws["A8"].font = font(11, True, NAVY)
    heads = ["No", "エラーID", "重要度", "日付", "校時", "学級", "教科", "主担当", "補助", "発生理由", "", "", "推奨する解決方法", "", "解決状態"]
    for j, h in enumerate(heads):
        ws.cell(9, 1 + j, h)
    head_cells(ws, 9, 1, 15)
    N1 = 300
    for k in range(1, N1 + 1):
        r = 9 + k
        rr = f"IFERROR(MATCH({k},X_RANKW,0),0)"
        ws.cell(r, 1, f'=IF({rr}=0,"",{k})')
        ws.cell(r, 2, f'=IF($A{r}="","","E"&TEXT(INDEX(X_DATE,{rr}),"mmdd")&"-"&INDEX(X_CID,{rr})&"-"&INDEX(X_P,{rr}))')
        ws.cell(r, 3, f'=IF($A{r}="","",IF(INDEX(X_NERR,{rr})>0,"重大","警告"))')
        ws.cell(r, 4, f'=IF($A{r}="","",TEXT(INDEX(X_DATE,{rr}),"m/d")&"("&INDEX(D_DOWA,INDEX(X_S,{rr}))&")")')
        ws.cell(r, 5, f'=IF($A{r}="","",INDEX(X_P,{rr}))')
        ws.cell(r, 6, f'=IF($A{r}="","",INDEX(X_CNAME,{rr}))')
        ws.cell(r, 7, f'=IF($A{r}="","",INDEX(X_SAB,{rr}))')
        ws.cell(r, 8, f'=IF($A{r}="","",INDEX(X_MNAME,{rr}))')
        ws.cell(r, 9, f'=IF($A{r}="","",INDEX(X_SNAME,{rr}))')
        ws.cell(r, 10, f'=IF($A{r}="","",INDEX(X_MSG,{rr}))')
        ws.merge_cells(start_row=r, start_column=10, end_row=r, end_column=12)
        ws.cell(r, 13, f'=IF($A{r}="","",INDEX(X_HINT,{rr}))')
        ws.merge_cells(start_row=r, start_column=13, end_row=r, end_column=14)
        ws.cell(r, 15, f'=IF($A{r}="","","未解決")')
    grid_style(ws, 10, 9 + N1, 1, 15, 30, 9)
    for r in range(10, 10 + N1):
        ws.cell(r, 10).alignment = LEFT
        ws.cell(r, 13).alignment = LEFT
    ws.conditional_formatting.add(f"C10:C{9+N1}", FormulaRule(formula=['C10="重大"'], fill=fill(RED_L), font=Font(name=FONT, bold=True, color=RED)))
    ws.conditional_formatting.add(f"C10:C{9+N1}", FormulaRule(formula=['C10="警告"'], fill=fill(ORANGE_L)))
    # 教員の警告
    c0 = 17
    ws.cell(8, c0, "■ 教員の警告（連続授業・1日の上限・補欠の偏り）").font = font(11, True, NAVY)
    for j, h in enumerate(["No", "教員", "区分", "警告"]):
        ws.cell(9, c0 + j, h)
    head_cells(ws, 9, c0, c0 + 3)
    for k in range(1, 101):
        r = 9 + k
        ii = f"IFERROR(MATCH({k},ST_WCUM,0),0)"
        ws.cell(r, c0, f'=IF({ii}=0,"",{k})')
        ws.cell(r, c0 + 1, f'=IF({CL(c0)}{r}="","",INDEX(ST_SHOW,{ii}))')
        ws.cell(r, c0 + 2, f'=IF({CL(c0)}{r}="","",INDEX(ST_KIND,{ii}))')
        ws.cell(r, c0 + 3, f'=IF({CL(c0)}{r}="","",INDEX(ST_WMSG,{ii}))')
    grid_style(ws, 10, 109, c0, c0 + 3, 22, 9)
    # 基本時間割の問題
    c1 = 22
    ws.cell(8, c1, "■ 基本時間割（08）の問題").font = font(11, True, NAVY)
    for j, h in enumerate(["No", "08の行", "学級", "曜日", "校時", "内容"]):
        ws.cell(9, c1 + j, h)
    head_cells(ws, 9, c1, c1 + 5)
    for k in range(1, 101):
        r = 9 + k
        rr = f"IFERROR(MATCH({k},B_CUM,0),0)"
        ws.cell(r, c1, f'=IF({rr}=0,"",{k})')
        ws.cell(r, c1 + 1, f'=IF({CL(c1)}{r}="","",HYPERLINK("#{qs(SH["base"])}!A"&({rr}+{FIRST-1}),{rr}+{FIRST-1}))')
        ws.cell(r, c1 + 2, f'=IF({CL(c1)}{r}="","",INDEX(B_C,{rr}))')
        ws.cell(r, c1 + 3, f'=IF({CL(c1)}{r}="","",INDEX(B_DOW,{rr}))')
        ws.cell(r, c1 + 4, f'=IF({CL(c1)}{r}="","",INDEX(B_P,{rr}))')
        ws.cell(r, c1 + 5, f'=IF({CL(c1)}{r}="","",INDEX(B_CHK,{rr}))')
    grid_style(ws, 10, 109, c1, c1 + 5, 22, 9)
    widths(ws, {"A": 4, "B": 15, "C": 6, "D": 9, "E": 5, "F": 8, "G": 6, "H": 9, "I": 9, "J": 20, "K": 14, "L": 14,
                "M": 22, "N": 18, "O": 8, "P": 2, "Q": 4, "R": 10, "S": 10, "T": 34, "U": 2, "V": 4, "W": 7, "X": 7,
                "Y": 5, "Z": 5, "AA": 40})
    ws.freeze_panes = "A10"
    protect_view(ws)
    print_setup(ws, f"A1:O{9+N1}", True, title_rows="9:9")


# ====================================================================== 13 補欠候補
def build_substitute(wb):
    ws = wb.create_sheet(V["sub"])
    title(ws, "13 補欠候補一覧",
          "要調整の授業を選ぶと、担当できる教員を評価点の順に並べます（同一教科→担当条件→同学年→当日の負担→補欠回数→連続授業）。評価点の重みは 02 で変更できます。", "B", 14)
    date_banner(ws)
    selector(ws, "C5", 1, "B5", "14 の No")
    ws["D5"] = "←14 自動修正提案の No を入れると、その授業を選びます（空欄なら下の3項目で指定）"
    ws["D5"].font = font(9, color=GRAY_D)
    selector(ws, "C6", "C201", "B6", "学級ID")
    list_validation(ws, "C6", "=DL_CID")
    selector(ws, "C7", "木", "B7", "曜日")
    list_validation(ws, "C7", "=DOW_LIST")
    selector(ws, "C8", 1, "B8", "校時")
    list_validation(ws, "C8", '"1,2,3,4,5,6,7"')
    name_cell(wb, "V13_NO", ws.title, "C5")
    # 対象授業
    ws["F5"] = "選んだ授業"
    ws["F5"].font = font(11, True, NAVY)
    rexpr = ('IF(N(V13_NO)>0,IFERROR(MATCH(V13_NO,X_RANKF,0),0),IFERROR((MATCH(C6,C_ID,0)-1)*' + str(NSLOT) +
             '+(MATCH(C7,DOW_LIST,0)-1)*7+C8,0))')
    info = [("V13_R", "行", f"={rexpr}"), ("V13_S", "コマ", '=IF(V13_R=0,0,INDEX(X_S,V13_R))'),
            ("V13_CID", "学級", '=IF(V13_R=0,"",INDEX(X_CID,V13_R))'), ("V13_DI", "曜日番号", '=IF(V13_R=0,1,INDEX(X_DI,V13_R))'),
            ("V13_P", "校時", '=IF(V13_R=0,0,INDEX(X_P,V13_R))'), ("V13_DOW", "時間割の曜日", '=IF(V13_R=0,"",INDEX(X_DOWE,V13_R))'),
            ("V13_SUBJ", "教科ID", '=IF(V13_R=0,"",INDEX(X_SUBJ,V13_R))'), ("V13_SREQ", "担当条件", '=IF(V13_R=0,"",INDEX(X_SREQ,V13_R))'),
            ("V13_GK", "学年区分", '=IF(V13_R=0,"",INDEX(X_GK,V13_R))'), ("V13_ORIG", "元の担当", '=IF(V13_R=0,"",INDEX(X_MAIN,V13_R))')]
    for k, (n, lab, f) in enumerate(info):
        ws.cell(30 + k, 19, lab).font = font(8, color=GRAY_D)
        ws.cell(30 + k, 20, f).font = font(8, color=GRAY_D)
        name_cell(wb, n, ws.title, f"T{30+k}")
    ws["F6"] = ('=IF(V13_R=0,"授業が特定できません",TEXT(INDEX(X_DATE,V13_R),"m/d")&"（"&INDEX(D_DOWA,V13_S)&"） "&V13_P&"校時　"'
                '&INDEX(X_CNAME,V13_R)&"　"&INDEX(X_SAB,V13_R)&"　担当："&INDEX(X_TT,V13_R))')
    ws["F7"] = '=IF(V13_R=0,"",IF(INDEX(X_MSG,V13_R)="","（この授業にエラーはありません）",INDEX(X_MSG,V13_R)))'
    ws["F6"].font = font(12, True)
    ws["F7"].font = font(10, True, RED)
    ws.merge_cells("F6:N6")
    ws.merge_cells("F7:N7")
    # 候補一覧
    heads = ["順位", "教員", "区分", "担当区分", "評価点", "推奨理由", "", "", "注意事項", "", "教員ID"]
    for j, h in enumerate(heads):
        ws.cell(10, 2 + j, h)
    head_cells(ws, 10, 2, 12)
    ws.merge_cells("G10:I10")
    ws.merge_cells("J10:K10")
    H0 = 41  # 補助表の開始行
    keyr = f"$AM${H0}:$AM${H0+NT-1}"
    for k in range(1, 21):
        r = 10 + k
        v = f"LARGE({keyr},{k})"
        ii = f"IF({v}<=-99999,0,MATCH({v},{keyr},0))"
        ws.cell(r, 2, f'=IF({ii}=0,"",{k})')
        ws.cell(r, 3, f'=IF($B{r}="","",INDEX(ST_SHOW,{ii}))')
        ws.cell(r, 4, f'=IF($B{r}="","",INDEX(ST_KIND,{ii}))')
        ws.cell(r, 5, f'=IF($B{r}="","",INDEX($AP${H0}:$AP${H0+NT-1},{ii}))')
        ws.cell(r, 6, f'=IF($B{r}="","",ROUND(INDEX($AL${H0}:$AL${H0+NT-1},{ii}),0))')
        ws.cell(r, 7, f'=IF($B{r}="","",INDEX($AN${H0}:$AN${H0+NT-1},{ii}))')
        ws.merge_cells(start_row=r, start_column=7, end_row=r, end_column=9)
        ws.cell(r, 10, f'=IF($B{r}="","",INDEX($AO${H0}:$AO${H0+NT-1},{ii}))')
        ws.merge_cells(start_row=r, start_column=10, end_row=r, end_column=11)
        ws.cell(r, 12, f'=IF($B{r}="","",INDEX(ST_TID,{ii}))')
    grid_style(ws, 11, 30, 2, 12, 22, 10)
    for r in range(11, 31):
        ws.cell(r, 7).alignment = LEFT
        ws.cell(r, 10).alignment = LEFT
    ws.conditional_formatting.add("E11:E30", FormulaRule(formula=['E11="自習監督"'], fill=fill(YELLOW_L)))
    ws.conditional_formatting.add("E11:E30", FormulaRule(formula=['LEFT(E11,2)="授業"'], fill=fill(GREEN_L)))
    s_col = "INDEX(ST_CODE,0,V13_S)"
    ws["B32"] = (f'=IF(V13_R=0,"",IF(LARGE({keyr},1)<=-99999,"候補なし：この時間に補欠を頼める教員がいません。","候補 "&COUNTIF({keyr},">-99999")&" 名")'
                 f'&"　【内訳】空き "&COUNTIF({s_col},1)&"名（うち補欠対応× "&COUNTIFS({s_col},1,ST_SUBOK,"×")&"名）／授業中 "'
                 f'&(COUNTIF({s_col},2)+COUNTIF({s_col},3)+COUNTIF({s_col},9))&"名／不在 "&COUNTIF({s_col},6)&"名／勤務外 "&COUNTIF({s_col},7)&"名／校務 "&COUNTIF({s_col},5)&"名")')
    ws["B32"].font = font(10, True, NAVY)
    ws.merge_cells("B32:N32")
    ws["B34"] = "▼ 12 日課変更に入力する値（1位の候補。コピーして「値の貼り付け」）"
    ws["B34"].font = font(10, True, NAVY)
    for j, h in enumerate(["対象日付", "学級ID", "校時", "区分", "新教科ID", "新主担当ID", "状態"]):
        ws.cell(35, 2 + j, h)
    head_cells(ws, 35, 2, 8)
    ws["B36"] = '=IF(OR(V13_R=0,$L$11=""),"",INDEX(X_DATE,V13_R))'
    ws["B36"].number_format = "yyyy/m/d"
    ws["C36"] = '=IF(B36="","",V13_CID)'
    ws["D36"] = '=IF(B36="","",V13_P)'
    ws["E36"] = '=IF(B36="","",IF($E$11="自習監督","自習監督","補欠"))'
    ws["F36"] = '=""'
    ws["G36"] = '=IF(B36="","",$L$11)'
    ws["H36"] = '=IF(B36="","","案")'
    grid_style(ws, 36, 36, 2, 8, 20)
    # 補助表（評価）
    ws.cell(H0 - 1, 26, "補助表（評価点の計算）")
    hh = ["番号", "教員ID", "状態", "特支固定", "候補", "同教科", "担当可", "同学年", "当日授業", "今月補欠", "担当後の連続", "評価点", "順位キー", "推奨理由", "注意", "担当区分"]
    for j, h in enumerate(hh):
        ws.cell(H0 - 1, 27 + j, h)
    head_cells(ws, H0 - 1, 27, 42, GRAY_D)
    spc = 'SP_P1,"<="&V13_P,SP_P2,">="&V13_P'
    for i in range(1, NT + 1):
        r = H0 + i - 1
        ws.cell(r, 27, i)
        ws.cell(r, 28, f'=INDEX(ST_TID,AA{r})')
        ws.cell(r, 29, f'=IF(OR(AB{r}="",V13_R=0),"",INDEX(ST_CODE,AA{r},V13_S))')
        ws.cell(r, 30, (f'=IF(OR(AB{r}="",V13_R=0),0,IF(COUNTIFS(SP_FIX,AB{r},SP_C,"<>"&V13_CID,SP_DOW,V13_DOW,{spc})'
                        f'+COUNTIFS(SP_FIX,AB{r},SP_C,"<>"&V13_CID,SP_DOW,"全",{spc})>0,1,0))'))
        ws.cell(r, 31, f'=IF(AND(AB{r}<>"",AC{r}=1,INDEX(ST_SUBOK,AA{r})="○",AD{r}=0,AB{r}<>V13_ORIG),1,0)')
        ws.cell(r, 32, f'=IF(AB{r}="",0,IF(INDEX(ST_S1,AA{r})=V13_SUBJ,1,0))')
        ws.cell(r, 33, f'=IF(AB{r}="",0,IF(ISNUMBER(SEARCH("|"&V13_SUBJ&"|",INDEX(ST_SLIST,AA{r}))),1,0))')
        ws.cell(r, 34, f'=IF(AB{r}="",0,IF(INDEX(ST_GRADE,AA{r})=V13_GK,1,0))')
        ws.cell(r, 35, f'=IF(AB{r}="",0,INDEX(ST_DLALL,AA{r},MIN(6,V13_DI)))')
        ws.cell(r, 36, f'=IF(AB{r}="",0,INDEX(ST_SUBM,AA{r}))')
        ws.cell(r, 37, (f'=IF(OR(AB{r}="",V13_R=0),0,IF(V13_P>1,INDEX(ST_RUN,AA{r},V13_S-1),0)+1'
                        f'+IF(V13_P<7,INDEX(ST_FRUN,AA{r},V13_S+1),0))'))
        ws.cell(r, 38, f'=W_SAME*AF{r}+W_QUAL*AG{r}+W_GRADE*AH{r}+W_LIGHT*(S_DAYMAX-AI{r})-W_SUBCNT*AJ{r}-IF(AK{r}>S_CONSEC,W_CONSEC,0)')
        ws.cell(r, 39, f'=IF(AE{r}=1,AL{r}+(1000-AA{r})/100000,-99999)')
        ws.cell(r, 40, f'=IF(AF{r}=1,"同一教科；",IF(AG{r}=1,"担当条件あり；",""))&IF(AH{r}=1,"同学年；","")&"本日"&AI{r}&"時間；今月の補欠"&AJ{r}&"回"')
        ws.cell(r, 41, f'=IF(AK{r}>S_CONSEC,"担当すると連続"&AK{r}&"時間；","")&IF(INDEX(ST_KIND,AA{r})="管理職","管理職；","")')
        ws.cell(r, 42, f'=IF(OR(AG{r}=1,V13_SREQ<>"要"),"授業を担当","自習監督")')
    for r in range(H0, H0 + NT):
        for c in range(27, 43):
            ws.cell(r, c).font = font(8, color=GRAY_D)
    widths(ws, {"A": 2, "B": 9, "C": 12, "D": 11, "E": 10, "F": 8, "G": 14, "H": 14, "I": 14, "J": 14, "K": 12, "L": 8,
                "M": 4, "N": 4})
    protect_view(ws, ["C5", "C6", "C7", "C8"])


# ====================================================================== 14 自動修正提案
def build_autofix(wb):
    ws = wb.create_sheet(V["fix"])
    title(ws, "14 自動修正提案",
          "対象日の要調整授業（不在・勤務外・校務・未配置）ごとに推奨案（A案：変更最小・公平性考慮）を示します。採用するときは右の値を 12 に貼り、状態を「承認」にします。Pro版は A/B/C の3案を自動生成し再検証します。", "B", 24)
    date_banner(ws)
    heads = ["No", "校時", "学級", "教科", "問題の教員", "問題", "同教科の候補", "自習監督の候補", "推奨（A案）", "区分", "注意",
             "", "対象日付", "学級ID", "校時", "区分", "新教科ID", "新主担当ID", "新補助ID", "新教室ID", "新グループID", "状態", "案ID"]
    for j, h in enumerate(heads):
        ws.cell(6, 1 + j, h)
    head_cells(ws, 6, 1, 11)
    head_cells(ws, 6, 13, 23, GOLD_L, NAVY)
    ws["M5"] = "▼ 12 日課変更・コマ交換 の C〜M 列へ「値で貼り付け」"
    ws["M5"].font = font(10, True, NAVY)
    for k in range(1, 61):
        r = 6 + k
        rr = f"IFERROR(MATCH({k},X_RANKF,0),0)"
        ws.cell(r, 1, f'=IF({rr}=0,"",{k})')
        ws.cell(r, 2, f'=IF($A{r}="","",INDEX(X_P,{rr}))')
        ws.cell(r, 3, f'=IF($A{r}="","",INDEX(X_CNAME,{rr}))')
        ws.cell(r, 4, f'=IF($A{r}="","",INDEX(X_SAB,{rr}))')
        ws.cell(r, 5, f'=IF($A{r}="","",IFERROR(INDEX(T_SHOW,MATCH(INDEX(X_PROB,{rr}),T_ID,0)),"（未配置）"))')
        ws.cell(r, 6, f'=IF($A{r}="","",INDEX(X_MSG,{rr}))')
        s = f"INDEX(X_S,{rr})"
        same = f'_xlfn.MINIFS(ST_FK,INDEX(ST_CODE,0,{s}),1,ST_SLIST,"*|"&INDEX(X_SUBJ,{rr})&"|*")'
        anyk = f"_xlfn.MINIFS(ST_FK,INDEX(ST_CODE,0,{s}),1)"
        ws.cell(r, 25, f'=IF($A{r}="","",IFERROR(INDEX(ST_TID,MATCH({same},ST_FK,0)),""))')
        ws.cell(r, 26, f'=IF($A{r}="","",IFERROR(INDEX(ST_TID,MATCH({anyk},ST_FK,0)),""))')
        ws.cell(r, 27, f'=IF($A{r}="","",IF(Y{r}<>"",Y{r},Z{r}))')
        ws.cell(r, 28, f'=IF($A{r}="","",{s})')
        ws.cell(r, 7, f'=IF($A{r}="","",IFERROR(INDEX(T_SHOW,MATCH(Y{r},T_ID,0)),"なし"))')
        ws.cell(r, 8, f'=IF($A{r}="","",IFERROR(INDEX(T_SHOW,MATCH(Z{r},T_ID,0)),"なし"))')
        ws.cell(r, 9, f'=IF($A{r}="","",IF(AA{r}="","候補なし（コマ交換・行事調整を検討）",INDEX(T_SHOW,MATCH(AA{r},T_ID,0))))')
        ws.cell(r, 10, f'=IF(OR($A{r}="",AA{r}=""),"",IF(Y{r}<>"","補欠","自習監督"))')
        ws.cell(r, 11, f'=IF(OR($A{r}="",AA{r}=""),"",IF(COUNTIFS($AA$7:$AA$66,AA{r},$AB$7:$AB$66,AB{r})>1,"同時刻に同じ教員を推奨→2件目は 13 で別の候補を",""))')
        ok = f'OR($A{r}="",AA{r}="")'
        ws.cell(r, 13, f'=IF({ok},"",S_DATE)').number_format = "yyyy/m/d"
        ws.cell(r, 14, f'=IF({ok},"",INDEX(X_CID,{rr}))')
        ws.cell(r, 15, f'=IF({ok},"",B{r})')
        ws.cell(r, 16, f'=IF({ok},"",J{r})')
        ws.cell(r, 17, '=""')
        ws.cell(r, 18, f'=IF({ok},"",IF(INDEX(X_PROB,{rr})=INDEX(X_MAIN,{rr}),AA{r},""))')
        ws.cell(r, 19, f'=IF({ok},"",IF(INDEX(X_PROB,{rr})=INDEX(X_MAIN,{rr}),"",AA{r}))')
        ws.cell(r, 20, '=""')
        ws.cell(r, 21, '=""')
        ws.cell(r, 22, f'=IF({ok},"","案")')
        ws.cell(r, 23, f'=IF({ok},"","A")')
        for c in range(25, 29):
            ws.cell(r, c).font = font(8, color=GRAY_D)
    grid_style(ws, 7, 66, 1, 11, 28, 9)
    grid_style(ws, 7, 66, 13, 23, 28, 9)
    for r in range(7, 67):
        ws.cell(r, 6).alignment = LEFT
        ws.cell(r, 11).alignment = LEFT
    ws.conditional_formatting.add("I7:I66", FormulaRule(formula=['LEFT(I7,4)="候補なし"'], fill=fill(RED_L), font=Font(name=FONT, bold=True, color=RED)))
    ws.conditional_formatting.add("J7:J66", FormulaRule(formula=['J7="自習監督"'], fill=fill(YELLOW_L)))
    ws["A68"] = ("考え方：A案は「元の日課からの変更を最小（1コマ1変更）」にし、同教科の教員を優先、同点なら今月の補欠回数・当日の授業数が少ない教員を選びます。"
                 "B案（授業時数・教科維持＝コマ交換を優先）と C案（公平性優先）は Pro版のマクロが生成し、すべての案をこの数式エンジンで再検証します。")
    ws["A68"].font = font(9, color=GRAY_D)
    ws.merge_cells("A68:W69")
    ws["A68"].alignment = LEFT_TOP
    widths(ws, {"A": 4, "B": 5, "C": 8, "D": 6, "E": 10, "F": 34, "G": 11, "H": 11, "I": 16, "J": 8, "K": 22, "L": 2,
                "M": 10, "N": 7, "O": 5, "P": 8, "Q": 7, "R": 9, "S": 8, "T": 7, "U": 8, "V": 5, "W": 5})
    ws.freeze_panes = "A7"
    protect_view(ws)


# ====================================================================== 09 週間日課編集
def build_week_edit(wb):
    ws = wb.create_sheet(SH["week"])
    title(ws, "09 週間日課編集", "学級を選ぶと「いつもの時間割（08）」と「今週の確定日課」を並べ、08 の編集行へ移動できます。日々の変更は 12 に登録します。", "B", 15)
    date_banner(ws)
    selector(ws, "C5", "C101", "B5", "学級ID")
    list_validation(ws, "C5", "=DL_CID")
    name_cell(wb, "V09_C", ws.title, "C5")
    ws["D5"] = '=IFERROR(INDEX(C_NAME,MATCH(V09_C,C_ID,0)),"")'
    ws["D5"].font = font(12, True, NAVY)
    ws["A7"] = "■ 基本時間割（08）"
    ws["A7"].font = font(11, True, NAVY)
    bk = 'IFERROR(MATCH(V09_C&"|"&INDEX(DOW_LIST,{d})&"|"&{p},B_KEY,0),0)'

    def base_cell(d, p):
        b = bk.format(d=d, p=p)
        return (f'IF({b}=0,"",IFERROR(INDEX(S_AB,MATCH(INDEX(B_S,{b}),S_ID,0)),"")&CHAR(10)'
                f'&IFERROR(INDEX(T_SHOW,MATCH(INDEX(B_M,{b}),T_ID,0)),""))')
    ws.cell(8, 1, "校時")
    for d in range(1, NDAY + 1):
        ws.cell(8, 1 + d, D_ := ["月", "火", "水", "木", "金", "土"][d - 1])
    head_cells(ws, 8, 1, 7)
    for p in range(1, 8):
        ws.cell(8 + p, 1, p)
        for d in range(1, NDAY + 1):
            ws.cell(8 + p, 1 + d, f"={base_cell(d, p)}")
    grid_style(ws, 9, 15, 1, 7, 36)
    status_cf(ws, "B9:G15", "B9")
    ws["I7"] = "■ 今週の確定日課"
    ws["I7"].font = font(11, True, NAVY)
    ci = "IFERROR(MATCH(V09_C,C_ID,0),0)"
    ws.cell(8, 9, "校時")
    for d in range(1, NDAY + 1):
        ws.cell(8, 9 + d, f'=INDEX(D_DOWA,{(d-1)*7+1})&" "&TEXT(INDEX(D_DATE,{(d-1)*7+1}),"m/d")')
    head_cells(ws, 8, 9, 15)
    for p in range(1, 8):
        ws.cell(8 + p, 9, p)
        for d in range(1, NDAY + 1):
            s = (d - 1) * 7 + p
            ws.cell(8 + p, 9 + d, f'=IF({ci}=0,"",INDEX(X_D2,({ci}-1)*{NSLOT}+{s}))')
    grid_style(ws, 9, 15, 9, 15, 36)
    status_cf(ws, "J9:O15", "J9")
    ws["A18"] = "■ 08 の行へ移動（クリック）"
    ws["A18"].font = font(11, True, NAVY)
    ws.cell(19, 1, "校時")
    for d in range(1, NDAY + 1):
        ws.cell(19, 1 + d, ["月", "火", "水", "木", "金", "土"][d - 1])
    head_cells(ws, 19, 1, 7)
    for p in range(1, 8):
        ws.cell(19 + p, 1, p)
        for d in range(1, NDAY + 1):
            b = bk.format(d=d, p=p)
            ws.cell(19 + p, 1 + d, f'=IF({b}=0,"",HYPERLINK("#{qs(SH["base"])}!D"&({b}+{FIRST-1}),"行 "&({b}+{FIRST-1})))')
    grid_style(ws, 20, 26, 1, 7, 18, 9)
    widths(ws, {"A": 6, "B": 11, "C": 11, "D": 11, "E": 11, "F": 11, "G": 11, "H": 2, "I": 6, "J": 11, "K": 11, "L": 11,
                "M": 11, "N": 11, "O": 11})
    protect_view(ws, ["C5"])


# ====================================================================== 12 の右側：コマ交換シミュレーター
def add_swap_tool(wb, ws):
    c0 = 30  # AD
    L = lambda c: CL(c0 + c)  # noqa: E731
    ws.cell(4, c0, "■ コマ交換シミュレーター（対象週の中で）").font = font(12, True, NAVY)
    labels = [("学級ID", "C201"), ("交換元の曜日", "木"), ("交換元の校時", 1), ("交換先の曜日", "木"), ("交換先の校時", 5)]
    for k, (lab, val) in enumerate(labels):
        selector(ws, f"{L(1)}{5+k}", val, f"{L(0)}{5+k}", lab)
    list_validation(ws, f"{L(1)}5", "=DL_CID")
    list_validation(ws, f"{L(1)}6", "=DOW_LIST")
    list_validation(ws, f"{L(1)}8", "=DOW_LIST")
    ci = f"IFERROR(MATCH({L(1)}5,C_ID,0),0)"
    r1 = f"IF({ci}=0,0,({ci}-1)*{NSLOT}+(MATCH({L(1)}6,DOW_LIST,0)-1)*7+{L(1)}7)"
    r2 = f"IF({ci}=0,0,({ci}-1)*{NSLOT}+(MATCH({L(1)}8,DOW_LIST,0)-1)*7+{L(1)}9)"
    ws[f"{L(3)}5"] = "交換元の行"
    ws[f"{L(4)}5"] = f"={r1}"
    ws[f"{L(3)}6"] = "交換先の行"
    ws[f"{L(4)}6"] = f"={r2}"
    R1, R2 = f"${L(4)}$5", f"${L(4)}$6"
    for c in (f"{L(3)}5", f"{L(4)}5", f"{L(3)}6", f"{L(4)}6"):
        ws[c].font = font(8, color=GRAY_D)
    ws[f"{L(0)}11"] = "交換元"
    ws[f"{L(1)}11"] = f'=IF({R1}=0,"",INDEX(X_D2,{R1}))'
    ws[f"{L(0)}12"] = "交換先"
    ws[f"{L(1)}12"] = f'=IF({R2}=0,"",INDEX(X_D2,{R2}))'
    for rr in (11, 12):
        ws.merge_cells(f"{L(1)}{rr}:{L(4)}{rr}")
        ws[f"{L(1)}{rr}"].alignment = LEFT
        ws.row_dimensions[rr].height = 32
    s1, s2 = f"INDEX(X_S,{R1})", f"INDEX(X_S,{R2})"
    tA, tB = f"INDEX(X_TIM,{R1})", f"INDEX(X_TIM,{R2})"
    ws[f"{L(0)}13"] = "判定"
    ws[f"{L(1)}13"] = (f'=IF(OR({R1}=0,{R2}=0),"",IF({R1}={R2},"同じコマです",'
                       f'IF(INDEX(X_DATE,{R1})<>INDEX(X_DATE,{R2}),"※別の日との交換：2行とも登録してください。","")'
                       f'&IF({tA}=0,"",INDEX(X_MNAME,{R1})&"→交換先の時間は「"&INDEX(ST_LAB,{tA},{s2})&"」；")'
                       f'&IF({tB}=0,"",INDEX(X_MNAME,{R2})&"→交換元の時間は「"&INDEX(ST_LAB,{tB},{s1})&"」；")'
                       f'&IF(AND(OR({tA}=0,INDEX(ST_CODE,{tA},{s2})=1),OR({tB}=0,INDEX(ST_CODE,{tB},{s1})=1),'
                       f'INDEX(X_GRP,{R1})="",INDEX(X_GRP,{R2})=""),"→ 交換できます（教員の重複・不在なし）",'
                       f'"→ ✖ このままでは重複・不在が起きます（グループ授業は相手学級も移す必要あり）")))')
    ws.merge_cells(f"{L(1)}13:{L(4)}15")
    ws[f"{L(1)}13"].alignment = LEFT_TOP
    ws[f"{L(1)}13"].font = font(10, True)
    ws.cell(17, c0, "▼ 左の表に貼り付ける2行（C〜L 列に値で貼り付け、状態を「承認」に）").font = font(10, True, NAVY)
    hd = ["対象日付", "学級ID", "校時", "区分", "新教科ID", "新主担当ID", "新補助ID", "新教室ID", "新グループID", "状態"]
    for j, h in enumerate(hd):
        ws.cell(18, c0 + j, h)
    head_cells(ws, 18, c0, c0 + 9, GOLD_L, NAVY)
    for k, (ra, rb) in enumerate(((R1, R2), (R2, R1))):
        r = 19 + k
        ok = f"OR({R1}=0,{R2}=0)"
        ws.cell(r, c0, f'=IF({ok},"",INDEX(X_DATE,{ra}))').number_format = "yyyy/m/d"
        ws.cell(r, c0 + 1, f'=IF({ok},"",INDEX(X_CID,{ra}))')
        ws.cell(r, c0 + 2, f'=IF({ok},"",INDEX(X_P,{ra}))')
        ws.cell(r, c0 + 3, f'=IF({ok},"","授業交換")')
        ws.cell(r, c0 + 4, f'=IF({ok},"",IF(INDEX(X_SUBJ,{rb})="","なし",INDEX(X_SUBJ,{rb})))')
        ws.cell(r, c0 + 5, f'=IF({ok},"",IF(INDEX(X_MAIN,{rb})="","なし",INDEX(X_MAIN,{rb})))')
        ws.cell(r, c0 + 6, f'=IF({ok},"",IF(INDEX(X_SUB,{rb})="","なし",INDEX(X_SUB,{rb})))')
        ws.cell(r, c0 + 7, f'=IF({ok},"",IF(INDEX(X_ROOM,{rb})="","なし",INDEX(X_ROOM,{rb})))')
        ws.cell(r, c0 + 8, f'=IF({ok},"",IF(INDEX(X_GRP,{rb})="","なし",INDEX(X_GRP,{rb})))')
        ws.cell(r, c0 + 9, f'=IF({ok},"","案")')
    grid_style(ws, 19, 20, c0, c0 + 9, 20, 9)
    # 交換候補
    ws.cell(23, c0, "■ 交換候補の自動提案（交換元の授業と入れ替えても重複・不在が起きない同じ学級のコマ）").font = font(11, True, NAVY)
    hd2 = ["No", "曜日", "校時", "授業", "担当"]
    for j, h in enumerate(hd2):
        ws.cell(24, c0 + j, h)
    head_cells(ws, 24, c0, c0 + 4)
    H = 26 + 25  # 補助表
    ws.cell(H - 1, c0 + 6, "補助（候補判定）").font = font(8, color=GRAY_D)
    for s in range(1, NSLOT + 1):
        r = H + s - 1
        rb = f"IF({ci}=0,0,({ci}-1)*{NSLOT}+{s})"
        ok = (f'IF(OR({R1}=0,{rb}=0),0,IF(AND({s}<>{s1},INDEX(X_LA,{rb})=1,INDEX(X_LA,{R1})=1,INDEX(X_GRP,{rb})="",INDEX(X_GRP,{R1})="",'
              f'OR({tA}=0,INDEX(ST_CODE,MAX(1,{tA}),{s})=1),OR(INDEX(X_TIM,{rb})=0,INDEX(ST_CODE,MAX(1,INDEX(X_TIM,{rb})),{s1})=1),'
              f'INDEX(X_DATE,{rb})=INDEX(X_DATE,{R1})),1,0))')
        ws.cell(r, c0 + 6, s)
        ws.cell(r, c0 + 7, f"={ok}")
        ws.cell(r, c0 + 8, f"={CL(c0+7)}{r}+N({CL(c0+8)}{r-1})")
        for c in range(c0 + 6, c0 + 9):
            ws.cell(r, c).font = font(8, color=GRAY_D)
    cum = f"${CL(c0+8)}${H}:${CL(c0+8)}${H+NSLOT-1}"
    for k in range(1, 21):
        r = 24 + k
        sk = f"IFERROR(MATCH({k},{cum},0),0)"
        rb = f"(({ci}-1)*{NSLOT}+{sk})"
        ws.cell(r, c0, f'=IF({sk}=0,"",{k})')
        ws.cell(r, c0 + 1, f'=IF({CL(c0)}{r}="","",INDEX(D_DOWA,{sk}))')
        ws.cell(r, c0 + 2, f'=IF({CL(c0)}{r}="","",MOD({sk}-1,7)+1)')
        ws.cell(r, c0 + 3, f'=IF({CL(c0)}{r}="","",INDEX(X_SAB,{rb}))')
        ws.cell(r, c0 + 4, f'=IF({CL(c0)}{r}="","",INDEX(X_MNAME,{rb}))')
    grid_style(ws, 25, 44, c0, c0 + 4, 18, 9)
    ws.cell(45, c0, "※ 同じ日の中での交換候補です。候補を選んだら上の「交換先の曜日・校時」に入れて判定を確認します。").font = font(9, color=GRAY_D)
    for c in range(c0, c0 + 10):
        ws.column_dimensions[CL(c)].width = 10
    ws.column_dimensions[CL(c0)].width = 13
