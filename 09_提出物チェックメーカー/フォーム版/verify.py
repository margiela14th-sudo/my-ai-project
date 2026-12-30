"""全数式を、別に書いた計算と照合する。 python3 verify.py"""
import sys,os,re,glob,tempfile,subprocess,shutil,datetime as dt
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from openpyxl import load_workbook
sys.dont_write_bytecode=True
import build_form as bf
HERE=os.path.dirname(os.path.abspath(__file__));today=dt.date.today();ok=ng=0
def T(n,c,x=''):
    global ok,ng
    ok+=bool(c);ng+=not c;print(('PASS ' if c else 'FAIL ')+n,'' if c else x)
def calc(p):
    d=tempfile.mkdtemp();subprocess.run(['soffice',f'-env:UserInstallation=file://{d}/prof','--headless','--convert-to','xlsx:Calc MS Excel 2007 XML','--outdir',d+'/o',p],check=True,capture_output=True);v=load_workbook(d+'/o/'+os.path.basename(p),data_only=True);shutil.rmtree(d);return v
def check(tag,f,v):
    M=f['設定と名簿'];st=M['B4'].value;st=st.date() if isinstance(st,dt.datetime) else st;mon=st-dt.timedelta(days=st.weekday())
    name={i:M[f'E{4+i}'].value for i in range(40)};sub=defaultdict(set);A=f[bf.FS] if bf.FS in f.sheetnames else None
    if A:
        h=[c.value for c in A[1]];a,b,c=h.index('タイムスタンプ'),h.index('番号'),h.index('出したもの')
        for r in A.iter_rows(min_row=2,values_only=True):sub[r[a].date(),int(r[b])-1]|=set((r[c] or '').split(', '))|{None}
    bad=[];n=0;left=defaultdict(list);home=[]
    def eq(w,x,y):
        nonlocal n
        n+=1;x='' if x is None else x;y='' if y is None else y
        if x!=y:bad.append((w,x,y))
    cur=[M[f'B{5+q}'].value or '' for q in range(3)]
    for w in range(18):
        s,x=f[f'第{w+1}週'],v[f'第{w+1}週'];good=wrong=0;wl=defaultdict(list)
        for d in range(5):
            D=mon+dt.timedelta(days=7*w+d);eq((w,d,'日付'),x.cell(3,3+8*d).value.date(),D);any_=any(k[0]==D for k in sub)
            for q in range(4):
                p=3+8*d+2*q;raw=s.cell(4,p).value;it=raw or ''
                if q<3:
                    if str(it).startswith('='):it=cur[q]
                    cur[q]=it
                key=bf.ONE if q==3 else it;eq((w,d,q,'課題'),x.cell(4,p).value,it);exp=0;res={}
                for i in range(40):
                    m=sub.get((D,i));cl='' if not(name[i] and it and any_) or not m else '○' if key in m else '×';t=s.cell(9+i,p+1).value or '';eq((w,d,q,i),x.cell(9+i,p).value,cl);res[i]=(cl,t);exp+=t=='○' or(not t and cl=='○')
                e=exp if it and any_ else '';eq((w,d,q,'あるはず'),x.cell(5,p).value,e);g=s.cell(6,p).value
                r='' if not it or g is None else '入力待ち' if e=='' else '✓ 合った' if g==e else f'{abs(g-e)}つ{"少ない" if g<e else "多い"}';eq((w,d,q,'結果'),x.cell(7,p).value,r);good+=r[:1]=='✓';wrong+='つ' in r
                for i,(cl,t) in res.items():
                    if name[i] and it and (t in('×','欠') or(not t and r[:1]=='✓' and cl!='○')):wl[i].append(f'{D.month}/{D.day} {it}'+('（欠席）' if t=='欠' else '' if t=='×' or cl else '（未入力）'))
        for i in range(40):
            eq((w,i,'件数'),x.cell(9+i,43).value,len(wl[i]) if name[i] else '');eq((w,i,'内容'),x.cell(9+i,44).value,'、'.join(wl[i]));left[i]+=wl[i]
        eq((w,'ホーム'),(v['ホーム'].cell(7+w,4).value,v['ホーム'].cell(7+w,5).value),(good,wrong));eq((w,'今週'),v['ホーム'].cell(7+w,3).value,'◀ 今週' if 0<=(today-mon).days-7*w<7 else '')
    for i in range(40):eq((i,'まだ'),(v['まだの人'].cell(4+i,3).value or 0,v['まだの人'].cell(4+i,4).value or ''),(len(left[i]),'、'.join(left[i])))
    un=[str(i+1) for i in range(40) if name[i] and (today,i) not in sub];eq('映す',v['教室に映す']['A4'].value,'（名簿が空です）' if not any(name.values()) else '　'.join(un) or '全員送りました')
    T(f'{tag}：{n}件が独立計算と一致',not bad,bad[:6]);err=[(s.title,c.coordinate,c.value) for s in v for r in s.iter_rows() for c in r if isinstance(c.value,str) and re.match(r'#(REF|NAME|VALUE|DIV|N/A|NUM)|Err:',c.value)];T(f'{tag}：数式エラーなし',not err,err[:5]);return sum(map(len,left.values()))
E=os.path.join(HERE,'クラス提出チェック_先生用.xlsx');S=glob.glob(HERE+'/【見本*.xlsx')[0];tmp=tempfile.mkdtemp();st=today-dt.timedelta(days=30)
def job(k):
    w=bf.build2(False,st);M=w['設定と名簿'];bf.demo_fill(w,st,mail=k!='text',text=k=='text')
    if k=='40':
        for i in range(20,40):M[f'E{4+i}']=f'架空 {i+1}'
        A=w[bf.FS];A.append([dt.datetime.combine(today,dt.time(23,59,50)),'x',40,'計算ドリル, 計算ドリル2']);A.append([dt.datetime.combine(today,dt.time(23,59,55)),'x',40,bf.ONE]);w['第2週']['E4']='漢字ドリル'
    p=f'{tmp}/{k}.xlsx';w.save(p);return load_workbook(p),calc(p)
with ThreadPoolExecutor(3) as ex:a,b,c=ex.map(job,['mail','40','text'])
load_ws=load_workbook(S,data_only=True);k=check('見本',load_workbook(S),load_workbook(S,data_only=True));T('見本に「まだ」の例がある',k>5,k)
e=load_workbook(E);ve=load_workbook(E,data_only=True);check('空の版',e,ve);T('空の版：つながる前の表示',ve['ホーム']['B3'].value=='まだつながっていません');T('空の版に名前・回答がない',not any(e['設定と名簿'][f'E{4+i}'].value for i in range(40)) and bf.FS not in e.sheetnames)
check('メール列がある場合',*a);check('40人・23時台・課題名の途中変更',*b);check('番号が文字の場合',*c)
T('日付の書式：曜日が実際の日付と一致',all(('月火水木金'[c.value.weekday()] in c.number_format) for w in range(18) for d in range(5) for c in [load_ws[f'第{w+1}週'].cell(3,3+8*d)]))
T('子どもに渡すフォームの選択肢に名前がない',not any(n in str(c.value) for n in bf.NAMES for r in load_workbook(S)['フォームの作り方'].iter_rows() for c in r))
print(f'合計 {ok+ng}　合格 {ok}　不合格 {ng}');sys.exit(ng>0)
