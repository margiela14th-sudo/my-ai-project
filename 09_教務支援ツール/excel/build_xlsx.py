"""Excel版（マクロなし .xlsx）を作る。Excel 2010 以降の関数だけを使う。
使い方: python3 build_xlsx.py 出力先.xlsx  （このあと LibreOffice で再計算して値を保存する）"""
import sys, json
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side, Protection
from openpyxl.utils import get_column_letter as L
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.formatting.rule import FormulaRule
from openpyxl.workbook.defined_name import DefinedName

F = 'BIZ UDPゴシック'; NAVY = '1F3A5F'
IN = PatternFill('solid', fgColor='FFF7DC'); HD = PatternFill('solid', fgColor='DCE3EC'); CALC = PatternFill('solid', fgColor='F4F5F7')
thin = Side(style='thin', color='666666'); med = Side(style='medium', color='000000'); BX = Border(left=thin, right=thin, top=thin, bottom=thin)
C = Alignment(horizontal='center', vertical='center', wrap_text=True); CS = Alignment(horizontal='center', vertical='center', shrink_to_fit=True)
LW = Alignment(vertical='center', wrap_text=True); LS = Alignment(vertical='center', shrink_to_fit=True); LT = Alignment(vertical='top', wrap_text=True)
wb = Workbook(); wb.remove(wb.active)
NEV, NEX, ND, NP, NB, NSP, NCL, NPL, NSUB = 600, 1500, 366, 8, 13, 6, 60, 3000, 24
SH = ['使い方', '初期設定', '行事マスター', '年間予定①', '年間予定②', '年間予定③', '年間予定④', '月間予定', '週間予定', '週案', '日課テンプレート', '特別支援学級日課', '日別設定', '時間割', '週案入力', '目標時数', '授業時数集計', 'エラーチェック', '計算', '展開', 'リスト']
S = {n: wb.create_sheet(n) for n in SH}
q = lambda n: "'" + n + "'!"
def put(ws, a, v=None, fill=None, al=None, b=False, sz=11, nf=None, bd=True, inp=False, color=None):
    c = ws[a]; c.value = v; c.font = Font(name=F, size=sz, bold=b, color=color); c.alignment = al or (LW if bd else Alignment(vertical='center'))
    if inp: fill = IN; c.protection = Protection(locked=False)
    if fill: c.fill = fill
    if nf: c.number_format = nf
    if bd: c.border = BX
    return c
def head(ws, row, col, names, **k):
    for i, n in enumerate(names): put(ws, f'{L(col+i)}{row}', n, HD, C, True, **k)
def title(ws, t, a='A1', sz=16): put(ws, a, t, None, LS if 0 else Alignment(vertical='center'), True, sz, bd=False, color=NAVY)
def widths(ws, d):
    for k, v in d.items(): ws.column_dimensions[k].width = v
def dv(ws, rng, f, msg=None, typ='list', blank=True, **k):
    d = DataValidation(type=typ, formula1=f, allow_blank=blank, **k); d.showErrorMessage = True; d.errorTitle = '入力を確認してください'; d.error = msg or '一覧から選んでください'; ws.add_data_validation(d); d.add(rng)
def page(ws, area, land=True, paper=9, rows=None):
    ws.print_area = area; ws.page_setup.orientation = 'landscape' if land else 'portrait'; ws.page_setup.paperSize = paper; ws.page_setup.fitToWidth = 1; ws.page_setup.fitToHeight = 1 if rows is None else 0; ws.sheet_properties.pageSetUpPr.fitToPage = True
    m = ws.page_margins; m.left = m.right = .35; m.top = m.bottom = .35; m.header = m.footer = .1; ws.print_options.horizontalCentered = True
    if rows: ws.print_title_rows = rows
def frame(ws, r0, c0, r1, c1):
    for r in range(r0, r1+1):
        for c in range(c0, c1+1):
            x = ws.cell(r, c); b = x.border; x.border = Border(left=med if c == c0 else b.left, right=med if c == c1 else b.right, top=med if r == r0 else b.top, bottom=med if r == r1 else b.bottom)
def guard(ws): 
    p = ws.protection; p.sheet = True; p.formatColumns = False; p.formatRows = False; p.formatCells = False; p.sort = True; p.autoFilter = False
WDF = lambda d: f'MID("日月火水木金土",WEEKDAY({d}),1)'
TG = lambda x: f'SUBSTITUTE(SUBSTITUTE("・"&SUBSTITUTE(SUBSTITUTE({x}&"","、","・"),",","・")&"・","・全学年・","・全校・"),"・特支・","・特別支援学級・")'
FY = '初期設定!$C$4'; D0 = f'DATE({FY},4,1)'
GREY = PatternFill('solid', bgColor='DEDEDE')

# ---------- 初期設定 ----------
ws = S['初期設定']; title(ws, '初期設定'); put(ws, 'D1', '黄色のマスに入力します。白・灰色のマスは自動計算です。', bd=False)
for r, (n, v) in enumerate([('学校名', ''), ('年度（西暦）', 2026), ('校種', '小学校'), ('1日の校時数', 6), ('授業時間（分）', 45), ('時数の数え方', 'コマ'), ('配布版', '校内用')], 3): put(ws, f'B{r}', n, HD); put(ws, f'C{r}', v, inp=True)
dv(ws, 'C4', '2022', '2022～2098の西暦で入力してください', 'whole', formula2='2098', operator='between'); dv(ws, 'C5', '"小学校,中学校"'); dv(ws, 'C6', '1', '1～8', 'whole', formula2='8', operator='between'); dv(ws, 'C7', '10', '10～90', 'whole', formula2='90', operator='between'); dv(ws, 'C8', '"コマ,分"'); dv(ws, 'C9', '"校内用,保護者用"')
put(ws, 'B10', '「保護者用」にすると、年間・月間・週間の予定から会議・出張・校内行事・連絡事項が消えます。', sz=9, bd=False); ws.merge_cells('B10:I10')
head(ws, 3, 5, ['学期', '始まり', '終わり'])
for i, (n, a, b) in enumerate([('1学期', f'=DATE(C4,4,1)', '=DATE(C4,8,31)'), ('2学期', '=DATE(C4,9,1)', '=DATE(C4,12,31)'), ('3学期', '=DATE(C4+1,1,1)', '=DATE(C4+1,3,31)')]): put(ws, f'E{4+i}', n, inp=True); put(ws, f'F{4+i}', a, inp=True, nf='yyyy/m/d'); put(ws, f'G{4+i}', b, inp=True, nf='yyyy/m/d')
put(ws, 'E7', '2学期制は3行目を空にします。', sz=9, bd=False)
put(ws, 'B12', '曜日ごとの基本の日課', b=True, bd=False, color=NAVY); head(ws, 13, 2, ['対象', '主な学年', '月', '火', '水', '木', '金', '土'])
put(ws, 'B14', '全校', HD); put(ws, 'C14', '', CALC)
for c in range(4, 10): put(ws, f'{L(c)}14', '通常日課', inp=True, al=CS)
for r in range(15, 15+NSP):
    for c in range(2, 10): put(ws, f'{L(c)}{r}', None, inp=True, al=CS)
put(ws, 'B21', '15行目から下は特別支援学級です。学級名を入れると学級一覧に加わります。日課が空なら全校と同じです（個人名は入れないでください）。', sz=9, bd=False); ws.merge_cells('B21:I21')
dv(ws, 'D14:I20', 'リスト!$H$3:$H$15')
head(ws, 23, 2, ['学年', '学級数'])
for i in range(9): put(ws, f'B{24+i}', f'{i+1}年' if i < 6 else None, inp=True); put(ws, f'C{24+i}', 2 if i < 6 else None, inp=True)
dv(ws, 'C24:C32', '0', '0～15の数', 'whole', formula2='15', operator='between'); dv(ws, 'C15:C20', '$B$24:$B$32')
head(ws, 2, 11, ['学級一覧', '実施確定日']); put(ws, 'M2', '「実施確定日」は、その日までの授業を週案と照らして確かめた日付です。入れた日までだけが実施時数になります。', sz=9, bd=False); ws.merge_cells('M2:M6')
for i in range(NCL): put(ws, f'K{3+i}', f'=リスト!AE{3+i}', CALC, CS); put(ws, f'L{3+i}', None, inp=True, nf='m/d')
dv(ws, f'L3:L{2+NCL}', f'DATE($C$4,4,1)', '年度内の日付を入力してください', 'date', formula2='DATE($C$4+1,3,31)', operator='between')
ws['M2'].alignment = LT; page(ws, 'A1:M62', True); widths(ws, dict(A=2, B=17, C=16, D=13, E=13, F=13, G=13, H=13, I=13, J=3, K=14, L=13, M=34))

# ---------- リスト ----------
ws = S['リスト']
def col(c, r, vals):
    for i, v in enumerate(vals): ws[f'{c}{r+i}'] = v
ws['A1'] = '自動計算用のシート（編集しない）'; col('A', 3, ['学校行事', '学年行事', '校外行事', '会議・研修', '出張', '休業日', '授業日']); col('E', 3, list('月火水木金土'))
for i, n in enumerate(['日課名', '給食', '下校', '清掃', 'コマ数'] + [f'始{p}' for p in range(1, 9)] + [f'終{p}' for p in range(1, 9)]): ws.cell(2, 8+i, n)
# ---------- 日課テンプレート ----------
DEF = json.load(open(sys.argv[2])) if len(sys.argv) > 2 else []
NI = 18
def bells(ws, slots, k0, per):
    for s in range(slots):
        r0 = 3 + (s // per) * (NI + 5); c0 = 1 + (s % per) * 5; cc = [L(c0+i) for i in range(5)]; b = DEF[k0+s] if k0+s < len(DEF) else None
        put(ws, f'{cc[0]}{r0}', '日課名', HD, CS); put(ws, f'{cc[1]}{r0}', b and b['name'], inp=True, al=CS, b=True); ws.merge_cells(f'{cc[1]}{r0}:{cc[4]}{r0}')
        for c in cc[2:]: ws[f'{c}{r0}'].border = BX
        put(ws, f'{cc[0]}{r0+1}', '開始', HD, CS); put(ws, f'{cc[1]}{r0+1}', b and '=TIME(%d,%d,0)' % tuple(map(int, b['items'][0]['t1'].split(':'))), inp=True, al=CS, nf='h:mm'); ws[f'{cc[1]}{r0+1}'].value = b and sum(x*y for x, y in zip(map(int, b['items'][0]['t1'].split(':')), (60, 1)))/1440
        put(ws, f'{cc[2]}{r0+1}', '給食', HD, CS); put(ws, f'{cc[3]}{r0+1}', b and b['lunch'], inp=True, al=CS); ws.merge_cells(f'{cc[3]}{r0+1}:{cc[4]}{r0+1}'); ws[f'{cc[4]}{r0+1}'].border = BX; dv(ws, f'{cc[3]}{r0+1}', '"有,無"')
        for i, n in enumerate(['種類', '活動名', '分', '始', '終']): put(ws, f'{cc[i]}{r0+2}', n, HD, CS, True, 10)
        a, z = r0+3, r0+2+NI
        for i in range(NI):
            r = a+i; it = b['items'][i] if b and i < len(b['items']) else None; mn = it and (lambda f: f(it['t2'])-f(it['t1']))(lambda t: int(t.split(':')[0])*60+int(t.split(':')[1]))
            put(ws, f'{cc[0]}{r}', it and it['kind'], inp=True, al=CS, sz=10); put(ws, f'{cc[1]}{r}', it and it['name'], inp=True, al=LS, sz=10); put(ws, f'{cc[2]}{r}', mn, inp=True, al=CS, sz=10)
            put(ws, f'{cc[3]}{r}', f'=IF({cc[2]}{r}="","",' + (f'{cc[1]}{r0+1}' if i == 0 else f'MAX({cc[1]}{r0+1},{cc[4]}{a}:{cc[4]}{r-1})') + ')', CALC, CS, nf='h:mm', sz=10); put(ws, f'{cc[4]}{r}', f'=IF({cc[2]}{r}="","",{cc[3]}{r}+{cc[2]}{r}/1440)', CALC, CS, nf='h:mm', sz=10)
        dv(ws, f'{cc[0]}{a}:{cc[0]}{z}', '"朝の会,授業,休憩,給食,清掃,帰りの会,その他"'); dv(ws, f'{cc[2]}{a}:{cc[2]}{z}', '1', '分は1～600の整数', 'whole', formula2='600', operator='between')
        put(ws, f'{cc[0]}{z+1}', '下校', HD, CS); put(ws, f'{cc[1]}{z+1}', b and b.get('dx'), inp=True, al=CS, nf='h:mm'); put(ws, f'{cc[2]}{z+1}', '（空なら最後の終了時刻）', sz=8, al=LS); ws.merge_cells(f'{cc[2]}{z+1}:{cc[4]}{z+1}'); [setattr(ws[f'{c}{z+1}'], 'border', BX) for c in cc[3:]]
        frame(ws, r0, c0, z+1, c0+4)
        ws.conditional_formatting.add(f'{cc[0]}{a}:{cc[4]}{z}', FormulaRule(formula=[f'${cc[0]}{a}="授業"'], font=Font(bold=True)))
        R = 3+k0+s; l = S['リスト']; Q = q(ws.title); rg = lambda c: f'{Q}${c}${a}:${c}${z}'
        l[f'H{R}'] = f'=IF({Q}{cc[1]}{r0}="","",{Q}{cc[1]}{r0})'; l[f'I{R}'] = f'={Q}{cc[3]}{r0+1}&""'; l[f'J{R}'] = f'=IF({Q}{cc[1]}{z+1}<>"",{Q}{cc[1]}{z+1},IF(MAX({rg(cc[4])})=0,"",MAX({rg(cc[4])})))'; l[f'K{R}'] = f'=IF(COUNTIF({rg(cc[0])},"清掃")>0,"有","無")'; l[f'L{R}'] = f'=COUNTIF({rg(cc[0])},"授業")'
        for p in range(1, 9):
            # p番目の授業の行：SMALLで求める
            m = f'SUMPRODUCT(SMALL(({rg(cc[0])}="授業")*(ROW({rg(cc[0])})-{a-1})+({rg(cc[0])}<>"授業")*999,{p}))'
            l[f'{L(12+p)}{R}'] = f'=IF(L{R}<{p},"",INDEX({rg(cc[3])},{m}))'; l[f'{L(20+p)}{R}'] = f'=IF(L{R}<{p},"",INDEX({rg(cc[4])},{m}))'
        for i, w in enumerate([8, 15, 5, 6.5, 6.5]): ws.column_dimensions[cc[i]].width = w
for n, k, k0, per in (('日課テンプレート', 10, 0, 5), ('特別支援学級日課', 3, 10, 3)):
    ws = S[n]; title(ws, '日課表' if k0 == 0 else '特別支援学級の日課表'); put(ws, 'G1', '黄色に入力。「分」を変えると、あとの時刻が自動でずれます。', bd=False, sz=9); bells(ws, k, k0, per); page(ws, f'A1:{L(per*5)}{3+(k-1)//per*(NI+5)+NI+3}')
    for r in range(1, 52): ws.row_dimensions[r].height = 17 if r > 1 else 26

# ---------- リスト（学級・祝日） ----------
ws = S['リスト']; ws['AI2'] = '累計'
for i in range(9): ws[f'AI{3+i}'] = f'=SUM(初期設定!C$23:C{23+i})' if i else 0
ws['AI12'] = '=SUM(初期設定!C24:C32)'
for i in range(NCL):
    r = 3+i; n = i+1; ws[f'AD{r}'] = f'=IF({n}<=$AI$12,MATCH({n-1},$AI$3:$AI$11,1),0)'
    ws[f'AG{r}'] = f'=IF(AD{r}>0,0,IF({n}-$AI$12>{NSP},0,IF(INDEX(初期設定!$B$15:$B$20,{n}-$AI$12)="",0,{n}-$AI$12)))'
    ws[f'AE{r}'] = f'=IF(AD{r}>0,INDEX(初期設定!$B$24:$B$32,AD{r})&({n}-INDEX($AI$3:$AI$11,AD{r}))&"組",IF(AG{r}>0,INDEX(初期設定!$B$15:$B$20,AG{r}),""))'
    ws[f'AF{r}'] = f'=IF(AD{r}>0,INDEX(初期設定!$B$24:$B$32,AD{r}),IF(AG{r}>0,INDEX(初期設定!$C$15:$C$20,AG{r})&"",""))'
nth = lambda y, m, n: f'=DATE({y},{m},1)+MOD(2-WEEKDAY(DATE({y},{m},1)),7)+{(n-1)*7}'; N = f'({FY}+1)'; eq = lambda y, m, k: f'=DATE({y},{m},INT({k}+0.242194*({y}-1980)-INT(({y}-1980)/4)))'
for i, (n, f) in enumerate([('昭和の日', f'=DATE({FY},4,29)'), ('憲法記念日', f'=DATE({FY},5,3)'), ('みどりの日', f'=DATE({FY},5,4)'), ('こどもの日', f'=DATE({FY},5,5)'), ('海の日', nth(FY, 7, 3)), ('山の日', f'=DATE({FY},8,11)'), ('敬老の日', nth(FY, 9, 3)), ('秋分の日', eq(FY, 9, 23.2488)), ('スポーツの日', nth(FY, 10, 2)), ('文化の日', f'=DATE({FY},11,3)'), ('勤労感謝の日', f'=DATE({FY},11,23)'), ('元日', f'=DATE({N},1,1)'), ('成人の日', nth(N, 1, 2)), ('建国記念の日', f'=DATE({N},2,11)'), ('天皇誕生日', f'=DATE({N},2,23)'), ('春分の日', eq(N, 3, 20.8431))]): ws[f'AK{3+i}'] = f; ws[f'AK{3+i}'].number_format = 'yyyy/m/d'; ws[f'AL{3+i}'] = n
ws['B3'] = '公開'; ws['B4'] = '校内'
CLN, CLG, CLS = 'リスト!$AE$3:$AE$62', 'リスト!$AF$3:$AF$62', 'リスト!$AG$3:$AG$62'; BN = 'リスト!$H$3:$H$15'; bl = lambda c, nm: f'INDEX(リスト!${c}$3:${c}$15,MATCH({nm},{BN},0))'

# ---------- 行事マスター ----------
ws = S['行事マスター']; title(ws, '行事マスター'); put(ws, 'F1', f'年間・月間・週間・週案・時数は、すべてこの表から自動で表示されます（{NEV}件まで）。HTML版のCSVはこの列順のまま貼り付けられます（値として貼り付け）。', bd=False, sz=9)
MH = ['日付', '終了日', '曜日', '開始', '終了', '行事名', '区分', '対象', '場所', '公開', '日課', '授業カット', '時数扱い', '給食', '下校', '備考', '状態', '特支参加']
M0 = 4; M1 = M0+NEV-1; head(ws, 3, 1, MH); HX = ['日数', '累計', '有効', '内部'] + [f'c{p}' for p in range(1, NP+1)]
for i, n in enumerate(HX): ws.cell(3, 20+i, n)
for r in range(M0, M1+1):
    for i in range(18):
        a = f'{L(i+1)}{r}'
        if i == 2: put(ws, a, f'=IF(W{r}=1,{WDF(f"A{r}")},"")' if 0 else f'=IF(ISNUMBER(A{r}),{WDF(f"A{r}")},"")', CALC, CS, sz=10)
        else: put(ws, a, None, inp=True, al=LS if i in (5, 15) else CS, sz=10, nf={0: 'yyyy/m/d', 1: 'yyyy/m/d', 3: 'h:mm', 4: 'h:mm', 14: 'h:mm', 11: '@'}.get(i))
    ws[f'S{r}'] = f'=IF(V{r}=1,A{r},0)'; ws[f'V{r}'] = f'=IF(AND(ISNUMBER(A{r}),F{r}<>""),1,0)'; ws[f'T{r}'] = f'=IF(V{r}=1,MAX(1,MIN(130,IF(ISNUMBER(B{r}),B{r}-A{r}+1,1))),0)'; ws[f'U{r}'] = 0 if r == M0 else f'=U{r-1}+T{r-1}'; ws[f'W{r}'] = f'=IF(OR(G{r}="会議・研修",G{r}="出張",J{r}="校内"),1,0)'
    for p in range(1, NP+1): ws[f'{L(23+p)}{r}'] = f'=IF($L{r}="",0,IF(ISNUMBER(FIND(",{p},",","&$L{r}&",")),1,IFERROR(IF(AND({p}>=VALUE(LEFT($L{r},FIND("-",$L{r})-1)),{p}<=VALUE(MID($L{r},FIND("-",$L{r})+1,2))),1,0),0)))'
rg = lambda c: f'{c}{M0}:{c}{M1}'
dv(ws, f'A{M0}:B{M1}', 'DATE(2022,4,1)', '日付で入力してください（例 2026/4/8）', 'date', formula2='DATE(2099,3,31)', operator='between'); dv(ws, rg('G'), 'リスト!$A$3:$A$9'); dv(ws, rg('J'), 'リスト!$B$3:$B$4'); dv(ws, rg('K'), BN); dv(ws, rg('N'), '"有,無"'); dv(ws, rg('Q'), '"要確認"')
dv(ws, f'D{M0}:E{M1}', '0', '時刻で入力してください（例 9:30）', 'time', formula2='0.99999', operator='between')
ws.conditional_formatting.add(f'A{M0}:R{M1}', FormulaRule(formula=[f'$Q{M0}="要確認"'], font=Font(color='B3261E')))
widths(ws, dict(zip('ABCDEFGHIJKLMNOPQR', [12, 12, 5, 7, 7, 32, 12, 14, 12, 7, 15, 10, 12, 6, 8, 22, 8, 22])))
for i in range(len(HX)+1): ws.column_dimensions[L(19+i)].hidden = True
ws.freeze_panes = 'G4'; ws.auto_filter.ref = f'A3:R{M1}'; page(ws, f'A1:R{M1}', True, 9, '3:3')
MR = lambda c: f'行事マスター!${c}${M0}:${c}${M1}'

# ---------- 展開（期間行事を1日ずつに） ----------
ws = S['展開']; X0, X1 = 3, 2+NEX; XR = lambda c: f'展開!${c}${X0}:${c}${X1}'
G = [('年間', 'K'), ('学校', 'O'), ('学年', 'S'), ('校外', 'W'), ('会議', 'AA')]
ws['A1'] = f'=行事マスター!U{M1}+行事マスター!T{M1}'
for i, n in enumerate(['行', '位置', '日付', '長さ', '名称', '名称(時刻)', '区分', '日課日', '開校', '休業']): ws.cell(2, 1+i, n)
from openpyxl.utils import column_index_from_string as CI
for r in range(X0, X1+1):
    n = r-X0; I = lambda c: f'INDEX({MR(c)},A{r})'
    ws[f'A{r}'] = f'=IF({n}>=$A$1,"",MATCH({n},{MR("U")},1))'; ws[f'B{r}'] = f'=IF(A{r}="","",{n}-{I("U")})'; ws[f'C{r}'] = f'=IF(A{r}="","",{I("A")}+B{r})'; ws[f'D{r}'] = f'=IF(A{r}="",0,{I("T")})'; ws[f'G{r}'] = f'=IF(A{r}="","",{I("G")}&"")'
    ws[f'E{r}'] = f'=IF(A{r}="","",IF(AND(D{r}>7,B{r}>0,B{r}<D{r}-1),"",IF(OR({I("H")}="",{I("H")}="全校",ISNUMBER(FIND({I("H")},{I("F")}))),"",{I("H")}&"：")&{I("F")}&IF(D{r}>7,IF(B{r}=0,"（～"&MONTH({I("B")})&"/"&DAY({I("B")})&"）","（終）"),"")))'
    ws[f'F{r}'] = f'=IF(E{r}="","",E{r}&IF(ISNUMBER({I("D")}),"（"&TEXT({I("D")},"h:mm")&"～"&IF(ISNUMBER({I("E")}),TEXT({I("E")},"h:mm"),"")&"）",""))'
    ws[f'H{r}'] = f'=IF(A{r}="","",IF({I("K")}<>"",C{r},""))'; ws[f'I{r}'] = f'=IF(A{r}="",0,IF(OR(G{r}="授業日",AND({I("K")}<>"",D{r}=1,G{r}<>"休業日",G{r}<>"会議・研修",G{r}<>"出張")),1,0))'; ws[f'J{r}'] = f'=IF(G{r}="休業日",1,0)'
    vis = f'AND(E{r}<>"",OR(初期設定!$C$9<>"保護者用",{I("W")}=0))'; cond = {'年間': f'G{r}<>"会議・研修",G{r}<>"出張"', '学校': f'OR(G{r}="学校行事",G{r}="休業日",G{r}="授業日",G{r}="")', '学年': f'G{r}="学年行事"', '校外': f'G{r}="校外行事"', '会議': f'OR(G{r}="会議・研修",G{r}="出張")'}
    for g, c in G:
        a, b, k, t = [L(CI(c)+j) for j in range(4)]; lab = f'E{r}' if g == '年間' else f'F{r}'
        ws[f'{a}{r}'] = f'=IF(A{r}="",0,IF(AND({vis},{cond[g]}),1,0))'; ws[f'{b}{r}'] = f'=IF({a}{r}=1,COUNTIFS(C${X0}:C{r},C{r},{a}${X0}:{a}{r},1),0)'; ws[f'{k}{r}'] = f'=IF({a}{r}=1,C{r}&"|"&{b}{r},"")'; ws[f'{t}{r}'] = f'=IF({a}{r}=0,"",IF({b}{r}=1,{lab},INDEX({t}$2:{t}{r-1},MATCH(C{r}&"|"&({b}{r}-1),{k}$2:{k}{r-1},0))&"、"&{lab}))'
    # 時数集計で選んだ学級に当てはまるか
    tg = TG(I("H")); K = '授業時数集計!$C$3'; KG = '授業時数集計!$F$3'; KS = '授業時数集計!$H$3'
    ws[f'AE{r}'] = f'=IF(A{r}="",0,IF(AND({I("L")}<>"",OR({I("H")}="",ISNUMBER(FIND("・全校・",{tg})),ISNUMBER(FIND("・"&{K}&"・",{tg})),AND({KG}<>"",ISNUMBER(FIND("・"&{KG}&"・",{tg}))),AND({KS}>0,ISNUMBER(FIND("・特別支援学級・",{tg}))),AND({KS}=0,ISNUMBER(FIND("・通常学級・",{tg})))),NOT(ISNUMBER(FIND({K}&"=不参加",{I("R")}&"")))),1,0))'
    for p in range(1, NP+1): ws[f'{L(31+p)}{r}'] = f'=IF(AE{r}=0,"",IF({I(L(23+p))}=1,C{r},""))'

# ---------- 日別設定 ----------
ws = S['日別設定']; title(ws, '日別設定'); put(ws, 'E1', 'その日だけの変更と連絡事項です。空欄は自動（行事の日課 → 曜日の基本）。週の連絡は月曜の行（年度初めの週は4月1日の行）に入れます。', bd=False, sz=9)
head(ws, 3, 1, ['日付', '曜', '行事（自動）', '日課（自動）', '日課の変更', '給食', '清掃', '下校', '時間割の曜日', '備考（配布）', '連絡事項（校内）', '週の連絡']); Z0 = 4; Z1 = Z0+ND-1
for i in range(NSP): put(ws, f'{L(13+i)}3', f'=IF(初期設定!B{15+i}="","特支{i+1}",初期設定!B{15+i})&"の日課"', HD, C, True, 9)
K0 = 3; K1 = K0+ND-1; KR = lambda c: f'計算!${c}${K0}:${c}${K1}'
for i in range(ND):
    r, k = Z0+i, K0+i; put(ws, f'A{r}', f'=計算!A{k}', CALC, CS, nf='m/d'); put(ws, f'B{r}', f'=計算!W{k}', CALC, CS); put(ws, f'C{r}', f'=計算!G{k}', CALC, LS, sz=9); put(ws, f'D{r}', f'=計算!O{k}', CALC, CS, sz=9)
    ws[f'T{r}'] = f'=計算!N{k}'
    for c in 'EFGHIJKLMNOPQR': put(ws, f'{c}{r}', None, inp=True, al=LS if c in 'JKL' else CS, sz=10, nf='h:mm' if c == 'H' else None)
dv(ws, f'E{Z0}:E{Z1}', BN); dv(ws, f'F{Z0}:G{Z1}', '"有,無"'); dv(ws, f'I{Z0}:I{Z1}', '"月,火,水,木,金"'); dv(ws, f'M{Z0}:R{Z1}', BN); ws.conditional_formatting.add(f'A{Z0}:D{Z1}', FormulaRule(formula=[f'$T{Z0}=1'], fill=GREY)); ws.column_dimensions['T'].hidden = True
widths(ws, dict(A=7, B=4, C=34, D=14, E=14, F=6, G=6, H=7, I=8, J=22, K=30, L=34, M=13, N=13, O=13, P=13, Q=13, R=13)); ws.freeze_panes = 'D4'; page(ws, f'A1:R{Z1}', True, 9, '3:3')
ZR = lambda c: f'日別設定!${c}${Z0}:${c}${Z1}'

# ---------- 時間割 ----------
ws = S['時間割']; title(ws, '基本時間割'); put(ws, 'D1', '学級名は初期設定から自動で入ります。右側は特別支援学級の「交流先の学級」です。', bd=False, sz=9); head(ws, 3, 1, ['学級', '校時', '月', '火', '水', '木', '金', '土']); head(ws, 3, 10, ['交流先 月', '火', '水', '木', '金', '土'])
T0 = 4; T1 = T0+NCL*NP-1
for i in range(NCL):
    for p in range(NP):
        r = T0+i*NP+p; put(ws, f'A{r}', f'=リスト!AE{3+i}', CALC, CS, p == 0); put(ws, f'B{r}', p+1, CALC, CS)
        for c in 'CDEFGHJKLMNO': put(ws, f'{c}{r}', None, inp=True, al=CS)
    frame(ws, T0+i*NP, 1, T0+i*NP+NP-1, 8)
dv(ws, f'J{T0}:O{T1}', CLN); widths(ws, dict(A=14, B=6, I=2, **{c: 12 for c in 'CDEFGH'}, **{c: 10 for c in 'JKLMNO'})); ws.freeze_panes = 'C4'; page(ws, f'A1:H{T1}', False, 9, '3:3')
# ---------- 週案入力 ----------
ws = S['週案入力']; title(ws, '週案入力'); put(ws, 'D1', '学習内容と、基本時間割から変えた教科を1行ずつ入れます。「なし」は授業なし。行事で授業カットの時間に授業をしたときも教科を入れます。', bd=False, sz=9); head(ws, 3, 1, ['日付', '学級', '校時', '教科の変更', '学習内容', '交流先']); P0, P1 = 4, 3+NPL
for r in range(P0, P1+1):
    for c, nf in zip('ABCDEF', ['yyyy/m/d', None, None, None, None, None]): put(ws, f'{c}{r}', None, inp=True, al=LS if c == 'E' else CS, nf=nf, sz=10)
    ws[f'H{r}'] = f'=IF(OR(A{r}="",B{r}="",C{r}=""),"",A{r}&"|"&B{r}&"|"&C{r})'
ws.column_dimensions['H'].hidden = True; dv(ws, f'A{P0}:A{P1}', 'DATE(2022,4,1)', '日付で入力', 'date', formula2='DATE(2099,3,31)', operator='between'); dv(ws, f'B{P0}:B{P1}', CLN); dv(ws, f'F{P0}:F{P1}', CLN); dv(ws, f'C{P0}:C{P1}', '1', '1～8', 'whole', formula2='8', operator='between'); widths(ws, dict(A=12, B=14, C=6, D=16, E=60, F=12)); ws.freeze_panes = 'A4'; page(ws, f'A1:F{P1}', False, 9, '3:3')
PR = lambda c: f'週案入力!${c}${P0}:${c}${P1}'
ow = lambda d, c, p, col: f'IFERROR(INDEX({PR(col)},MATCH({d}&"|"&{c}&"|"&{p},{PR("H")},0))&"","")'
# ---------- 計算（1日1行） ----------
ws = S['計算']
for i, n in enumerate(['日付', '曜', '祝日元', '連続', '祝日', '行', '年間', '学校', '学年', '校外', '会議', '開校', '休業', '休み', '日課', '給食', '清掃', '下校', 'コマ', '学期', '月', '曜番', '曜名', '変更']): ws.cell(2, 1+i, n)
KC, KSN = '授業時数集計!$C$3', '授業時数集計!$H$3'
for i in range(ND):
    r = K0+i; z = Z0+i; prev = lambda c: f'{c}{r-1}' if i else '""'
    ws[f'A{r}'] = f'=IF({D0}+{i}>DATE({FY}+1,3,31),"",{D0}+{i})'; ws[f'B{r}'] = f'=IF(A{r}="",0,WEEKDAY(A{r}))'; ws[f'C{r}'] = f'=IF(A{r}="","",IFERROR(INDEX(リスト!$AL$3:$AL$18,MATCH(A{r},リスト!$AK$3:$AK$18,0)),""))'
    ws[f'D{r}'] = f'=IF(C{r}="",0,IF(OR(B{r}=1,{f"D{r-1}=1" if i else "FALSE"}),1,0))'; ws[f'E{r}'] = f'=IF(C{r}<>"",C{r},' + (f'IF(AND(C{r-1}<>"",D{r-1}=1),"振替休日",IF(AND(C{r-1}<>"",{f"C{r+1}" if i < ND-1 else chr(34)*2}<>"",B{r}<>1),"国民の休日",""))' if i else '""') + ')'
    for (g, c), o in zip(G, 'GHIJK'):
        a, b, k, t = [L(CI(c)+j) for j in range(4)]; ws[f'{o}{r}'] = f'=IF(A{r}="","",IFERROR(INDEX({XR(t)},MATCH(A{r}&"|"&COUNTIFS({XR("C")},A{r},{XR(a)},1),{XR(k)},0)),""))'
    ws[f'L{r}'] = f'=IF(A{r}="",0,IF(COUNTIFS({XR("C")},A{r},{XR("I")},1)>0,1,0))'; ws[f'M{r}'] = f'=IF(A{r}="",0,IF(COUNTIFS({XR("C")},A{r},{XR("J")},1)>0,1,0))'; ws[f'N{r}'] = f'=IF(A{r}="",1,IF(AND(L{r}=0,OR(B{r}=1,B{r}=7,E{r}<>"",M{r}=1)),1,0))'
    ws[f'V{r}'] = f'=IF(A{r}="",1,IF(日別設定!I{z}<>"",FIND(日別設定!I{z},"月火水木金"),IF(B{r}=1,6,B{r}-1)))'; base = f'INDEX(初期設定!$D$14:$I$14,V{r})'
    evb = f'IFERROR(INDEX({MR("K")},INDEX({XR("A")},MATCH(A{r},{XR("H")},0))),"")'
    ws[f'O{r}'] = f'=IF(N{r}=1,"",IF(日別設定!E{z}<>"",日別設定!E{z},IF(Y{r}<>"",Y{r},{base}&"")))'; ws[f'Y{r}'] = f'=IF(A{r}="","",{evb}&"")'
    def evf(c): return f'IFERROR(INDEX({MR(c)},SUMPRODUCT(MIN(9999-({MR("S")}>0)*({MR("S")}<=A{r})*({MR("S")}+{MR("T")}>A{r})*({MR(c)}<>"")*(10000-ROW({MR(c)}))))-{M0-2}),"")'
    ws[f'P{r}'] = f'=IF(N{r}=1,"",IF(日別設定!F{z}<>"",日別設定!F{z},IF({evf("N")}<>"",{evf("N")},IFERROR({bl("I",f"O{r}")},""))))'; ws[f'Q{r}'] = f'=IF(N{r}=1,"",IF(日別設定!G{z}<>"",日別設定!G{z},IFERROR({bl("K",f"O{r}")},"")))'; ws[f'R{r}'] = f'=IF(N{r}=1,"",IF(日別設定!H{z}<>"",日別設定!H{z},IF({evf("O")}<>"",{evf("O")},IFERROR({bl("J",f"O{r}")},""))))'
    ws[f'S{r}'] = f'=IF(N{r}=1,0,IFERROR({bl("L",f"O{r}")},0))'; ws[f'T{r}'] = f'=IF(A{r}="",0,IF(AND(A{r}>=初期設定!$F$4,A{r}<=初期設定!$G$4),1,IF(AND(A{r}>=初期設定!$F$5,A{r}<=初期設定!$G$5),2,IF(AND(初期設定!$F$6<>"",A{r}>=初期設定!$F$6,A{r}<=初期設定!$G$6),3,0))))'; ws[f'U{r}'] = f'=IF(A{r}="",0,MONTH(A{r}))'; ws[f'W{r}'] = f'=IF(A{r}="","",{WDF(f"A{r}")})'; ws[f'X{r}'] = f'=IF(AND(N{r}=0,O{r}<>{base}),1,0)'
    # 時数集計で選んだ学級：日課・教科・重み
    ws[f'AA{r}'] = f'=IF(N{r}=1,"",IF({KSN}=0,O{r},IF(INDEX(日別設定!M{z}:R{z},MAX(1,{KSN}))<>"",INDEX(日別設定!M{z}:R{z},MAX(1,{KSN})),IF(INDEX(初期設定!$D$15:$I$20,MAX(1,{KSN}),V{r})<>"",INDEX(初期設定!$D$15:$I$20,MAX(1,{KSN}),V{r}),O{r}))))'; ws[f'AB{r}'] = f'=IF(AA{r}="",0,IFERROR(MATCH(AA{r},{BN},0),0))'
    for p in range(1, NP+1):
        s, w, b, u = L(28+p), L(36+p), L(44+p), L(52+p); o = f'{u}{r}'
        ws[o] = f'=IF(N{r}=1,"",{ow(f"A{r}", KC, p, "D")})'; ws[f'{b}{r}'] = f'=IF(OR(N{r}=1,授業時数集計!$J$3=0),"",INDEX(時間割!$C${T0}:$H${T1},(授業時数集計!$J$3-1)*{NP}+{p},V{r})&"")'
        ws[f'{s}{r}'] = f'=IF(OR(AB{r}=0,N{r}=1),"",IF(INDEX(リスト!$L$3:$L$15,MAX(1,AB{r}))<{p},"",IF(AND({o}<>"",{o}<>"なし"),{o},IF(COUNTIF({XR(L(31+p))},A{r})>0,IFERROR(INDEX({MR("M")},INDEX({XR("A")},MATCH(A{r},{XR(L(31+p))},0)))&"",""),IF({o}="なし","",{b}{r})))))'
        ws[f'{w}{r}'] = f'=IF({s}{r}="",0,IF(初期設定!$C$8="分",ROUND((INDEX(リスト!${L(20+p)}$3:${L(20+p)}$15,AB{r})-INDEX(リスト!${L(12+p)}$3:${L(12+p)}$15,AB{r}))*1440/初期設定!$C$7,3),1))'
# ---------- 目標時数 ----------
ws = S['目標時数']; title(ws, '年間の目標時数'); put(ws, 'D1', '初期値は小学校の標準授業時数（学校教育法施行規則 別表第一）。中学校・学校の教育課程に合わせて直してください。', bd=False, sz=9); put(ws, 'A3', '教科等', HD, C, True)
STD = [('国語', 306, 315, 245, 245, 175, 175), ('社会', 0, 0, 70, 90, 100, 105), ('算数', 136, 175, 175, 175, 175, 175), ('理科', 0, 0, 90, 105, 105, 105), ('生活', 102, 105, 0, 0, 0, 0), ('音楽', 68, 70, 60, 60, 50, 50), ('図画工作', 68, 70, 60, 60, 50, 50), ('家庭', 0, 0, 0, 0, 60, 55), ('体育', 102, 105, 105, 105, 90, 90), ('外国語', 0, 0, 0, 0, 70, 70), ('道徳', 34, 35, 35, 35, 35, 35), ('外国語活動', 0, 0, 35, 35, 0, 0), ('総合', 0, 0, 70, 70, 70, 70), ('特別活動', 34, 35, 35, 35, 35, 35), ('自立活動',), ('生活単元学習',), ('個別学習',)]
for i in range(15): put(ws, f'{L(2+i)}3', f'=初期設定!B{24+i if i < 9 else 15+i-9}&""', HD, CS, True)
for i in range(NSUB):
    s = STD[i] if i < len(STD) else (None,); put(ws, f'A{4+i}', s[0], inp=True)
    for c in range(15): put(ws, f'{L(2+c)}{4+i}', (s[1+c] or None) if 1+c < len(s) else None, inp=True, al=CS)
put(ws, f'A{4+NSUB}', '合計', HD, C, True)
for c in range(15): put(ws, f'{L(2+c)}{4+NSUB}', f'=SUM({L(2+c)}4:{L(2+c)}{3+NSUB})', CALC, CS, True)
dv(ws, f'B4:P{3+NSUB}', '0', '0以上の数', 'decimal', operator='greaterThanOrEqual'); widths(ws, {'A': 18, **{L(2+c): 9 for c in range(15)}}); ws.freeze_panes = 'B4'; page(ws, f'A1:P{4+NSUB}')
# ---------- 授業時数集計 ----------
ws = S['授業時数集計']; title(ws, f'=初期設定!C3&"　"&{FY}&"年度　授業時数集計"'); put(ws, 'B3', '学級', HD, C); put(ws, 'C3', '1年1組', inp=True, al=CS); dv(ws, 'C3', CLN); ws.merge_cells('C3:D3'); ws['D3'].border = BX
put(ws, 'E3', '学年', HD, C); put(ws, 'F3', '=IF(J3=0,"",INDEX(リスト!$AF$3:$AF$62,J3))', CALC, CS); put(ws, 'G3', '特支番号', HD, CS); put(ws, 'H3', '=IF(J3=0,0,INDEX(リスト!$AG$3:$AG$62,J3))', CALC, CS); put(ws, 'I3', '学級番号', HD, CS); put(ws, 'J3', f'=IFERROR(MATCH(C3,{CLN},0),0)', CALC, CS)
put(ws, 'K3', '実施確定日', HD, CS); ws.merge_cells('K3:L3'); put(ws, 'M3', '=IF(J3=0,"",IF(INDEX(初期設定!$L$3:$L$62,J3)="","未確定",INDEX(初期設定!$L$3:$L$62,J3)))', CALC, CS, nf='m/d'); ws.merge_cells('M3:N3'); [setattr(ws[a], 'border', BX) for a in ('L3', 'N3')]
put(ws, 'O3', '授業日数', HD, CS); put(ws, 'P3', f'=COUNTIF({KR("N")},0)', CALC, CS); put(ws, 'Q3', '残り授業日数', HD, CS); ws.merge_cells('Q3:R3'); ws['R3'].border = BX; put(ws, 'S3', f'=COUNTIFS({KR("N")},0,{KR("A")},">"&IF(ISNUMBER(M3),M3,0))', CALC, CS)
head(ws, 5, 1, ['教科等', '目標', '年間予定'] + [f'{m}月' for m in [4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2, 3]]); [put(ws, f'{c}5', f'=初期設定!E{4+i}&""', HD, CS, True) for i, c in enumerate('PQR')]; head(ws, 5, 19, ['実施累計', '目標との差', '年度末見込差', '行事カット']); put(ws, 'D4', '↓ 実施時数（初期設定の「実施確定日」まで）', bd=False, sz=9)
UG = f'計算!$BA${K0}:$BH${K1}'; SG, WG, BG = f'計算!$AC${K0}:$AJ${K1}', f'計算!$AK${K0}:$AR${K1}', f'計算!$AS${K0}:$AZ${K1}'
dn = f'({KR("AZ")[:-0] if 0 else "計算!$A$"+str(K0)+":$A$"+str(K1)}<=IF(ISNUMBER($M$3),$M$3,0))'
E0, E1 = 6, 5+NSUB
for i in range(NSUB):
    r = E0+i; put(ws, f'A{r}', f'=目標時数!A{4+i}&""', CALC, CS, True); nz = lambda f: f'=IF($A{r}="","",{f})'
    put(ws, f'B{r}', nz(f'IF($H$3>0,INDEX(目標時数!$K{4+i}:$P{4+i},MAX(1,$H$3)),IFERROR(INDEX(目標時数!$B{4+i}:$J{4+i},MATCH($F$3,目標時数!$B$3:$J$3,0)),0))+0'), CALC, CS); put(ws, f'C{r}', nz(f'SUMPRODUCT(({SG}=$A{r})*{WG})'), CALC, CS, nf='General;-General;0')
    for j, m in enumerate([4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2, 3]): put(ws, f'{L(4+j)}{r}', nz(f'SUMPRODUCT(({KR("U")}={m})*(計算!$AB${K0}:$AB${K1}>0)*IF(ISNUMBER($M$3),1,0)*({KR("U")}>0)*(計算!$BJ${K0}:$BJ${K1}=1)*({SG}=$A{r})*{WG})'), None, CS, nf='General;-General;')
    for j in range(3): put(ws, f'{L(16+j)}{r}', nz(f'SUMPRODUCT(({KR("T")}={j+1})*(計算!$BJ${K0}:$BJ${K1}=1)*({SG}=$A{r})*{WG})'), None, CS, nf='General;-General;')
    put(ws, f'S{r}', nz(f'SUM(D{r}:O{r})'), None, CS, True, nf='General;-General;0'); put(ws, f'T{r}', nz(f'IF(AND(B{r}=0,C{r}=0,S{r}=0),"",S{r}-B{r})'), None, CS, nf='+General;-General;0'); put(ws, f'U{r}', nz(f'IF(AND(B{r}=0,C{r}=0,S{r}=0),"",C{r}-B{r})'), None, CS, nf='+General;-General;0'); put(ws, f'V{r}', nz(f'SUMPRODUCT(({BG}=$A{r})*({SG}<>$A{r})*(({UG}="")+({UG}="なし")))'), None, CS, nf='0;-0;')
r = E1+1; put(ws, f'A{r}', '合計', HD, C, True)
for c in range(2, 23): put(ws, f'{L(c)}{r}', f'=SUM({L(c)}{E0}:{L(c)}{E1})', CALC, CS, True, nf='+General;-General;0' if c in (20, 21) else 'General;-General;0')
k = S['計算']; k['BJ2'] = '確定'
for i in range(ND): k[f'BJ{K0+i}'] = f'=IF(A{K0+i}="",0,IF(AND(ISNUMBER(授業時数集計!$M$3),A{K0+i}<=授業時数集計!$M$3),1,0))'
ws.conditional_formatting.add(f'T{E0}:U{E1+1}', FormulaRule(formula=[f'AND(ISNUMBER(T{E0}),T{E0}<0)'], font=Font(color='B3261E'))); widths(ws, {'A': 16, 'B': 7, 'C': 9, **{L(c): 7.2 for c in range(4, 19)}, 'S': 9, 'T': 10, 'U': 12, 'V': 10}); frame(ws, 5, 1, E1+1, 22); page(ws, f'A1:V{E1+1}')
for r in range(5, E1+2): ws.row_dimensions[r].height = 18 if r > 5 else 32

# ---------- 年間予定①〜④ ----------
rowof = lambda d: f'({d}-{D0}+1)'; kv = lambda c, d: f'INDEX({KR(c)},{rowof(d)})'
REIWA = f'"令和"&({FY}-2018)&"年度"'
for k4, n in enumerate(SH[3:7]):
    ws = S[n]; title(ws, f'={REIWA}&"　年間行事予定表"', sz=18); ws.row_dimensions[1].height = 30; put(ws, 'I1', '=初期設定!C3&""', bd=False, al=Alignment(horizontal='right', vertical='bottom'))
    for g in range(3):
        m = (k4*3+g+3) % 12+1; y = FY if m >= 4 else f'({FY}+1)'; c = [L(1+g*4+j) for j in range(3)]
        put(ws, f'{c[0]}2', f'{m}月', HD, C, True, 13); ws.merge_cells(f'{c[0]}2:{c[2]}2'); [setattr(ws[f'{x}2'], 'border', BX) for x in c[1:]]; head(ws, 3, 1+g*4, ['日', '曜', '行事'])
        for d in range(1, 32):
            r = 3+d; dt = f'DATE({y},{m},{d})'; ok = f'MONTH({dt})={m}'; put(ws, f'{c[0]}{r}', f'=IF({ok},{d},"")', al=CS); put(ws, f'{c[1]}{r}', f'=IF({ok},{WDF(dt)},"")', al=CS); put(ws, f'{c[2]}{r}', f'=IF({ok},{kv("E",dt)}&IF(AND({kv("E",dt)}<>"",{kv("G",dt)}<>""),"　","")&{kv("G",dt)},"")', al=LW, sz=10); ws[f'{L(13+g)}{r}'] = f'=IF({ok},{kv("N",dt)},0)'
        ws.conditional_formatting.add(f'{c[0]}4:{c[2]}34', FormulaRule(formula=[f'${L(13+g)}4=1'], fill=GREY)); ws.column_dimensions[L(13+g)].hidden = True; frame(ws, 2, 1+g*4, 34, 3+g*4); ws.column_dimensions[c[0]].width = 5; ws.column_dimensions[c[1]].width = 4.5; ws.column_dimensions[c[2]].width = 52
        if g < 2: ws.column_dimensions[L(4+g*4)].width = 1.5
    for r in range(2, 35): ws.row_dimensions[r].height = 23
    ws['I1'].value = None; put(ws, 'K1', '=初期設定!C3&""', bd=False, al=Alignment(horizontal='right', vertical='bottom')); page(ws, 'A1:K34')
# ---------- 月間予定 ----------
ws = S['月間予定']; title(ws, f'={REIWA}&"　"&$L$2&"月行事予定表"', sz=17); ws.row_dimensions[1].height = 30; put(ws, 'J1', '=初期設定!C3&""', bd=False, al=Alignment(horizontal='right', vertical='bottom'))
put(ws, 'L1', '表示する月', HD, C); put(ws, 'L2', 4, inp=True, al=C, b=True, sz=14); dv(ws, 'L2', '"4,5,6,7,8,9,10,11,12,1,2,3"'); put(ws, 'L3', '不要な列は、列を非表示にすると印刷されません。保護者用は初期設定の「配布版」で切り替えます。', sz=9, bd=False, al=LT); ws.merge_cells('L3:L10')
head(ws, 2, 1, ['日', '曜', '学校行事', '学年別行事', '校外行事', '職員会議・研修', '日課', '給食', '下校', '備考'])
for d in range(1, 32):
    r = 2+d; dt = f'DATE({FY}+IF($L$2<4,1,0),$L$2,{d})'; ok = f'MONTH({dt})=$L$2'; put(ws, f'A{r}', f'=IF({ok},{d},"")', al=CS); put(ws, f'B{r}', f'=IF({ok},{WDF(dt)},"")', al=CS); put(ws, f'C{r}', f'=IF({ok},{kv("E",dt)}&IF(AND({kv("E",dt)}<>"",{kv("H",dt)}<>""),"　","")&{kv("H",dt)},"")', al=LW, sz=10); ws[f'N{r}'] = f'=IF({ok},{kv("N",dt)},0)'
    for c, s, a in (('D', 'I', LW), ('E', 'J', LW), ('F', 'K', LW), ('G', 'O', CS)): put(ws, f'{c}{r}', f'=IF({ok},{kv(s,dt)},"")', al=a, sz=10)
    put(ws, f'H{r}', f'=IF({ok},IF({kv("P",dt)}="有","○",IF({kv("P",dt)}="無","－","")),"")', al=CS); put(ws, f'I{r}', f'=IF({ok},{kv("R",dt)},"")', al=CS, nf='h:mm'); put(ws, f'J{r}', f'=IF({ok},INDEX({ZR("J")},{rowof(dt)})&"","")', al=LW, sz=10); ws.row_dimensions[r].height = 37
ws.conditional_formatting.add('A3:J33', FormulaRule(formula=['$N3=1'], fill=GREY)); ws.column_dimensions['N'].hidden = True; frame(ws, 2, 1, 33, 10); widths(ws, dict(A=4.5, B=4.5, C=29, D=23, E=17, F=21, G=11, H=5.5, I=7.5, J=17, K=2, L=20)); page(ws, 'A1:J33', False)
# ---------- 週間予定 ----------
ws = S['週間予定']; MON = '$K$4'; title(ws, f'="週間予定表　"&TEXT({MON},"yyyy""年""m""月""d""日""")&"～"&TEXT({MON}+4,"m""月""d""日""")', sz=16); ws.row_dimensions[1].height = 30; put(ws, 'H1', '=初期設定!C3&""', bd=False, al=Alignment(horizontal='right', vertical='bottom'))
put(ws, 'K1', '表示する週（日付）', HD, C); put(ws, 'K2', f'={D0}+7', inp=True, al=C, b=True, nf='yyyy/m/d'); put(ws, 'K3', 'その週の月曜日', HD, C); put(ws, 'K4', '=K2-WEEKDAY(K2,3)', CALC, C, nf='yyyy/m/d'); dv(ws, 'K2', f'DATE(初期設定!$C$4,4,1)', '年度内の日付を入力してください', 'date', formula2='DATE(初期設定!$C$4+1,3,31)', operator='between')
head(ws, 2, 1, ['日付', '学校行事', '学年別行事', '会議・出張', '日課', '給食・清掃', '下校', '連絡事項'])
inY = lambda d: f'AND({d}>={D0},{d}<=DATE({FY}+1,3,31))'
for i in range(7):
    r = 3+i; d = f'({MON}+{i})'; w = lambda f: f'=IF({inY(d)},{f},"")'
    put(ws, f'A{r}', f'=TEXT({MON}+{i},"m/d")&CHAR(10)&"（{"月火水木金土日"[i]}）"', HD, C, True)
    put(ws, f'B{r}', w(f'{kv("E",d)}&IF(AND({kv("E",d)}<>"",{kv("H",d)}&{kv("J",d)}<>""),CHAR(10),"")&SUBSTITUTE({kv("H",d)}&IF(AND({kv("H",d)}<>"",{kv("J",d)}<>""),"、","")&{kv("J",d)},"、",CHAR(10))')); put(ws, f'C{r}', w(f'SUBSTITUTE({kv("I",d)},"、",CHAR(10))')); put(ws, f'D{r}', w(f'SUBSTITUTE({kv("K",d)},"、",CHAR(10))'))
    put(ws, f'E{r}', w(f'{kv("O",d)}&IF(INDEX({ZR("I")},{rowof(d)})="","",CHAR(10)&INDEX({ZR("I")},{rowof(d)})&"曜の授業")'), al=C); put(ws, f'F{r}', w(f'IF({kv("N",d)}=1,"","給食"&IF({kv("P",d)}="有","○","－")&CHAR(10)&"清掃"&IF({kv("Q",d)}="有","○","－"))'), al=C); put(ws, f'G{r}', w(kv('R', d)), al=C, nf='h:mm'); put(ws, f'H{r}', w(f'IF(初期設定!$C$9="保護者用","",INDEX({ZR("K")},{rowof(d)})&"")')); ws[f'M{r}'] = w(kv('N', d)); ws.row_dimensions[r].height = 134 if i < 5 else 50
ws.conditional_formatting.add('B3:H9', FormulaRule(formula=['$M3=1'], fill=GREY)); ws.column_dimensions['M'].hidden = True; put(ws, 'A10', '翌週の予定', HD, C, True)
def nextw(ws, r, cells, M):
    for i, (a, b) in enumerate(cells):
        d = f'({M}+{7+i})'; put(ws, f'{a}{r}', f'=TEXT({d},"m/d")&"（{"月火水木金"[i]}）"&IF({inY(d)},CHAR(10)&{kv("E",d)}&IF({kv("E",d)}="","",CHAR(10))&SUBSTITUTE({kv("G",d)},"、",CHAR(10)),"")', al=LT, sz=9)
        if b != a: ws.merge_cells(f'{a}{r}:{b}{r}'); ws[f'{b}{r}'].border = BX
nextw(ws, 10, [('B', 'B'), ('C', 'C'), ('D', 'D'), ('E', 'G'), ('H', 'H')], MON); ws['F10'].border = BX; ws.row_dimensions[10].height = 110; ws.row_dimensions[2].height = 32
put(ws, 'A11', '週の連絡', HD, C, True); put(ws, 'B11', f'=IF(OR(初期設定!$C$9="保護者用",NOT({inY(MON+"+6")})),"",INDEX({ZR("L")},{rowof(f"MAX({MON},{D0})")})&"")', al=LT); ws.merge_cells('B11:H11'); [setattr(ws[f'{c}11'], 'border', BX) for c in 'CDEFGH']; ws.row_dimensions[11].height = 100; frame(ws, 2, 1, 11, 8); widths(ws, dict(A=10, B=26, C=22, D=22, E=12, F=9, G=8, H=26, I=2, J=2, K=18)); page(ws, 'A1:H11', False)
# ---------- 週案 ----------
ws = S['週案']; MON = '$K$4'; title(ws, f'="週案　"&$K$6&"　"&TEXT({MON},"yyyy""年""m""月""d""日""")&"～"&TEXT({MON}+4,"m""月""d""日""")', sz=16); ws.row_dimensions[1].height = 30; put(ws, 'G1', '=初期設定!C3&""', bd=False, al=Alignment(horizontal='right', vertical='bottom'))
put(ws, 'K1', '表示する週（日付）', HD, C); put(ws, 'K2', f'={D0}+7', inp=True, al=C, b=True, nf='yyyy/m/d'); put(ws, 'K3', 'その週の月曜日', HD, C); put(ws, 'K4', '=K2-WEEKDAY(K2,3)', CALC, C, nf='yyyy/m/d'); put(ws, 'K5', '学級', HD, C); put(ws, 'K6', '1年1組', inp=True, al=C, b=True); dv(ws, 'K6', CLN); put(ws, 'K7', '学級番号／特支番号', HD, C, sz=9); put(ws, 'K8', f'=IFERROR(MATCH(K6,{CLN},0),0)', CALC, C); put(ws, 'K9', '=IF(K8=0,0,INDEX(リスト!$AG$3:$AG$62,K8))', CALC, C); put(ws, 'K10', '=IF(K8=0,"",INDEX(リスト!$AF$3:$AF$62,K8))', CALC, C); put(ws, 'K11', '学習内容は「週案入力」シートに入れます。7・8校時を使うときは、10～13行目を選んで「再表示」してください。', sz=9, bd=False, al=LT); ws.merge_cells('K11:K16'); dv(ws, 'K2', f'DATE(初期設定!$C$4,4,1)', '年度内の日付を入力してください', 'date', formula2='DATE(初期設定!$C$4+1,3,31)', operator='between')
put(ws, 'A2', '', HD); put(ws, 'A3', '行事', HD, C, True); put(ws, 'A4', '日課', HD, C, True)
for i in range(6):
    c = L(2+i); d = f'({MON}+{i})'; w = lambda f: f'=IF({inY(d)},{f},"")'; put(ws, f'{c}2', f'=TEXT({MON}+{i},"m/d")&"（{"月火水木金土"[i]}）"', HD, C, True); put(ws, f'{c}3', w(f'{kv("E",d)}&IF(AND({kv("E",d)}<>"",{kv("G",d)}<>""),"　","")&{kv("G",d)}'), al=C, sz=9)
    sp = f'IF($K$9=0,"",IF(INDEX(日別設定!$M${Z0}:$R${Z1},{rowof(d)},MAX(1,$K$9))<>"",INDEX(日別設定!$M${Z0}:$R${Z1},{rowof(d)},MAX(1,$K$9)),INDEX(初期設定!$D$15:$I$20,MAX(1,$K$9),{kv("V",d)})&""))'
    put(ws, f'{c}4', w(f'IF({kv("N",d)}=1,"",IF({sp}<>"",{sp},{kv("O",d)}))'), al=C)
    for p in range(1, NP+1):
        r = 4+p; bi = f'MATCH({c}$4,{BN},0)'; tt = f'IF($K$8=0,"",INDEX(時間割!$C${T0}:$H${T1},($K$8-1)*{NP}+{p},{kv("V",d)})&"")'; ex = f'IF($K$8=0,"",INDEX(時間割!$J${T0}:$O${T1},($K$8-1)*{NP}+{p},{kv("V",d)})&"")'; o = ow(d, '$K$6', p, 'D')
        tg = TG(MR("H"))
        hit = f'SUMPRODUCT(MIN(9999-({MR("S")}<={d})*({MR("S")}+{MR("T")}>{d})*({MR(L(23+p))}=1)*((({MR("H")}="")+ISNUMBER(FIND("・全校・",{tg}))+ISNUMBER(FIND("・"&$K$6&"・",{tg}))+($K$10<>"")*ISNUMBER(FIND("・"&$K$10&"・",{tg}))+($K$9>0)*ISNUMBER(FIND("・特別支援学級・",{tg}))+($K$9=0)*ISNUMBER(FIND("・通常学級・",{tg})))>0)*(1-ISNUMBER(FIND($K$6&"=不参加",{MR("R")}&"")))*(10000-ROW({MR("A")}))))-{M0-2}'
        S['リスト'][f'{L(40+i)}{2+p}'] = f'=IF({inY(d).replace(MON, "週案!"+MON)},IFERROR(INDEX({MR("F")},{hit.replace("$K$","週案!$K$")}),""),"")'; cut = f'リスト!${L(40+i)}${2+p}'
        S['リスト'][f'{L(40+i)}{12+p}'] = f'=IF({inY(d).replace(MON, "週案!"+MON)},{o.replace(MON, "週案!"+MON).replace("$K$6","週案!$K$6")},"")'; oc = f'リスト!${L(40+i)}${12+p}'
        S['リスト'][f'{L(40+i)}{22+p}'] = f'=IF({inY(d).replace(MON, "週案!"+MON)},{ow(d, "週案!$K$6", p, "F").replace(MON, "週案!"+MON, 1) if 0 else ow(d, "$K$6", p, "F").replace(MON, "週案!"+MON).replace("$K$6","週案!$K$6")},"")'; oe = f'リスト!${L(40+i)}${22+p}'
        subj = f'IF(AND({oc}<>"",{oc}<>"なし"),{oc}&IF({oe}="","","［交流 "&{oe}&"］"),IF({cut}<>"","（"&{cut}&"）",IF({oc}="なし","―",{tt}&IF({ex}="","","［交流 "&{ex}&"］"))))'; cont = ow(d, '$K$6', p, 'E')
        put(ws, f'{c}{r}', w(f'IF(OR({c}$4="",$K$8=0),"",IF(IFERROR(INDEX(リスト!$L$3:$L$15,{bi}),0)<{p},"",TEXT(INDEX(リスト!${L(12+p)}$3:${L(12+p)}$15,{bi}),"h:mm")&"～"&TEXT(INDEX(リスト!${L(20+p)}$3:${L(20+p)}$15,{bi}),"h:mm")&CHAR(10)&{subj}&CHAR(10)&{cont}))'), al=LT, sz=10)
    ws[f'{c}30'] = w(kv('N', d)); put(ws, f'{c}{5+NP}', w(f'IF({kv("N",d)}=1,"","給食"&IF({kv("P",d)}="有","○","－")&"　清掃"&IF({kv("Q",d)}="有","○","－")&"　下校 "&TEXT({kv("R",d)},"h:mm"))'), al=CS, sz=10); put(ws, f'{c}{6+NP}', w(f'INDEX({ZR("K")},{rowof(d)})&""'), al=LW, sz=9)
for p in range(1, NP+1): put(ws, f'A{4+p}', f'{p}校時', HD, C, True); ws.row_dimensions[4+p].height = 62; ws.row_dimensions[4+p].hidden = p > 6
put(ws, f'A{5+NP}', '給食・下校', HD, CS, True); put(ws, f'A{6+NP}', '連絡', HD, C, True); ws.row_dimensions[3].height = 30; ws.row_dimensions[6+NP].height = 30; r = 7+NP; put(ws, f'A{r}', '翌週の予定', HD, C, True, 10); nextw(ws, r, [('B', 'B'), ('C', 'C'), ('D', 'D'), ('E', 'E'), ('F', 'G')], MON); ws.row_dimensions[r].height = 46; put(ws, f'A{r+1}', '反省', HD, C, True); put(ws, f'B{r+1}', None, al=LT); ws.merge_cells(f'B{r+1}:G{r+1}'); [setattr(ws[f'{c}{r+1}'], 'border', BX) for c in 'CDEFG']; ws.row_dimensions[r+1].height = 40
ws.conditional_formatting.add(f'B3:G{6+NP}', FormulaRule(formula=['B$30=1'], fill=GREY)); ws.row_dimensions[30].hidden = True; frame(ws, 2, 1, r+1, 7); widths(ws, dict(A=11, B=25, C=25, D=25, E=25, F=25, G=18, H=2, I=2, J=2, K=18)); page(ws, f'A1:G{r+1}')

# ---------- エラーチェック ----------
ws = S['エラーチェック']; title(ws, 'エラーチェック'); m = S['行事マスター']
# 判定は行事マスターの非表示列（AG:エラー AH:確認 AI:通し番号）
for r in range(M0, M1+1):
    a = lambda c: f'{c}{r}'; R_ = lambda c: f'${c}${M0}:${c}${M1}'; T_ = lambda c: f'{c}{r}'
    er = [f'IF(AND(A{r}="",F{r}<>""),"日付がありません　","")', f'IF(AND(A{r}<>"",NOT(ISNUMBER(A{r}))),"日付が文字になっています　","")', f'IF(AND(A{r}<>"",F{r}=""),"行事名がありません　","")', f'IF(ISNUMBER(A{r}),IF(OR(A{r}<{D0},A{r}>DATE({FY}+1,3,31)),"年度外の日付　",""),"")', f'IF(AND(ISNUMBER(A{r}),ISNUMBER(B{r})),IF(B{r}<A{r},"終了日が開始日より前　",""),"")', f'IF(AND(ISNUMBER(D{r}),ISNUMBER(E{r})),IF(E{r}<=D{r},"終了時刻が開始より前　",""),"")', f'IF(COUNTIFS({R_("A")},A{r},{R_("F")},F{r},{R_("H")},H{r}&"")>1,"重複登録　","")', f'IF(AND(K{r}<>"",ISNA(MATCH(K{r},{BN},0))),"日課が登録されていません　","")',
          f'IF(AND(I{r}<>"",ISNUMBER(D{r}),ISNUMBER(E{r})),IF(COUNTIFS({R_("A")},A{r},{R_("I")},I{r},{R_("D")},"<"&E{r},{R_("E")},">"&D{r})>1,"場所の重複（"&I{r}&"）　",""),"")', f'IF(AND(ISNUMBER(D{r}),ISNUMBER(E{r})),IF(COUNTIFS({R_("A")},A{r},{R_("H")},H{r}&"",{R_("D")},"<"&E{r},{R_("E")},">"&D{r})>1,"同じ対象の時間の重複　",""),"")']
    inr = f'AND(V{r}=1,ISNUMBER(A{r}),A{r}>={D0},A{r}<=DATE({FY}+1,3,31))'; kd = lambda c: f'INDEX({KR(c)},MAX(1,MIN({ND},A{r}-{D0}+1)))'
    wn = [f'IF(Q{r}="要確認","要確認のまま　","")', f'IF({inr},IF(AND({kd("N")}=1,OR(G{r}="学校行事",G{r}="学年行事",G{r}="会議・研修")),"休業日・休日の行事　",""),"")', f'IF(AND({inr},L{r}<>"",G{r}<>"休業日"),IF({kd("S")}<IF(SUM(X{r}:AE{r})=0,99,SUMPRODUCT(MAX(X{r}:AE{r}*{{1,2,3,4,5,6,7,8}}))),IF({kd("N")}=1,"","授業カットの校時が日課を超えるか読み取れません　"),""),"")', f'IF(COUNTIFS({R_("A")},A{r},{R_("F")},F{r})>COUNTIFS({R_("A")},A{r},{R_("F")},F{r},{R_("H")},H{r}&""),"同名の行事が別の対象にあり　","")', f'IF(LEN(F{r})>25,"行事名が長く印刷で小さくなります　","")']
    m[f'AG{r}'] = f'=IF(AND(A{r}="",F{r}=""),"",' + '&'.join(er) + ')'; m[f'AH{r}'] = f'=IF(V{r}=0,"",' + '&'.join(wn) + ')'; m[f'AI{r}'] = f'=IF(AND(AG{r}="",AH{r}=""),"",COUNT(AI${M0-1}:AI{r-1})+1)'
m['AG3'], m['AH3'], m['AI3'] = 'エラー', '確認', '通し'
for c in ('AG', 'AH', 'AI'): m.column_dimensions[c].hidden = True
put(ws, 'B3', '行事のエラー', HD, C); put(ws, 'C3', f'=SUMPRODUCT(--({MR("AG")}<>""))', CALC, C, True); put(ws, 'D3', '行事の確認事項', HD, C); put(ws, 'E3', f'=SUMPRODUCT(--({MR("AH")}<>""))', CALC, LW, True)
head(ws, 5, 1, ['', '全体の点検', '件数', '内容', '']); tt_ = []
wk = lambda w: f'IFERROR({bl("L", f"初期設定!${L(4+w)}$14")},0)'
chk = [('日課にない校時の授業（月～金）', '+'.join(f'SUMPRODUCT((時間割!$B${T0}:$B${T1}>{wk(w)})*(時間割!${L(3+w)}${T0}:${L(3+w)}${T1}<>""))' for w in range(5)), '基本時間割に、その曜日の日課より多い校時の授業があります（特別支援学級の独自日課は別に確認）'), ('日課の変更で時間割と合わない日', f'SUMPRODUCT(({KR("X")}=1)*({KR("S")}<初期設定!$C$6))', 'その日の校時数がふだんより少ない日です。週案で確認してください'), ('特別支援学級の日課が通常のままの日', f'SUMPRODUCT(({KR("X")}=1)*(SUMPRODUCT(--(初期設定!$D$15:$I$20<>""))>0)*(日別設定!$M${Z0}:$M${Z1}=""))', '全校の日課が変わる日です。特別支援学級の独自日課が変わらなくてよいか確認してください'), ('未登録の日課名（日別設定）', f'SUMPRODUCT(({ZR("E")}<>"")*(COUNTIF({BN},{ZR("E")})=0))', '日課テンプレートの名前と一致しません'), ('日課名の重複', f'SUMPRODUCT(({BN}<>"")*(COUNTIF({BN},{BN}&"")>1))', '同じ名前の日課があります'), ('行事の登録数の上限', f'IF(展開!$A$1>{NEX},1,0)', f'期間行事を1日ずつ数えた合計が{NEX}を超えると、超えた分が表示されません'), ('文字がマスに入りきらないおそれのある日', f'SUMPRODUCT(--((LEN({KR("E")})+LEN({KR("G")})>54)+(LEN({KR("E")})+LEN({KR("H")})>30)+(LEN({KR("I")})>24)+(LEN({KR("K")})>21)+(LEN({KR("J")})>17)>0))', '年間・月間予定の、その日の行の高さを広げてください（1枚に収まるよう自動で縮小されます）。用紙をA3にする方法もあります')]
for i, (n, f, t) in enumerate(chk): r = 6+i; put(ws, f'A{r}', None); put(ws, f'B{r}', n); put(ws, f'C{r}', f'={f}', CALC, C, True); put(ws, f'D{r}', t, sz=9); ws.merge_cells(f'D{r}:E{r}'); ws[f'E{r}'].border = BX; ws.row_dimensions[r].height = 30
head(ws, 14, 1, ['日付', '行事名', '移動', 'エラー（直す必要があるもの）', '確認が必要な事項'])
for i in range(200):
    r = 15+i; mm = f'MATCH({i+1},{MR("AI")},0)'; ix = lambda c: f'=IFERROR(INDEX({MR(c)},{mm})&"","")'; put(ws, f'A{r}', f'=IFERROR(IF(INDEX({MR("A")},{mm})="","",INDEX({MR("A")},{mm})),"")', al=CS, nf='m/d'); put(ws, f'B{r}', ix('F'), al=LS); put(ws, f'C{r}', f'=IFERROR(HYPERLINK("#\'行事マスター\'!A"&({mm}+{M0-1}),"直す"),"")', al=C, color='1155CC'); put(ws, f'D{r}', ix('AG'), color='B3261E', al=LW, sz=10); put(ws, f'E{r}', ix('AH'), al=LW, sz=10)
ws.conditional_formatting.add('C6:C12', FormulaRule(formula=['C6>0'], font=Font(bold=True, color='8A5A00'))); widths(ws, dict(A=9, B=34, C=9, D=46, E=46)); ws.freeze_panes = 'A15'; page(ws, 'A1:E214', False, 9, '14:14')

# ---------- 使い方 ----------
ws = S['使い方']; title(ws, '教務らくらく連動メーカーDX（Excel版）')
T = ['◆ 入力するのは黄色のマスだけです。ほかのマスは自動計算で、誤って消さないように保護しています（パスワードなし。「校閲→シート保護の解除」で外せます）。', '1. 「初期設定」で学校名・年度・学期・学級数・曜日ごとの日課を決めます。', '2. 「日課テンプレート」「特別支援学級日課」で時程を決めます。「分」を直すと、後の時刻が自動でずれます。', '3. 「行事マスター」に行事を入れます。年間・月間・週間・週案・時数にすべて反映されます。同じ行事を別のシートに入れ直す必要はありません。', '4. その日だけの日課変更・下校時刻・連絡事項は「日別設定」、時間割は「時間割」、学習内容は「週案入力」に入れます。', '5. 「月間予定」は月、「週間予定」は日付、「週案」は日付と学級、「授業時数集計」は学級を選ぶと切り替わります。', '6. 実施時数は、初期設定の「実施確定日」を入れた日までだけ数えます（予定を自動で実施済みにはしません）。', '7. 「エラーチェック」で重複や矛盾を確かめ、「直す」を押すとその行事に移動します。', '', '◆ 記入例（行事マスター）', '日付 2026/4/24｜開始 10:30｜終了 11:15｜行事名 避難訓練（火災）｜区分 学校行事｜対象 全校｜場所 運動場｜公開 公開｜授業カット 3｜時数扱い 特別活動', '・期間の行事は「終了日」を入れます（長期休業は区分「休業日」）。　・対象は「全校」「1年・2年」「3年1組」「特別支援学級」のように書きます。', '・授業カットは「3」「1-4」「5,6」のように書きます。　・土曜授業などは区分「授業日」、または日課を付けた1日の行事を登録すると授業日になります。', '・特支参加は「学級名=不参加」と書くと、その学級は授業カットの対象から外れます。', '', '◆ HTML版とのやり取り', '・HTML版→Excel版：HTML版の「データの保存・復元」→「Excel版として保存」で、行事・設定・日課・時間割が入ったこのファイルができます。', '・Excel版→HTML版：HTML版の「取り込み」でこのファイルを選ぶと、行事マスターを読み込みます。', '・写真やPDFの読み取りはHTML版で行い、確認したデータをExcel版に移してください。', '', '◆ 動作するExcel：Excel 2010以降の関数だけで作っています（2019・2021・Microsoft 365を想定）。数式の計算は LibreOffice で検証しました。Microsoft Excel の実機での確認は行っていません。', f'◆ 上限：行事{NEV}件／学級{NCL}／特別支援学級{NSP}／日課{NB}（うち特別支援学級用3）／週案入力{NPL}行', '◆ 祝日は2022年以降の法律に基づく自動計算です。法改正・特例による移動があった年は、行事マスターで補ってください。']
for i, t in enumerate(T): put(ws, f'A{3+i}', t, bd=False, al=LW, b=t.startswith('◆') and len(t) < 30); ws.row_dimensions[3+i].height = 34 if len(t) > 58 else 20
ws.column_dimensions['A'].width = 118; page(ws, f'A1:A{3+len(T)}', True)
for n in ('計算', '展開', 'リスト'): S[n].sheet_state = 'hidden'
for n in SH: S[n].sheet_view.showGridLines = False; S[n].sheet_view.zoomScale = 90; guard(S[n])
for n in ('年間予定①', '年間予定②', '年間予定③', '年間予定④', '月間予定', '週間予定', '週案', '授業時数集計', 'エラーチェック'): S[n].sheet_properties.tabColor = NAVY
for n in ('初期設定', '行事マスター', '日課テンプレート', '特別支援学級日課', '日別設定', '時間割', '週案入力', '目標時数'): S[n].sheet_properties.tabColor = 'E8C35A'
wb.active = 1; wb.calculation.fullCalcOnLoad = True; wb.save(sys.argv[1]); print('saved')
