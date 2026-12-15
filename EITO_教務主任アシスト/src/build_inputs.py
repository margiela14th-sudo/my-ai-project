"""入力・マスタ系シート（02〜12、39、40）。"""
from __future__ import annotations

import datetime as dt

from openpyxl.styles import Alignment
from openpyxl.worksheet.table import Table, TableStyleInfo

import demo_data as D
from xl_common import *  # noqa: F401,F403

SH = {
    "set": "02_学校基本設定", "tea": "03_教員マスタ", "cls": "04_学級マスタ", "sub": "05_教科・教室マスタ",
    "wc": "06_勤務条件設定", "sp": "07_特別支援条件設定", "base": "08_基本時間割", "week": "09_週間日課編集",
    "abs": "10_年休・出張・欠勤登録", "ev": "11_学校行事・変則日課", "ch": "12_日課変更・コマ交換",
    "log": "39_授業実績データ", "imp": "40_データ取込",
}


def _table(ws, name, ref):
    t = Table(displayName=name, ref=ref)
    t.tableStyleInfo = TableStyleInfo(name="TableStyleLight1", showRowStripes=True)
    ws.add_table(t)


def _col_names(wb, sheet, spec, r1, r2):
    for name, col in spec.items():
        define(wb, name, rng(sheet, col, r1, r2))


def _dl(wb, name, sheet, col, n):
    """プルダウン用の可変長リスト（OFFSET）。"""
    define(wb, name, f"OFFSET({qs(sheet)}!${col}${FIRST},0,0,MAX(1,COUNTA({qs(sheet)}!${col}${FIRST}:${col}${FIRST+n-1})),1)")


def build_settings(wb):
    ws = wb.create_sheet(SH["set"])
    title(ws, "02 学校基本設定", "学校ごとに変わる値はすべてここで設定します。黄色＝入力、灰色＝計算。", "A", 22)
    header_row(ws, 4, ["設定項目", "値", "説明"])
    items = [
        ("S_SCHOOL", "学校名", D.SCHOOL["学校名"], "印刷物の見出しに使用"),
        ("S_FY", "年度", D.SCHOOL["年度"], "西暦"),
        ("S_DAYS", "使用する曜日数", 5, "5＝月〜金、6＝月〜土"),
        ("S_PMAX", "最大校時数", 7, "1日の最大校時（1〜7）"),
        ("S_AMEND", "午前の終了時刻", dt.time(12, 35), "不在登録の「午前」「午後」の境目"),
        ("S_CONSEC", "連続授業の上限", 4, "これを超えると警告"),
        ("S_DAYMAX", "1日の授業数の上限", 5, "これを超えると警告"),
        ("S_SUBWARN", "月の補欠回数の注意ライン", 3, "この回数以上で偏りの警告"),
        ("S_REMW", "残りの授業週数（見込み）", 12, "授業時数の見込み計算に使用。行事・長期休業を除いて学校で入力"),
        ("S_FYEND", "年度末日", dt.date(D.SCHOOL["年度"] + 1, 3, 31), ""),
        ("W_SAME", "補欠の評価点：同一教科", 100, "主教科が同じ教員に加点"),
        ("W_QUAL", "補欠の評価点：担当条件を満たす", 60, "副教科を含めて担当できる教員に加点"),
        ("W_GRADE", "補欠の評価点：同一学年所属", 20, ""),
        ("W_LIGHT", "補欠の評価点：当日の授業が少ない", 5, "（1日の上限－当日の授業数）×この値"),
        ("W_SUBCNT", "補欠の評価点：今月の補欠回数", 10, "回数×この値を減点"),
        ("W_CONSEC", "補欠の評価点：連続授業が上限超え", 30, "担当すると連続上限を超える場合に減点"),
        ("S_USER", "操作者名（履歴用）", "教務主任", "変更履歴の操作者欄の既定値"),
    ]
    for i, (nm, label, val, note) in enumerate(items):
        r = 5 + i
        ws.cell(r, 1, label)
        c = ws.cell(r, 2, val)
        ws.cell(r, 3, note)
        style_range(ws, r, r, 1, 3, align=LEFT)
        c.fill = fill(YELLOW_L)
        c.alignment = CENTER
        if isinstance(val, dt.time):
            c.number_format = "h:mm"
        if isinstance(val, dt.date):
            c.number_format = "yyyy/m/d"
        define(wb, nm, f"{qs(SH['set'])}!$B${r}")
    widths(ws, {"A": 30, "B": 22, "C": 46, "D": 2})

    # 小さな設定表（見出し5行目、データ6行目〜）
    def small(col, head, values, name, width=12, rows=None):
        ws.cell(FIRST - 1, col, head)
        header_row(ws, FIRST - 1, [head], start_col=col)
        n = rows or len(values)
        for i in range(n):
            c = ws.cell(FIRST + i, col, values[i] if i < len(values) else None)
            c.border = BORDER
            c.font = font(10)
            c.alignment = CENTER
        ws.column_dimensions[CL(col)].width = width
        define(wb, name, rng(SH["set"], CL(col), FIRST, FIRST + n - 1))
    # 曜日標準パターン
    small(5, "曜日", D.DOWS, "STD_DOW", 7)
    small(6, "標準パターン", [D.STD_PATTERN[d] for d in D.DOWS], "STD_PAT", 13)
    for i in range(6):
        ws.cell(FIRST + i, 6).fill = fill(YELLOW_L)
    # 不在区分→状態コード
    kinds = [("年休", 6, "不在"), ("時間休", 6, "不在"), ("出張", 6, "不在"), ("病休", 6, "不在"), ("欠勤", 6, "不在"),
             ("研修", 6, "不在"), ("会議", 5, "校務"), ("校務", 5, "校務"), ("他校勤務", 7, "勤務外"), ("授業不可", 5, "校務"),
             ("その他", 6, "不在")]
    small(8, "不在・校務の区分", [k[0] for k in kinds], "M_KIND", 15, 15)
    small(9, "状態コード", [k[1] for k in kinds], "M_CODE", 10, 15)
    small(10, "印刷時の表示", [k[2] for k in kinds], "M_PRINT", 12, 15)
    ws.cell(21, 8, "状態コード：5＝校務・会議、6＝不在、7＝勤務時間外（他校勤務を含む）").font = font(9, color=GRAY_D)
    small(12, "表示モード", ["教科のみ", "教員名のみ", "教科＋教員名", "教科＋教員名＋教室", "エラー箇所のみ", "変更箇所のみ"], "MODE_LIST", 18)
    small(13, "教員表示モード", ["すべて表示", "空き時間のみ", "不在・勤務外のみ"], "TMODE_LIST", 15)
    small(14, "教員区分", ["常勤", "非常勤講師", "渡り教員", "特別支援担当", "管理職", "支援職員", "その他"], "KIND_LIST", 13)
    small(15, "所属", ["1年", "2年", "3年", "特支", "なし"], "GRADE_LIST", 8)
    small(16, "変更区分", ["補欠", "自習監督", "授業交換", "教科変更", "教室変更", "その他"], "CHTYPE_LIST", 10)
    small(17, "不在の単位", ["終日", "午前", "午後", "校時指定", "時間指定"], "UNIT_LIST", 10)
    small(18, "行事の種類", ["学校行事", "学年行事", "全校集会", "学年集会", "定期考査", "職員会議", "三者懇談", "臨時休校", "学年閉鎖", "学級閉鎖", "その他"], "EVTYPE_LIST", 11)
    small(19, "変更の状態", ["案", "承認", "取消"], "ST_LIST", 9)
    small(20, "学年選択", ["1年", "2年", "3年", "特支"], "GSEL_LIST", 9)
    small(21, "案のプレビュー", ["なし", "すべて", "A", "B", "C"], "PREV_LIST", 12)
    small(22, "曜日一覧", D.DOWS, "DOW_LIST", 8)
    define(wb, "SEL_ALL_KIND", rng(SH["set"], "X", FIRST, FIRST + 7))
    small(24, "絞り込み：区分", ["すべて"] + ["常勤", "非常勤講師", "渡り教員", "特別支援担当", "管理職", "支援職員", "その他"], "FK_LIST", 13)
    small(25, "絞り込み：所属", ["すべて", "1年", "2年", "3年", "特支", "なし"], "FG_LIST", 12)
    small(26, "並べ替え", ["マスタ順", "所属順", "教科順", "区分順"], "SORT_LIST", 10)
    small(27, "時数の表示項目", ["年間計画時数", "基本の週時数", "実施済み時数", "今週の確定時数", "残り予定時数", "年度末見込み", "計画との差"], "HMETRIC_LIST", 15)
    small(28, "連絡表の範囲", ["当日", "今週"], "RANGE_LIST", 10)
    small(29, "副教科を含む", ["含む", "含まない"], "INC_LIST", 10)
    ws.cell(FIRST - 1, 30, "教科（絞り込み）")
    header_row(ws, FIRST - 1, ["教科（絞り込み）"], start_col=30)
    ws.cell(FIRST, 30, "すべて")
    for k in range(1, NS + 1):
        ws.cell(FIRST + k, 30, f'=IF(INDEX(S_NAME,{k})="","",INDEX(S_NAME,{k}))')
    define(wb, "V_SUBJSEL", rng(SH["set"], "AD", FIRST, FIRST + NS))
    ws.column_dimensions["AD"].width = 16
    ws.freeze_panes = "A5"
    return ws


def build_teachers(wb):
    sh = SH["tea"]
    ws = wb.create_sheet(sh)
    title(ws, "03 教員マスタ", "教員ID は一度決めたら変えません（氏名が変わっても参照が壊れないように）。同姓の場合は表示名で区別します。", "A", 16)
    legend(ws, 3, 5)
    heads = ["教員ID", "氏名", "表示名（略称）", "区分", "所属", "主教科ID", "副教科ID1", "副教科ID2", "補欠対応", "勤務時間指定",
             "備考", "主教科名", "担当教科リスト", "表示用", "チェック"]
    header_row(ws, 5, heads, calc_from=12)
    last = FIRST + NT - 1
    for i in range(NT):
        r = FIRST + i
        if i < len(D.TEACHERS):
            for j, v in enumerate(D.TEACHERS[i]):
                ws.cell(r, 1 + j, v if v != "" else None)
        ws.cell(r, 12, f'=IF(F{r}="","",IFERROR(INDEX(S_NAME,MATCH(F{r},S_ID,0)),"？"))')
        ws.cell(r, 13, f'=IF(A{r}="","","|"&F{r}&"|"&G{r}&"|"&H{r}&"|")')
        ws.cell(r, 14, f'=IF(A{r}="","",IF(C{r}<>"",C{r},B{r}))')
        ws.cell(r, 15, (f'=IF(A{r}="","",IF(COUNTIF($A${FIRST}:$A${last},A{r})>1,"✖ID重複；","")'
                        f'&IF(B{r}="","✖氏名なし；","")'
                        f'&IF(AND(F{r}<>"",ISNA(MATCH(F{r},S_ID,0))),"✖主教科IDなし；","")'
                        f'&IF(AND(G{r}<>"",ISNA(MATCH(G{r},S_ID,0))),"✖副教科ID1なし；","")'
                        f'&IF(AND(H{r}<>"",ISNA(MATCH(H{r},S_ID,0))),"✖副教科ID2なし；","")'
                        f'&IF(COUNTIF($N${FIRST}:$N${last},N{r})>1,"△表示名が重複（同姓）；",""))'))
    style_range(ws, FIRST, last, 1, 11)
    style_range(ws, FIRST, last, 12, 15, calc=True)
    widths(ws, {"A": 8, "B": 14, "C": 11, "D": 12, "E": 7, "F": 9, "G": 9, "H": 9, "I": 8, "J": 10, "K": 18,
                "L": 10, "M": 18, "N": 10, "O": 30})
    _col_names(wb, sh, {"T_ID": "A", "T_NAME": "B", "T_DISP": "C", "T_KIND": "D", "T_GRADE": "E", "T_S1": "F",
                        "T_S2": "G", "T_S3": "H", "T_SUBOK": "I", "T_RESTR": "J", "T_SLIST": "M", "T_SHOW": "N",
                        "T_CHK": "O"}, FIRST, last)
    _dl(wb, "DL_TID", sh, "A", NT)
    list_validation(ws, f"D{FIRST}:D{last}", "=KIND_LIST")
    list_validation(ws, f"E{FIRST}:E{last}", "=GRADE_LIST")
    for c in "FGH":
        list_validation(ws, f"{c}{FIRST}:{c}{last}", "=DL_SID")
    list_validation(ws, f"I{FIRST}:I{last}", '"○,×"', "補欠・自習監督を頼める教員は○")
    list_validation(ws, f"J{FIRST}:J{last}", '"○"', "非常勤・渡りなど、06 の勤務時間だけ勤務する教員は○")
    ws.freeze_panes = "C6"
    ws.auto_filter.ref = f"A5:O{last}"


def build_classes(wb):
    sh = SH["cls"]
    ws = wb.create_sheet(sh)
    title(ws, "04 学級マスタ", "表示順は上から。学年ごとにまとめて並べてください（一覧の学年見出しに使います）。", "A", 15)
    legend(ws, 3, 5)
    heads = ["学級ID", "学年", "組", "学級名", "区分", "種別（任意）", "担任ID", "副担任ID", "時数参照学年", "担当条件チェック",
             "学年区分", "学年内の順", "学年キー", "担任名", "チェック"]
    header_row(ws, 5, heads, calc_from=11)
    last = FIRST + NC - 1
    for i in range(NC):
        r = FIRST + i
        if i < len(D.CLASSES):
            for j, v in enumerate(D.CLASSES[i]):
                ws.cell(r, 1 + j, v if v != "" else None)
        ws.cell(r, 11, f'=IF(A{r}="","",IF(E{r}="特別支援","特支",B{r}&"年"))')
        ws.cell(r, 12, f'=IF(A{r}="","",COUNTIF($K${FIRST}:K{r},K{r}))')
        ws.cell(r, 13, f'=IF(A{r}="","",K{r}&"|"&L{r})')
        ws.cell(r, 14, f'=IF(G{r}="","",IFERROR(INDEX(T_SHOW,MATCH(G{r},T_ID,0)),"？"))')
        ws.cell(r, 15, (f'=IF(A{r}="","",IF(COUNTIF($A${FIRST}:$A${last},A{r})>1,"✖ID重複；","")'
                        f'&IF(D{r}="","✖学級名なし；","")&IF(AND(E{r}="通常",B{r}=""),"✖学年なし；","")'
                        f'&IF(COUNTIF(B_C,A{r})=0,"△基本時間割の行がない；",""))'))
    style_range(ws, FIRST, last, 1, 10)
    style_range(ws, FIRST, last, 11, 15, calc=True)
    widths(ws, {"A": 8, "B": 6, "C": 5, "D": 11, "E": 9, "F": 11, "G": 8, "H": 9, "I": 10, "J": 12,
                "K": 8, "L": 8, "M": 9, "N": 10, "O": 30})
    _col_names(wb, sh, {"C_ID": "A", "C_GR": "B", "C_NAME": "D", "C_KIND": "E", "C_HR": "G", "C_PLANGR": "I",
                        "C_QCHK": "J", "C_GKEY": "K", "C_GK": "M", "C_CHK": "O"}, FIRST, last)
    _dl(wb, "DL_CID", sh, "A", NC)
    list_validation(ws, f"B{FIRST}:B{last}", '"1,2,3"')
    list_validation(ws, f"E{FIRST}:E{last}", '"通常,特別支援"')
    list_validation(ws, f"G{FIRST}:H{last}", "=DL_TID")
    list_validation(ws, f"I{FIRST}:I{last}", '"1,2,3"')
    list_validation(ws, f"J{FIRST}:J{last}", '"する,しない"', "教科の担当条件（免許等）を確認するか。特別支援学級は学校の判断で「しない」も可")
    ws.freeze_panes = "B6"


def build_subjects(wb):
    sh = SH["sub"]
    ws = wb.create_sheet(sh)
    title(ws, "05 教科・教室マスタ",
          "標準時数は学校教育法施行規則 別表第二（中学校）の値を初期値として入れています。学校の教育課程に合わせて必ず確認してください。", "A", 18)
    legend(ws, 3, 5)
    heads = ["教科ID", "教科名", "略称", "担当条件", "年間計画1年", "年間計画2年", "年間計画3年", "1日複数回を警告", "既定教室ID", "区分", "チェック"]
    header_row(ws, 5, heads, calc_from=11)
    last = FIRST + NS - 1
    for i in range(NS):
        r = FIRST + i
        if i < len(D.SUBJECTS):
            for j, v in enumerate(D.SUBJECTS[i]):
                ws.cell(r, 1 + j, v if v != "" else None)
        ws.cell(r, 11, (f'=IF(A{r}="","",IF(COUNTIF($A${FIRST}:$A${last},A{r})>1,"✖ID重複；","")'
                        f'&IF(COUNTIF($C${FIRST}:$C${last},C{r})>1,"△略称が重複；",""))'))
    style_range(ws, FIRST, last, 1, 10)
    style_range(ws, FIRST, last, 11, 11, calc=True)
    _col_names(wb, sh, {"S_ID": "A", "S_NAME": "B", "S_AB": "C", "S_REQ": "D", "S_H1": "E", "S_H2": "F", "S_H3": "G",
                        "S_WARN2": "H", "S_ROOM": "I", "S_CAT": "J"}, FIRST, last)
    define(wb, "S_HALL", rng(sh, "E", FIRST, last, "G"))
    _dl(wb, "DL_SID", sh, "A", NS)
    _dl(wb, "DL_SNAME", sh, "B", NS)
    list_validation(ws, f"D{FIRST}:D{last}", '"要,不要"', "要＝教員の担当教科に含まれていないとエラー")
    list_validation(ws, f"H{FIRST}:H{last}", '"○"')
    list_validation(ws, f"I{FIRST}:I{last}", "=DL_RID")
    # 教室
    heads2 = ["教室ID", "教室名", "同時使用可能数", "種別", "備考", "チェック"]
    header_row(ws, 5, heads2, start_col=13, calc_from=18)
    for i in range(NR):
        r = FIRST + i
        if i < len(D.ROOMS):
            for j, v in enumerate(D.ROOMS[i]):
                ws.cell(r, 13 + j, v)
        ws.cell(r, 18, f'=IF(M{r}="","",IF(COUNTIF($M${FIRST}:$M${FIRST+NR-1},M{r})>1,"✖ID重複；","")&IF(N(O{r})<1,"✖同時使用可能数を1以上に；",""))')
    style_range(ws, FIRST, FIRST + NR - 1, 13, 17)
    style_range(ws, FIRST, FIRST + NR - 1, 18, 18, calc=True)
    _col_names(wb, sh, {"R_ID": "M", "R_NAME": "N", "R_CAP": "O"}, FIRST, FIRST + NR - 1)
    _dl(wb, "DL_RID", sh, "M", NR)
    ws.cell(FIRST + NS + 1, 1, "出典（初期値）：学校教育法施行規則 別表第二（第73条関係）。技術・家庭の3年は計35時間を技術・家庭で分けた仮の値。"
            "特別支援学級・自立活動は学校の教育課程で設定。").font = font(9, color=GRAY_D)
    widths(ws, {"A": 8, "B": 18, "C": 7, "D": 8, "E": 9, "F": 9, "G": 9, "H": 10, "I": 9, "J": 9, "K": 18, "L": 2,
                "M": 8, "N": 12, "O": 10, "P": 10, "Q": 14, "R": 22})
    ws.freeze_panes = "A6"


def build_worktime(wb):
    sh = SH["wc"]
    ws = wb.create_sheet(sh)
    title(ws, "06 勤務条件設定",
          "03 で「勤務時間指定＝○」の教員（非常勤講師・渡り教員など）は、ここに登録した時間だけ勤務とみなします。曜日ごとに1行。移動時間は勤務時間から差し引きます。", "A", 12)
    legend(ws, 3, 5)
    heads = ["教員ID", "曜日", "校内勤務の開始", "校内勤務の終了", "到着後の移動(分)", "出発前の移動(分)", "備考",
             "氏名", "授業可能の開始(分)", "授業可能の終了(分)"]
    header_row(ws, 5, heads, calc_from=8)
    last = FIRST + NWC - 1
    for i in range(NWC):
        r = FIRST + i
        if i < len(D.WORKTIME):
            for j, v in enumerate(D.WORKTIME[i]):
                ws.cell(r, 1 + j, v)
        ws.cell(r, 8, f'=IF(A{r}="","",IFERROR(INDEX(T_SHOW,MATCH(A{r},T_ID,0)),"？ID"))')
        ws.cell(r, 9, f'=IF(A{r}="","",ROUND(C{r}*1440+N(E{r}),0))')
        ws.cell(r, 10, f'=IF(A{r}="","",ROUND(D{r}*1440-N(F{r}),0))')
        for c in (3, 4):
            ws.cell(r, c).number_format = "h:mm"
    style_range(ws, FIRST, last, 1, 7)
    style_range(ws, FIRST, last, 8, 10, calc=True)
    for r in range(FIRST, last + 1):
        for c in (3, 4):
            ws.cell(r, c).number_format = "h:mm"
    _col_names(wb, sh, {"W_T": "A", "W_DOW": "B", "W_S": "I", "W_E": "J"}, FIRST, last)
    list_validation(ws, f"A{FIRST}:A{last}", "=DL_TID")
    list_validation(ws, f"B{FIRST}:B{last}", "=DOW_LIST")
    widths(ws, {"A": 8, "B": 6, "C": 12, "D": 12, "E": 12, "F": 12, "G": 26, "H": 10, "I": 12, "J": 12})
    ws.freeze_panes = "A6"


def support_rows(base):
    """デモの特別支援条件：全特別支援学級は常に1名以上、あおぞらの自立活動は2名・前田固定。"""
    rows = [("S01", "", 1, 7, 1, "", "", "常時1名以上の教員を配置", ""),
            ("S02", "", 1, 7, 1, "", "", "常時1名以上の教員を配置", ""),
            ("S03", "", 1, 7, 1, "", "", "常時1名以上の教員を配置", "")]
    for c, d, p, s, m, sub, room, g, lock, _ in base:
        if c == "S02" and s == "JIR":
            rows.append(("S02", d, p, p, 2, "T30", "○", "自立活動（2名体制・担任固定）", ""))
    return rows


def build_support(wb, base):
    sh = SH["sp"]
    ws = wb.create_sheet(sh)
    title(ws, "07 特別支援条件設定",
          "障害名・診断名などの個人情報は入力しません。学級単位で、必要な教員数と固定配置だけを登録します。右側は交流・合同などの「意図された同時配置」グループです。", "A", 21)
    legend(ws, 3, 5)
    heads = ["学級ID", "曜日（空欄＝毎日）", "開始校時", "終了校時", "必要教員数", "固定教員ID", "変更不可", "内容", "備考",
             "曜日キー", "行番号", "学級名", "固定教員名"]
    header_row(ws, 5, heads, calc_from=10)
    last = FIRST + NSP - 1
    rows = support_rows(base)
    for i in range(NSP):
        r = FIRST + i
        if i < len(rows):
            for j, v in enumerate(rows[i]):
                ws.cell(r, 1 + j, v if v != "" else None)
        ws.cell(r, 10, f'=IF(A{r}="","",IF(B{r}="","全",B{r}))')
        ws.cell(r, 11, f'=IF(A{r}="","",ROW()-{FIRST-1})')
        ws.cell(r, 12, f'=IF(A{r}="","",IFERROR(INDEX(C_NAME,MATCH(A{r},C_ID,0)),"？ID"))')
        ws.cell(r, 13, f'=IF(F{r}="","",IFERROR(INDEX(T_SHOW,MATCH(F{r},T_ID,0)),"？ID"))')
    style_range(ws, FIRST, last, 1, 9)
    style_range(ws, FIRST, last, 10, 13, calc=True)
    _col_names(wb, sh, {"SP_C": "A", "SP_P1": "C", "SP_P2": "D", "SP_N": "E", "SP_FIX": "F", "SP_DOW": "J",
                        "SP_NO": "K"}, FIRST, last)
    list_validation(ws, f"A{FIRST}:A{last}", "=DL_CID")
    list_validation(ws, f"B{FIRST}:B{last}", "=DOW_LIST")
    list_validation(ws, f"F{FIRST}:F{last}", "=DL_TID")
    list_validation(ws, f"G{FIRST}:G{last}", '"○"')
    # グループ
    heads2 = ["グループID", "種類", "構成学級数", "表示名", "説明", "チェック"]
    header_row(ws, 5, heads2, start_col=15, calc_from=20)
    lastg = FIRST + NG - 1
    for i in range(NG):
        r = FIRST + i
        if i < len(D.GROUPS):
            for j, v in enumerate(D.GROUPS[i]):
                ws.cell(r, 15 + j, v)
        ws.cell(r, 20, f'=IF(O{r}="","",IF(COUNTIF($O${FIRST}:$O${lastg},O{r})>1,"✖ID重複；","")&IF(N(Q{r})<2,"✖構成学級数は2以上；",""))')
    style_range(ws, FIRST, lastg, 15, 19)
    style_range(ws, FIRST, lastg, 20, 20, calc=True)
    _col_names(wb, sh, {"G_ID": "O", "G_KIND": "P", "G_N": "Q", "G_DISP": "R"}, FIRST, lastg)
    _dl(wb, "DL_GID", sh, "O", NG)
    list_validation(ws, f"P{FIRST}:P{lastg}", '"交流及び共同学習,合同授業,TT,その他"')
    widths(ws, {"A": 8, "B": 10, "C": 8, "D": 8, "E": 9, "F": 9, "G": 8, "H": 28, "I": 12, "J": 7, "K": 6, "L": 10, "M": 10,
                "N": 2, "O": 10, "P": 16, "Q": 9, "R": 14, "S": 28, "T": 20})
    ws.freeze_panes = "A6"


def build_base(wb, base):
    sh = SH["base"]
    ws = wb.create_sheet(sh)
    title(ws, "08 基本時間割",
          "1行＝1学級・1曜日・1校時。ここは「いつもの時間割」で、日々の変更は 12 に登録します（ここを直接書き換えない）。グループIDは交流・合同など意図した同時配置。", "B", 22)
    legend(ws, 3, 5)
    heads = ["学級ID", "曜日", "校時", "教科ID", "主担当ID", "補助ID", "教室ID", "グループID", "ロック", "備考",
             "キー", "学級名", "教科名", "主担当名", "補助名", "教室名", "主担当キー", "補助キー", "教室キー", "チェック", "問題", "累計"]
    header_row(ws, 5, heads, calc_from=11)
    last = FIRST + NB - 1
    for i in range(NB):
        r = FIRST + i
        if i < len(base):
            for j, v in enumerate(base[i]):
                ws.cell(r, 1 + j, v if v != "" else None)
        p = r - 1
        ws.cell(r, 11, f'=IF(A{r}="","",A{r}&"|"&B{r}&"|"&C{r})')
        ws.cell(r, 12, f'=IF(A{r}="","",IFERROR(INDEX(C_NAME,MATCH(A{r},C_ID,0)),"？"))')
        ws.cell(r, 13, f'=IF(D{r}="","",IFERROR(INDEX(S_AB,MATCH(D{r},S_ID,0)),"？"))')
        ws.cell(r, 14, f'=IF(E{r}="","",IFERROR(INDEX(T_SHOW,MATCH(E{r},T_ID,0)),"？"))')
        ws.cell(r, 15, f'=IF(F{r}="","",IFERROR(INDEX(T_SHOW,MATCH(F{r},T_ID,0)),"？"))')
        ws.cell(r, 16, f'=IF(G{r}="","",IFERROR(INDEX(R_NAME,MATCH(G{r},R_ID,0)),"？"))')
        # 同一グループ内で同じ教員を二重に数えない
        ws.cell(r, 17, (f'=IF(OR(A{r}="",E{r}=""),"",IF(H{r}="",E{r}&"|"&B{r}&"|"&C{r},'
                        f'IF(COUNTIFS($H$5:H{p},H{r},$B$5:B{p},B{r},$C$5:C{p},C{r},$E$5:E{p},E{r})'
                        f'+COUNTIFS($H$5:H{p},H{r},$B$5:B{p},B{r},$C$5:C{p},C{r},$F$5:F{p},E{r})=0,E{r}&"|"&B{r}&"|"&C{r},"")))'))
        ws.cell(r, 18, (f'=IF(OR(A{r}="",F{r}="",F{r}=E{r}),"",IF(H{r}="",F{r}&"|"&B{r}&"|"&C{r},'
                        f'IF(COUNTIFS($H$5:H{p},H{r},$B$5:B{p},B{r},$C$5:C{p},C{r},$E$5:E{p},F{r})'
                        f'+COUNTIFS($H$5:H{p},H{r},$B$5:B{p},B{r},$C$5:C{p},C{r},$F$5:F{p},F{r})=0,F{r}&"|"&B{r}&"|"&C{r},"")))'))
        ws.cell(r, 19, (f'=IF(OR(A{r}="",G{r}=""),"",IF(H{r}="",G{r}&"|"&B{r}&"|"&C{r},'
                        f'IF(COUNTIFS($H$5:H{p},H{r},$B$5:B{p},B{r},$C$5:C{p},C{r},$G$5:G{p},G{r})=0,G{r}&"|"&B{r}&"|"&C{r},"")))'))
        ws.cell(r, 20, (f'=IF(A{r}="","",IF(COUNTIF(B_KEY,K{r})>1,"✖同じ学級・曜日・校時の二重登録；","")'
                        f'&IF(ISNA(MATCH(A{r},C_ID,0)),"✖学級IDがマスタにない；","")'
                        f'&IF(ISNA(MATCH(B{r},DOW_LIST,0)),"✖曜日が不正；","")'
                        f'&IF(OR(M{r}="？",N{r}="？",O{r}="？",P{r}="？"),"✖存在しないID；","")'
                        f'&IF(AND(H{r}<>"",ISNA(MATCH(H{r},G_ID,0))),"✖グループIDがない；","")'
                        f'&IF(AND(D{r}<>"",E{r}=""),"✖担当教員が未入力；","")'
                        f'&IF(AND(E{r}<>"",COUNTIF(B_KM,E{r}&"|"&B{r}&"|"&C{r})+COUNTIF(B_KS,E{r}&"|"&B{r}&"|"&C{r})>1),"✖主担当が同じ時刻に重複；","")'
                        f'&IF(AND(F{r}<>"",COUNTIF(B_KM,F{r}&"|"&B{r}&"|"&C{r})+COUNTIF(B_KS,F{r}&"|"&B{r}&"|"&C{r})>1),"✖補助が同じ時刻に重複；","")'
                        f'&IF(AND(S{r}<>"",COUNTIF(B_KR,G{r}&"|"&B{r}&"|"&C{r})>IFERROR(INDEX(R_CAP,MATCH(G{r},R_ID,0)),1)),"✖教室の同時使用数超過；",""))'))
        ws.cell(r, 21, f'=IF(ISNUMBER(SEARCH("✖",T{r})),1,0)')
        ws.cell(r, 22, f'=U{r}' if i == 0 else f'=V{p}+U{r}')
    style_range(ws, FIRST, last, 1, 10)
    style_range(ws, FIRST, last, 11, 22, calc=True)
    _col_names(wb, sh, {"B_C": "A", "B_DOW": "B", "B_P": "C", "B_S": "D", "B_M": "E", "B_SUB": "F", "B_R": "G",
                        "B_G": "H", "B_LOCK": "I", "B_KEY": "K", "B_KM": "Q", "B_KS": "R", "B_KR": "S", "B_CHK": "T",
                        "B_BAD": "U", "B_CUM": "V"}, FIRST, last)
    list_validation(ws, f"A{FIRST}:A{last}", "=DL_CID")
    list_validation(ws, f"B{FIRST}:B{last}", "=DOW_LIST")
    list_validation(ws, f"D{FIRST}:D{last}", "=DL_SID")
    list_validation(ws, f"E{FIRST}:F{last}", "=DL_TID")
    list_validation(ws, f"G{FIRST}:G{last}", "=DL_RID")
    list_validation(ws, f"H{FIRST}:H{last}", "=DL_GID")
    list_validation(ws, f"I{FIRST}:I{last}", '"○"', "○＝自動修正で動かさない授業")
    widths(ws, {"A": 7, "B": 5, "C": 5, "D": 7, "E": 8, "F": 7, "G": 7, "H": 8, "I": 6, "J": 10, "K": 12, "L": 8, "M": 6,
                "N": 9, "O": 9, "P": 8, "Q": 11, "R": 11, "S": 11, "T": 34, "U": 5, "V": 5})
    ws.freeze_panes = "D6"
    ws.auto_filter.ref = f"A5:V{last}"


def build_absence(wb, absences):
    sh = SH["abs"]
    ws = wb.create_sheet(sh)
    title(ws, "10 年休・出張・欠勤登録",
          "登録した瞬間に、影響する授業が 01 ホーム・27 エラーチェック・13 補欠候補に出ます。備考は内部用で、全校向けの印刷物には出しません。", "B", 22)
    legend(ws, 3, 5)
    heads = ["教員ID", "区分", "開始日", "終了日（空欄＝同日）", "単位", "開始校時", "終了校時", "開始時刻", "終了時刻",
             "毎週の曜日", "備考（内部用）",
             "氏名", "状態コード", "実効開始日", "実効終了日", "実効開始(分)", "実効終了(分)", "実効開始校時", "実効終了校時",
             "曜日キー", "有効", "今週の影響授業", "チェック"]
    header_row(ws, 5, heads, calc_from=12)
    last = FIRST + NAB - 1
    for i in range(NAB):
        r = FIRST + i
        if i < len(absences):
            for j, v in enumerate(absences[i]):
                ws.cell(r, 1 + j, v if v != "" else None)
        ws.cell(r, 12, f'=IF(A{r}="","",IFERROR(INDEX(T_SHOW,MATCH(A{r},T_ID,0)),"？ID"))')
        ws.cell(r, 13, f'=IF(A{r}="","",IFERROR(INDEX(M_CODE,MATCH(B{r},M_KIND,0)),6))')
        ws.cell(r, 14, f'=IF(A{r}="","",IF(C{r}="",IF(J{r}<>"",1,""),C{r}))')
        ws.cell(r, 15, f'=IF(A{r}="","",IF(D{r}="",IF(C{r}="",IF(J{r}<>"",99999,""),C{r}),D{r}))')
        ws.cell(r, 16, f'=IF(A{r}="","",ROUND(IF(E{r}="午後",S_AMEND,IF(E{r}="時間指定",N(H{r}),0))*1440,0))')
        ws.cell(r, 17, f'=IF(A{r}="","",ROUND(IF(E{r}="午前",S_AMEND,IF(E{r}="時間指定",N(I{r}),1))*1440,0))')
        ws.cell(r, 18, f'=IF(A{r}="","",IF(E{r}="校時指定",N(F{r}),0))')
        ws.cell(r, 19, f'=IF(A{r}="","",IF(E{r}="校時指定",IF(G{r}="",N(F{r}),N(G{r})),99))')
        ws.cell(r, 20, f'=IF(A{r}="","",IF(J{r}="","全",J{r}))')
        ws.cell(r, 21, (f'=IF(OR(A{r}="",N{r}="",O{r}="",ISNA(MATCH(A{r},T_ID,0)),ISNA(MATCH(E{r},UNIT_LIST,0))),0,'
                        f'IF(AND(E{r}="時間指定",OR(H{r}="",I{r}="")),0,IF(AND(E{r}="校時指定",F{r}=""),0,1)))'))
        ws.cell(r, 22, f'=IF(U{r}=1,COUNTIFS(X_MAIN,A{r},X_EABS,1)+COUNTIFS(X_MAIN,A{r},X_EOUT,1)+COUNTIFS(X_MAIN,A{r},X_EMEET,1),"")')
        ws.cell(r, 23, (f'=IF(A{r}="","",IF(U{r}=0,"✖入力不足（教員ID・開始日・単位・時刻／校時を確認）","")'
                        f'&IF(AND(U{r}=1,O{r}<N{r}),"✖終了日が開始日より前",""))'))
        for c in (3, 4, 14, 15):
            ws.cell(r, c).number_format = "yyyy/m/d"
        for c in (8, 9):
            ws.cell(r, c).number_format = "h:mm"
    style_range(ws, FIRST, last, 1, 11)
    style_range(ws, FIRST, last, 12, 23, calc=True)
    for r in range(FIRST, last + 1):
        for c in (3, 4, 14, 15):
            ws.cell(r, c).number_format = "m/d"
        for c in (8, 9):
            ws.cell(r, c).number_format = "h:mm"
    _col_names(wb, sh, {"A_T": "A", "A_KIND": "B", "A_CODE": "M", "A_D1": "N", "A_D2": "O", "A_TS": "P", "A_TE": "Q",
                        "A_PS": "R", "A_PE": "S", "A_DOW": "T", "A_OK": "U"}, FIRST, last)
    list_validation(ws, f"A{FIRST}:A{last}", "=DL_TID")
    list_validation(ws, f"B{FIRST}:B{last}", "=M_KIND")
    list_validation(ws, f"E{FIRST}:E{last}", "=UNIT_LIST")
    list_validation(ws, f"J{FIRST}:J{last}", "=DOW_LIST", "毎週の固定条件のときだけ曜日を選ぶ（開始日・終了日は適用期間。空欄なら常に）")
    widths(ws, {"A": 8, "B": 9, "C": 9, "D": 10, "E": 9, "F": 7, "G": 7, "H": 8, "I": 8, "J": 8, "K": 20,
                "L": 9, "M": 6, "N": 8, "O": 8, "P": 8, "Q": 8, "R": 6, "S": 6, "T": 5, "U": 5, "V": 9, "W": 30})
    ws.freeze_panes = "B6"


def build_events(wb, events, date_patterns):
    sh = SH["ev"]
    ws = wb.create_sheet(sh)
    title(ws, "11 学校行事・変則日課",
          "左：行事（対象の授業を「行事」に置き換えます）　中：日付ごとの日課パターン・振替　右：日課パターン（各校時の開始・終了時刻）", "B", 24)
    legend(ws, 3, 5)
    heads = ["日付", "行事名", "対象", "開始校時", "終了校時", "種類", "備考", "行番号", "日内順", "キー"]
    header_row(ws, 5, heads, calc_from=8)
    last = FIRST + NEV - 1
    for i in range(NEV):
        r = FIRST + i
        if i < len(events):
            for j, v in enumerate(events[i]):
                ws.cell(r, 1 + j, v)
        ws.cell(r, 8, f'=IF(A{r}="","",ROW()-{FIRST-1})')
        ws.cell(r, 9, f'=IF(A{r}="","",COUNTIF($A${FIRST}:A{r},A{r}))')
        ws.cell(r, 10, f'=IF(A{r}="","",A{r}&"|"&I{r})')
        ws.cell(r, 1).number_format = "yyyy/m/d"
    style_range(ws, FIRST, last, 1, 7)
    style_range(ws, FIRST, last, 8, 10, calc=True)
    for r in range(FIRST, last + 1):
        ws.cell(r, 1).number_format = "m/d(aaa)"
    _col_names(wb, sh, {"E_D": "A", "E_NAME": "B", "E_TG": "C", "E_P1": "D", "E_P2": "E", "E_TYPE": "F", "E_NO": "H",
                        "E_DK": "J"}, FIRST, last)
    list_validation(ws, f"C{FIRST}:C{last}", '"全校,1年,2年,3年,特支"', "全校・学年・特支のほか、学級IDを直接入力してもよい")
    list_validation(ws, f"F{FIRST}:F{last}", "=EVTYPE_LIST")
    # 日付別日課
    heads2 = ["日付", "日課パターンID", "時間割の曜日（振替）", "理由", "チェック"]
    header_row(ws, 5, heads2, start_col=12, calc_from=16)
    lastd = FIRST + NDP - 1
    for i in range(NDP):
        r = FIRST + i
        if i < len(date_patterns):
            for j, v in enumerate(date_patterns[i]):
                ws.cell(r, 12 + j, v if v != "" else None)
        ws.cell(r, 16, (f'=IF(L{r}="","",IF(COUNTIF($L${FIRST}:$L${lastd},L{r})>1,"✖日付が重複；","")'
                        f'&IF(AND(M{r}<>"",M{r}<>"休日",COUNTIF(PT_ID,M{r})=0),"✖パターンIDがない；",""))'))
    style_range(ws, FIRST, lastd, 12, 15)
    style_range(ws, FIRST, lastd, 16, 16, calc=True)
    for r in range(FIRST, lastd + 1):
        ws.cell(r, 12).number_format = "m/d(aaa)"
    _col_names(wb, sh, {"DP_D": "L", "DP_P": "M", "DP_DOW": "N"}, FIRST, lastd)
    list_validation(ws, f"N{FIRST}:N{lastd}", "=DOW_LIST", "この日に別の曜日の時間割で授業するときだけ選ぶ")
    # パターン
    heads3 = ["パターンID", "名称", "校時", "開始", "終了", "キー"]
    header_row(ws, 5, heads3, start_col=18, calc_from=23)
    lastp = FIRST + NPT - 1
    prow = []
    for pid, (nm, times) in D.PATTERNS.items():
        for p, (s, e) in enumerate(times, start=1):
            prow.append((pid, nm, p, s, e))
    for i in range(NPT):
        r = FIRST + i
        if i < len(prow):
            for j, v in enumerate(prow[i]):
                ws.cell(r, 18 + j, v)
        ws.cell(r, 23, f'=IF(R{r}="","",R{r}&"|"&T{r})')
    style_range(ws, FIRST, lastp, 18, 22)
    style_range(ws, FIRST, lastp, 23, 23, calc=True)
    for r in range(FIRST, lastp + 1):
        ws.cell(r, 21).number_format = "h:mm"
        ws.cell(r, 22).number_format = "h:mm"
    _col_names(wb, sh, {"PT_ID": "R", "PT_NAME": "S", "PT_P": "T", "PT_S": "U", "PT_E": "V", "PT_KEY": "W"}, FIRST, lastp)
    list_validation(ws, f"M{FIRST}:M{lastd}", '=OFFSET(' + qs(sh) + f'!$R${FIRST},0,0,MAX(1,COUNTA({qs(sh)}!$R${FIRST}:$R${lastp})),1)',
                    "「休日」と入力すると授業なし")
    widths(ws, {"A": 10, "B": 16, "C": 7, "D": 7, "E": 7, "F": 10, "G": 12, "H": 6, "I": 6, "J": 10, "K": 2,
                "L": 10, "M": 12, "N": 12, "O": 16, "P": 18, "Q": 2, "R": 9, "S": 18, "T": 5, "U": 7, "V": 7, "W": 8})
    ws.freeze_panes = "A6"


def build_changes(wb, changes):
    sh = SH["ch"]
    ws = wb.create_sheet(sh)
    title(ws, "12 日課変更・コマ交換",
          "変更はすべてここに1行ずつ登録します（基本時間割は書き換えない）。空欄＝元のまま、「なし」＝消す。状態が「承認」の行だけ確定日課に反映（「案」は 01 のプレビュー設定で試し表示）。", "B", 30)
    legend(ws, 3, 5)
    heads = ["No", "登録日時", "対象日付", "学級ID", "校時", "区分", "新教科ID", "新主担当ID", "新補助ID", "新教室ID", "新グループID",
             "状態", "案ID", "理由（内部用・印刷しない）", "連絡事項（印刷可）", "操作者", "関連No",
             "キー", "適用", "行番号", "曜日", "学級名", "変更前の教科", "変更前の教員", "変更後の教科", "変更後の教員", "適用状況"]
    header_row(ws, 5, heads, calc_from=18)
    last = FIRST + NCH - 1
    for i in range(NCH):
        r = FIRST + i
        if i < len(changes):
            for j, v in enumerate(changes[i]):
                ws.cell(r, 1 + j, v if v != "" else None)
        ws.cell(r, 18, f'=IF(OR(C{r}="",D{r}="",E{r}=""),"",C{r}&"|"&D{r}&"|"&E{r})')
        ws.cell(r, 19, (f'=IF(R{r}="",0,IF(L{r}="承認",1,IF(AND(L{r}="案",S_PREVIEW<>"なし",'
                        f'OR(S_PREVIEW="すべて",M{r}=S_PREVIEW)),1,0)))'))
        ws.cell(r, 20, f'=ROW()-{FIRST-1}')
        dowe = (f'IFERROR(IF(INDEX(DP_DOW,MATCH(C{r},DP_D,0))="",1/0,INDEX(DP_DOW,MATCH(C{r},DP_D,0))),'
                f'CHOOSE(WEEKDAY(C{r},2),"月","火","水","木","金","土","日"))')
        ws.cell(r, 21, f'=IF(C{r}="","",{dowe})')
        ws.cell(r, 22, f'=IF(D{r}="","",IFERROR(INDEX(C_NAME,MATCH(D{r},C_ID,0)),"？ID"))')
        brow = f'MATCH(D{r}&"|"&U{r}&"|"&E{r},B_KEY,0)'
        ws.cell(r, 23, f'=IF(R{r}="","",IFERROR(INDEX(S_AB,MATCH(INDEX(B_S,{brow}),S_ID,0)),""))')
        ws.cell(r, 24, f'=IF(R{r}="","",IFERROR(INDEX(T_SHOW,MATCH(INDEX(B_M,{brow}),T_ID,0)),""))')
        ws.cell(r, 25, f'=IF(R{r}="","",IF(G{r}="",W{r},IF(G{r}="なし","（なし）",IFERROR(INDEX(S_AB,MATCH(G{r},S_ID,0)),"？"))))')
        ws.cell(r, 26, f'=IF(R{r}="","",IF(H{r}="",X{r},IF(H{r}="なし","（なし）",IFERROR(INDEX(T_SHOW,MATCH(H{r},T_ID,0)),"？"))))')
        ws.cell(r, 27, (f'=IF(R{r}="","",IF(S{r}=0,IF(L{r}="取消","取消（反映しない）","未適用（"&L{r}&"）"),'
                        f'IF(_xlfn.MAXIFS(CH_NO,CH_KEY,R{r},CH_APPLY,1)=T{r},"適用中","後の行で上書き")))'))
    style_range(ws, FIRST, last, 1, 17)
    style_range(ws, FIRST, last, 18, 27, calc=True)
    for r in range(FIRST, last + 1):
        ws.cell(r, 2).number_format = "m/d h:mm"
        ws.cell(r, 3).number_format = "m/d(aaa)"
    _col_names(wb, sh, {"CH_D": "C", "CH_C": "D", "CH_P": "E", "CH_TYPE": "F", "CH_S": "G", "CH_M": "H", "CH_SUB": "I",
                        "CH_R": "J", "CH_G": "K", "CH_ST": "L", "CH_PLAN": "M", "CH_MEMO": "O", "CH_KEY": "R",
                        "CH_APPLY": "S", "CH_NO": "T", "CH_CNAME": "V", "CH_BS": "W", "CH_BT": "X", "CH_NS": "Y",
                        "CH_NT": "Z", "CH_STATE": "AA"}, FIRST, last)
    define(wb, "CH_NUM", rng(sh, "A", FIRST, last))
    define(wb, "CH_TS", rng(sh, "B", FIRST, last))
    define(wb, "CH_REASON", rng(sh, "N", FIRST, last))
    define(wb, "CH_USER", rng(sh, "P", FIRST, last))
    list_validation(ws, f"D{FIRST}:D{last}", "=DL_CID")
    list_validation(ws, f"F{FIRST}:F{last}", "=CHTYPE_LIST")
    list_validation(ws, f"L{FIRST}:L{last}", "=ST_LIST")
    list_validation(ws, f"M{FIRST}:M{last}", '"A,B,C"')
    widths(ws, {"A": 5, "B": 10, "C": 9, "D": 7, "E": 5, "F": 8, "G": 8, "H": 9, "I": 8, "J": 8, "K": 9, "L": 6, "M": 5,
                "N": 18, "O": 18, "P": 9, "Q": 6, "R": 14, "S": 5, "T": 5, "U": 5, "V": 8, "W": 8, "X": 9, "Y": 8, "Z": 9,
                "AA": 16})
    ws.freeze_panes = "F6"
    ws.auto_filter.ref = f"A5:AA{last}"
    return ws


def build_log(wb, logrows):
    sh = SH["log"]
    ws = wb.create_sheet(sh)
    title(ws, "39 授業実績データ",
          "日課を確定した日の授業を1行ずつ記録します（Pro版は「日課を確定」ボタンで自動追記。マクロなし版は 15 の確定日課リストを値で貼り付け）。区分が「授業」の行だけ授業時数に計上します。", "D", 9)
    heads = ["日付", "学級ID", "校時", "教科ID", "主担当ID", "区分", "変更あり", "確定日時"]
    header_row(ws, 5, heads)
    for i, row in enumerate(logrows):
        for j, v in enumerate(row):
            ws.cell(FIRST + i, 1 + j, v)
    for r in range(FIRST, FIRST + max(len(logrows), 50)):
        ws.cell(r, 1).number_format = "yyyy/m/d"
        ws.cell(r, 8).number_format = "yyyy/m/d h:mm"
    last = FIRST + NLOG - 1
    _col_names(wb, sh, {"L_D": "A", "L_C": "B", "L_P": "C", "L_S": "D", "L_T": "E", "L_K": "F"}, FIRST, last)
    widths(ws, {"A": 11, "B": 8, "C": 6, "D": 8, "E": 9, "F": 7, "G": 8, "H": 16})
    ws.freeze_panes = "A6"


def build_import(wb):
    sh = SH["imp"]
    ws = wb.create_sheet(sh)
    title(ws, "40 データ取込",
          "既存の時間割表（学級を横、曜日・校時を縦に並べた表）を貼り付けると、08 基本時間割の形式に変換します。変換結果を値で 08 に貼り付けてください。", "F", 30)
    ws["A4"] = "① 下の黄色の表に、教科名（または略称）を貼り付け"
    ws["A4"].font = font(11, True, NAVY)
    ws["A5"] = "曜日"
    ws["B5"] = "校時"
    for c in range(12):
        ws.cell(5, 3 + c, None)
    header_row(ws, 5, ["曜日", "校時"] + [f"学級ID{c+1}" for c in range(12)])
    ws["A6"] = "（学級IDを入力→）"
    for c in range(12):
        cell = ws.cell(6, 3 + c, D.CLASSES[c][0] if c < len(D.CLASSES) else None)
        cell.fill = fill(YELLOW_L)
        cell.border = BORDER
    r0 = 7
    for i, d in enumerate(D.DOWS[:5]):
        for p in range(1, 8):
            r = r0 + i * 7 + p - 1
            ws.cell(r, 1, d)
            ws.cell(r, 2, p)
            for c in range(12):
                cell = ws.cell(r, 3 + c)
                cell.fill = fill(YELLOW_L)
                cell.border = BORDER
    ws.cell(4, 16, "② 同じ形で教員名（表示名）を貼り付け")
    ws.cell(4, 16).font = font(11, True, NAVY)
    header_row(ws, 5, ["曜日", "校時"] + [f"学級{c+1}" for c in range(12)], start_col=16)
    for i, d in enumerate(D.DOWS[:5]):
        for p in range(1, 8):
            r = r0 + i * 7 + p - 1
            ws.cell(r, 16, d)
            ws.cell(r, 17, p)
            for c in range(12):
                cell = ws.cell(r, 18 + c)
                cell.fill = fill(YELLOW_L)
                cell.border = BORDER
    # 変換結果
    ws.cell(4, 31, "③ 変換結果（08 の A〜F 列に「値で貼り付け」）")
    ws.cell(4, 31).font = font(11, True, NAVY)
    header_row(ws, 5, ["学級ID", "曜日", "校時", "教科ID", "主担当ID", "補助ID", "確認"], start_col=31, calc_from=31)
    n = 12 * 35
    for k in range(n):
        r = 6 + k
        c = k // 35
        s = k % 35
        src_r = r0 + s
        cc = CL(3 + c)
        tc = CL(18 + c)
        ws.cell(r, 31, f'=IF(OR(${cc}$6="",{cc}{src_r}=""),"",${cc}$6)')
        ws.cell(r, 32, f'=IF(AE{r}="","",$A${src_r})')
        ws.cell(r, 33, f'=IF(AE{r}="","",$B${src_r})')
        ws.cell(r, 34, (f'=IF(AE{r}="","",IFERROR(INDEX(S_ID,MATCH({cc}{src_r},S_NAME,0)),'
                        f'IFERROR(INDEX(S_ID,MATCH({cc}{src_r},S_AB,0)),"？"&{cc}{src_r})))'))
        ws.cell(r, 35, (f'=IF(OR(AE{r}="",{tc}{src_r}=""),"",IFERROR(INDEX(T_ID,MATCH({tc}{src_r},T_SHOW,0)),'
                        f'IFERROR(INDEX(T_ID,MATCH({tc}{src_r},T_NAME,0)),"？"&{tc}{src_r})))'))
        ws.cell(r, 36, "")
        ws.cell(r, 37, f'=IF(AE{r}="","",IF(OR(LEFT(AH{r},1)="？",LEFT(AI{r},1)="？"),"✖マスタに無い名前","OK"))')
    style_range(ws, 6, 6 + n - 1, 31, 37, calc=True)
    ws.cell(r0 + 36, 1, "※ Power Query で CSV を取り込む方法は docs/初期設定ガイド.md にあります（M コード付き・Excel 実機で要確認）。").font = font(9, color=GRAY_D)
    widths(ws, {"A": 6, "B": 5, "P": 6, "Q": 5, "AE": 8, "AF": 5, "AG": 5, "AH": 8, "AI": 9, "AJ": 6, "AK": 16})
    for c in range(12):
        ws.column_dimensions[CL(3 + c)].width = 7
        ws.column_dimensions[CL(18 + c)].width = 7
    ws.freeze_panes = "A6"
