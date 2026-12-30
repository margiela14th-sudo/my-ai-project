"""全教科 提出・得点チェック共有帳 Ver.5.0 を生成する。 python3 build.py 出力先フォルダ
LibreOffice で計算した値を埋め込み、閲覧だけの画面でも数字が見えるようにする。"""
import sys,os,re,json,random,datetime as dt,subprocess,tempfile,zipfile
from xml.sax.saxutils import escape
from openpyxl import Workbook,load_workbook
from openpyxl.styles import Font,PatternFill,Alignment,Border,Side,Protection
from openpyxl.utils import get_column_letter as L
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.worksheet.formula import ArrayFormula
from openpyxl.worksheet.hyperlink import Hyperlink
from openpyxl.formatting.rule import FormulaRule
from openpyxl.worksheet.properties import PageSetupProperties
HERE=os.path.dirname(os.path.abspath(__file__))
TASKS=json.load(open(os.path.join(HERE,'課題名_Ver4.json'),encoding='utf-8'))  # 前作の課題名
SUB=list(TASKS);CLS=['1組','2組','3組','4組','5組'];N=40;R0=5;R1=R0+N-1
NAVY,GREEN,INP='17304F','DFF1E4','FFFBE6'
F=lambda **k:Font(name='Meiryo',**{'size':10,**k})
fill=lambda c:PatternFill('solid',fgColor=c,bgColor=c)
th=Side(style='thin',color='B8C4CF');BOX=Border(left=th,right=th,top=th,bottom=th)
C=Alignment(horizontal='center',vertical='center',wrap_text=True);W=Alignment(vertical='center',wrap_text=True);NW=Alignment(vertical='center')
UN=Protection(locked=False)
def put(s,a,v=None,font=None,bg=None,al=C,box=True,inp=False,fmt=None):
    c=s[a]
    if v is not None:c.value=v
    c.font=font or F();c.alignment=al
    if box:c.border=BOX
    if inp:c.protection=UN;bg=bg or INP
    if bg:c.fill=fill(bg)
    if fmt:c.number_format=fmt
    return c
def link(s,a,to,text,**k):
    put(s,a,text,font=F(color='1F4E8C',underline='single',bold=True),**k)
    s[a].hyperlink=Hyperlink(ref=a,location=f"'{to}'!A1",display=text)
def title(s,v,last):
    s.row_dimensions[1].height=30
    for i in range(1,last+1):s.cell(1,i).fill=fill(NAVY)
    put(s,'A1',v,font=F(size=14,bold=True,color='FFFFFF'),bg=NAVY,al=NW,box=False)
def cf(s,rng,rules):
    for f,bg,fg in rules:s.conditional_formatting.add(rng,FormulaRule(formula=[f],fill=fill(bg),font=Font(color=fg,bold=True) if fg else None,stopIfTrue=True))
def dv(s,rng,items,msg=None):
    d=DataValidation(type='list',formula1='"'+','.join(items)+'"',allow_blank=True,showErrorMessage=True,errorTitle='入力の確認',error='一覧から選んでください。')
    if msg:d.prompt=msg;d.promptTitle='入力のしかた';d.showInputMessage=True
    [d.add(x) for x in rng.split()];s.add_data_validation(d)
def page(s,area,land=False,rows=None,h=0):
    s.print_area=area;s.page_setup.paperSize=9;s.page_setup.orientation='landscape' if land else 'portrait'
    s.page_setup.fitToWidth=1;s.page_setup.fitToHeight=h;s.sheet_properties.pageSetUpPr=PageSetupProperties(fitToPage=True)
    s.page_margins.left=s.page_margins.right=.4;s.page_margins.top=s.page_margins.bottom=.45;s.print_options.horizontalCentered=True
    if rows:s.print_title_rows=rows
def lock(s):
    """保護はかけない（Google取り込み時に共同編集者が入力できなくなるのを避ける）。
    入力欄だけロック解除済みなので、Excelで使う場合は「校閲→シートの保護」でそのまま保護できる。"""
def widths(s,d):
    for k,v in d.items():s.column_dimensions[k].width=v
STC=[3+2*i for i in range(20)]

def build(demo=False):
    wb=Workbook();H=wb.active;H.title='ホーム';U=wb.create_sheet('使い方');M=wb.create_sheet('名簿マスター')
    T={k:wb.create_sheet('担任_'+k) for k in CLS};P=wb.create_sheet('個人カード');Q=wb.create_sheet('課題別一覧')
    S={(u,k):wb.create_sheet(f'{u}_{k}') for u in SUB for k in CLS}
    for s in wb:s.sheet_view.showGridLines=False
    # ホーム
    title(H,'全教科 提出・得点チェック共有帳 Ver.5.0',18);H.sheet_view.zoomScale=100
    for i,(a,b) in enumerate([('年度',f'{(dt.date.today()-dt.timedelta(days=90)).year}年度'),('学年',''),('学期','')]):
        put(H,f'A{3+i}',a,font=F(bold=True),bg='EAF1F7');put(H,f'B{3+i}',b,inp=True);H.merge_cells(f'B{3+i}:C{3+i}');H[f'C{3+i}'].border=BOX
    dv(H,'B4',['1年','2年','3年','4年','5年','6年']);dv(H,'B5',['1学期','2学期','3学期','前期','後期','通年'])
    for a,t,n in[('E3','名簿マスター','① 名簿を入力'),('E4','使い方','使い方を見る'),('H3','個人カード','個人カードを作る'),('H4','課題別一覧','課題ごとの一覧を見る')]:
        r=a[1];e=chr(ord(a[0])+1 if a[0]=='E' else ord(a[0])+3);link(H,a,t,'▶ '+n,bg=GREEN);H.merge_cells(f'{a}:{e}{r}')
    put(H,'E5','黄色のマスが入力する所です。',al=NW,box=False,font=F(size=9))
    for a,t in[('A7','移動する（押すと開きます）'),('H7','未提出（×）の件数'),('N7','点検待ちの課題数')]:put(H,a,t,font=F(size=11,bold=True,color=NAVY),al=NW,box=False)
    for g in(1,8,14):
        for j,k in enumerate(CLS):put(H,f'{L(g+j+(1 if g==1 else 0))}8',k,font=F(bold=True,color='FFFFFF'),bg=NAVY)
    put(H,'A8','教科',font=F(bold=True,color='FFFFFF'),bg=NAVY)
    put(H,'A9','担任',font=F(bold=True),bg=GREEN)
    for j,k in enumerate(CLS):link(H,f'{L(2+j)}9','担任_'+k,'▶ '+k,bg=GREEN)
    put(H,'H9',None,box=False)
    for i,u in enumerate(SUB):
        r=10+i;put(H,f'A{r}',u,font=F(bold=True),bg='EAF1F7')
        for j,k in enumerate(CLS):
            link(H,f'{L(2+j)}{r}',f'{u}_{k}','▶ '+k);put(H,f'{L(8+j)}{r}',f"=SUM('{u}_{k}'!AQ{R0}:AQ{R1})");put(H,f'{L(14+j)}{r}',f"=SUM('{u}_{k}'!C49:AP49)")
    for j,k in enumerate(CLS):
        put(H,f'{L(8+j)}9',f'=SUM({L(8+j)}10:{L(8+j)}19)',font=F(bold=True),bg=GREEN);put(H,f'{L(14+j)}9',f'=SUM({L(14+j)}10:{L(14+j)}19)',font=F(bold=True),bg=GREEN)
        put(H,f'{L(8+j)}20',f"=COUNTIF('担任_{k}'!C{R0}:C{R1},\"要*\")",font=F(bold=True))
    put(H,'A20','要優先・要声かけの人数（2教科以上で未提出）　→',font=F(bold=True),box=False,al=Alignment(horizontal='right',vertical='center'));H.merge_cells('A20:G20')
    put(H,'A22','点検待ち＝期限が来たのに、空欄が残っていて「済」になっていない課題。教科担任が点検すると減ります。',al=NW,box=False,font=F(size=9))
    put(H,'A23','児童生徒の情報を含みます。共有相手は必要な教職員だけにし、「リンクを知っている全員」では共有しないでください。',al=NW,box=False,font=F(size=9,color='B3261E',bold=True))
    cf(H,'H10:L20',[('H10>=10','F8C9C5','8C1D18'),('H10>0','FDEBE9','8C1D18')]);cf(H,'N10:R19',[('N10>0','FFF0C2','6B4A00')])
    widths(H,{'A':11,'G':2,'M':2,**{L(i):8.5 for i in(2,3,4,5,6)},**{L(i):7 for i in range(8,13)},**{L(i):7 for i in range(14,19)}})
    for r in range(3,21):H.row_dimensions[r].height=22
    page(H,'A1:R23',True,h=1);lock(H)
    # 使い方
    title(U,'使い方',2);rows=[('はじめに','① ホームに年度・学年・学期を入れる　② 名簿マスターに氏名を貼り付ける（各組40人まで）'),
     ('教科担任','ホームから自分の教科・組を開く → 4行目の課題名を書きかえ、2行目に期限を入れる'),
     ('いちばん速い\n点検のしかた','出していない人だけ「×」を選ぶ → 全員の実物を確かめたら、3行目を「済」にする。\n空欄の人は「提出済」として数えます（マスが薄い緑になります）。\n「済」にするまで、空欄は「未確認」のままです。まだ見ていない人がいるときは「済」にしないでください。'),
     ('記号','○ 提出済　　△ 不備・再提出　　× 未提出　　欠 欠席（後日確認）　　－ 対象外　　空欄 未確認（「済」の課題では提出済）'),
     ('点数','「点」の列に0〜100で入力（任意）。担任のシートや個人カードには出ません。'),
     ('担任','担任_○組を開くと、全教科の未提出がまとまって見えます。\n「対応」は未提出のある教科の数で決まります：3教科以上＝要優先、2教科＝要声かけ、1教科＝確認。△だけのときは「再提出」。'),
     ('個人カード','組と番号を選ぶと、その人だけの一覧になります。他の人の情報は載りません。'),
     ('課題別一覧','組・教科・課題の番号を選ぶと、未提出・再提出・欠席の人の名前が出ます（教員用）。'),
     ('提出率','提出済 ÷（提出済＋△＋×＋未確認）。欠席と対象外は分母に入れません。未確認が残る間は「点検前」と出ます。提出状況は成績や能力を評価するものではありません。'),
     ('Ver.4.0から移す','名簿：名簿マスターの氏名（B6・E6・H6・K6・N6から下）をコピーし、同じ場所へ貼り付け。\n教科：各シートの C4:AP39 をコピーし、同じ場所（C4）へ貼り付け。\nどちらも必ず「値のみ貼り付け」（Ctrl+Shift+V）にする。前の空欄は「未確認」として移ります。'),
     ('学期の区切り','学期が終わったら、ファイルごとコピーして保管し、新しいファイルで始めてください（課題は1教科20件まで）。'),
     ('こわれたとき','黄色と、○×・点のマス以外は数式です。消さないでください。Googleスプレッドシートなら「ファイル」→「変更履歴」で前の状態に戻せます。\nExcelで使う場合は「校閲」→「シートの保護」で、入力欄以外を守れます。'),
     ('個人情報','共有相手を必要な教職員だけに限り、学校の個人情報管理ルールに従ってください。')]
    link(U,'A2','ホーム','◀ ホーム',box=False)
    for i,(a,b) in enumerate(rows):
        r=3+i;put(U,f'A{r}',a,font=F(bold=True),bg='EAF1F7');put(U,f'B{r}',b,al=W);U.row_dimensions[r].height=max(26,sum(1+len(x)//62 for x in b.split('\n'))*18+8)
    widths(U,{'A':18,'B':108});page(U,f'A1:B{2+len(rows)}',True,h=1);lock(U)
    # 名簿
    title(M,'名簿マスター｜氏名はここだけに入力',15);link(M,'A2','ホーム','◀ ホーム',box=False)
    put(M,'D2','Excelなどから氏名の列をコピーし、黄色のマスへ「値のみ貼り付け」。全教科・担任のシートに自動で反映します。転出した人は氏名を消さず、備考に「転出」と書いてください。',al=NW,box=False,font=F(size=9))
    for j,k in enumerate(CLS):
        a,b,c=[L(1+3*j+x) for x in range(3)]
        put(M,f'{a}4',k,font=F(bold=True,color='FFFFFF'),bg=NAVY);put(M,f'{b}4',f'=COUNTIF({b}6:{b}45,"?*")&"人"',font=F(bold=True,color='FFFFFF'),bg=NAVY);put(M,f'{c}4',bg=NAVY)
        for x,h in zip((a,b,c),('番号','氏名','備考')):put(M,f'{x}5',h,font=F(bold=True),bg='EAF1F7')
        for i in range(N):
            put(M,f'{a}{6+i}',i+1);put(M,f'{b}{6+i}',inp=True,al=NW);put(M,f'{c}{6+i}',inp=True,al=NW)
        widths(M,{a:6,b:18,c:12})
    M.freeze_panes='A6';page(M,'A1:O45',True,h=1);lock(M)
    # 教科
    pal=dict(zip(SUB,['C0504D','2F75B5','C78A00','3C8D40','7A4FA3','D16BA5','E07B39','2A9D8F','6B7785','8D6E63']))
    base=dt.date.today()
    for (u,k),s in S.items():
        j=CLS.index(k);ma,mb=L(1+3*j),L(2+3*j);s.sheet_properties.tabColor=pal[u]
        title(s,f"='ホーム'!$B$4&\"{k}　{u}　提出・得点チェック　\"&'ホーム'!$B$5",48)
        put(s,'M1','○提出済　△再提出　×未提出　欠 欠席　－対象外｜×だけ付けて「済」にすれば、空欄は提出済',font=F(size=10,color='FFFFFF'),bg=NAVY,al=NW,box=False)
        link(s,'A2','ホーム','◀戻る');put(s,'B2','期限 →',font=F(bold=True),bg='EAF1F7');link(s,'A3','担任_'+k,'担任');put(s,'B3','全員見たら「済」→',font=F(bold=True,size=9),bg='EAF1F7')
        put(s,'A4','番号',font=F(bold=True),bg='EAF1F7');put(s,'B4','氏名',font=F(bold=True),bg='EAF1F7')
        for i in range(N):
            r=R0+i;put(s,f'A{r}',f"=IF('名簿マスター'!{mb}{6+i}=\"\",\"\",'名簿マスター'!{ma}{6+i})");put(s,f'B{r}',f"=IF('名簿マスター'!{mb}{6+i}=\"\",\"\",'名簿マスター'!{mb}{6+i})",al=NW)
            for c in STC:
                put(s,f'{L(c)}{r}',al=C).protection=UN;put(s,f'{L(c+1)}{r}',al=C,font=F(size=9,color='44525F')).protection=UN
            for col,m in(('AQ','×'),('AR','△'),('AS','欠')):put(s,f'{col}{r}',f'=IF($B{r}="","",COUNTIF($C{r}:$AP{r},"{m}"))')
            for col,m in(('AT','×'),('AU','△'),('AV','欠')):
                put(s,f'{col}{r}',al=NW,font=F(size=9));s[f'{col}{r}']=ArrayFormula(f'{col}{r}',f'=IF($B{r}="","",_xlfn.TEXTJOIN("・",TRUE,IF($C{r}:$AP{r}="{m}",$C$4:$AP$4,"")))')
        for x,h in zip(('AQ','AR','AS','AT','AU','AV'),('未提出数','再提出数','欠席数','未提出の内容','再提出の内容','欠席分の内容')):put(s,f'{x}4',h,font=F(bold=True),bg=GREEN)
        for r,h in((45,'未提出 × の人数'),(46,'再提出 △ の人数'),(47,'提出率'),(48,'平均点'),(49,'（点検待ち）')):put(s,f'B{r}',h,font=F(bold=True,size=9),bg='EAF1F7')
        for i,c in enumerate(STC):
            a,b=L(c),L(c+1);g=f'{a}${R0}:{a}${R1}';bl=f'SUMPRODUCT(($B${R0}:$B${R1}<>"")*({g}=""))';use=f'AND({a}2="",{a}3="",COUNTA({g})=0)'
            put(s,f'{a}2',inp=True,fmt='m/d',font=F(bold=True));put(s,f'{a}3',inp=True,font=F(bold=True));put(s,f'{a}4',TASKS[u][i],inp=True,font=F(bold=True,size=9));put(s,f'{b}4','点',font=F(size=9),bg='EAF1F7').protection=UN
            put(s,f'{b}2',f'=IF({a}2="","",IF({a}3="済","点検済",IF({a}2<TODAY(),"期限過",IF({a}2=TODAY(),"今日",{a}2-TODAY()&"日後"))))',font=F(size=8));put(s,f'{b}3',f'=IF({use},"",IF({a}3="済","","空欄"&{bl}))',font=F(size=8))
            put(s,f'{a}45',f'=IF({use},"",COUNTIF({g},"×"))');put(s,f'{a}46',f'=IF({use},"",COUNTIF({g},"△"))')
            ok=f'(COUNTIF({g},"○")+IF({a}3="済",{bl},0))';de=f'(COUNTIF({g},"○")+COUNTIF({g},"△")+COUNTIF({g},"×")+{bl})'
            put(s,f'{a}47',f'=IF({use},"",IF({de}=0,"",IF(AND({a}3<>"済",{bl}>0),"点検前",{ok}/{de})))',fmt='0%',font=F(size=9));put(s,f'{b}48',f'=IF(COUNT({b}{R0}:{b}{R1})=0,"",AVERAGE({b}{R0}:{b}{R1}))',fmt='0.0')
            put(s,f'{a}49',f'=IF(ISNUMBER({a}2),IF(AND({a}2<=TODAY(),{a}3<>"済",{bl}>0),1,0),0)')
            for r in(45,46,47):put(s,f'{b}{r}')
            put(s,f'{a}48');s.column_dimensions[a].width=8.5;s.column_dimensions[b].width=6.5
        s.row_dimensions[49].hidden=True;widths(s,{'A':6.5,'B':17,'AQ':8,'AR':8,'AS':8,'AT':34,'AU':26,'AV':22})
        s.row_dimensions[2].height=22;s.row_dimensions[3].height=22;s.row_dimensions[4].height=42;s.freeze_panes='C5'
        rs=','.join
        sr=' '.join(f'{L(c)}{R0}:{L(c)}{R1}' for c in STC);pr=' '.join(f'{L(c+1)}{R0}:{L(c+1)}{R1}' for c in STC)
        dv(s,sr,['○','△','×','欠','－']);dv(s,' '.join(f'{L(c)}3' for c in STC),['済'],'全員の実物を確かめたら「済」。空欄の人を提出済として数えます。')
        d=DataValidation(type='decimal',operator='between',formula1='0',formula2='100',allow_blank=True,showErrorMessage=True,errorTitle='点数',error='0〜100の数字を入力してください。');[d.add(x) for x in pr.split()];s.add_data_validation(d)
        d=DataValidation(type='date',operator='greaterThan',formula1='36526',allow_blank=True,showErrorMessage=True,errorTitle='期限',error='日付で入力してください（例 1/15）。');[d.add(f'{L(c)}2') for c in STC];s.add_data_validation(d)
        cf(s,f'C{R0}:AP{R1}',[(f'C{R0}="×"','F8C9C5','8C1D18'),(f'C{R0}="△"','FFDFB3','7A3E00'),(f'C{R0}="○"','BFE3CB','14532D'),(f'C{R0}="欠"','CFE0F7','1F4E8C'),(f'C{R0}="－"','DDE1E5','5B6875'),
           (f'AND(C$3="済",$B{R0}<>"",C{R0}="")','E6F5EA',None),(f'AND(ISNUMBER(C$2),C$2<=TODAY(),C$3<>"済",$B{R0}<>"",C{R0}="")','FFF0C2',None)])
        cf(s,'C2:AP3',[('C2="済"','1F6B41','FFFFFF'),('C2="期限過"','F8C9C5','8C1D18'),('C2="今日"','FFDFB3','7A3E00')])
        page(s,'A1:AP48',True,h=1);s.page_setup.fitToWidth=2;s.print_title_cols='A:B';lock(s)
    # 担任
    for j,k in enumerate(CLS):
        s=T[k];s.sheet_properties.tabColor=NAVY;title(s,f"='ホーム'!$B$4&\"{k}　担任用　全教科の提出状況　\"&'ホーム'!$B$5",18)
        link(s,'A2','ホーム','◀戻る',box=False);put(s,'B2','3教科以上＝要優先／2教科＝要声かけ／1教科＝確認／△だけ＝再提出。教科名を押すと、そのシートを開きます。【教員用】',al=NW,box=False,font=F(size=9))
        for i,h in enumerate(['番号','氏名','対応','未提出\n合計','未提出\n教科数']+SUB+['未提出の内容','再提出の内容','欠席分（後日確認）']):
            a=f'{L(1+i)}4'
            if h in SUB:link(s,a,f'{h}_{k}',{'保健体育':'保体'}.get(h,h),bg='EAF1F7')
            else:put(s,a,h,font=F(bold=True),bg='EAF1F7')
        s.row_dimensions[4].height=36;s.row_dimensions[3].height=20
        put(s,'C3',f'=COUNTIF(C{R0}:C{R1},"要*")&"人"',font=F(bold=True),bg=GREEN);put(s,'B3','要優先・要声かけ',font=F(bold=True,size=9),bg=GREEN)
        for i in range(3+1,16):put(s,f'{L(i)}3',f'=SUM({L(i)}{R0}:{L(i)}{R1})' if i!=5 else None,font=F(bold=True),bg=GREEN)
        for i in range(N):
            r=R0+i;mb,ma=L(2+3*j),L(1+3*j)
            put(s,f'A{r}',f"=IF('名簿マスター'!{mb}{6+i}=\"\",\"\",'名簿マスター'!{ma}{6+i})");put(s,f'B{r}',f"=IF('名簿マスター'!{mb}{6+i}=\"\",\"\",'名簿マスター'!{mb}{6+i})",al=NW)
            put(s,f'C{r}',f'=IF(B{r}="","",IF(E{r}>=3,"要優先",IF(E{r}=2,"要声かけ",IF(E{r}=1,"確認",IF(Q{r}<>"","再提出","○")))))',font=F(bold=True,size=9))
            put(s,f'D{r}',f'=IF(B{r}="","",SUM(F{r}:O{r}))');put(s,f'E{r}',f'=IF(B{r}="","",COUNTIF(F{r}:O{r},">0"))')
            for x,u in enumerate(SUB):put(s,f'{L(6+x)}{r}',f"='{u}_{k}'!AQ{r}")
            for col,h in(('P','AT'),('Q','AU'),('R','AV')):put(s,f'{col}{r}',f'=IF($B{r}="","",_xlfn.TEXTJOIN(" ／ ",TRUE,'+','.join(f"IF('{u}_{k}'!{h}{r}=\"\",\"\",\"{u}：\"&'{u}_{k}'!{h}{r})" for u in SUB)+'))',al=W,font=F(size=9))
        widths(s,{'A':6,'B':16,'C':10,'D':7,'E':7,**{L(6+x):6 for x in range(10)},'P':52,'Q':32,'R':24})
        cf(s,f'C{R0}:C{R1}',[(f'C{R0}="要優先"','F8C9C5','8C1D18'),(f'C{R0}="要声かけ"','FFDFB3','7A3E00'),(f'C{R0}="確認"','FFF0C2','6B4A00'),(f'C{R0}="再提出"','E6EDF5','1F4E8C')])
        cf(s,f'F{R0}:O{R1}',[(f'AND(ISNUMBER(F{R0}),F{R0}>0)','FDEBE9','8C1D18'),(f'F{R0}=0','FFFFFF','B8C4CF')])
        s.freeze_panes='D5';s.auto_filter.ref=f'A4:R{R1}';page(s,f'A1:R{R1}',True,'4:4');lock(s)
    # 個人カード
    s=P;s.sheet_properties.tabColor='1F6B41';title(s,"提出物の確認カード",4);link(s,'F2','ホーム','◀ ホーム',box=False)
    put(s,'F3','組',font=F(bold=True),bg='EAF1F7');put(s,'G3','1組',inp=True,font=F(bold=True,size=12));put(s,'F4','番号',font=F(bold=True),bg='EAF1F7');put(s,'G4',1,inp=True,font=F(bold=True,size=12))
    put(s,'F6','← 組と番号を選ぶと\n左のカードが変わります。\n（右側は印刷されません）',al=W,box=False,font=F(size=9));s.row_dimensions[6].height=48
    dv(s,'G3',CLS);dv(s,'G4',[str(i) for i in range(1,41)])
    put(s,'A3',"='ホーム'!$B$3&\"　\"&'ホーム'!$B$4&$G$3&\"　\"&$G$4&\"番　\"&IF($G$8=\"\",\"（名簿に氏名がありません）\",$G$8&\" さん\")",font=F(size=14,bold=True),al=NW,box=False);s.row_dimensions[3].height=30
    put(s,'F8','氏名',font=F(size=9));put(s,'G8',"=INDEX(INDIRECT(\"'担任_\"&$G$3&\"'!B5:B44\"),$G$4)&\"\"",font=F(size=9))
    put(s,'A4','出し忘れがないか、いっしょに確認しましょう。',inp=True,al=NW,bg='FFFFFF',box=False)
    for a,h in zip('ABCD',('教科','まだ出していないもの','直して出すもの','休んだ日の分')):put(s,f'{a}5',h,font=F(bold=True),bg=GREEN)
    for i,u in enumerate(SUB):
        r=6+i;put(s,f'A{r}',u,font=F(bold=True))
        for a,h in zip('BCD',('AT','AU','AV')):put(s,f'{a}{r}',f"=INDEX(INDIRECT(\"'\"&$A{r}&\"_\"&$G$3&\"'!{h}5:{h}44\"),$G$4)&\"\"",al=W)
        s.row_dimensions[r].height=48
    put(s,'A17','=TEXT(TODAY(),"yyyy/m/d")&" 現在"',al=NW,box=False,font=F(size=9));s.merge_cells('A17:B17')
    widths(s,{'A':12,'B':40,'C':28,'D':24,'E':3,'F':10,'G':16});page(s,'A1:D17',False,h=1);lock(s)
    # 課題別一覧
    s=Q;s.sheet_properties.tabColor='1F6B41';title(s,'【教員用】課題別一覧',7);link(s,'A2','ホーム','◀ ホーム',box=False)
    for r,h,v in((3,'組','1組'),(4,'教科','国語'),(5,'課題の番号',1)):put(s,f'A{r}',h,font=F(bold=True),bg='EAF1F7');put(s,f'B{r}',v,inp=True,font=F(bold=True,size=12));s.row_dimensions[r].height=24
    dv(s,'B3',CLS);dv(s,'B4',SUB);dv(s,'B5',[str(i) for i in range(1,21)])
    ref=lambda a:f"INDIRECT(\"'\"&$B$4&\"_\"&$B$3&\"'!{a}\")"
    def wide(r):
        s.merge_cells(f'B{r}:G{r}')
        for x in 'CDEFG':s[f'{x}{r}'].border=BOX
    put(s,'A7','課題',font=F(bold=True),bg='EAF1F7');put(s,'B7','=INDEX($B$13:$B$32,$B$5)',font=F(bold=True,size=12),al=W);wide(7);s.row_dimensions[7].height=26
    for r,h,m,ht in((8,'× 未提出','×',120),(9,'△ 再提出','△',72),(10,'欠 欠席','欠',54)):
        put(s,f'A{r}',h,font=F(bold=True),bg='EAF1F7');put(s,f'B{r}',al=Alignment(vertical='top',wrap_text=True));wide(r);s.row_dimensions[r].height=ht
        s[f'B{r}']=ArrayFormula(f'B{r}',f'=_xlfn.TEXTJOIN("、",TRUE,IF(INDEX({ref("C5:AP44")},0,2*$B$5-1)="{m}",{ref("A5:A44")}&" "&{ref("B5:B44")},""))')
    for a,h in zip('ABCDEFG',('番号','課題名','期限','点検','×','△','提出率')):put(s,f'{a}12',h,font=F(bold=True),bg=GREEN)
    for i in range(20):
        r=13+i;put(s,f'A{r}',i+1)
        for a,row,f in(('B',4,None),('C',2,'m/d'),('D',3,None),('E',45,'0'),('F',46,'0'),('G',47,'0%')):
            x=f"INDEX({ref(f'C{row}:AP{row}')},1,{2*i+1})";put(s,f'{a}{r}',f'=IF({x}="","",{x})',fmt=f,al=NW if a=='B' else C)
    cf(s,'A13:G32',[('$A13=$B$5',GREEN,None)]);widths(s,{'A':13,'B':40,'C':10,'D':8,'E':8,'F':8,'G':9});page(s,'A1:G32',False,h=1);lock(s)
    if demo:fill_demo(wb,base)
    wb.active=0;wb.calculation.fullCalcOnLoad=True
    return wb
def fill_demo(wb,base):
    rnd=random.Random(5);H,M=wb['ホーム'],wb['名簿マスター'];H['B4']='1年';H['B5']='3学期';A1='ホーム'
    sei='青木 赤井 秋山 池上 石田 上野 遠藤 大川 岡本 小野 加藤 川口 木下 工藤 小林 斉藤 坂本 佐々木 清水 杉山 高田 竹内 田村 千葉 中川 西田 野口 橋本 浜田 平野 福田 前田 松井 村上 森本 安田 山口 横山 吉田 和田'.split();mei='さくら はると ゆい そうた ひなた みお れん あおい'.split()
    n=dict(zip(CLS,(35,35,30,40,34)))
    for j,k in enumerate(CLS):
        for i in range(n[k]):M[f'{L(2+3*j)}{6+i}']=f'{sei[(i*3+j*7)%40]} {mei[(i+j)%8]}'
    for u in SUB:
        for k in CLS:
            s=wb[f'{u}_{k}']
            for t,off in enumerate((-10,-5,-1,0,4)):
                a,b=L(3+2*t),L(4+2*t);s[f'{a}2']=base+dt.timedelta(days=off)
                if off>0 or(off>=-1 and rnd.random()<.5):continue
                for i in range(n[k]):
                    p=rnd.random()*(1 if i%9 else .35)
                    v='×' if p<.035 else '△' if p<.05 else '欠' if p<.06 else '－' if p<.065 else None
                    if v:s[f'{a}{5+i}']=v
                    if u in('数学','英語') and t==2 and v is None:s[f'{b}{5+i}']=rnd.randint(40,100)
                s[f'{a}3']='済'
def cache(path):
    """LibreOfficeの計算結果を <v> に書き込む（数式はそのまま残す）"""
    with tempfile.TemporaryDirectory() as d:
        subprocess.run(['soffice','--headless','--convert-to','xlsx:Calc MS Excel 2007 XML','--outdir',d,path],check=True,capture_output=True)
        v=load_workbook(os.path.join(d,os.path.basename(path)),data_only=True)
    w=load_workbook(path);names=w.sheetnames;tmp=path+'.t'
    epoch=dt.datetime(1899,12,30)
    with zipfile.ZipFile(path) as zi,zipfile.ZipFile(tmp,'w',zipfile.ZIP_DEFLATED) as zo:
        for it in zi.namelist():
            data=zi.read(it);m=re.fullmatch(r'xl/worksheets/sheet(\d+)\.xml',it)
            if m:
                ws=v[names[int(m[1])-1]]
                def f(g):
                    x=ws[g[1]].value;at=re.sub(r' t="\w+"','',g[2])
                    if isinstance(x,dt.datetime):x=(x-epoch).total_seconds()/86400
                    if x is None:x=''
                    if isinstance(x,bool):return f'<c r="{g[1]}"{at} t="b">{g[3]}<v>{int(x)}</v></c>'
                    if isinstance(x,(int,float)):return f'<c r="{g[1]}"{at}>{g[3]}<v>{x}</v></c>'
                    return f'<c r="{g[1]}"{at} t="str">{g[3]}<v>{escape(x)}</v></c>'
                data=re.sub(r'<c r="([A-Z]+\d+)"([^>]*)>(<f[ >].*?</f>)<v ?/?>(?:</v>)?</c>',f,data.decode(),flags=re.S).encode()
            zo.writestr(it,data)
    os.replace(tmp,path)
if __name__=='__main__':
    out=sys.argv[1] if len(sys.argv)>1 else HERE
    for demo,name in((False,'全教科_提出_得点チェック共有帳_Ver.5.0.xlsx'),(True,'【見本・架空データ】共有帳_Ver.5.0.xlsx')):
        p=os.path.join(out,name);build(demo).save(p);cache(p);print(name,os.path.getsize(p)//1024,'KB')
