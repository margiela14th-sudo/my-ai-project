"""クラス提出チェック フォーム版（先生用スプレッドシート）を作る。 python3 build_form.py"""
import sys,os,random,datetime as dt
HERE=os.path.dirname(os.path.abspath(__file__));sys.path.insert(0,os.path.join(HERE,'..','共有帳'));sys.dont_write_bytecode=True
from build import *
HERE=os.path.dirname(os.path.abspath(__file__))
WK=18;N=40;R0=9;R1=48;PS=[3+2*i for i in range(20)];ONE='今日だけの提出物';FS='フォームの回答 1'
def build2(demo=False,start=dt.date(2027,1,8)):
    wb=Workbook();H=wb.active;H.title='ホーム';M=wb.create_sheet('設定と名簿');G=wb.create_sheet('フォームの作り方');Z=wb.create_sheet('まだの人');V=wb.create_sheet('教室に映す')
    X=[wb.create_sheet(f'第{i+1}週') for i in range(WK)]
    for s in wb:s.sheet_view.showGridLines=False
    cs="'設定と名簿'!"
    # 設定
    s=M;title(s,'設定と名簿',6);link(s,'A2','ホーム','◀ ホーム',box=False,al=NW)
    for r,(a,b) in enumerate([('クラス名','1年1組'),('はじめの日',start),('いつもの課題①','計算ドリル'),('いつもの課題②','漢字ノート'),('いつもの課題③','音読カード')]):
        put(s,f'A{3+r}',a,font=F(bold=True),bg='EAF1F7');put(s,f'B{3+r}',b,inp=True,fmt='yyyy/m/d' if r==1 else None)
    put(s,'A9','フォームとのつながり',font=F(bold=True,color=NAVY),al=NW,box=False)
    put(s,'A10','回答シートの名前',font=F(bold=True),bg='EAF1F7');put(s,'B10',FS,inp=True)
    hd="INDIRECT(\"'\"&$B$10&\"'!1:1\")"
    put(s,'A11','状態',font=F(bold=True),bg='EAF1F7')
    put(s,'B11','=IF(ISERROR(ROWS(INDIRECT("\'"&$B$10&"\'!A1:A1"))),"まだつながっていません",IF(OR(B12="",B13="",B14=""),"質問の名前を確認","つながっています"))',font=F(bold=True))
    for r,h,k in((12,'（送った時刻の列）','タイムスタンプ'),(13,'（番号の列）','番号'),(14,'（出したものの列）','出したもの')):
        put(s,f'A{r}',h,font=F(size=9,color='566272'));put(s,f'B{r}',f'=IFERROR(SUBSTITUTE(ADDRESS(1,MATCH("*{k}*",{hd},0),4),"1",""),"")',font=F(size=9,color='566272'))
    put(s,'A16','途中でいつもの課題を変えるときは、ここではなく、変える週の課題名を書きかえてください（次の週へ引き継ぎます）。フォームの選択肢も同じ名前に直します。',al=W,box=False,font=F(size=9));s.merge_cells('A16:B20')
    for a,h in zip('DEF',('番号','名前','備考')):put(s,f'{a}3',h,font=F(bold=True),bg='EAF1F7')
    for i in range(N):
        put(s,f'D{4+i}',i+1);put(s,f'E{4+i}',inp=True,al=NW);put(s,f'F{4+i}',inp=True,al=NW)
    put(s,'E2','名前はここだけ。子どもには見えません。',al=NW,box=False,font=F(size=9))
    cf(s,'B11',[('B11="つながっています"','D8F0E0','14532D'),('B11<>""','FFF0C2','6B4A00')]);widths(s,{'A':22,'B':26,'C':3,'D':7,'E':20,'F':16});page(s,'A1:F43',False,h=1)
    # 週
    for w,s in enumerate(X):
        title(s,f"={cs}$B$3&\"　第{w+1}週　提出チェック【先生用】\"",44);link(s,'A2','ホーム','◀戻る',box=False)
        put(s,'C2','集まった数を数えて「集まった数」に入れる → ✓が出れば完了。 ちがうときは、実物がない人の「先生」に ×、入力を忘れて出している人に ○。　先生の印：○受け取った ×ない 欠 欠席 －対象外',al=NW,box=False,font=F(size=9))
        for r,h in((3,'日付'),(4,'課題（書きかえ可）'),(5,'あるはずの数'),(6,'集まった数 →'),(7,'結果')):put(s,f'B{r}',h,font=F(bold=True,size=9),bg='EAF1F7');put(s,f'A{r}',bg='EAF1F7')
        put(s,'A8','番号',font=F(bold=True),bg='EAF1F7');put(s,'B8','名前',font=F(bold=True),bg='EAF1F7')
        for i in range(N):
            r=R0+i;put(s,f'A{r}',f"=IF({cs}E{4+i}=\"\",\"\",{cs}D{4+i})");put(s,f'B{r}',f"=IF({cs}E{4+i}=\"\",\"\",{cs}E{4+i})",al=NW)
        for d in range(5):
            a=L(3+8*d);e=L(10+8*d)
            for c in range(3+8*d,11+8*d):put(s,f'{L(c)}3',bg='EAF1F7')
            put(s,f'{a}3',f"=IF({cs}$B$4=\"\",\"\",{cs}$B$4-WEEKDAY({cs}$B$4,2)+1+{7*w+d})",font=F(bold=True,size=11),bg='EAF1F7',fmt='m/d"（'+'月火水木金'[d]+'）"');s.merge_cells(f'{a}3:{e}3')
            for q in range(4):
                p=3+8*d+2*q;c,t=L(p),L(p+1);g=f'{c}{R0}:{c}{R1}';h=f'{t}{R0}:{t}{R1}'
                src=None if q==3 else (f"=IF({cs}$B${5+q}=\"\",\"\",{cs}$B${5+q})" if (w,d)==(0,0) else f"=IF({L(p-8) if d else L(p+32)}4=\"\",\"\",{L(p-8)}4)" if d else f"=IF('第{w}週'!{L(p+32)}4=\"\",\"\",'第{w}週'!{L(p+32)}4)")
                for r in(4,5,6,7):put(s,f'{t}{r}',inp=r in(4,6))
                put(s,f'{c}4',src,inp=True,font=F(bold=True,size=9))
                put(s,f'{c}5',f'=IF(OR({c}4="",{c}51=0),"",COUNTIF({h},"○")+SUMPRODUCT(({h}="")*({g}="○")))',font=F(bold=True,size=12))
                put(s,f'{c}6',inp=True,font=F(bold=True,size=12))
                put(s,f'{c}7',f'=IF(OR({c}4="",{c}6=""),"",IF({c}5="","入力待ち",IF({c}6={c}5,"✓ 合った",IF({c}6<{c}5,{c}5-{c}6&"つ少ない",{c}6-{c}5&"つ多い"))))',font=F(bold=True,size=9))
                for r in(4,5,6,7):s.merge_cells(f'{c}{r}:{t}{r}')
                put(s,f'{c}8','本人',font=F(size=8),bg='EAF1F7');put(s,f'{t}8','先生',font=F(size=8,bold=True),bg=GREEN)
                s[f'{c}50']=f'={a}3';ts=f"INDIRECT(\"'\"&{cs}$B$10&\"'!\"&{cs}$B$12&\":\"&{cs}$B$12)"
                s[f'{c}51']=f'=IF(OR({cs}$B$11<>"つながっています",{c}50=""),0,COUNTIF({ts},"<"&({c}50+1))-COUNTIF({ts},"<"&{c}50))'
                s[f'{c}52']=f'=IF({c}51=0,0,COUNTIF({ts},"<"&{c}50)+2)'
                for r,k in((53,13),(54,14)):s[f'{c}{r}']=f"=IF({c}51=0,\"\",\"'\"&{cs}$B$10&\"'!\"&{cs}$B${k}&{c}52&\":\"&{cs}$B${k}&({c}52+{c}51-1))"
                s[f'{c}55']=ONE if q==3 else f'={c}4'
                for i in range(N):
                    r=R0+i;who=f'(INDIRECT({c}$53)&""=$A{r}&"")'
                    put(s,f'{c}{r}',f'=IF(OR($B{r}="",{c}$4="",{c}$51=0),"",IF(SUMPRODUCT({who}*ISNUMBER(FIND(", "&{c}$55&",",", "&INDIRECT({c}$54)&",")))>0,"○",IF(SUMPRODUCT({who}*1)>0,"×","")))',font=F(color='566272'))
                    put(s,f'{t}{r}',inp=True,font=F(bold=True))
                s.column_dimensions[c].width=5.2;s.column_dimensions[t].width=5.2
        for a,h in(('AQ','まだの数'),('AR','まだの内容')):put(s,f'{a}8',h,font=F(bold=True),bg=GREEN)
        for i in range(N):
            r=R0+i;c,t=f'$C{r}:$AO{r}',f'$D{r}:$AP{r}';k='$C$8:$AO$8="本人"'
            left=f'IF({k},IF($C$4:$AO$4<>"",IF({t}="×",1,IF({t}="欠",1,IF({t}="",IF(LEFT($C$7:$AO$7,1)="✓",IF({c}<>"○",1,0),0),0))),0),0)'
            put(s,f'AQ{r}');s[f'AQ{r}']=ArrayFormula(f'AQ{r}',f'=IF($B{r}="","",SUM({left}))')
            put(s,f'AR{r}',al=NW,font=F(size=9));s[f'AR{r}']=ArrayFormula(f'AR{r}',f'=IF($B{r}="","",_xlfn.TEXTJOIN("、",TRUE,IF({left}=1,TEXT($C$50:$AO$50,"m/d")&" "&$C$4:$AO$4&IF({t}="欠","（欠席）",IF({t}="×","",IF({c}="","（未入力）",""))),"")))')
        for r in range(49,56):s.row_dimensions[r].hidden=True
        widths(s,{'A':6,'B':17,'AQ':9,'AR':60});s.row_dimensions[4].height=32
        for r in(3,5,6,7):s.row_dimensions[r].height=22
        s.freeze_panes='C9'
        for p in PS:
            dv(s,f'{L(p+1)}{R0}:{L(p+1)}{R1}',['○','×','欠','－'])
            d=DataValidation(type='whole',operator='between',formula1='0',formula2='99',allow_blank=True,showErrorMessage=True,error='数字を入れてください。');d.add(f'{L(p)}6');s.add_data_validation(d)
        cf(s,'C3:AP3',[('AND(C3<>"",C3=TODAY())','1F6B41','FFFFFF')]);cf(s,'C7:AP7',[('LEFT(C7,1)="✓"','BFE3CB','14532D'),('C7<>""','FFDFB3','7A3E00')])
        cf(s,f'C{R0}:AP{R1}',[(f'AND(C$8="本人",C{R0}="○")','E6F5EA','1F6B41'),(f'AND(C$8="本人",C{R0}="×")','FDEBE9','A3231C'),(f'C{R0}="○"','BFE3CB','14532D'),(f'C{R0}="×"','F8C9C5','8C1D18'),(f'C{R0}="欠"','CFE0F7','1F4E8C'),(f'C{R0}="－"','DDE1E5','5B6875')])
        page(s,'A1:AP48',True,h=1)
    # まだの人
    s=Z;title(s,'まだの人【先生用】',4);link(s,'A2','ホーム','◀ ホーム',box=False,al=NW);put(s,'C2','受け取ったら、その週のシートの「先生」に ○ を入れると消えます。',al=NW,box=False,font=F(size=9))
    for a,h in zip('ABCD',('番号','名前','件数','まだの内容')):put(s,f'{a}3',h,font=F(bold=True),bg=GREEN)
    for i in range(N):
        r=4+i;put(s,f'A{r}',f"=IF({cs}E{r}=\"\",\"\",{cs}D{r})");put(s,f'B{r}',f"=IF({cs}E{r}=\"\",\"\",{cs}E{r})",al=NW)
        put(s,f'C{r}',f'=IF(B{r}="","",'+'+'.join(f"'第{w+1}週'!AQ{R0+i}" for w in range(WK))+')',font=F(bold=True));put(s,f'D{r}',f'=IF(B{r}="","",_xlfn.TEXTJOIN("、",TRUE,'+','.join(f"'第{w+1}週'!AR{R0+i}" for w in range(WK))+'))',al=W,font=F(size=9))
    cf(s,'C4:C43',[('AND(ISNUMBER(C4),C4>=3)','F8C9C5','8C1D18'),('AND(ISNUMBER(C4),C4>0)','FFF0C2','6B4A00')]);widths(s,{'A':7,'B':18,'C':8,'D':90});s.freeze_panes='A4';page(s,'A1:D43',True,'3:3')
    # 映す
    s=V;title(s,'提出チェックを、まだ送っていない番号',1);link(s,'A2','ホーム','◀ ホーム',box=False,al=NW)
    put(s,'A3','=TEXT(TODAY(),"m月d日")',font=F(size=20,bold=True),box=False);put(s,'A4',font=F(size=40,bold=True,color=NAVY),box=False)
    s['A6']=f"=IF({cs}B11<>\"つながっています\",0,COUNTIF({ts},\"<\"&TODAY())+2)";s['A7']=f"=IF({cs}B11<>\"つながっています\",0,COUNTIF({ts},\"<\"&(TODAY()+1))+1)"
    s['A8']=f"=IF(OR(A6=0,A7<A6),\"\",\"'\"&{cs}$B$10&\"'!\"&{cs}$B$13&A6&\":\"&{cs}$B$13&A7)"
    for i in range(N):s[f'A{10+i}']=f"=IF({cs}E{4+i}=\"\",\"\",IF($A$8=\"\",{cs}D{4+i},IF(SUMPRODUCT((INDIRECT($A$8)&\"\"={cs}D{4+i}&\"\")*1)>0,\"\",{cs}D{4+i})))"
    s['A4']=f"=IF(COUNTIF({cs}E4:E43,\"?*\")=0,\"（名簿が空です）\",IF(COUNT(A10:A49)=0,\"全員送りました\",_xlfn.TEXTJOIN(\"　\",TRUE,A10:A49)))"
    for r in range(6,50):s.row_dimensions[r].hidden=True
    s.row_dimensions[3].height=40;s.row_dimensions[4].height=330;widths(s,{'A':110});page(s,'A1:A4',True,h=1)
    # ホーム
    s=H;title(s,'クラス提出チェック【先生用】　このファイルは子どもに共有しないでください',6)
    put(s,'A3','フォーム',font=F(bold=True),bg='EAF1F7');put(s,'B3',f'={cs}B11',font=F(bold=True));cf(s,'B3',[('B3="つながっています"','D8F0E0','14532D'),('B3<>""','FFF0C2','6B4A00')])
    for a,t,n in(('A4','フォームの作り方','▶ ① 作り方を見る'),('B4','設定と名簿','▶ ② 名簿を入れる'),('D4','まだの人','▶ まだの人を見る'),('E4','教室に映す','▶ 番号だけ映す')):link(s,a,t,n,bg=GREEN)
    put(s,'D3','毎日使う所',font=F(bold=True),box=False,al=NW)
    for a,h in zip('ABCDE',('週','月曜〜金曜','','数え終わった課題','数が合わない課題')):
        if h:put(s,f'{a}6',h,font=F(bold=True,color='FFFFFF'),bg=NAVY)
    put(s,'C6','今週',font=F(bold=True,color='FFFFFF'),bg=NAVY)
    for w in range(WK):
        r=7+w;x=f"'第{w+1}週'!";link(s,f'A{r}',f'第{w+1}週',f'▶ 第{w+1}週');put(s,f'B{r}',f'=IF({x}C3="","",TEXT({x}C3,"m/d")&" 〜 "&TEXT({x}AI3,"m/d"))')
        put(s,f'C{r}',f'=IF({x}C3="","",IF(AND(TODAY()>={x}C3,TODAY()<{x}C3+7),"◀ 今週",""))',font=F(bold=True,color='1F6B41'))
        put(s,f'D{r}',f'=COUNTIF({x}C7:AP7,"✓*")');put(s,f'E{r}',f'=COUNTIF({x}C7:AP7,"*つ*")')
    cf(s,'A7:E24',[('$C7="◀ 今週"','DFF1E4',None)]);cf(s,'E7:E24',[('E7>0','FFDFB3','7A3E00')]);widths(s,{'A':20,'B':24,'C':11,'D':20,'E':20,'F':12})
    for r in range(3,25):s.row_dimensions[r].height=21
    page(s,'A1:F24',True,h=1)
    # 作り方
    s=G;title(s,'フォームの作り方（はじめに1回）',4);link(s,'A2','ホーム','◀ ホーム',box=False,al=NW)
    rows=['このファイルをGoogleドライブに入れ、Googleスプレッドシートで開く。\n上に「.XLSX」と出たら「ファイル」→「Googleスプレッドシートとして保存」。以後は、保存した方を使う。',
      '「設定と名簿」に、クラス名・はじめの日・いつもの課題・名前を入れる。',
      'Googleフォーム（forms.google.com）で「空白のフォーム」を作る。題名は「提出チェック」など。',
      '1つ目の質問：「番号」　種類は「プルダウン」　必須をオン。\n選択肢に、右のC列の数字をコピーして貼り付ける（クラスの人数分）。',
      '2つ目の質問：「出したもの」　種類は「チェックボックス」。説明に「先生に出したものだけ選んでね」。\n選択肢に、右のD列をコピーして貼り付ける。質問の名前は「番号」「出したもの」のまま変えない。',
      'フォームの「回答」→「スプレッドシートにリンク」→「既存のスプレッドシートを選択」→ このファイルを選ぶ。\n「フォームの回答 1」というシートが増え、ホームに「つながっています」と出れば成功。',
      'フォームの「設定」→「プレゼンテーション」→「結果の概要を表示する」が【オフ】か確認する。\nオンだと、子どもがほかの人の回答を見られます。',
      '学校のアカウントを使っているときは、回答できる人を学校内だけにする。\n「メールアドレスを収集する」をオンにすると、だれが送ったか分かり、なりすましを防げます。',
      'フォームの「送信」や「公開」から、回答用のリンクを子どもに配る。\n配るのはこのリンクだけ。このファイルと、フォームの編集用の画面は共有しない。',
      '自分で1回送って試す。その週のシートの「本人」に ○ が出れば完成。']
    for a,h in zip('ABCD',('手順','すること','番号の選択肢','出したものの選択肢')):put(s,f'{a}3',h,font=F(bold=True),bg=GREEN)
    for i,x in enumerate(rows):put(s,f'A{4+i}',i+1,font=F(bold=True));put(s,f'B{4+i}',x,al=W);s.row_dimensions[4+i].height=44
    for i in range(N):put(s,f'C{4+i}',i+1)
    for i in range(3):put(s,f'D{4+i}',f'=IF({cs}B{5+i}="","",{cs}B{5+i})')
    put(s,'D7',ONE)
    notes=['「今日だけの提出物」は、保護者の返信など臨時のもの用。その日の4つ目の課題らんに名前を書くと数えます。フォームは直さなくて大丈夫です。',
      '子どもは同じ日に何回送ってもかまいません（出したものは足し合わされます）。まちがって「出した」を送ったときは、先生が × を入れます。',
      '前の日の分を出しに来たときは、先生がその日の「先生」らんに ○ を入れます。',
      '1つのファイルで18週分です。学期ごとに、記録の入っていないファイルから作り直してください。',
      '提出の記録です。成績や能力を評価するものではありません。']
    for i,x in enumerate(notes):put(s,f'A{15+i}','補足',font=F(size=9));put(s,f'B{15+i}',x,al=W,font=F(size=9));s.row_dimensions[15+i].height=34
    widths(s,{'A':7,'B':92,'C':14,'D':22});page(s,'A1:D43',False,h=1)
    if demo:demo_fill(wb,start)
    wb.active=0;wb.calculation.fullCalcOnLoad=True;return wb
NAMES='青木 さくら,池上 はると,遠藤 ゆい,小野 そうた,木下 ひなた,斉藤 みお,清水 れん,竹内 あおい,中川 りく,橋本 めい,福田 いつき,村上 こはる,山口 みなと,和田 ゆうと,秋山 ひまり,上野 そら,岡本 りこ,川口 はるき,小林 つむぎ,佐々木 あき'.split(',')
def demo_fill(wb,start,mail=False,text=False):
    rnd=random.Random(3);M=wb['設定と名簿'];M['B3']='4年1組（見本）'
    for i,n in enumerate(NAMES):M[f'E{4+i}']=n
    A=wb.create_sheet(FS);A.append(['タイムスタンプ']+(['メールアドレス'] if mail else [])+['番号','出したもの']);it=['計算ドリル','漢字ノート','音読カード'];mon=start-dt.timedelta(days=start.weekday());tod=dt.date.today()
    d=mon;done=[]
    while d<=tod:
        if d.weekday()<5:
            w,k=divmod((d-mon).days,7);s=wb[f'第{w+1}週'];one=k==2
            if one:s[f'{L(9+8*k)}4']='保護者会の返信'
            got=[set() for _ in range(4)];tm=dt.datetime.combine(d,dt.time(8,5))
            for i in rnd.sample(range(20),20):
                if rnd.random()<.06:continue
                v=[x for x in it+([ONE] if one else []) if rnd.random()>.07];tm+=dt.timedelta(seconds=rnd.randint(5,40))
                for q,x in enumerate(it+[ONE]):
                    if x in v:got[q].add(i)
                A.append([tm]+(['x@example.com'] if mail else [])+[str(i+1) if text else i+1,', '.join(v)])
            for q in range(4 if one else 3):
                c,t=L(3+8*k+2*q),L(4+8*k+2*q);n=len(got[q])
                if d==tod and q:continue
                if d==tod or rnd.random()<.25:
                    i=min(got[q]);s[f'{t}{R0+i}']='×';n-=1
                miss=[i for i in range(20) if i not in got[q]]
                if d<tod and miss and rnd.random()<.4:s[f'{t}{R0+miss[0]}']=rnd.choice(['○','欠','－']);n+=s[f'{t}{R0+miss[0]}'].value=='○'
                s[f'{c}6']=n
        d+=dt.timedelta(days=1)
    for r in A.iter_rows(min_row=2,max_col=1):r[0].number_format='yyyy/mm/dd h:mm:ss'
    A.column_dimensions['A'].width=20;A.column_dimensions['C'].width=44
if __name__=='__main__':
    t=dt.date.today();t-=dt.timedelta(days=max(0,t.weekday()-4))
    for demo,n,st in((False,'クラス提出チェック_先生用.xlsx',dt.date(2027,1,8)),(True,'【見本・架空データ】クラス提出チェック_先生用.xlsx',t-dt.timedelta(days=9))):
        p=os.path.join(HERE,n);build2(demo,st).save(p);cache(p);print(n,os.path.getsize(p)//1024,'KB')
