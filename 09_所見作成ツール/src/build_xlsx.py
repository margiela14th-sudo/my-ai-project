# Excel版を作る（マクロなし・外部参照なし）。実行後に LibreOffice で再計算して値を入れる。
import json, os, sys
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side, Protection
from openpyxl.utils import get_column_letter as CL
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.formatting.rule import FormulaRule
from openpyxl.workbook.defined_name import DefinedName
H = os.path.dirname(os.path.abspath(__file__)); D = json.load(open(os.path.join(H, 'dict.json'), encoding='utf-8'))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(H, '..', '学年末所見・指導要録連動メーカーDX.xlsx')
F0, F1 = 6, 50          # 名簿45人分の行
E0, E1 = 6, 405         # ⑤は400件
N = ['①使用方法・基本設定', '②名簿登録', '③学期別記録', '④キーワード・行動の記録', '⑤具体的エピソード', '⑥通知表所見', '⑦指導要録', '⑧道徳・総合的な学習', '⑨文例辞書', '⑩作成進捗一覧', '1学期の所見', '2学期の所見', '年間一覧']
wb = Workbook(); wb.remove(wb.active); W = [wb.create_sheet(n) for n in N]; s1, s2, s3, s4, s5, s6, s7, s8, s9, s10, st1, st2, sy = W
q = lambda i: "'" + N[i - 1] + "'!"
FN = '游ゴシック'; navy = PatternFill('solid', fgColor='1F3A5F'); inp = PatternFill('solid', fgColor='FFFBE6'); auto = PatternFill('solid', fgColor='E8F1FA'); hlp = PatternFill('solid', fgColor='F0F0F0')
th = Side(style='thin', color='B8C7D8'); bd = Border(left=th, right=th, top=th, bottom=th)
wrap = Alignment(wrap_text=True, vertical='top'); mid = Alignment(horizontal='center', vertical='top')
def cell(ws, a, v=None, kind='', al=None, bold=False, color='1C2733', size=11):
    c = ws[a]; c.value = v; c.font = Font(name=FN, size=size, bold=bold, color=color)
    if kind == 'h': c.fill = navy; c.font = Font(name=FN, size=11, bold=True, color='FFFFFF'); c.alignment = Alignment(wrap_text=True, vertical='center', horizontal='center'); c.border = bd
    if kind == 'i': c.fill = inp; c.border = bd; c.alignment = al or wrap; c.protection = Protection(locked=False); c.font = Font(name=FN, size=11, color='0000FF')
    if kind == 'iu': c.fill = auto; c.border = bd; c.alignment = al or wrap; c.protection = Protection(locked=False)
    if kind == 'a': c.fill = auto; c.border = bd; c.alignment = al or wrap
    if kind == 'x': c.fill = hlp; c.alignment = Alignment(vertical='top')
    if kind == '': c.alignment = al or Alignment(vertical='top')
    return c
def title(ws, t, note, legend=True):
    cell(ws, 'A1', t, bold=True, color='1F3A5F', size=15); cell(ws, 'A2', note)
    if legend:
        cell(ws, 'A3', '黄色＝入力するセル（青字）　水色＝自動計算のセル　灰色＝計算用（通常は折りたたみ）', color='56677A')
def heads(ws, row, hs, widths):
    for i, (h, w) in enumerate(zip(hs, widths)):
        cell(ws, f'{CL(i+1)}{row}', h, 'h'); ws.column_dimensions[CL(i+1)].width = w
    ws.row_dimensions[row].height = 36; ws.freeze_panes = f'C{row+1}'
def dv(ws, rng, f, err=True, msg=None):
    v = DataValidation(type='list', formula1=f, allow_blank=True, showErrorMessage=err); v.errorTitle = '入力の確認'; v.error = '一覧から選んでください。'
    if msg: v.promptTitle = '入力のしかた'; v.prompt = msg; v.showInputMessage = True
    ws.add_data_validation(v); [v.add(x) for x in rng.split()]
def names(n, ref): wb.defined_names[n] = DefinedName(n, attr_text=ref)

# ---------- ⑨ 文例辞書 ----------
title(s9, '⑨文例辞書', '文例は自由に直せます。空いている黄色の行に学校独自のキーワードを追加できます。通知表用は「です・ます」、要録用は常体で、句点なしで書きます。')
heads(s9, 5, ['分類', 'キーワード', '校種', '通知表用文例1', '通知表用文例2', '通知表用文例3', '指導要録用文例1', '指導要録用文例2', '文末表現', '接続表現', '使用に必要な事実', '避けるべき組み合わせ', '検索キー'], [22, 24, 8, 42, 42, 42, 38, 38, 14, 12, 40, 24, 12])
s9.freeze_panes = 'C6'
cats, small = [], []
for e in D['entries']:
    if e['cat'] not in cats: cats.append(e['cat'])
r = 6; first = {}; count = {}
def drow(r, cat, e=None):
    v = [cat] + ([e['kw'], e['s'] if e['kw'] != '自主学習' else '共通'] + (e['c'] + ['', '', ''])[:3] + (e['r'] + ['', ''])[:2] + ['敬体／常体', '（なし）', ('【要エピソード】' if e['ep'] else '') + e['need'], '／'.join(e['avoid'])] if e else ['', '共通'] + [''] * 5 + ['敬体／常体', '（なし）', '', ''])
    for i, x in enumerate(v): cell(s9, f'{CL(i+1)}{r}', x or None, 'i')
    s9[f'A{r}'].fill = auto
    cell(s9, f'M{r}', f'=IF(B{r}="","",IF(LEFT(A{r},3)="（小）",MID(A{r},4,20),A{r})&"|"&B{r}&"|"&C{r})', 'x')
for c in cats:
    first[c] = r; seen = set()
    for e in [x for x in D['entries'] if x['cat'] == c]:
        if e['kw'] == '自主学習' and e['s'] == '中': continue
        if e['s'] == '小' and e['kw'] != '自主学習': small.append(e); continue
        drow(r, c, e); r += 1
    if c != '行動の記録':
        for _ in range(3): drow(r, c); r += 1
    count[c] = r - first[c]
for e in small: drow(r, '（小）' + e['cat'], e); r += 1
DL = r - 1
dv(s9, f'C6:C{DL}', '"共通,小,中"')
def side(col, head, vals, blank, w):
    cell(s9, f'{col}5', head, 'h'); s9.column_dimensions[col].width = w; i = 6
    for v in list(vals) + [None] * blank: cell(s9, f'{col}{i}', v, 'i'); i += 1
    return f"{q(9)}${col}$6:${col}${i-1}"
NG = side('O', '使用を避ける表現', D['ng'], 20, 30); NEG = side('P', '否定的・断定的な表現', D['negative'] + D['absolute'], 10, 24)
tok = [f'{k}{n}級' for k in ('', '準') for n in range(1, 11)] + [f'{n}位' for n in range(1, 11)] + ['初段', '二段', '三段', '優勝', '準優勝', '金賞', '銀賞', '銅賞', '優秀賞', '最優秀賞', '学級委員', '部長', '副部長', '委員長', '副委員長', '班長', '会長', '副会長', '書記', '会計', '司会', '実行委員', '職場体験', '合唱', '文化祭', '体育祭', '運動会', 'ボランティア', '生徒会', '児童会']
TOK = side('Q', '記録と照合する語', tok, 15, 20)
sub = ['国語', '社会', '算数', '数学', '理科', '生活', '音楽', '図画工作', '美術', '家庭', '技術・家庭', '体育', '保健体育', '外国語', '外国語活動', '英語', '生活単元学習', '作業学習', '日常生活の指導']
SUB = side('R', '教科名（プルダウン）', sub, 6, 20)
C5 = [c for c in cats if c != '道徳'] + ['年間の成長', '年間の活動実績']
CATL = side('S', '分類（プルダウン）', C5, 0, 22)
for i, (h, w) in enumerate([('入力の文末', 16), ('常体にした形', 16), ('敬体にした形', 18)]): cell(s9, f'{CL(21+i)}5', h, 'h'); s9.column_dimensions[CL(21+i)].width = w
i = 6
for m in D['morph']:
    for j in range(3): cell(s9, f'{CL(21+j)}{i}', m[j] if not (m[j] or '').startswith('=') else "'" + m[j])
    i += 1
for _ in range(20):
    for j in range(3): cell(s9, f'{CL(21+j)}{i}', None, 'i')
    i += 1
ML = i - 1
cell(s9, 'U4', '語尾変換表（下の黄色の行に追加できます。短い順に並び、下の行ほど優先されます）', color='56677A')
MI = f"{q(9)}$U$6:$U${ML}"; MR = f"{q(9)}$V$6:$V${ML}"; MC = f"{q(9)}$W$6:$W${ML}"; KEY = f"{q(9)}$M$6:$M${DL}"
dcol = lambda c: f"{q(9)}${c}$6:${c}${DL}"
kwlist = lambda cat: f"{q(9)}$B${first[cat]}:$B${first[cat]+count[cat]-1}"
# 文末を調べて行番号を返す式（見つからないとき0）
MIDX = lambda x: f'IFERROR(LOOKUP(2,1/(({MI}<>"")*(RIGHT({x},LEN({MI}))={MI})),ROW({MI})-5),0)'
CONV = lambda x, i, rng: f'IF({i}=0,{x},LEFT({x},LEN({x})-LEN(INDEX({MI},{i})))&INDEX({rng},{i}))'
DROW = lambda cat, kw: f'IFERROR(MATCH({cat}&"|"&{kw}&"|"&school,{KEY},0),IFERROR(MATCH({cat}&"|"&{kw}&"|共通",{KEY},0),0))'
PH = lambda i, no, t: (f'IF(INDEX({dcol("D")},{i})="","",CHOOSE(MOD(N({no}),3)+1,INDEX({dcol("D")},{i}),IF(INDEX({dcol("E")},{i})="",INDEX({dcol("D")},{i}),INDEX({dcol("E")},{i})),IF(INDEX({dcol("F")},{i})="",INDEX({dcol("D")},{i}),INDEX({dcol("F")},{i}))))' if t == 'C'
    else f'IF(INDEX({dcol("G")},{i})="","",IF(AND(MOD(N({no}),2)=1,INDEX({dcol("H")},{i})<>""),INDEX({dcol("H")},{i}),INDEX({dcol("G")},{i})))')
STRIP = lambda x: f'IF(RIGHT({x},1)="。",LEFT({x},LEN({x})-1),{x}&"")'
KAI = lambda l: f'OR(RIGHT({l},3)="委員会",RIGHT({l},3)="児童会",RIGHT({l},3)="生徒会",RIGHT({l},3)="クラブ",RIGHT({l},1)="部",RIGHT({l},1)="係",RIGHT({l},1)="班")'
LABEL = lambda k: f'IF({k}="体育祭・運動会",IF(school="小","運動会","体育祭"),IF({k}="児童会・生徒会",IF(school="小","児童会","生徒会"),IF({k}="専門委員会",IF(school="小","委員会活動","専門委員会"),IF({k}="ボランティア","ボランティア活動",{k}&""))))'

# ---------- ① ----------
cell(s1, 'A1', '学年末所見・指導要録連動メーカーDX（Excel版）', bold=True, color='1F3A5F', size=17)
cell(s1, 'A2', '一度の入力で、通知表所見と指導要録の文案を同時に作ります。黄色のセルだけを入力・選択してください。')
s1.column_dimensions['A'].width = 30; s1.column_dimensions['B'].width = 40; s1.column_dimensions['C'].width = 78
cell(s1, 'A4', '基本設定', 'h'); cell(s1, 'B4', '選択・入力', 'h'); cell(s1, 'C4', '説明', 'h')
ST = [('学校名・学級名', '', None, '⑥⑦⑩の上部に表示します。空欄でも使えます。', None), ('校種', '中', '"小,中"', '小＝小学校、中＝中学校。運動会／体育祭などの語が変わります。', 'school'),
 ('学年', 1, '"1,2,3,4,5,6"', '', 'grade'), ('学級の種類', '通常学級', '"通常学級,特別支援学級"', '特別支援学級では、⑤の分類「特別支援」を使います。様式は学校・自治体で異なります。', None),
 ('通知表の字数', 150, None, '80・100・120・150・200など。上限を超える文は途中で切らず、入れません。', 'cardLimit'), ('指導要録の字数', 200, None, '', 'recLimit'), ('道徳の字数', 100, None, '', 'moralLimit'), ('総合の字数', 100, None, '', 'sogoLimit'),
 ('通知表に使う記録', '3学期中心＋年間の成長', '"3学期中心,3学期中心＋年間の成長,年間総括型"', '3学期中心は「3学期」と「年間」の記録を使います。', 'cardMode'),
 ('指導要録に使う記録', '1・2・3学期を統合', '"3学期を中心,1・2・3学期を統合,重要事項のみ"', '「重要事項のみ」は、⑤で重要に○を付けた記録だけを使います。', 'recMode'),
 ('指導要録の形式', '文章', '"文章,箇条書き"', '', 'recStyle'), ('場面のない○も使う', 'はい', '"はい,いいえ"', '「いいえ」にすると、⑤に具体的な場面を書いた行動の項目だけを使います。', 'maruOnly'), ('通知表の結び（任意）', '', None, '全員に同じ文が付きます。字数に入るときだけ付きます。例：この取組を、次の学年でも続けていけるよう応援しています。', 'closer')]
for i, (a, v, l, n, nm) in enumerate(ST):
    r = 5 + i; cell(s1, f'A{r}', a, 'a'); cell(s1, f'B{r}', v if v != '' else None, 'i'); cell(s1, f'C{r}', n, '', wrap)
    if l: dv(s1, f'B{r}', l)
    if nm: names(nm, f"{q(1)}$B${r}")
v = DataValidation(type='whole', operator='between', formula1='10', formula2='2000', showErrorMessage=True); v.error = '10～2000の整数を入力してください。'; s1.add_data_validation(v); v.add('B9:B12')
T = [('使い方', None), ('STEP1　名簿登録', '②に出席番号と氏名を貼り付けます（右クリック→「値」で貼り付け）。番号は数字で入力します。'),
 ('STEP2　情報入力', '④でキーワードと○を選びます。⑤に具体的な姿を1行に1つ書き、学期を選びます。③には各学期の所見を貼り付けて参照用に残せます。③の1～3学期の文は自動では使いません。使う箇所を先生が⑤へ写してください。'),
 ('1・2学期の所見', '⑤で学期を「1学期」「2学期」にすると、「1学期の所見」「2学期の所見」に文案が出ます。その記録は指導要録にも使います。入力しなくても、学年末と要録は作れます。'),
 ('年間一覧', '1学期・2学期・学年末・指導要録を1人1行で並べて確かめられます。1・2学期の所見がすでにあるときは、③に貼り付けると年間一覧に表示します。'),
 ('STEP3　所見作成', '⑥（学年末）と⑦に文案が自動で出ます。直すときは「手直し欄」に入力します。手直し欄の文が確定文になります。'),
 ('確定のしかた', '自動文案は、記録を変えると変わります。確定するときは文案をコピーし、手直し欄に「値」で貼り付けてから、状態を「確認済み」にします。'),
 ('エピソードの書き方', '1つのセルに1文。「～した」「～していた」で終えます。例：解き方を友達に説明した → 通知表「…説明しました。」／要録「…説明した。」'),
 ('記入例（⑤）', '3番｜3学期｜教科・学習｜（キーワード空欄可）｜数学｜一次関数｜（役割空欄）｜解き方を友達に説明した'),
 ('表彰・資格', '賞状や合格証で確かめ、⑤の「確認済」に○を付けた記録だけを使います。'),
 ('年間の成長', '③の「以前の姿」と「現在の姿」の両方を入力したときだけ、変化を文章にします。'),
 ('転記・印刷', '⑥⑦のA～C列（番号・氏名・確定文）をコピーすると、一覧として貼り付けられます。校務支援システムとの直接連携はありません。'),
 ('HTML版との引継ぎ', '③④⑤⑧を見出し行（5行目）ごとコピーし、HTML版の「設定・バックアップ」に貼り付けます。HTML版の共通CSVは、開いて値だけをコピーし、同じ列の6行目に貼り付けます。自動同期はしません。'),
 ('対応するExcel', 'Excel 2010以降の関数だけを使っています。マクロ・外部参照・オンライン関数はありません。Microsoft Excel実機での表示は、導入前に見本で確かめてください。'),
 ('シートの保護', '計算式を守るため、パスワードなしの保護を付けています。［校閲］→［シート保護の解除］で外せます。'),
 ('個人情報', '氏名と記録がこのファイルに保存されます。学校の個人情報管理規程に従い、保管場所・持ち出し・削除を管理してください。実際の児童生徒の情報を外部のAIに入力しないでください。'),
 ('文案の性質', '入力した内容と⑨の文例を組み立てた文です。AIは使っていません。事実との一致と記載の要否は、先生が判断してください。学校・自治体の様式を優先します。'),
 ('参考資料', '文部科学省　学習評価及び指導要録の改善等について　https://www.mext.go.jp/b_menu/hakusho/nc/1415169.htm\n小学校の記載事項　https://www.mext.go.jp/b_menu/hakusho/nc/attach/1415186.htm\n中学校の記載事項　https://www.mext.go.jp/b_menu/hakusho/nc/attach/1415198.htm')]
r = 20
for a, b in T:
    if b is None: cell(s1, f'A{r}', a, 'h'); s1.merge_cells(f'B{r}:C{r}'); cell(s1, f'B{r}', '説明', 'h')
    else:
        cell(s1, f'A{r}', a, 'a'); s1.merge_cells(f'B{r}:C{r}'); cell(s1, f'B{r}', b, '', wrap); s1.row_dimensions[r].height = 54 if '\n' in b else 38 if len(b) > 62 else 21
    r += 1

# ---------- ② ----------
title(s2, '②名簿登録', '出席番号（数字）と氏名を貼り付けます。姓と名の間に空白を入れても構いません。45人まで登録できます。')
heads(s2, 5, ['出席番号', '氏名', 'ふりがな', '備考', '確認', '照合用'], [10, 22, 24, 30, 16, 16])
for r in range(F0, F1 + 1):
    for c in 'ABCD': cell(s2, f'{c}{r}', None, 'i')
    cell(s2, f'E{r}', f'=IF(AND(A{r}="",B{r}=""),"",IF(OR(A{r}="",B{r}=""),"番号か氏名が空欄",IF(ISTEXT(A{r}),"番号を数字で入力",IF(COUNTIF($A${F0}:$A${F1},A{r})>1,"番号が重複",IF(COUNTIF($B${F0}:$B${F1},B{r})>1,"同姓同名（番号で区別）","OK")))))', 'a')
    cell(s2, f'F{r}', f'=SUBSTITUTE(SUBSTITUTE(B{r}," ",""),"　","")', 'x')
RN, RM, RF = f"{q(2)}$A${F0}:$A${F1}", f"{q(2)}$B${F0}:$B${F1}", f"{q(2)}$F${F0}:$F${F1}"
def idcols(ws, r, kind='iu'):
    cell(ws, f'A{r}', f'=IF({q(2)}A{r}="","",{q(2)}A{r})', kind, mid); cell(ws, f'B{r}', f'=IF({q(2)}B{r}="","",{q(2)}B{r})', kind)
MIS = lambda r: f'AND($A{r}<>"",$B{r}<>IFERROR(INDEX({RM},MATCH($A{r},{RN},0)),""))'
def hide(ws, a, b):
    ws.column_dimensions.group(a, b, outline_level=1, hidden=True)

# ---------- ③ ----------
title(s3, '③学期別記録', '1～3学期の欄は過去の所見の保管・参照用です。「以前の姿」「現在の姿」は「～していた」「～した」で終えます。')
heads(s3, 5, ['出席番号', '氏名', '1学期の所見・記録', '2学期の所見・記録', '3学期の所見・記録', '以前の時期', '以前の姿', '現在の姿', '年間の活動実績', '前文末', '後文末', '実績文末', '成長（通知表）', '成長（要録）', '実績（通知表）', '実績（要録）'], [10, 16, 40, 40, 40, 12, 30, 32, 36] + [10] * 7)
for r in range(F0, F1 + 1):
    idcols(s3, r)
    for c in 'CDEFGHI': cell(s3, f'{c}{r}', None, 'i')
    for c, s in (('J', 'G'), ('K', 'H'), ('L', 'I')): cell(s3, f'{c}{r}', f'=IF({s}{r}="",0,{MIDX(STRIP(f"{s}{r}"))})', 'x')
    for c, rng in (('M', MC), ('N', MR)):
        cell(s3, f'{c}{r}', f'=IF(OR(G{r}="",H{r}=""),"",IF(F{r}="","1学期",F{r})&"は"&{CONV(STRIP(f"G{r}"), f"J{r}", rng)}&"が、3学期には"&{CONV(STRIP(f"H{r}"), f"K{r}", rng)}&"。")', 'x')
    for c, rng in (('O', MC), ('P', MR)): cell(s3, f'{c}{r}', f'=IF(I{r}="","",{CONV(STRIP(f"I{r}"), f"L{r}", rng)}&"。")', 'x')
dv(s3, f'F{F0}:F{F1}', '"年度当初,1学期,2学期"', False); hide(s3, 'J', 'P')

# ---------- ④ ----------
title(s4, '④キーワード・行動の記録', '3学期の様子を選びます（○は年間）。先生が実際に確かめた姿だけを選んでください。同じ内容を⑤に書いた場合は、⑤を優先します。')
b0 = first['行動の記録']
heads(s4, 5, ['出席番号', '氏名', '教科1', '学習キーワード1', '教科2', '学習キーワード2', '人物キーワード', '特別活動', '役割'] + [f"={q(9)}B{b0+i}" for i in range(10)] + ['行1', '行2', '行人', '行特', '学1通', '学1要', '学2通', '学2要', '人通', '人要', '特通', '特要', '○1', '○2', '○1通', '○1要', '○2通', '○2要', '特名'], [10, 16, 13, 20, 13, 20, 18, 18, 16] + [9] * 10 + [9] * 19)
s4.row_dimensions[5].height = 62
for r in range(F0, F1 + 1):
    idcols(s4, r)
    for c in 'CDEFGHI': cell(s4, f'{c}{r}', None, 'i')
    for i in range(10): cell(s4, f'{CL(10+i)}{r}', None, 'i', mid)
    X = lambda c, f: cell(s4, f'{c}{r}', '=' + f, 'x')
    for c, cat, k in (('T', '教科・学習', 'D'), ('U', '教科・学習', 'F'), ('V', '人物・長所', 'G'), ('W', '特別活動', 'H')):
        X(c, f'IF({k}{r}="",0,IF(COUNTIFS({q(5)}$A${E0}:$A${E1},A{r},{q(5)}$D${E0}:$D${E1},"{cat}",{q(5)}$E${E0}:$E${E1},{k}{r}&"*")>0,0,{DROW(chr(34)+cat+chr(34), f"{k}{r}")}))')
    for t, (a, b, p, k) in {'C': ('X', 'Z', 'AB', 'AD'), 'R': ('Y', 'AA', 'AC', 'AE')}.items():
        for c, i, sj in ((a, 'T', 'C'), (b, 'U', 'E')):
            X(c, f'IF({i}{r}=0,"",IF({PH(f"{i}{r}", f"A{r}", t)}="","",IF({sj}{r}="","授業では、",{sj}{r}&"の授業では、")&{PH(f"{i}{r}", f"A{r}", t)}&"。"))')
        X(p, f'IF(V{r}=0,"",IF({PH(f"V{r}", f"A{r}", t)}="","",{PH(f"V{r}", f"A{r}", t)}&"。"))')
        X(k, f'IF(W{r}=0,"",IF(I{r}<>"",IF(AL{r}="学級委員","",AL{r}&IF({KAI(f"AL{r}")},"の","では、"))&I{r}&"を務め{"ました" if t=="C" else "た"}。",IF({PH(f"W{r}", f"A{r}", t)}="","",{PH(f"W{r}", f"A{r}", t)}&"。")))')
    X('AL', LABEL(f'H{r}'))
    X('AF', f'IF(maruOnly="いいえ",0,IFERROR(MATCH("○",J{r}:S{r},0),0))')
    X('AG', f'IF(OR(AF{r}=0,AF{r}=10),0,IFERROR(AF{r}+MATCH("○",INDEX(J{r}:S{r},AF{r}+1):S{r},0),0))')
    for i, cs in (('AF', ('AH', 'AI')), ('AG', ('AJ', 'AK'))):
        for col, t in zip(cs, 'CR'):
            X(col, f'IF({i}{r}=0,"",IF(COUNTIFS({q(5)}$A${E0}:$A${E1},A{r},{q(5)}$D${E0}:$D${E1},"行動の記録",{q(5)}$E${E0}:$E${E1},INDEX($J$5:$S$5,{i}{r}))>0,"",IF({PH(f"({b0-6}+{i}{r})", f"A{r}", t)}="","",{PH(f"({b0-6}+{i}{r})", f"A{r}", t)}&"。")))')
dv(s4, f'C{F0}:C{F1} E{F0}:E{F1}', SUB, False)
for c, cat in (('D', '教科・学習'), ('F', '教科・学習'), ('G', '人物・長所'), ('H', '特別活動')): dv(s4, f'{c}{F0}:{c}{F1}', kwlist(cat))
dv(s4, f'J{F0}:S{F1}', '"○"'); hide(s4, 'T', 'AL')

# ---------- ⑤ ----------
title(s5, '⑤具体的エピソード', '1行に1つの事実を書きます。エピソードは「～した」「～していた」で終えます。「表彰・資格・検定」は確認済に○がある行だけを使います。')
HS = ['出席番号', '氏名', '学期', '分類', 'キーワード', '教科・活動名', '単元・テーマ', '役割', '具体的エピソード', '結果', '日付', '通知表', '指導要録', '重要', '確認済', '判定', '通知表の文', '要録の文']
heads(s5, 5, HS + ['通キー', '要キー', 'KW', 'EP', '文末', '辞書', '名称', '前文末', '場面通', '場面要', '結果文', '結果通', '1学キー', '2学キー'], [10, 16, 9, 22, 22, 18, 20, 14, 44, 14, 16, 8, 8, 7, 8, 22, 46, 46] + [10] * 14)
names('recNo', f"{q(5)}$A${E0}:$A${E1}")
for r in range(E0, E1 + 1):
    cell(s5, f'A{r}', None, 'i', mid); cell(s5, f'B{r}', f'=IF(A{r}="","",IFERROR(INDEX({RM},MATCH(A{r},{RN},0)),"名簿になし"))', 'iu')
    for c in 'CDEFGHIJKNO': cell(s5, f'{c}{r}', None, 'i')
    for c in 'LM': cell(s5, f'{c}{r}', '○', 'i', mid)
    X = lambda c, f, k='x': cell(s5, f'{c}{r}', '=' + f, k)
    X('U', f'IF(E{r}="","",LEFT(E{r},FIND("／",E{r}&"／")-1))'); X('V', STRIP(f'I{r}')); X('W', f'IF(I{r}="",0,{MIDX(f"V{r}")})')
    X('X', f'IF(U{r}="",0,{DROW(f"D{r}", f"U{r}")})'); X('Y', f'IF(F{r}<>"",F{r}&"",IF(D{r}="特別活動",{LABEL(f"U{r}")},""))')
    X('Z', f'IF(AND(D{r}="年間の成長",G{r}<>""),{MIDX(STRIP(f"G{r}"))},0)')
    pre = f'IF(Y{r}="学級委員","",IF(Y{r}="","",Y{r}&IF({KAI(f"Y{r}")},"の","では、")))'
    def scene(t):
        rng = MC if t == 'C' else MR
        study = f'IF(F{r}<>"",F{r}&IF(G{r}<>"","の「"&G{r}&"」{"の学習では、" if t=="C" else "では、"}","の授業では、"),IF(G{r}<>"","「"&G{r}&"」の学習では、",IF(I{r}="","授業では、","")))'
        act = f'IF(I{r}="",IF(AND(D{r}="部活動・校外活動",F{r}<>"",H{r}=""),F{r}&"では、",""),IF(AND(Y{r}="学級委員",H{r}=""),"学級委員として、",IF(H{r}<>"",{pre}&H{r}&"として、",IF(Y{r}="","",Y{r}&IF(AND(D{r}="特別活動",G{r}<>""),"「"&G{r}&"」","")&"では、"))))'
        car = f'IF(I{r}="","",IF(U{r}="職場体験",IF(F{r}<>"",F{r}&"での","")&"職場体験では、",IF(U{r}="進路学習",IF(G{r}<>"","「"&G{r}&"」の","")&"進路学習では、","")))'
        spd = f'IF(U{r}="個別の目標",IF(G{r}<>"","「"&G{r}&"」を目標に、",""),IF(U{r}="支援方法と本人の変容",IF(G{r}<>"",G{r}&"により、",""),IF(U{r}="自立活動","自立活動"&IF(G{r}<>"","の「"&G{r}&"」","")&"では、",IF(U{r}="交流及び共同学習",IF(F{r}<>"",F{r}&"での","")&"交流及び共同学習では、",""))))'
        gro = f'IF(F{r}="","1学期",F{r})&"は"&{CONV(STRIP(f"G{r}"), f"Z{r}", rng)}&"が、"&IF(OR(C{r}="年間",C{r}=""),"年度末",C{r})&"には"'
        return f'IF(OR(D{r}="特別活動",D{r}="部活動・校外活動"),{act},IF(D{r}="教科・学習",{study},IF(D{r}="総合的な学習の時間","総合的な学習の時間では、"&IF(G{r}<>"","「"&G{r}&"」をテーマに、",""),IF(D{r}="進路指導・その他",{car},IF(D{r}="特別支援",{spd},IF(D{r}="年間の成長",{gro},""))))))'
    X('AA', scene('C')); X('AB', scene('R'))
    de = f'IF(G{r}="","",G{r}&"で")'
    X('AC', f'IF(AND(D{r}<>"表彰・資格・検定",D{r}<>"部活動・校外活動"),"",IF(AND(G{r}="",J{r}=""),"",IF(U{r}="資格・検定",G{r}&J{r}&"を取得した",IF(J{r}="",G{r}&IF(U{r}="表彰","で表彰を受けた","に出場した"),IF(OR(RIGHT(J{r},2)="優勝",RIGHT(J{r},2)="入賞",RIGHT(J{r},2)="入選"),{de}&J{r}&"した",IF(RIGHT(J{r},1)="賞",{de}&J{r}&"を受賞した",IF(OR(RIGHT(J{r},1)="位",RIGHT(J{r},1)="等"),{de}&J{r}&"となった",IF(OR(RIGHT(J{r},2)="出場",RIGHT(J{r},2)="参加"),IF(G{r}="","",G{r}&"に")&J{r}&"した",{de}&J{r}&"の成績を収めた"))))))))')
    X('AD', f'IF(AC{r}="","",IF(RIGHT(AC{r},3)="なった",LEFT(AC{r},LEN(AC{r})-3)&"なりました",LEFT(AC{r},LEN(AC{r})-1)&"ました"))')
    hai = f'OR(U{r}="効果のあった支援・配慮",U{r}="効果のあった配慮")'
    X('P', f'IF(A{r}="","",IF(ISNA(MATCH(A{r},{RN},0)),"名簿に番号がない",IF(B{r}<>INDEX({RM},MATCH(A{r},{RN},0)),"氏名が名簿と不一致",IF(D{r}="","分類を選択",IF(D{r}="道徳","⑧に入力",IF(AND(D{r}="表彰・資格・検定",O{r}<>"○"),"確認済の○が必要",IF(AND(D{r}="年間の成長",OR(G{r}="",I{r}="")),"以前と現在の姿が必要",IF(AND(D{r}="年間の活動実績",I{r}=""),"エピソードが必要",IF(AND(D{r}="特別支援",NOT({hai}),I{r}=""),"エピソードが必要",IF(Q{r}="","内容を入力",IF(AND(I{r}<>"",W{r}=0),"文末を「～した」に",IF(ISNUMBER(FIND("。",V{r})),"1行に1文で",IF(AND(D{r}="年間の成長",Z{r}=0),"以前の姿の文末を確認","使用可")))))))))))))', 'a')
    def sent(t):
        ep = f'IF(I{r}="","",{CONV(f"V{r}", f"W{r}", MC if t=="C" else MR)}&"。")'; sc = f'{"AA" if t=="C" else "AB"}{r}'; m = 'ました' if t == 'C' else 'た'
        res = f'{"AD" if t=="C" else "AC"}{r}'; ph = f'IF(X{r}=0,"",IF({PH(f"X{r}", f"A{r}", t)}="","",{sc}&{PH(f"X{r}", f"A{r}", t)}&"。"))'
        act = f'IF(I{r}<>"",{sc}&{ep},IF(H{r}<>"",{pre}&H{r}&"を務め{m}。",IF({res}<>"","",IF(AND(F{r}<>"",U{r}<>"活動への取組"),IF(D{r}="特別活動",F{r}&IF({KAI(f"F{r}")},"の活動に","に")&"取り組{"みました" if t=="C" else "んだ"}。",IF(U{r}="",F{r}&"に所属し{m}。",{ph})),{ph}))))&IF({res}="","",IF(AND(I{r}="",H{r}=""),{sc},"")&{res}&"。")'
        awd = f'IF({res}="","",{"" if t=="C" else f"IF(K{r}="+chr(34)*2+","+chr(34)*2+",IF(ISNUMBER(K"+str(r)+"),TEXT(K"+str(r)+","+chr(34)+"yyyy年m月d日"+chr(34)+"),K"+str(r)+")&"+chr(34)+"に、"+chr(34)+")&"}{res}&"。")&{ep}'
        return f'IF(OR(A{r}="",D{r}=""),"",IF(OR(D{r}="特別活動",D{r}="部活動・校外活動"),{act},IF(D{r}="表彰・資格・検定",{awd},IF({hai},IF(G{r}="","",G{r}&"が効果的{"でした" if t=="C" else "だった"}。")&{ep},IF(I{r}<>"",{sc}&{ep},{ph})))))'
    X('Q', sent('C'), 'a'); X('R', sent('R'), 'a')
    ok = f'OR(P{r}="使用可",P{r}="文末を「～した」に",P{r}="1行に1文で",P{r}="以前の姿の文末を確認")'
    key = lambda order: f'A{r}*1000000+IF(N{r}="○",0,100000)+{order}*1000+ROW()'
    X('S', f'IF(AND({ok},L{r}="○",NOT({hai}),OR(cardMode="年間総括型",AND(OR(C{r}="3学期",C{r}="年間",C{r}=""),OR(D{r}<>"年間の成長",cardMode<>"3学期中心")),AND(D{r}="年間の成長",cardMode<>"3学期中心"))),{key(f"IFERROR(MATCH(D{r},{CATL},0),20)")},"")')
    X('T', f'IF(AND({ok},M{r}="○",SUMPRODUCT(--ISNUMBER(FIND({{"期待し","楽しみです","ください","ましょう","でしょう","てほしい","願って"}},Q{r})))=0,IF(recMode="重要事項のみ",N{r}="○",IF(recMode="3学期を中心",OR(C{r}="3学期",C{r}="年間",C{r}=""),TRUE))),{key(f"IFERROR(MATCH(D{r},{CATL},0),20)")},"")')
for r in range(E0, E1 + 1):
    for c, tm in (('AE', '1学期'), ('AF', '2学期')):
        cell(s5, f'{c}{r}', f'=IF(AND(OR(P{r}="使用可",P{r}="文末を「～した」に",P{r}="1行に1文で"),L{r}="○",C{r}="{tm}",D{r}<>"年間の成長",NOT(OR(U{r}="効果のあった支援・配慮",U{r}="効果のあった配慮"))),A{r}*1000000+IF(N{r}="○",0,100000)+IFERROR(MATCH(D{r},{CATL},0),20)*1000+ROW(),"")', 'x')
dv(s5, f'C{E0}:C{E1}', '"1学期,2学期,3学期,年間"'); dv(s5, f'D{E0}:D{E1}', CATL)
dv(s5, f'E{E0}:E{E1}', f"OFFSET({q(9)}$B$5,MATCH($D{E0},{q(9)}$A$6:$A${DL},0),0,COUNTIF({q(9)}$A$6:$A${DL},$D{E0}),1)", False, '先に分類を選ぶと、分類に合うキーワードが出ます。エピソードを書けば空欄でも構いません。')
dv(s5, f'L{E0}:O{E1}', '"○"'); hide(s5, 'S', 'AF'); s5.auto_filter.ref = f'A5:R{E1}'
red = PatternFill('solid', bgColor='FAD4D0'); yel = PatternFill('solid', bgColor='FFEFC2'); grn = PatternFill('solid', bgColor='CDEBD8'); gry = PatternFill('solid', bgColor='E3E3E3')
s5.conditional_formatting.add(f'P{E0}:P{E1}', FormulaRule(formula=[f'$P{E0}="使用可"'], fill=grn)); s5.conditional_formatting.add(f'P{E0}:P{E1}', FormulaRule(formula=[f'$P{E0}<>""'], fill=red))
for ws in (s3, s4, s8): ws.conditional_formatting.add(f'A{F0}:B{F1}', FormulaRule(formula=[MIS(F0)], fill=red))

# ---------- ⑥⑦ ----------
def out(ws, t, ttl, note, term=0):
    title(ws, ttl, note); P = 'ました' if t == 'C' else 'た'
    heads(ws, 5, ['出席番号', '氏名', '確定文（転記用）', '字数', '判定', '状態', '自動文案', '手直し欄（ここに入力した文が確定文になります）'], [10, 16, 62, 8, 32, 12, 56, 62])
    # 優先順の材料：⑤の1～3 → 成長(③) → ⑤の4～6 → ④ → 実績(③)
    src = [('e', 1), ('e', 2), ('e', 3), ('g', 'M' if t == 'C' else 'N'), ('e', 4), ('e', 5), ('e', 6)] + [('k', c) for c in (('X', 'Z', 'AD', 'AH', 'AB', 'AJ') if t == 'C' else ('Y', 'AA', 'AE', 'AI', 'AC', 'AK'))] + [('g', 'O' if t == 'C' else 'P')]
    if term: src = [('e', i) for i in range(1, 9)]
    n = len(src); S0 = 9; C0 = S0 + n; disp = list(range(n)) if term else [0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 3]
    R3, R4 = CL(C0 + n), CL(C0 + n + 1); AL = CL(C0 + n + 2); KR = f"{q(5)}${'S' if t=='C' else 'T'}${E0}:${'S' if t=='C' else 'T'}${E1}"; QR = f"{q(5)}${'Q' if t=='C' else 'R'}${E0}:${'Q' if t=='C' else 'R'}${E1}"
    if term: kc = ['', 'AE', 'AF'][term]; KR = f"{q(5)}${kc}${E0}:${kc}${E1}"
    lim = 'cardLimit' if t == 'C' else 'recLimit'
    for i in range(n): cell(ws, f'{CL(S0+i)}5', f'材料{i+1}', 'h'); cell(ws, f'{CL(C0+i)}5', f'累計{i+1}', 'h')
    for c, h in ((R3, '③行'), (R4, '④行'), (AL, '全材料')): cell(ws, f'{c}5', h, 'h')
    for r in range(F0, F1 + 1):
        X = lambda c, f: cell(ws, f'{c}{r}', '=' + f, 'x')
        idcols(ws, r, 'a')
        X(R3, f'IFERROR(MATCH(A{r},{q(3)}$A${F0}:$A${F1},0),0)'); X(R4, f'IFERROR(MATCH(A{r},{q(4)}$A${F0}:$A${F1},0),0)')
        for i, (k, v) in enumerate(src):
            if k == 'e': f = f'IF($A{r}="","",IFERROR(IF(SMALL({KR},COUNTIF({KR},"<"&$A{r}*1000000)+{v})<($A{r}+1)*1000000,INDEX({QR},MATCH(SMALL({KR},COUNTIF({KR},"<"&$A{r}*1000000)+{v}),{KR},0)),""),""))'
            else:
                sh, rr = (3, R3) if k == 'g' else (4, R4); cond = 'cardMode="3学期中心"' if t == 'C' and v == 'M' else ('recMode="重要事項のみ"' if t == 'R' else 'FALSE')
                f = f'IF(OR($A{r}="",${rr}{r}=0,{cond}),"",INDEX({q(sh)}${v}${F0}:${v}${F1},${rr}{r})&"")'
            if t == 'R': f = f'IF(({f})="","",IF(recStyle="箇条書き","・","")&{f}&IF(recStyle="箇条書き",CHAR(10),""))'
            X(CL(S0 + i), f); s = f'{CL(S0+i)}{r}'; ln = f'LEN(SUBSTITUTE({s},CHAR(10),""))'; prev = f'{CL(C0+i-1)}{r}' if i else '0'
            dup = '' if not i else f',COUNTIF(${CL(S0)}{r}:{CL(S0+i-1)}{r},LEFT({s},60)&"*")>0'
            X(CL(C0 + i), f'IF(OR({s}="",{prev}+{ln}>{lim}{dup}),{prev},{prev}+{ln})')
        parts = [f'IF({CL(C0+i)}{r}>{CL(C0+i-1)+str(r) if i else 0},{CL(S0+i)}{r},"")' for i in disp]
        last = f'{CL(C0+n-1)}{r}'; allx = '&'.join(f'{CL(S0+i)}{r}' for i in range(n)); X(AL, allx)
        firstx = ''; 
        for i in reversed(range(n)): firstx = f'IF({CL(S0+i)}{r}<>"",{CL(S0+i)}{r},{firstx or chr(34)*2})'
        body = f'IF({last}=0,{firstx},{"&".join(parts)})'
        if t == 'C' and not term: body += f'&IF(AND(closer<>"",{last}>0,{last}+LEN(closer)<={lim}),closer,"")'
        else: pass
        cell(ws, f'G{r}', '=' + body, 'a'); cell(ws, f'H{r}', None, 'i')
        cell(ws, f'C{r}', f'=IF(A{r}="","",IF(H{r}<>"",H{r},IF(RIGHT(G{r},1)=CHAR(10),LEFT(G{r},LEN(G{r})-1),G{r})))', 'a')
        cell(ws, f'D{r}', f'=IF(C{r}="","",LEN(SUBSTITUTE(SUBSTITUTE(C{r},CHAR(10),""),CHAR(13),"")))', 'a', mid)
        cnt = lambda x: f'(LEN(C{r})-LEN(SUBSTITUTE(C{r},"{x}","")))/{len(x)}'
        tone = f'IF({cnt("。")}>{"+".join(cnt(x) for x in ("ました。","ます。","です。","でした。","ません。"))},"敬体でない文がある　","")' if t == 'C' else f'IF({"+".join(cnt(x) for x in ("ました。","ます。","です。","でした。","ません。"))}>0,"敬体が混在　","")'
        has = lambda rng, txt: f'SUMPRODUCT(({rng}<>"")*ISNUMBER(FIND({rng},{txt})))>0'
        other = q(7 if t == 'C' else 6)
        rc = 'I' if t == 'C' else 'R'
        chk = (f'IF(D{r}>{lim},"字数超過　","")&{tone}&IF({has(NG, f"C{r}")},"避ける表現　","")&IF({has(NEG, f"C{r}")},"否定・断定　","")'
               f'&IF(SUMPRODUCT(({RF}<>"")*({RF}<>SUBSTITUTE(SUBSTITUTE(B{r}," ",""),"　",""))*ISNUMBER(FIND({RF},SUBSTITUTE(SUBSTITUTE(C{r}," ",""),"　",""))))>0,"他の人の氏名　","")'
               f'&IF(SUMPRODUCT(({TOK}<>"")*ISNUMBER(FIND({TOK},C{r}))*NOT(ISNUMBER(FIND({TOK},{AL}{r}))))>0,"記録にない語　","")'
               f'&IF(SUMPRODUCT(--($C${F0}:$C${F1}=C{r}))>1,"同じ文の人がいる　","")&IF(OR(ISNUMBER(FIND("。。",C{r})),ISNUMBER(FIND("、、",C{r})),ISNUMBER(FIND("、。",C{r})),RIGHT(C{r},1)<>"。"),"句読点　","")'
               f'&IF(AND(H{r}="",COUNTIFS(recNo,A{r},{q(5)}$P${E0}:$P${E1},"文末*")>0),"⑤の文末を確認　","")'
               f'&IF(AND(F{r}="確認済み",H{r}=""),"手直し欄に確定文を値貼り付け　","")')
        cell(ws, f'E{r}', f'=IF(A{r}="","",IF(C{r}="","{"" if term else "記録が未入力"}",IF(({chk})="","OK",{chk})))', 'a'); cell(ws, f'F{r}', None, 'i', mid)
    dv(ws, f'F{F0}:F{F1}', '"下書き,確認済み"'); hide(ws, CL(S0), AL)
    ws.conditional_formatting.add(f'E{F0}:E{F1}', FormulaRule(formula=[f'$E{F0}="OK"'], fill=grn)); ws.conditional_formatting.add(f'E{F0}:E{F1}', FormulaRule(formula=[f'$E{F0}<>""'], fill=yel))
    ws.conditional_formatting.add(f'F{F0}:F{F1}', FormulaRule(formula=[f'$F{F0}="確認済み"'], fill=grn)); ws.conditional_formatting.add(f'F{F0}:F{F1}', FormulaRule(formula=[f'AND($C{F0}<>"",$F{F0}<>"確認済み")'], fill=yel))
    ws.conditional_formatting.add(f'D{F0}:D{F1}', FormulaRule(formula=[f'AND($D{F0}<>"",$D{F0}>{lim})'], fill=red))
    for r in range(F0, F1 + 1): ws.row_dimensions[r].height = 76
out(st1, 'C', '1学期の所見', '⑤で学期を「1学期」にした記録から文案を作ります。入力しなくても、学年末の所見と指導要録は作れます。', 1)
out(st2, 'C', '2学期の所見', '⑤で学期を「2学期」にした記録から文案を作ります。入力しなくても、学年末の所見と指導要録は作れます。', 2)
out(s6, 'C', '⑥通知表所見（学年末）', '自動文案は「です・ます」です。直すときは手直し欄に入力します。A～C列をコピーすると転記用の一覧になります。')
out(s7, 'R', '⑦指導要録', '自動文案は常体です。1・2学期と学年末の記録から、要録用に選び直して組み立てます。')

# ---------- ⑧ ----------
title(s8, '⑧道徳・総合的な学習', '道徳は個人内評価として、学習の様子を書きます。数値評価や他の児童生徒との比較はしません。')
heads(s8, 5, ['出席番号', '氏名', '道徳の主題', '道徳キーワード', '道徳エピソード', '総合のテーマ', '総合キーワード', '総合エピソード', '道徳・通知表（自動）', '道徳・要録（自動）', '総合・通知表（自動）', '総合・要録（自動）', '道徳・通知表（手直し）', '道徳・要録（手直し）', '総合・通知表（手直し）', '総合・要録（手直し）', '道徳・通知表（確定）', '道徳・要録（確定）', '総合・通知表（確定）', '総合・要録（確定）', '字数1', '字数2', '字数3', '字数4', '判定', '状態', '文末道', '辞書道', '文末総', '辞書総'], [10, 16, 20, 22, 36, 20, 18, 36] + [38] * 12 + [7] * 4 + [22, 12] + [8] * 4)
for r in range(F0, F1 + 1):
    idcols(s8, r); X = lambda c, f, k='x': cell(s8, f'{c}{r}', '=' + f, k)
    for c in 'CDEFGHMNOP': cell(s8, f'{c}{r}', None, 'i')
    kw = lambda c: f'LEFT({c}{r},FIND("／",{c}{r}&"／")-1)'
    X('AA', f'IF(E{r}="",0,{MIDX(STRIP(f"E{r}"))})'); X('AB', f'IF(D{r}="",0,{DROW(chr(34)+"道徳"+chr(34), kw("D"))})'); X('AC', f'IF(H{r}="",0,{MIDX(STRIP(f"H{r}"))})'); X('AD', f'IF(G{r}="",0,{DROW(chr(34)+"総合的な学習の時間"+chr(34), kw("G"))})')
    for c, t, ep, i, d, sc in (('I', 'C', 'E', 'AA', 'AB', f'IF(C{r}="","道徳の学習では、","「"&C{r}&"」について考える学習では、")'), ('J', 'R', 'E', 'AA', 'AB', f'IF(C{r}="","道徳の学習では、","「"&C{r}&"」の学習では、")'), ('K', 'C', 'H', 'AC', 'AD', f'IF(F{r}="","","「"&F{r}&"」をテーマに、")'), ('L', 'R', 'H', 'AC', 'AD', f'IF(F{r}="","","「"&F{r}&"」をテーマに、")')):
        X(c, f'IF(A{r}="","",IF({ep}{r}<>"",{sc}&{CONV(STRIP(f"{ep}{r}"), f"{i}{r}", MC if t=="C" else MR)}&"。",IF({d}{r}=0,"",IF({PH(f"{d}{r}", f"A{r}", t)}="","",{sc}&{PH(f"{d}{r}", f"A{r}", t)}&"。"))))', 'a')
    for k in range(4):
        X(CL(17 + k), f'IF({CL(13+k)}{r}<>"",{CL(13+k)}{r},{CL(9+k)}{r})', 'a'); X(CL(21 + k), f'IF({CL(17+k)}{r}="","",LEN({CL(17+k)}{r}))', 'a')
    X('Y', f'IF(A{r}="","",IF(Q{r}&R{r}&S{r}&T{r}="","記録が未入力",IF(OR(N(U{r})>moralLimit,N(V{r})>moralLimit,N(W{r})>sogoLimit,N(X{r})>sogoLimit),"字数超過",IF(OR(AND(E{r}<>"",AA{r}=0),AND(H{r}<>"",AC{r}=0)),"文末を「～した」に","OK"))))', 'a')
    cell(s8, f'Z{r}', None, 'i', mid)
dv(s8, f'D{F0}:D{F1}', kwlist('道徳'), False); dv(s8, f'G{F0}:G{F1}', kwlist('総合的な学習の時間'), False); dv(s8, f'Z{F0}:Z{F1}', '"下書き,確認済み"'); hide(s8, 'AA', 'AD')
s8.conditional_formatting.add(f'Y{F0}:Y{F1}', FormulaRule(formula=[f'$Y{F0}="OK"'], fill=grn)); s8.conditional_formatting.add(f'Y{F0}:Y{F1}', FormulaRule(formula=[f'$Y{F0}<>""'], fill=yel)); s8.conditional_formatting.add(f'Z{F0}:Z{F1}', FormulaRule(formula=[f'$Z{F0}="確認済み"'], fill=grn))

# ---------- ⑩ ----------
title(s10, '⑩作成進捗一覧', '状態は各シートで選んだ内容が反映されます。③に貼った1・2学期の所見は「確認済み」と数えます。このシートは入力不要です。', False)
for i, h in enumerate(['', '未作成', '下書き', '確認済み', '確認済みの割合']): cell(s10, f'{CL(10+i)}5', h, 'h'); s10.column_dimensions[CL(10+i)].width = 15
heads(s10, 5, ['出席番号', '氏名', '1学期', '2学期', '学年末', '指導要録', '道徳・総合', '⑤の記録数'], [10, 18] + [12] * 6); s10.column_dimensions['I'].width = 3
for r in range(F0, F1 + 1):
    idcols(s10, r, 'a'); a = f'A{r}'
    for c, sh in (('C', 11), ('D', 12), ('E', 6), ('F', 7)): cell(s10, f'{c}{r}', f'=IF({a}="","",IF({q(sh)}C{r}="",' + (f'IF({q(13)}{c}{r}<>"","確認済み","なし")' if sh > 10 else '"未作成"') + f',IF({q(sh)}F{r}="確認済み","確認済み","下書き")))', 'a', mid)
    cell(s10, f'G{r}', f'=IF({a}="","",IF({q(8)}Q{r}&{q(8)}R{r}&{q(8)}S{r}&{q(8)}T{r}="","未作成",IF({q(8)}Z{r}="確認済み","確認済み","下書き")))', 'a', mid)
    cell(s10, f'H{r}', f'=IF({a}="","",COUNTIF(recNo,{a}))', 'a', mid)
for i, (n, c) in enumerate((('1学期（任意）', 'C'), ('2学期（任意）', 'D'), ('学年末', 'E'), ('指導要録', 'F'), ('道徳・総合', 'G'))):
    r = 6 + i; cell(s10, f'J{r}', n, 'a')
    for col, s in (('K', '未作成'), ('L', '下書き'), ('M', '確認済み')): cell(s10, f'{col}{r}', f'=COUNTIF(${c}${F0}:${c}${F1},"{s}")' + (f'+COUNTIF(${c}${F0}:${c}${F1},"なし")' if s == '未作成' else ''), 'a', mid)
    cell(s10, f'N{r}', f'=IF(SUM(K{r}:M{r})=0,0,M{r}/SUM(K{r}:M{r}))', 'a', mid).number_format = '0%'
for s, f in (('確認済み', grn), ('下書き', yel), ('未作成', gry)): s10.conditional_formatting.add(f'C{F0}:G{F1}', FormulaRule(formula=[f'C{F0}="{s}"'], fill=f))

# ---------- 年間一覧 ----------
title(sy, '年間一覧', '1学期・2学期・学年末の所見と指導要録を並べて見る表です。このシートは入力不要です。③に貼り付けた過去の所見も表示します。', False)
heads(sy, 5, ['出席番号', '氏名', '1学期の所見', '2学期の所見', '学年末の所見', '指導要録', '道徳（要録）', '総合（要録）'], [10, 16, 44, 44, 44, 50, 32, 32])
for r in range(F0, F1 + 1):
    idcols(sy, r, 'a')
    for c, i, tc in (('C', 11, 'C'), ('D', 12, 'D')): cell(sy, f'{c}{r}', f'=IF(A{r}="","",IF({q(i)}C{r}<>"",{q(i)}C{r},IFERROR(INDEX({q(3)}${tc}${F0}:${tc}${F1},MATCH(A{r},{q(3)}$A${F0}:$A${F1},0))&"","")))', 'a')
    for c, i, k in (('E', 6, 'C'), ('F', 7, 'C'), ('G', 8, 'R'), ('H', 8, 'T')): cell(sy, f'{c}{r}', f'=IF(A{r}="","",{q(i)}{k}{r}&"")', 'a')
    sy.row_dimensions[r].height = 92
sy.print_area = f'A1:H{F1}'
wb._sheets = [s1, s2, s3, s4, s5, st1, st2, s6, s7, sy, s8, s9, s10]

for i, ws in enumerate(W):
    ws.sheet_view.showGridLines = False; ws.page_setup.orientation = 'landscape'; ws.page_setup.paperSize = 9; ws.page_setup.fitToWidth = 1; ws.page_setup.fitToHeight = 0; ws.sheet_properties.pageSetUpPr.fitToPage = True
    ws.page_margins.left = ws.page_margins.right = 0.4; ws.oddFooter.center.text = '&A　&P / &N'
    if i: ws.print_title_rows = '5:5'
    p = ws.protection
    if ws is not s9: p.sheet = True; p.formatColumns = False; p.formatRows = False; p.formatCells = False; p.autoFilter = False; p.sort = False
    ws.sheet_properties.tabColor = {0: '7FB0DF', 8: '9AA7B5', 9: '1D7A46'}.get(i, '1F3A5F')
for ws in (st1, st2, s6, s7, sy, s10): cell(ws, 'D1', f'=IF({q(1)}B5="","",{q(1)}B5)', bold=True, color='1F3A5F')
for ws in (st1, st2, s6, s7): ws.print_area = f'A1:F{F1}'
s5.print_area = f'A1:R{E1}'; s4.print_area = f'A1:S{F1}'; s3.print_area = f'A1:I{F1}'; s2.print_area = f'A1:E{F1}'; s8.print_area = f'A1:B{F1} Q1:T{F1}'; s9.print_area = f'A1:L{DL}'; s10.print_area = f'A1:N{F1}'
wb.calculation.fullCalcOnLoad = True
wb.save(OUT); mx = max(((len(c.value), ws.title, c.coordinate) for ws in W for row in ws.iter_rows() for c in row if isinstance(c.value, str) and c.value.startswith('=')))
assert mx[0] < 8000, mx
print('longest formula', mx)
print('saved', OUT, 'dict rows', DL, 'morph', ML)
