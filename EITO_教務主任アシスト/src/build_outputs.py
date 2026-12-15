"""集計・印刷・サポートシート（28〜38）。"""
from __future__ import annotations

from openpyxl.formatting.rule import DataBarRule, FormulaRule
from openpyxl.styles import Alignment, Border, Font, Side
from openpyxl.worksheet.pagebreak import Break

from build_inputs import SH
from build_views import V, DATE_TXT, name_cell, head_cells, grid_style, date_banner
from xl_common import *  # noqa: F401,F403


# ====================================================================== 28 授業時数
def build_hours(wb):
    ws = wb.create_sheet(V["hrs"])
    title(ws, "28 授業時数集計", "学級×教科の授業時数。予定（計画）と実績（39 に記録した確定日）を区別します。自習・行事は教科の時数に数えません。", "D", 20)
    selector(ws, "C4", "年度末見込み", "B4", "表示項目")
    list_validation(ws, "C4", "=HMETRIC_LIST")
    name_cell(wb, "V28_M", ws.title, "C4")
    ws["E4"] = "=MATCH(V28_M,HMETRIC_LIST,0)"
    ws["E4"].font = font(8, color=WHITE)
    name_cell(wb, "V28_MI", ws.title, "E4")
    ws["F4"] = ('="年度末見込み＝実施済み＋基本の週時数×残りの授業週数（02で "&S_REMW&" 週）。計画との差＝見込み－年間計画。"')
    ws["F4"].font = font(9, color=GRAY_D)
    ws["A6"] = "学級"
    for j in range(1, NS + 1):
        c = 2 + j
        ws.cell(6, c, f'=IF(INDEX(S_ID,{j})="","",INDEX(S_AB,{j}))')
        ws.column_dimensions[CL(c)].width = 6.5
    ws.cell(6, 2, "合計")
    head_cells(ws, 6, 1, 2 + NS)
    for k in range(1, NC + 1):
        r = 6 + k
        ws.cell(r, 1, f'=IF(INDEX(C_ID,{k})="","",INDEX(C_NAME,{k}))')
        for j in range(1, NS + 1):
            cid, sid = f"INDEX(C_ID,{k})", f"INDEX(S_ID,{j})"
            plan = f"N(INDEX(S_HALL,{j},MAX(1,MIN(3,N(INDEX(C_PLANGR,{k}))))))"
            weekly = f"COUNTIFS(B_C,{cid},B_S,{sid})"
            done = f'COUNTIFS(L_C,{cid},L_S,{sid},L_K,"授業")'
            tw = f'COUNTIFS(X_CID,{cid},X_SUBJ,{sid},X_KIND,"授業")'
            f = (f'=IF(OR({cid}="",{sid}=""),"",CHOOSE(V28_MI,{plan},{weekly},{done},{tw},{weekly}*S_REMW,'
                 f'{done}+{weekly}*S_REMW,{done}+{weekly}*S_REMW-{plan}))')
            ws.cell(r, 2 + j, f)
        ws.cell(r, 2, f'=IF(A{r}="","",SUM(C{r}:{CL(2+NS)}{r}))')
    grid_style(ws, 7, 6 + NC, 1, 2 + NS, 18, 9)
    rng_ = f"C7:{CL(2+NS)}{6+NC}"
    ws.conditional_formatting.add(rng_, FormulaRule(formula=['AND(V28_MI=7,ISNUMBER(C7),C7<0)'], fill=fill(RED_L), font=Font(name=FONT, bold=True, color=RED)))
    ws.conditional_formatting.add(rng_, FormulaRule(formula=['AND(V28_MI=7,ISNUMBER(C7),C7>0)'], fill=fill(ORANGE_L)))
    for r in range(7, 7 + NC):
        for c in range(3, 3 + NS):
            ws.cell(r, c).number_format = "0.#;-0.#;0"
    ws.cell(8 + NC, 1, "※ 年間計画時数は 05 の設定値（初期値は学校教育法施行規則 別表第二。学校で確認）。特別支援学級は 04 の「時数参照学年」で参照。"
            "実施済み時数は 39 授業実績データ（確定した日）だけを数えます。").font = font(9, color=GRAY_D)
    widths(ws, {"A": 9, "B": 7})
    ws.freeze_panes = "C7"
    protect_view(ws, ["C4"])
    print_setup(ws, f"A1:{CL(2+NS)}{6+NC}", True, "A4", "6:6")


# ====================================================================== 29 教員負担
def build_load(wb):
    ws = wb.create_sheet(V["load"])
    title(ws, "29 教員負担・補欠回数集計", "授業負担と補欠・自習監督の回数の偏りを見える化します（棒の長さ＝回数）。", "D", 14)
    date_banner(ws)
    heads = ["No", "教員", "区分", "所属", "基本の週授業", "今週の授業", "当日の授業", "当日の最大連続", "週の最大連続",
             "今週の空き", "今月の補欠", "今年度の補欠", "うち自習監督", "警告"]
    header_row(ws, 6, heads)
    for i in range(1, NT + 1):
        r = 6 + i
        T = f"INDEX(ST_TID,{i})"
        ok = f'{T}=""'
        ws.cell(r, 1, f'=IF({ok},"",{i})')
        ws.cell(r, 2, f'=IF({ok},"",INDEX(ST_SHOW,{i}))')
        ws.cell(r, 3, f'=IF({ok},"",INDEX(ST_KIND,{i}))')
        ws.cell(r, 4, f'=IF({ok},"",INDEX(ST_GRADE,{i}))')
        ws.cell(r, 5, f'=IF({ok},"",COUNTIF(B_KM,{T}&"|*")+COUNTIF(B_KS,{T}&"|*"))')
        ws.cell(r, 6, f'=IF({ok},"",INDEX(ST_WEEKL,{i}))')
        ws.cell(r, 7, f'=IF({ok},"",INDEX(ST_DLT,{i}))')
        ws.cell(r, 8, f'=IF({ok},"",INDEX(ST_MCT,{i}))')
        ws.cell(r, 9, f'=IF({ok},"",INDEX(ST_MCW,{i}))')
        ws.cell(r, 10, f'=IF({ok},"",COUNTIF(INDEX(ST_CODE,{i},0),1))')
        ws.cell(r, 11, f'=IF({ok},"",INDEX(ST_SUBM,{i}))')
        ws.cell(r, 12, f'=IF({ok},"",INDEX(ST_SUBY,{i}))')
        ws.cell(r, 13, f'=IF({ok},"",INDEX(ST_JISY,{i}))')
        ws.cell(r, 14, f'=IF({ok},"",INDEX(ST_WMSG,{i}))')
    grid_style(ws, 7, 6 + NT, 1, 14, 18, 9)
    for r in range(7, 7 + NT):
        ws.cell(r, 14).alignment = LEFT
    last = 6 + NT
    for col, color in (("F", "5B9BD5"), ("K", "ED7D31"), ("L", "ED7D31")):
        ws.conditional_formatting.add(f"{col}7:{col}{last}", DataBarRule(start_type="num", start_value=0, end_type="max", color=color))
    ws.conditional_formatting.add(f"I7:I{last}", FormulaRule(formula=["AND(ISNUMBER(I7),I7>S_CONSEC)"], fill=fill(ORANGE_L)))
    ws.cell(last + 2, 1, "※ 補欠・自習監督の回数は 12 で状態「承認」の行（区分＝補欠／自習監督）を数えます。自習監督は教科の授業時数には計上しません。").font = font(9, color=GRAY_D)
    widths(ws, {"A": 4, "B": 11, "C": 11, "D": 6, "E": 9, "F": 12, "G": 8, "H": 8, "I": 8, "J": 8, "K": 12, "L": 12, "M": 9, "N": 34})
    ws.freeze_panes = "C7"
    protect_view(ws)
    print_setup(ws, f"A1:N{last}", False, "A4", "6:6")


# ====================================================================== 30 変更履歴
def build_history(wb):
    ws = wb.create_sheet(V["hist"])
    title(ws, "30 変更履歴", "12 に登録した変更を新しい順に表示します。元に戻すときは 12 の状態を「取消」にします（行は消さない＝履歴が残る）。", "D", 16)
    heads = ["No", "登録日時", "対象日付", "校時", "学級", "区分", "変更前の教科", "変更後の教科", "変更前の教員", "変更後の教員",
             "状態", "適用状況", "理由（内部用）", "操作者", "12の行"]
    header_row(ws, 5, heads)
    lastrow = '_xlfn.MAXIFS(CH_NO,CH_KEY,"?*")'
    for k in range(1, NCH + 1):
        r = 5 + k
        rr = f"({lastrow}-{k}+1)"
        ok = f'OR({rr}<1,INDEX(CH_KEY,MAX(1,{rr}))="")'
        g = lambda nm: f'=IF({ok},"",INDEX({nm},{rr}))'  # noqa: E731
        ws.cell(r, 1, f'=IF({ok},"",INDEX(CH_NUM,{rr}))')
        ws.cell(r, 2, g("CH_TS")).number_format = "m/d h:mm"
        ws.cell(r, 3, g("CH_D")).number_format = "m/d(aaa)"
        ws.cell(r, 4, g("CH_P"))
        ws.cell(r, 5, g("CH_CNAME"))
        ws.cell(r, 6, g("CH_TYPE"))
        ws.cell(r, 7, g("CH_BS"))
        ws.cell(r, 8, g("CH_NS"))
        ws.cell(r, 9, g("CH_BT"))
        ws.cell(r, 10, g("CH_NT"))
        ws.cell(r, 11, g("CH_ST"))
        ws.cell(r, 12, g("CH_STATE"))
        ws.cell(r, 13, g("CH_REASON"))
        ws.cell(r, 14, g("CH_USER"))
        ws.cell(r, 15, f'=IF({ok},"",HYPERLINK("#{qs(SH["ch"])}!A"&({rr}+{FIRST-1}),{rr}+{FIRST-1}))')
    grid_style(ws, 6, 5 + NCH, 1, 15, 18, 9)
    for r in range(6, 6 + NCH):
        ws.cell(r, 2).number_format = "m/d h:mm"
        ws.cell(r, 3).number_format = "m/d(aaa)"
    ws.conditional_formatting.add(f"A6:O{5+NCH}", FormulaRule(formula=['$K6="取消"'], font=Font(name=FONT, color=GRAY_D, strike=True)))
    ws.conditional_formatting.add(f"K6:K{5+NCH}", FormulaRule(formula=['K6="案"'], fill=fill(YELLOW_L)))
    widths(ws, {"A": 5, "B": 11, "C": 10, "D": 5, "E": 8, "F": 8, "G": 9, "H": 9, "I": 10, "J": 10, "K": 6, "L": 15, "M": 22, "N": 10, "O": 6})
    ws.freeze_panes = "A6"
    protect_view(ws)


# ====================================================================== 31〜35 印刷
def _print_title(ws, text_formula, cols):
    ws["A1"] = text_formula
    ws["A1"].font = Font(name=FONT, size=16, bold=True, color=NAVY)
    ws.merge_cells(start_row=1, start_column=1, end_row=1, end_column=cols)
    ws["A2"] = '=S_SCHOOL&"　　記号：★変更あり　✖要確認　◆行事　—授業なし"'
    ws["A2"].font = font(9, color="404040")
    ws.merge_cells(start_row=2, start_column=1, end_row=2, end_column=cols)
    ws.sheet_view.showGridLines = False


def build_print_school(wb):
    ws = wb.create_sheet(V["p_day"])
    ws.sheet_properties.tabColor = TAB["E"]
    _print_title(ws, '="全校日課表　"&' + DATE_TXT, 12)
    blocks = ["1年", "2年", "3年", "特支"]
    r = 4
    for b, g in enumerate(blocks):
        start = r
        ws.cell(r, 1, f'="■ "&IF("{g}"="特支","特別支援学級","第"&LEFT("{g}",1)&"学年")')
        ws.cell(r, 1).font = font(12, True, NAVY)
        ws.cell(r + 1, 1, "校時")
        ws.cell(r + 1, 2, "時刻")
        for k in range(10):
            c = 3 + k
            ws.cell(r + 1, c, f'=IFERROR(INDEX(C_NAME,MATCH("{g}|{k+1}",C_GK,0)),"")')
        head_cells(ws, r + 1, 1, 12, NAVY, WHITE, 11)
        for p in range(1, 8):
            rr = r + 1 + p
            ws.cell(rr, 1, p)
            ws.cell(rr, 2, f'=IF(S_DT>6,"",IFERROR(TEXT(INDEX(D_ST,(S_DT-1)*7+{p}),"h:mm"),""))')
            for k in range(10):
                ci = f'IFERROR(MATCH("{g}|{k+1}",C_GK,0),0)'
                ws.cell(rr, 3 + k, f'=IF(OR(S_DT>6,{ci}=0),"",INDEX(X_D3,({ci}-1)*{NSLOT}+(S_DT-1)*7+{p}))')
        grid_style(ws, r + 2, r + 8, 1, 12, 50, 10)
        status_cf(ws, f"C{r+2}:L{r+8}", f"C{r+2}")
        r = r + 10
        if b % 2 == 1 and b < len(blocks) - 1:
            ws.row_breaks.append(Break(id=r - 1))
    widths(ws, {"A": 5, "B": 6})
    for k in range(10):
        ws.column_dimensions[CL(3 + k)].width = 12.5
    protect_view(ws)
    print_setup(ws, f"A1:L{r}", True, "A4", "1:2")


def build_print_class(wb):
    ws = wb.create_sheet(V["p_cls"])
    ws.sheet_properties.tabColor = TAB["E"]
    _print_title(ws, '=IFERROR(INDEX(C_NAME,MATCH(V32_C,C_ID,0)),"")&"　週間日課表　"&TEXT(S_WS,"m/d")&"〜"&TEXT(S_WS+S_DAYS-1,"m/d")', 7)
    selector(ws, "I1", "C101", "H1", "学級ID")
    list_validation(ws, "I1", "=DL_CID")
    name_cell(wb, "V32_C", ws.title, "I1")
    ci = "IFERROR(MATCH(V32_C,C_ID,0),0)"
    ws.cell(4, 1, "校時")
    for d in range(1, NDAY + 1):
        ws.cell(4, 1 + d, f'=IF({d}>S_DAYS,"",INDEX(D_DOWA,{(d-1)*7+1})&"　"&TEXT(INDEX(D_DATE,{(d-1)*7+1}),"m/d"))')
    head_cells(ws, 4, 1, 7, NAVY, WHITE, 11)
    for p in range(1, 8):
        r = 4 + p
        ws.cell(r, 1, p)
        for d in range(1, NDAY + 1):
            s = (d - 1) * 7 + p
            ws.cell(r, 1 + d, f'=IF(OR({d}>S_DAYS,{ci}=0),"",INDEX(X_D3,({ci}-1)*{NSLOT}+{s}))')
    grid_style(ws, 5, 11, 1, 7, 62, 11)
    status_cf(ws, "B5:G11", "B5")
    ws["A13"] = '="作成："&TEXT(NOW(),"yyyy/m/d h:mm")&"　EITO 教務主任アシスト"'
    ws["A13"].font = font(8, color=GRAY_D)
    widths(ws, {"A": 6, "B": 19, "C": 19, "D": 19, "E": 19, "F": 19, "G": 19, "H": 8, "I": 9})
    protect_view(ws, ["I1"])
    print_setup(ws, "A1:G13", True, "A4")


def build_print_teacher(wb):
    ws = wb.create_sheet(V["p_t"])
    ws.sheet_properties.tabColor = TAB["E"]
    _print_title(ws, '=IFERROR(INDEX(T_NAME,MATCH(V33_T,T_ID,0)),"")&" 先生　週間日課表　"&TEXT(S_WS,"m/d")&"〜"&TEXT(S_WS+S_DAYS-1,"m/d")', 7)
    selector(ws, "I1", "T16", "H1", "教員ID")
    list_validation(ws, "I1", "=DL_TID")
    name_cell(wb, "V33_T", ws.title, "I1")
    ii = "IFERROR(MATCH(V33_T,T_ID,0),0)"
    ws.cell(4, 1, "校時")
    for d in range(1, NDAY + 1):
        ws.cell(4, 1 + d, f'=IF({d}>S_DAYS,"",INDEX(D_DOWA,{(d-1)*7+1})&"　"&TEXT(INDEX(D_DATE,{(d-1)*7+1}),"m/d"))')
    head_cells(ws, 4, 1, 7, NAVY, WHITE, 11)
    for p in range(1, 8):
        r = 4 + p
        ws.cell(r, 1, p)
        for d in range(1, NDAY + 1):
            s = (d - 1) * 7 + p
            ws.cell(r, 1 + d, f'=IF(OR({d}>S_DAYS,{ii}=0),"",IF(INDEX(ST_LAB,{ii},{s})="空き","",INDEX(ST_LAB,{ii},{s})))')
    grid_style(ws, 5, 11, 1, 7, 50, 11)
    status_cf(ws, "B5:G11", "B5")
    ws["A13"] = '="作成："&TEXT(NOW(),"yyyy/m/d h:mm")&"　(…)補＝補助として入る授業"'
    ws["A13"].font = font(8, color=GRAY_D)
    widths(ws, {"A": 6, "B": 19, "C": 19, "D": 19, "E": 19, "F": 19, "G": 19, "H": 8, "I": 9})
    protect_view(ws, ["I1"])
    print_setup(ws, "A1:G13", True, "A4")


def build_print_substitute(wb):
    ws = wb.create_sheet(V["p_sub"])
    ws.sheet_properties.tabColor = TAB["E"]
    _print_title(ws, '="補欠授業のお願い　"&' + DATE_TXT, 9)
    ws["A2"] = '=S_SCHOOL&"　　※不在の理由は記載しません。"'
    heads = ["校時", "時刻", "学級", "教科", "担当していただく先生", "もとの担当", "教室", "区分", "連絡事項"]
    for j, h in enumerate(heads):
        ws.cell(4, 1 + j, h)
    head_cells(ws, 4, 1, 9, NAVY, WHITE, 11)
    # 補助（12 の各行）
    H0 = 40
    ws.cell(H0 - 1, 12, "補助（12 の行）").font = font(8, color=GRAY_D)
    for i in range(1, NCH + 1):
        r = H0 + i - 1
        flag = (f'IF(AND(INDEX(CH_D,{i})=S_DATE,INDEX(CH_ST,{i})="承認",OR(INDEX(CH_TYPE,{i})="補欠",INDEX(CH_TYPE,{i})="自習監督")),1,0)')
        ws.cell(r, 12, f"={flag}")
        ws.cell(r, 13, f'=IF(L{r}=1,N(INDEX(CH_P,{i}))*1000+{i},"")')
        ws.cell(r, 14, f'=IF(L{r}=1,COUNTIFS($L${H0}:$L${H0+NCH-1},1,$M${H0}:$M${H0+NCH-1},"<"&M{r})+1,"")')
        for c in (12, 13, 14):
            ws.cell(r, c).font = font(7, color="BFBFBF")
    rk = f"$N${H0}:$N${H0+NCH-1}"
    for k in range(1, 31):
        r = 4 + k
        i = f"IFERROR(MATCH({k},{rk},0),0)"
        p = f"N(INDEX(CH_P,{i}))"
        cr = f"((MATCH(INDEX(CH_C,{i}),C_ID,0)-1)*{NSLOT}+(S_DT-1)*7+{p})"
        ok = f"{i}=0"
        ws.cell(r, 1, f'=IF({ok},"",{p})')
        ws.cell(r, 2, f'=IF({ok},"",IFERROR(TEXT(INDEX(D_ST,(S_DT-1)*7+{p}),"h:mm")&"-"&TEXT(INDEX(D_ET,(S_DT-1)*7+{p}),"h:mm"),""))')
        ws.cell(r, 3, f'=IF({ok},"",INDEX(CH_CNAME,{i}))')
        ws.cell(r, 4, f'=IF({ok},"",IFERROR(INDEX(X_SAB,{cr}),INDEX(CH_NS,{i})))')
        ws.cell(r, 5, f'=IF({ok},"",IFERROR(INDEX(X_TT,{cr}),INDEX(CH_NT,{i})))')
        ws.cell(r, 6, f'=IF({ok},"",INDEX(CH_BT,{i}))')
        ws.cell(r, 7, f'=IF({ok},"",IFERROR(INDEX(X_RNAME,{cr}),""))')
        ws.cell(r, 8, f'=IF({ok},"",INDEX(CH_TYPE,{i}))')
        ws.cell(r, 9, f'=IF({ok},"",INDEX(CH_MEMO,{i})&"")')
    grid_style(ws, 5, 34, 1, 9, 30, 11)
    for r in range(5, 35):
        ws.cell(r, 9).alignment = LEFT
    ws["A36"] = '="作成："&TEXT(NOW(),"yyyy/m/d h:mm")&"　教務主任"'
    ws["A36"].font = font(9, color=GRAY_D)
    widths(ws, {"A": 6, "B": 12, "C": 9, "D": 9, "E": 18, "F": 12, "G": 10, "H": 9, "I": 30})
    protect_view(ws)
    print_setup(ws, "A1:I36", False, "A4", "4:4")


def build_print_changes(wb):
    ws = wb.create_sheet(V["p_ch"])
    ws.sheet_properties.tabColor = TAB["E"]
    _print_title(ws, '="日課変更のお知らせ　"&IF(V35_R="当日",' + DATE_TXT + ',TEXT(S_WS,"m/d")&"〜"&TEXT(S_WS+S_DAYS-1,"m/d"))', 8)
    selector(ws, "K1", "当日", "J1", "範囲")
    list_validation(ws, "K1", "=RANGE_LIST")
    name_cell(wb, "V35_R", ws.title, "K1")
    ws["A3"] = ('="本日の行事："&IFERROR(INDEX(E_NAME,MATCH(S_DATE&"|1",E_DK,0)),"なし")'
                '&IFERROR("・"&INDEX(E_NAME,MATCH(S_DATE&"|2",E_DK,0)),"")')
    ws["A3"].font = font(10, True, NAVY)
    heads = ["日付", "校時", "学級", "変更前", "変更後", "区分", "連絡事項", "状態"]
    for j, h in enumerate(heads):
        ws.cell(4, 1 + j, h)
    head_cells(ws, 4, 1, 8, NAVY, WHITE, 11)
    for k in range(1, 61):
        r = 4 + k
        rr = f"IFERROR(MATCH({k},X_RANKC,0),0)"
        ok = f"{rr}=0"
        cr = f"INDEX(X_CR,{rr})"
        ws.cell(r, 1, f'=IF({ok},"",TEXT(INDEX(X_DATE,{rr}),"m/d")&"("&INDEX(D_DOWA,INDEX(X_S,{rr}))&")")')
        ws.cell(r, 2, f'=IF({ok},"",INDEX(X_P,{rr}))')
        ws.cell(r, 3, f'=IF({ok},"",INDEX(X_CNAME,{rr}))')
        ws.cell(r, 4, f'=IF({ok},"",SUBSTITUTE(INDEX(X_BASED,{rr}),CHAR(10)," / "))')
        ws.cell(r, 5, f'=IF({ok},"",SUBSTITUTE(INDEX(X_CURD,{rr}),CHAR(10)," / "))')
        ws.cell(r, 6, f'=IF({ok},"",INDEX(X_CTYPE,{rr}))')
        ws.cell(r, 7, f'=IF({ok},"",INDEX(CH_MEMO,{cr})&"")')
        ws.cell(r, 8, f'=IF({ok},"",IF(INDEX(X_NERR,{rr})>0,"✖要確認","★変更"))')
    grid_style(ws, 5, 64, 1, 8, 24, 10)
    status_cf(ws, "H5:H64", "H5")
    widths(ws, {"A": 9, "B": 5, "C": 9, "D": 18, "E": 18, "F": 9, "G": 28, "H": 9, "J": 6, "K": 8})
    protect_view(ws, ["K1"])
    print_setup(ws, "A1:H64", False, "A4", "4:4")


# ====================================================================== 36〜38 サポート
MANUAL = [
    ("はじめに", ""),
    ("", "EITO 教務主任アシストは、基本時間割（いつもの時間割）に、日々の変更・不在・行事を重ねて「その日の確定日課」を自動で作り、エラーを見つけ、補欠候補と修正案を示すExcelです。"),
    ("", "入力は一度だけ：教員・学級・教科・時間割はマスタに1回入れるだけで、全ての一覧・印刷物に自動で反映されます。"),
    ("毎朝の使い方（3分）", ""),
    ("1", "01 ホームの「対象日付」を今日にする（黄色のセル）。"),
    ("2", "年休・出張などの連絡があれば 10 に1行追加（教員ID・区分・日付・単位）。ホームの数字がすぐ変わります。"),
    ("3", "ホームの「本日の要調整授業」を見る。0件なら終わり。"),
    ("4", "14 自動修正提案で推奨案を確認 → 右側の値を 12 に貼り付け → 状態を「承認」。（または 13 で候補を選ぶ／12 のコマ交換シミュレーターを使う）"),
    ("5", "エラーが0になったら 34 補欠授業依頼表・35 日課変更連絡表を印刷して周知。"),
    ("6", "1日の終わりに日課を確定：15 の確定日課リストを 39 に値で貼り付け（Pro版は「日課を確定」ボタン）。授業時数に反映されます。"),
    ("変更の考え方", ""),
    ("", "基本時間割（08）は直接書き換えません。変更はすべて 12 に1行ずつ登録します。空欄＝元のまま、「なし」＝消す、状態＝案／承認／取消。"),
    ("", "元に戻す：12 の状態を「取消」にするだけ。行を消さないので、30 変更履歴に残ります。"),
    ("", "案を試す：01 ホームの「案のプレビュー」を「すべて」または A/B/C にすると、状態「案」の行を試しに反映した表示になります（承認するまで確定しない）。"),
    ("", "交流・合同など意図した同時配置は、08／12 のグループIDでまとめます。同じグループの授業は教員・教室の重複として数えません。"),
    ("エラーと警告", ""),
    ("", "✖重大エラー：教員・学級・教室の重複、不在・勤務時間外・校務中の配置、未配置、担当条件違反、特別支援の必要人数不足・固定配置の欠如、グループ不整合、存在しないID、二重登録。"),
    ("", "△警告：同じ教科が1日に複数回、連続授業・1日の授業数の上限超過、補欠回数の偏り。"),
    ("", "27 全校エラーチェックに理由と推奨する解決方法が出ます。直すと自動で消えます。"),
    ("色と記号", ""),
    ("", "緑＝通常の授業　水色＝空き　赤＋✖＝重大エラー　オレンジ＋△＝警告　黄＋★＝変更済み　灰＋×／－＝不在・勤務外　紫＋◆＝行事・特別支援。白黒印刷でも記号で分かります。"),
    ("年度初めの設定（初期設定）", ""),
    ("1", "36〜38 を読み、元ファイルを別名で保存（バックアップ）。"),
    ("2", "02 学校基本設定：学校名・曜日数・校時数・午前の終了時刻・上限値・評価点の重み。"),
    ("3", "05 教科・教室：教科ID（例 SUU）は変えない。教科名・略称・年間計画時数を学校の教育課程に合わせる。"),
    ("4", "03 教員・04 学級：IDは一度決めたら変えない。同姓の教員は表示名で区別。"),
    ("5", "06 勤務条件：非常勤講師・渡り教員の勤務時間（曜日ごと）と移動時間。03 の「勤務時間指定」を○に。"),
    ("6", "07 特別支援条件・グループ：必要教員数、固定配置、交流・合同のグループ。"),
    ("7", "08 基本時間割：40 データ取込に既存の表を貼ると変換できます。27 の「基本時間割の問題」が0になるまで直す。"),
    ("8", "11 日課パターン（各校時の時刻）・学校行事・振替。"),
    ("デモデータの消し方", ""),
    ("", "03・04・06・07・08・10・11・12・39 の入力列（白いセル）を消すだけです。灰色の計算列は消さないでください。"),
    ("困ったとき", ""),
    ("", "表示がおかしい：数式の計算方法が「手動」になっていないか（数式タブ→計算方法の設定→自動）。"),
    ("", "シートの保護：一覧・印刷シートは誤操作防止のため保護しています（パスワードなし）。校閲→シート保護の解除で外せます。情報セキュリティ対策ではありません。"),
    ("", "内部シート（_日課・_計算・_教員状態）は非表示です。シート見出しを右クリック→再表示で確認できますが、編集しないでください。"),
    ("", "容量：教員150・学級40・基本時間割1800行・変更500・不在400・行事200。超える場合は docs/データ構造定義.md の手順で拡張。"),
]

NEEDS = [
    ("日々の調整", "年休・出張の連絡は、いつ・どの方法で届きますか？（前日まで／当日朝／電話）"),
    ("日々の調整", "1日に平均何件の補欠・自習監督を手配しますか？最も多い日は？"),
    ("日々の調整", "補欠を頼む先生を決めるとき、何を優先していますか？（同教科・同学年・空き時間・回数・人間関係）"),
    ("日々の調整", "補欠の調整に、1件あたり何分かかっていますか？"),
    ("日々の調整", "授業交換（コマの入れ替え）で、連鎖的に困った経験はありますか？具体例は？"),
    ("日々の調整", "同教科の先生で対応することに、どの程度こだわりますか？"),
    ("勤務条件", "非常勤講師・渡り教員の勤務条件で、配置ミスが起きたことはありますか？"),
    ("勤務条件", "時間休（例：14時から）の扱いで迷うことはありますか？"),
    ("勤務条件", "会議・校務分掌の時間を、時間割の調整で考慮していますか？"),
    ("特別支援", "特別支援学級の教員配置で、必ず守る条件は何ですか？（人数・固定の先生・時間帯）"),
    ("特別支援", "交流及び共同学習の時間が変わったとき、誰がどのように調整していますか？"),
    ("特別支援", "支援員・介助員の配置は時間割とどう連動していますか？"),
    ("施設", "特別教室・体育館の重複で困ることはありますか？体育館は何クラス同時に使えますか？"),
    ("時数", "授業時数の集計はいつ・どの方法で行っていますか？（月末・学期末）"),
    ("時数", "自習や行事による時数の減少を、どのように記録していますか？"),
    ("時数", "時数の不足が分かったとき、どのように回復していますか？"),
    ("行事", "短縮日課・振替授業・学年閉鎖など、変則日課は年に何回程度ありますか？"),
    ("行事", "行事の日の日課（何校時まで・時刻）は、どこで管理していますか？"),
    ("周知", "変更内容をどのように周知していますか？（黒板・紙・校務支援システム・チャット）"),
    ("周知", "同じ内容を何種類の帳票に転記していますか？（職員室黒板・学級連絡・補欠依頼）"),
    ("周知", "周知の漏れで困ったことはありますか？"),
    ("引き継ぎ", "教務主任が代わるとき、何を引き継ぎましたか？引き継ぎで困ったことは？"),
    ("引き継ぎ", "時間割のルール（学校独自の条件）は文書になっていますか？"),
    ("ツール", "今使っている時間割ソフト・Excel・校務支援システムは？不満な点は？"),
    ("ツール", "Excelのマクロは使えますか？（学校のセキュリティ設定）"),
    ("ツール", "Microsoft 365 のExcelですか？バージョンは？Macの先生はいますか？"),
    ("優先度", "このシステムに一番期待する機能を3つ選ぶとしたら？"),
    ("優先度", "毎朝、最初に知りたい情報は何ですか？"),
    ("セキュリティ", "職員の不在理由・生徒情報の扱いで、学校のルールはありますか？"),
    ("言語化されていない課題", "「本当はこうしたいが、手間がかかるのであきらめている」ことはありますか？"),
]


def build_manual(wb):
    ws = wb.create_sheet("36_操作マニュアル")
    title(ws, "36 初期設定・操作マニュアル", "詳しくは docs/操作マニュアル.md と docs/初期設定ガイド.md を参照。", "F", 4)
    r = 5
    for head, body in MANUAL:
        if body == "":
            ws.cell(r, 1, head).font = font(13, True, WHITE)
            for c in range(1, 4):
                ws.cell(r, c).fill = fill(NAVY2)
        else:
            ws.cell(r, 1, head).font = font(11, True, NAVY)
            ws.cell(r, 1).alignment = CENTER
            ws.cell(r, 2, body).font = font(11)
            ws.cell(r, 2).alignment = LEFT
            ws.merge_cells(start_row=r, start_column=2, end_row=r, end_column=3)
            ws.row_dimensions[r].height = 34
        r += 1
    widths(ws, {"A": 22, "B": 70, "C": 40})


def build_needs(wb):
    ws = wb.create_sheet("37_教務主任ニーズ調査")
    title(ws, "37 教務主任ニーズ調査", "実際の教務主任にヒアリングするときの質問票です。回答欄に記入し、優先度（1〜5）をつけてください。分析は docs/ニーズ分析.md。", "F", 8)
    heads = ["No", "分類", "質問", "回答", "優先度(1-5)", "現在の所要時間(分)", "備考"]
    header_row(ws, 5, heads)
    for k, (cat, q) in enumerate(NEEDS, start=1):
        r = 5 + k
        ws.cell(r, 1, k)
        ws.cell(r, 2, cat)
        ws.cell(r, 3, q)
    style_range(ws, 6, 5 + len(NEEDS), 1, 7, align=LEFT)
    for r in range(6, 6 + len(NEEDS)):
        ws.row_dimensions[r].height = 36
        ws.cell(r, 4).fill = fill(YELLOW_L)
        ws.cell(r, 5).fill = fill(YELLOW_L)
        ws.cell(r, 6).fill = fill(YELLOW_L)
    list_validation(ws, f"E6:E{5+len(NEEDS)}", '"1,2,3,4,5"')
    widths(ws, {"A": 4, "B": 14, "C": 56, "D": 40, "E": 9, "F": 10, "G": 20})
    ws.freeze_panes = "A6"


def build_version(wb, version, tests):
    ws = wb.create_sheet("38_バージョン・検証結果")
    title(ws, "38 バージョン情報・検証結果", "検証していない機能を合格扱いにしていません。「未検証」は Excel 実機での確認が必要な項目です。", "F", 6)
    info = [("システム名", "EITO KYOMU ASSIST（EITO 教務主任アシスト）"), ("版", version),
            ("形式", "マクロ不要版（.xlsx）。Pro版のVBAは vba/ フォルダ（導入手順は docs/Pro版_導入手順.md）"),
            ("動作環境（想定）", "Windows版 Microsoft 365 Excel（MAXIFS/MINIFS を使うため Excel 2019 以降）。Mac版 Excel 2019 以降も同じ関数で動作する設計"),
            ("外部通信", "なし（外部リンク・外部サービス・マクロなし）"),
            ("データ", "すべて架空のデモデータ（架空市立えいと中学校）"),
            ("生成方法", "src/build_xlsx.py（Python・openpyxl）で生成し、LibreOffice で再計算して検証")]
    r = 5
    for k, v in info:
        ws.cell(r, 1, k).font = font(10, True, NAVY)
        ws.cell(r, 2, v).font = font(10)
        ws.merge_cells(start_row=r, start_column=2, end_row=r, end_column=6)
        r += 1
    r += 1
    ws.cell(r, 1, "必須テストケースの結果").font = font(12, True, NAVY)
    r += 1
    header_row(ws, r, ["No", "テストケース", "結果", "検証方法", "根拠・備考", ""])
    for k, row in enumerate(tests, start=1):
        rr = r + k
        for j, v in enumerate(row):
            ws.cell(rr, 1 + j, v)
        style_range(ws, rr, rr, 1, 5, align=LEFT, size=9)
        ws.row_dimensions[rr].height = 40
    ws.conditional_formatting.add(f"C{r+1}:C{r+len(tests)}", FormulaRule(formula=[f'C{r+1}="合格"'], fill=fill(GREEN_L)))
    ws.conditional_formatting.add(f"C{r+1}:C{r+len(tests)}", FormulaRule(formula=[f'C{r+1}="不合格"'], fill=fill(RED_L)))
    ws.conditional_formatting.add(f"C{r+1}:C{r+len(tests)}", FormulaRule(formula=[f'C{r+1}="未検証"'], fill=fill(YELLOW_L)))
    widths(ws, {"A": 16, "B": 40, "C": 8, "D": 26, "E": 60, "F": 4})
