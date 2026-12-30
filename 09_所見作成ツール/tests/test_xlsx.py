# Excel版の検証：入力→LibreOfficeで再計算→HTML版エンジンの文と照合（架空データのみ）
import json, os, subprocess, sys, tempfile, shutil
from openpyxl import load_workbook
H = os.path.dirname(os.path.abspath(__file__)); X = os.path.join(H, '..', '学年末所見・指導要録連動メーカーDX.xlsx'); T = tempfile.mkdtemp()
exp = json.loads(subprocess.check_output(['node', os.path.join(H, 'fixtures.js')])); fail = 0; total = 0
def ok(c, m):
    global fail, total; total += 1
    if not c: fail += 1; print('NG', m)
def calc(fill, name):
    p = os.path.join(T, name + '.xlsx'); wb = load_workbook(X); fill({w.title[0]: w for w in wb}); wb.save(p); o = os.path.join(T, 'o'); os.makedirs(o, exist_ok=True)
    subprocess.run(['soffice', '--headless', '--convert-to', 'xlsx', '--outdir', o, p], check=True, capture_output=True, timeout=300)
    w = load_workbook(os.path.join(o, name + '.xlsx'), data_only=True)
    for s in w:
        for r in s.iter_rows():
            for c in r:
                if isinstance(c.value, str) and c.value.startswith('#'): ok(False, f'{s.title}{c.coordinate} {c.value}')
    return {s.title[0]: s for s in w}
v = lambda s, a: s[a].value or ''
ncp = lambda t: str(t).replace('友人', '友達')
# 1) 文の照合（⑤の1行＝1文）
for sch in '中小':
    E = [e for e in exp if e['school'] == sch]
    def f(w):
        w['①']['B6'] = sch; w['①']['B13'] = '年間総括型'; w['①']['B9'] = 2000; w['①']['B10'] = 2000
        for i in range(1, 46): w['②'][f'A{5+i}'] = i; w['②'][f'B{5+i}'] = f'架空 {i}郎'
        for i, e in enumerate(E):
            for j, x in enumerate(e['row']):
                if j != 1: w['⑤'].cell(6 + i, j + 1).value = (i + 1) if j == 0 else (x or None)
    s = calc(f, 'parity' + ('c' if sch == '中' else 'e'))
    for i, e in enumerate(E):
        r = 6 + i; c, k = v(s['⑤'], f'Q{r}'), v(s['⑤'], f'R{r}'); st = v(s['⑤'], f'P{r}'); d = '／'.join(str(x) for x in e['row'][2:] if x)
        if e['rec'] == ['']: ok(st != '使用可', d + st); ok(v(s['⑦'], f'C{r}') == '', d); continue
        ok(st == '使用可', d + ' 判定:' + st); ok(k in e['rec'], f'要録 {d}\n   Excel {k}\n   HTML  {e["rec"]}')
        ok(v(s['⑦'], f'C{r}') == k, f'⑦反映 {d} {v(s["⑦"], f"C{r}")}')
        if e['card'] != ['']: ok(c in e['card'], f'通知表 {d}\n   Excel {c}\n   HTML  {e["card"]}'); ok(v(s['⑥'], f'C{r}') == c, '⑥反映 ' + d); ok(v(s['⑥'], f'E{r}') == 'OK', f'⑥判定 {v(s["⑥"], f"E{r}")} {c}')
        ok(v(s['⑦'], f'E{r}') == 'OK', f'⑦判定 {v(s["⑦"], f"E{r}")} {k}')
# 2) 学級規模・④・③・⑧・字数・状態・同姓同名・校正
for n in (30, 35, 40, 45):
    def f(w):
        w['①']['B9'] = 80; w['①']['B10'] = 100; w['①']['B15'] = '箇条書き'
        for i in range(1, n + 1):
            r = 5 + i; w['②'][f'A{r}'] = i; w['②'][f'B{r}'] = '架空 同名' if i in (3, 4) else f'見本 {i}子'
            if i == n: continue
            w['④'][f'C{r}'] = '理科'; w['④'][f'D{r}'] = '粘り強さ'; w['④'][f'G{r}'] = '協調性'; w['④'][f'H{r}'] = '専門委員会'; w['④'][f'M{r}'] = '○'; w['④'][f'Q{r}'] = '○'
            w['③'][f'G{r}'] = '発表をためらっていた'; w['③'][f'H{r}'] = '自分から発表した'; w['③'][f'C{r}'] = '1学期の過去の所見です。'; w['③'][f'I{r}'] = '花の水やりを続けた'
            w['⑧'][f'C{r}'] = '友情、信頼'; w['⑧'][f'D{r}'] = '他者の考えからの気付き'; w['⑧'][f'F{r}'] = '地域の防災'; w['⑧'][f'H{r}'] = '避難所の場所を調べた'
        w['⑤']['A6'] = 4; w['⑤']['C6'] = '3学期'; w['⑤']['D6'] = '教科・学習'; w['⑤']['F6'] = '国語'; w['⑤']['I6'] = '詩を音読した'
        w['⑤']['A7'] = 5; w['⑤']['C7'] = '1学期'; w['⑤']['D7'] = '教科・学習'; w['⑤']['F7'] = '社会'; w['⑤']['I7'] = '地図を読んだ'
        w['⑤']['A8'] = 6; w['⑤']['C8'] = '3学期'; w['⑤']['D8'] = '教科・学習'; w['⑤']['F8'] = '社会'; w['⑤']['I8'] = '係の代表'
        w['⑥']['H6'] = '見本2子さんは、合唱でいつも頑張った。'; w['⑥']['F7'] = '確認済み'; w['⑥']['H8'] = '理科の授業では、粘り強く取り組みました。'; w['⑥']['F8'] = '確認済み'
    s = calc(f, f'c{n}'); six, sev = s['⑥'], s['⑦']
    for i in range(1, n):
        r = 5 + i
        if i > 1: ok(0 < int(six[f'D{r}'].value) <= 80 and six[f'C{r}'].value.endswith('。'), f'{n}人 {i} 字数{six[f"D{r}"].value}'); 
        ok(0 < int(sev[f'D{r}'].value) <= 100 and all(l.startswith('・') and l.endswith('。') for l in sev[f'C{r}'].value.split('\n')), f'箇条書き {i} {sev[f"C{r}"].value}')
        ok(v(s['⑧'], f'S{r}') == '「地域の防災」をテーマに、避難所の場所を調べました。' and v(s['⑧'], f'T{r}').endswith('調べた。'), '⑧')
    ok(v(six, f'E{5+n}') == '記録が未入力' and v(six, f'C{5+n}') == '', '未入力')
    if n < 45: ok(v(six, f'A{6+n}') == '' and v(six, f'C{6+n}') == '', '名簿外の行')
    e = v(six, 'E6'); ok(all(x in e for x in ('敬体でない', '否定・断定', '他の人の氏名', '記録にない語')), '校正 ' + e)
    ok('手直し欄' in v(six, 'E7'), '確定の案内'); ok(v(six, 'C8') == '理科の授業では、粘り強く取り組みました。', '手直し優先')
    ok('詩を音読' in v(six, 'C9') and '詩を音読' not in v(six, 'C8'), '同姓同名の区別'); ok('同姓同名' in v(s['②'], 'E8'), '同姓同名の表示')
    ok('地図' not in v(six, 'C10') and '地図を読んだ' in v(sev, 'C10'), '学期の選択 ' + v(sev, 'C10')); ok('文末' in v(s['⑤'], 'P8'), '名詞止め')
    ok(all('過去の所見' not in v(x, f'C{r}') for x in (six, sev) for r in range(6, 6 + n)), '③の自動使用なし')
    ok([s['⑩'][f'{c}8'].value for c in 'KLM'] == [1, n - 3, 2], '⑩ ' + str([s['⑩'][f'{c}8'].value for c in 'KLM']))
    ok('地図を読みました' in v(s['1'], 'C10') and v(s['1'], 'C9') == '' and v(s['1'], 'E9') == '' and v(s['2'], 'C10') == '', '1学期の所見 ' + v(s['1'], 'C10')); y = s['年']; ok(v(y, 'C6') == '1学期の過去の所見です。' and v(y, 'C10') == v(s['1'], 'C10') and v(y, 'E11') == v(six, 'C11') and v(y, 'F11') == v(sev, 'C11'), '年間一覧')
    if n == 40: ok('敬体でない' in v(six, 'E11'), '名詞止めの判定'); ok('⑤の文末' in v(sev, 'E11'), '要録の名詞止め'); print('例 ⑥:', six['C11'].value, '\n例 ⑦:', sev['C11'].value)
# 学期の反映モード（通知表3種・要録3種）
for cm, rm, cw, rw in (('3学期中心', '3学期を中心', '三年', '三年'), ('3学期中心＋年間の成長', '重要事項のみ', '三年長', '一'), ('年間総括型', '1・2・3学期を統合', '一二三年長', '一二三年長')):
    def f(w):
        w['①']['B13'] = cm; w['①']['B14'] = rm; w['①']['B9'] = 500; w['①']['B10'] = 500; w['②']['A6'] = 1; w['②']['B6'] = '架空 一郎'
        for i, (t, x) in enumerate((('1学期', '一'), ('2学期', '二'), ('3学期', '三'), ('年間', '年'))):
            for c, z in zip('ACDFI', (1, t, '教科・学習', f'教科{x}', f'資料{x}を調べた')): w['⑤'][f'{c}{6+i}'] = z
        w['⑤']['N6'] = '○'; w['③']['G6'] = '発表をためらっていた'; w['③']['H6'] = '長い文を発表した'
    s = calc(f, 'mode' + cm[-1]); a, b = v(s['⑥'], 'C6'), v(s['⑦'], 'C6')
    for x in '一二三年':
        ok((f'資料{x}' in a) == (x in cw), f'{cm} {x} {a}'); ok((f'資料{x}' in b) == (x in rw), f'{rm} {x} {b}')
    ok(all((f'資料{x}' in v(s[k], 'C6')) == (x == z) for k, z in (('1', '一'), ('2', '二')) for x in '一二三年'), '学期の所見'); ok(('長い文' in a) == ('長' in cw), f'{cm} 成長 {a}'); ok(rm != '重要事項のみ' or '長い文' not in b, rm)
# 3) ファイル構造：マクロ・外部参照・新しい関数がない
import zipfile, re
z = zipfile.ZipFile(X); nm = z.namelist(); allx = ''.join(z.read(x).decode('utf8') for x in nm if x.endswith('.xml') or x.endswith('.rels'))
ok(not any('vba' in x.lower() or 'externalLink' in x or 'connections' in x for x in nm), 'マクロ・外部参照'); ok('TargetMode="External"' not in allx, '外部リンク')
fs = set(re.findall(r'([A-Z][A-Z0-9.]+)\(', ' '.join(re.findall(r'<f>(.*?)</f>', allx)))); print('使用関数:', '、'.join(sorted(fs)))
ok(not fs & {'XLOOKUP', 'FILTER', 'TEXTJOIN', 'CONCAT', 'IFS', 'SWITCH', 'UNIQUE', 'SORT', 'LET', 'WEBSERVICE', 'INDIRECT'}, '新しい関数'); ok(len([x for x in nm if x.startswith('xl/worksheets/sheet')]) == 13, '13シート')
shutil.rmtree(T); print(f'{total-fail}/{total} 合格'); sys.exit(bool(fail))
