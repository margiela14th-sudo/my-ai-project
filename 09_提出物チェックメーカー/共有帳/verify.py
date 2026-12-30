"""見本データの全数式を独立計算と照合。空の版・エラー・V4貼り付け・境界も確認。"""
import os,sys,glob,re,shutil,subprocess,tempfile,datetime as dt
from openpyxl import load_workbook
from openpyxl.utils import get_column_letter as L
H=os.path.dirname(os.path.abspath(__file__));ok=ng=0
def T(n,c,x=''):
    global ok,ng
    ok+=bool(c);ng+=not c;print(('PASS ' if c else 'FAIL ')+n,'' if c else x)
A=glob.glob(H+'/全教科*5.0.xlsx')[0];D=glob.glob(H+'/【見本*.xlsx')[0]
CL=['1組','2組','3組','4組','5組'];EM=('',None)
def calc(p):
    with tempfile.TemporaryDirectory() as d:
        subprocess.run(['soffice',f'-env:UserInstallation=file://{d}/prof','--headless','--convert-to','xlsx:Calc MS Excel 2007 XML','--outdir',d+'/o',p],check=True,capture_output=True);return load_workbook(d+'/o/'+os.path.basename(p),data_only=True)
def check(tag,f,v):
    today=dt.date.today();M=v['名簿マスター'];subs=[s[:-3] for s in f.sheetnames if s.endswith('_1組') and not s.startswith('担任')]
    bad=[];tot=0;home={};err=[]
    def eq(w,a,b):
        nonlocal tot
        tot+=1;a='' if a is None else a;b='' if b is None else b
        if not(a==b or(isinstance(a,(int,float)) and isinstance(b,(int,float)) and abs(a-b)<1e-9)):bad.append((w,a,b))
    for s in v:
        for r in s.iter_rows():
            for c in r:
                if isinstance(c.value,str) and re.match(r'#(REF|NAME|VALUE|DIV|N/A|NUM)|Err:',c.value):err.append((s.title,c.coordinate,c.value))
    det={}
    for j,k in enumerate(CL):
        nm=[M.cell(6+i,2+3*j).value or '' for i in range(40)]
        for u in subs:
            s,x=f[f'{u}_{k}'],v[f'{u}_{k}'];heads=[x.cell(4,3+2*t).value or '' for t in range(20)];pend=0
            col=[[s.cell(5+i,3+2*t).value or '' for i in range(40)] for t in range(20)]
            for i in range(40):
                w=(u,k,i+1);eq(w,x.cell(5+i,2).value,nm[i])
                for c,m in((43,'×'),(44,'△'),(45,'欠')):
                    n=[heads[t] for t in range(20) if col[t][i]==m];eq(w,x.cell(5+i,c).value,len(n) if nm[i] else '');eq(w,x.cell(5+i,c+3).value,'・'.join(n) if nm[i] else '')
                    det[u,k,i,m]='・'.join(n) if nm[i] else '';det[u,k,i,m,'n']=len(n) if nm[i] else 0
            for t in range(20):
                C=col[t];due=s.cell(2,3+2*t).value;done=s.cell(3,3+2*t).value=='済';bl=sum(1 for i in range(40) if nm[i] and not C[i]);use=due or done or any(C)
                n=lambda m:C.count(m);den=n('○')+n('△')+n('×')+bl;a=3+2*t;w=(u,k,'課題',t+1)
                eq(w,x.cell(45,a).value,n('×') if use else '');eq(w,x.cell(46,a).value,n('△') if use else '')
                eq(w,x.cell(47,a).value,'' if not(use and den) else '点検前' if bl and not done else (n('○')+(bl if done else 0))/den)
                p=int(bool(due) and due.date()<=today and not done and bl>0);pend+=p;eq(w,x.cell(49,a).value,p);eq(w,x.cell(3,a+1).value,'' if done or not use else f'空欄{bl}')
                pts=[s.cell(5+i,a+1).value for i in range(40) if isinstance(s.cell(5+i,a+1).value,(int,float))];eq(w,x.cell(48,a+1).value,sum(pts)/len(pts) if pts else '')
            home[u,k]=(sum(det[u,k,i,'×','n'] for i in range(40)),pend)
        s=v['担任_'+k];need=0
        for i in range(40):
            w=('担任',k,i+1);ns=[det[u,k,i,'×','n'] for u in subs];q=sum(1 for n in ns if n)
            J=lambda m:' ／ '.join(f'{u}：{det[u,k,i,m]}' for u in subs if det[u,k,i,m])
            p='' if not nm[i] else '要優先' if q>=3 else '要声かけ' if q==2 else '確認' if q==1 else '再提出' if J('△') else '○';need+=p[:1]=='要'
            for c,e in((2,nm[i]),(3,p),(4,sum(ns) if nm[i] else ''),(5,q if nm[i] else ''),(16,J('×')),(17,J('△')),(18,J('欠'))):eq(w,s.cell(5+i,c).value,e)
        eq(('ホーム人数',k),v['ホーム'].cell(20,8+j).value,need)
        for i,u in enumerate(subs):eq(('ホーム',u,k),v['ホーム'].cell(10+i,8+j).value,home[u,k][0]);eq(('点検待ち',u,k),v['ホーム'].cell(10+i,14+j).value,home[u,k][1])
    P=v['個人カード'];k,n=f['個人カード']['G3'].value,int(f['個人カード']['G4'].value)
    for i,u in enumerate(subs):
        for c,m in((2,'×'),(3,'△'),(4,'欠')):eq(('個人',u,m),P.cell(6+i,c).value,det[u,k,n-1,m])
    Q=f['課題別一覧'];k,u,t=Q['B3'].value,Q['B4'].value,int(Q['B5'].value);s=f[f'{u}_{k}'];j=CL.index(k)
    for r,m in((8,'×'),(9,'△'),(10,'欠')):eq(('課題別',m),v['課題別一覧'].cell(r,2).value,'、'.join(f'{i+1} {M.cell(6+i,2+3*j).value}' for i in range(40) if s.cell(5+i,1+2*t).value==m))
    T(f'{tag}：{tot}件の計算が独立計算と一致',not bad,bad[:5]);T(f'{tag}：数式エラーなし',not err,err[:5])
print('--- 見本');fd=load_workbook(D);check('見本（保存された表示値）',fd,load_workbook(D,data_only=True))
print('--- 空の版');fa=load_workbook(A);va=load_workbook(A,data_only=True);check('空の版',fa,va)
T('空の版に氏名・記号が入っていない',not any(fa['名簿マスター'].cell(6+i,2+3*j).value for i in range(40) for j in range(5)))
# 境界：V4の値を同じ場所へ貼り付け、40人、全員欠席・対象外、個人カードの切り替え
V4=sys.argv[1] if len(sys.argv)>1 else None;w=load_workbook(A);M=w['名簿マスター']
for j in range(5):
    for i in range(40):M.cell(6+i,2+3*j).value=f'架空{j+1}-{i+1}'
if V4:
    o=load_workbook(V4)
    for n in o.sheetnames[9:]:
        for r in range(4,40):
            for c in range(3,43):
                x=o[n].cell(r,c).value;w[n].cell(r,c).value=x if x!='' else None
s=w['数学_2組'];y=dt.datetime.combine(dt.date.today(),dt.time())
for i in range(40):s.cell(5+i,3).value='欠' if i%2 else '－'
s['C3']='済';s['E2']=y;s['E5']='×';s['G2']=y-dt.timedelta(1);s['G3']='済';s['I5']='△';s['K44']='×';s['L44']=0;s['L43']=100;s['AO44']='×'
w['国語_2組']['C44']=w['英語_2組']['C44']='×';w['個人カード']['G3']='2組';w['個人カード']['G4']=40;w['課題別一覧']['B3']='2組';w['課題別一覧']['B4']='数学';w['課題別一覧']['B5']=20
p=tempfile.mkdtemp()+'/t.xlsx';w.save(p);v=calc(p);check('境界（40人・V4貼り付け）',load_workbook(p),v)
T('40番・3教科未提出→要優先',v['担任_2組']['C44'].value=='要優先');T('全員が欠席・対象外なら提出率は空白',v['数学_2組']['C47'].value in EM);T('今日が期限で未点検→点検待ち1',v['ホーム']['O11'].value==1)
# 構造
al=[c.value if isinstance(c.value,str) else getattr(c.value,'text','') for s in fa for r in s.iter_rows() for c in r if c.data_type=='f' or hasattr(c.value,'text')]
T('Google専用の {A,B} 参照を使っていない',not any('({' in (x or '') for x in al));T('最長の数式 1000字未満',max(len(x or '') for x in al)<1000,max(len(x or '') for x in al))
T('リンク先シートがすべてある',all(c.hyperlink.location.split("'")[1] in fa.sheetnames for s in fa for r in s.iter_rows() for c in r if c.hyperlink))
T('保護なし・入力欄だけロック解除の設定あり',not any(s.protection.sheet for s in fa) and not fa['国語_1組']['C5'].protection.locked and fa['国語_1組']['AQ5'].protection.locked)
T('ブランド・外部リンクなし',not re.search(r'EITO|エイト|https?:',' '.join(str(c.value) for s in fa for r in s.iter_rows() for c in r if c.value),re.I))
print(f'合計 {ok+ng}　合格 {ok}　不合格 {ng}');sys.exit(ng>0)
