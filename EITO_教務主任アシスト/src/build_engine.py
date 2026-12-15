"""内部計算シート：_日課（対象週の42コマ）、_計算（学級×コマ＝確定日課とエラー判定）、_教員状態（教員×コマ）。

依存の向き（循環なし）:
  入力表 → _日課 → _教員状態.AV（不在・勤務条件）
  入力表 → _計算（確定日課・キー）→ _教員状態.N/CODE/LAB → 一覧
  _教員状態.AV → _計算（不在・勤務外・校務エラー）
"""
from __future__ import annotations

from xl_common import *  # noqa: F401,F403

SLOT = "_日課"
CALC = "_計算"
TST = "_教員状態"


def build_slots(wb):
    ws = wb.create_sheet(SLOT)
    ws.sheet_properties.tabColor = TAB["Z"]
    ws["A1"] = "内部：対象週の42コマ（月〜土×1〜7校時）。編集しないでください。"
    labels = [("A2", "週の開始(月)", "B2", "=S_DATE-WEEKDAY(S_DATE,2)+1", "S_WS"),
              ("A3", "対象日の曜日番号", "B3", "=WEEKDAY(S_DATE,2)", "S_DT"),
              ("C2", "週の終了", "D2", "=S_WS+6", "S_WE"),
              ("C3", "月初", "D3", "=DATE(YEAR(S_DATE),MONTH(S_DATE),1)", "S_MS"),
              ("E2", "月末", "F2", "=EOMONTH(S_DATE,0)", "S_ME"),
              ("E3", "年度初め", "F3", "=DATE(YEAR(S_DATE)-IF(MONTH(S_DATE)<4,1,0),4,1)", "S_FS"),
              ("G2", "年度の翌年度初め", "H2", "=DATE(YEAR(S_FS)+1,4,1)", "S_FN")]
    for lr, lt, vr, f, nm in labels:
        ws[lr] = lt
        ws[vr] = f
        define(wb, nm, f"{qs(SLOT)}!${vr[0]}${vr[1:]}")
    for c in ("B2", "D2", "D3", "F2", "F3", "H2"):
        ws[c].number_format = "yyyy/m/d"
    heads = ["s", "曜日番号", "校時", "日付", "実曜日", "時間割の曜日", "パターン", "開始(分)", "終了(分)", "有効", "パターン名", "開始", "終了"]
    header_row(ws, 5, heads)
    for s in range(1, NSLOT + 1):
        r = FIRST + s - 1
        di = (s - 1) // NPER + 1
        p = (s - 1) % NPER + 1
        ws.cell(r, 1, s)
        ws.cell(r, 2, di)
        ws.cell(r, 3, p)
        ws.cell(r, 4, f"=S_WS+B{r}-1").number_format = "m/d"
        ws.cell(r, 5, f"=INDEX(DOW_LIST,B{r})")
        ws.cell(r, 6, f'=IFERROR(IF(INDEX(DP_DOW,MATCH(D{r},DP_D,0))="",1/0,INDEX(DP_DOW,MATCH(D{r},DP_D,0))&""),E{r})')
        ws.cell(r, 7, f'=IFERROR(IF(INDEX(DP_P,MATCH(D{r},DP_D,0))="",1/0,INDEX(DP_P,MATCH(D{r},DP_D,0))&""),INDEX(STD_PAT,MATCH(E{r},STD_DOW,0))&"")')
        ws.cell(r, 8, f'=IFERROR(ROUND(INDEX(PT_S,MATCH(G{r}&"|"&C{r},PT_KEY,0))*1440,0),"")')
        ws.cell(r, 9, f'=IFERROR(ROUND(INDEX(PT_E,MATCH(G{r}&"|"&C{r},PT_KEY,0))*1440,0),"")')
        ws.cell(r, 10, f'=IF(AND(B{r}<=S_DAYS,C{r}<=S_PMAX,ISNUMBER(H{r})),1,0)')
        ws.cell(r, 11, f'=IFERROR(INDEX(PT_NAME,MATCH(G{r},PT_ID,0)),IF(G{r}="","（授業なし）",G{r}))')
        ws.cell(r, 12, f'=IF(ISNUMBER(H{r}),H{r}/1440,"")').number_format = "h:mm"
        ws.cell(r, 13, f'=IF(ISNUMBER(I{r}),I{r}/1440,"")').number_format = "h:mm"
    last = FIRST + NSLOT - 1
    for nm, col in {"D_S_IDX": "A", "D_DI": "B", "D_P": "C", "D_DATE": "D", "D_DOWA": "E", "D_DOWE": "F", "D_PAT": "G",
                    "D_SM": "H", "D_EM": "I", "D_EX": "J", "D_PNAME": "K", "D_ST": "L", "D_ET": "M"}.items():
        define(wb, nm, rng(SLOT, col, FIRST, last))
    ws.sheet_state = "hidden"


# ---------------------------------------------------------------- _計算
def calc_columns():
    """(名前, 見出し, テンプレート)。名前は X_<名前> の名前付き範囲になる。"""
    C = []

    def a(n, h, t):
        C.append((n, h, t))

    a("CI", "学級番号", None)
    a("S", "コマ", None)
    a("DI", "曜日番号", None)
    a("P", "校時", None)
    a("CID", "学級ID", '=IF(INDEX(C_ID,[[CI]])="","",INDEX(C_ID,[[CI]])&"")')
    a("EX", "校時あり", '=IF([[CID]]="",0,INDEX(D_EX,[[S]]))')
    a("DATE", "日付", "=INDEX(D_DATE,[[S]])")
    a("DOWE", "時間割の曜日", "=INDEX(D_DOWE,[[S]])")
    a("GK", "学年区分", '=IF([[CID]]="","",INDEX(C_GKEY,[[CI]]))')
    a("CNAME", "学級名", '=IF([[CID]]="","",INDEX(C_NAME,[[CI]]))')
    a("QCHK", "担当条件確認", '=IF([[CID]]="","",INDEX(C_QCHK,[[CI]])&"")')
    ev = 'E_P1,"<="&[[P]],E_P2,">="&[[P]]'
    a("EVR", "行事行", ('=IF([[EX]]=0,0,MAX(_xlfn.MAXIFS(E_NO,E_D,[[DATE]],E_TG,"全校",' + ev + '),'
                        '_xlfn.MAXIFS(E_NO,E_D,[[DATE]],E_TG,[[GK]],' + ev + '),_xlfn.MAXIFS(E_NO,E_D,[[DATE]],E_TG,[[CID]],' + ev + ')))'))
    a("BR", "基本行", '=IF([[EX]]=0,0,IFERROR(MATCH([[CID]]&"|"&[[DOWE]]&"|"&[[P]],B_KEY,0),0))')
    a("CR", "変更行", '=IF([[EX]]=0,0,_xlfn.MAXIFS(CH_NO,CH_KEY,[[DATE]]&"|"&[[CID]]&"|"&[[P]],CH_APPLY,1))')
    for n, h, src in [("BS", "基本教科", "B_S"), ("BM", "基本主担当", "B_M"), ("BSUB", "基本補助", "B_SUB"),
                      ("BRM", "基本教室", "B_R"), ("BG", "基本グループ", "B_G")]:
        a(n, h, f'=IF([[BR]]=0,"",INDEX({src},[[BR]])&"")')
    for n, h, b, src in [("SUBJ", "教科ID", "BS", "CH_S"), ("MAIN", "主担当ID", "BM", "CH_M"), ("SUB", "補助ID", "BSUB", "CH_SUB"),
                         ("ROOM", "教室ID", "BRM", "CH_R"), ("GRP", "グループID", "BG", "CH_G")]:
        a(n, h, (f'=IF([[CR]]=0,[[{b}]],IF(INDEX({src},[[CR]])="",[[{b}]],IF(INDEX({src},[[CR]])="なし","",'
                 f'INDEX({src},[[CR]])&"")))'))
    a("CTYPE", "変更区分", '=IF([[CR]]=0,"",INDEX(CH_TYPE,[[CR]])&"")')
    a("KIND", "実施区分", '=IF([[EX]]=0,"",IF([[EVR]]>0,"行事",IF([[SUBJ]]="","空",IF([[CTYPE]]="自習監督","自習","授業"))))')
    a("LA", "授業あり", '=IF(OR([[KIND]]="授業",[[KIND]]="自習"),1,0)')
    grp = '[[GRP:above]],[[GRP]],[[S:above]],[[S]]'
    a("FM", "主担当初出", ('=IF(OR([[LA]]=0,[[MAIN]]=""),0,IF([[GRP]]="",1,IF(COUNTIFS(' + grp + ',[[MAIN:above]],[[MAIN]],[[LA:above]],1)'
                         '+COUNTIFS(' + grp + ',[[SUB:above]],[[MAIN]],[[LA:above]],1)=0,1,0)))'))
    a("FS", "補助初出", ('=IF(OR([[LA]]=0,[[SUB]]="",[[SUB]]=[[MAIN]]),0,IF([[GRP]]="",1,IF(COUNTIFS(' + grp + ',[[MAIN:above]],[[SUB]],[[LA:above]],1)'
                       '+COUNTIFS(' + grp + ',[[SUB:above]],[[SUB]],[[LA:above]],1)=0,1,0)))'))
    a("FR", "教室初出", ('=IF(OR([[LA]]=0,[[ROOM]]=""),0,IF([[GRP]]="",1,IF(COUNTIFS(' + grp + ',[[ROOM:above]],[[ROOM]],[[LA:above]],1)=0,1,0)))'))
    a("KM", "主担当キー", '=IF([[FM]]=1,[[MAIN]]&"|"&[[S]],"")')
    a("KS", "補助キー", '=IF([[FS]]=1,[[SUB]]&"|"&[[S]],"")')
    a("KR", "教室キー", '=IF([[FR]]=1,[[ROOM]]&"|"&[[S]],"")')
    a("TIM", "主担当番号", '=IF([[MAIN]]="",0,IFERROR(MATCH([[MAIN]],T_ID,0),0))')
    a("TIS", "補助番号", '=IF([[SUB]]="",0,IFERROR(MATCH([[SUB]],T_ID,0),0))')
    a("AVM", "主担当の可否", '=IF([[TIM]]=0,0,N(INDEX(ST_AV,[[TIM]],[[S]])))')
    a("AVS", "補助の可否", '=IF([[TIS]]=0,0,N(INDEX(ST_AV,[[TIS]],[[S]])))')
    a("NM", "主担当の授業数", '=IF(OR([[LA]]=0,[[TIM]]=0),0,COUNTIF(X_KM,[[MAIN]]&"|"&[[S]])+COUNTIF(X_KS,[[MAIN]]&"|"&[[S]]))')
    a("NSB", "補助の授業数", '=IF(OR([[LA]]=0,[[TIS]]=0),0,COUNTIF(X_KM,[[SUB]]&"|"&[[S]])+COUNTIF(X_KS,[[SUB]]&"|"&[[S]]))')
    a("SIS", "教科番号", '=IF([[SUBJ]]="",0,IFERROR(MATCH([[SUBJ]],S_ID,0),0))')
    a("SREQ", "担当条件", '=IF([[SIS]]=0,"",INDEX(S_REQ,[[SIS]])&"")')
    a("SAB", "教科略称", '=IF([[SIS]]=0,[[SUBJ]],INDEX(S_AB,[[SIS]])&"")')
    a("RIR", "教室番号", '=IF([[ROOM]]="",0,IFERROR(MATCH([[ROOM]],R_ID,0),0))')
    a("RCAP", "同時使用可能数", '=IF([[RIR]]=0,0,N(INDEX(R_CAP,[[RIR]])))')
    a("RCNT", "同時使用数", '=IF(OR([[LA]]=0,[[ROOM]]=""),0,COUNTIF(X_KR,[[ROOM]]&"|"&[[S]]))')
    a("MNAME", "主担当名", '=IF([[MAIN]]="","",IF([[TIM]]=0,[[MAIN]],INDEX(T_SHOW,[[TIM]])&""))')
    a("SNAME", "補助名", '=IF([[SUB]]="","",IF([[TIS]]=0,[[SUB]],INDEX(T_SHOW,[[TIS]])&""))')
    a("RNAME", "教室名", '=IF([[ROOM]]="","",IF([[RIR]]=0,[[ROOM]],INDEX(R_NAME,[[RIR]])&""))')
    sp = 'SP_P1,"<="&[[P]],SP_P2,">="&[[P]]'
    a("SPON", "支援条件あり", '=IF([[EX]]=0,0,IF(COUNTIF(SP_C,[[CID]])>0,1,0))')
    a("REQ", "必要教員数", ('=IF([[SPON]]=0,0,MAX(_xlfn.MAXIFS(SP_N,SP_C,[[CID]],SP_DOW,[[DOWE]],' + sp + '),'
                          '_xlfn.MAXIFS(SP_N,SP_C,[[CID]],SP_DOW,"全",' + sp + ')))'))
    a("FIXR", "固定条件行", ('=IF([[SPON]]=0,0,MAX(_xlfn.MAXIFS(SP_NO,SP_C,[[CID]],SP_DOW,[[DOWE]],' + sp + ',SP_FIX,"<>"),'
                           '_xlfn.MAXIFS(SP_NO,SP_C,[[CID]],SP_DOW,"全",' + sp + ',SP_FIX,"<>")))'))
    a("FIX", "固定教員", '=IF([[FIXR]]=0,"",INDEX(SP_FIX,[[FIXR]])&"")')
    a("HAVE", "配置教員数", '=IF([[LA]]=0,0,IF(AND([[MAIN]]<>"",[[TIM]]>0,[[AVM]]=0),1,0)+IF(AND([[SUB]]<>"",[[TIS]]>0,[[AVS]]=0),1,0))')
    a("GN", "グループ定義数", '=IF([[GRP]]="",0,IFERROR(N(INDEX(G_N,MATCH([[GRP]],G_ID,0))),-1))')
    a("GC", "グループ実数", '=IF(OR([[GRP]]="",[[LA]]=0),0,COUNTIFS(X_GRP,[[GRP]],X_S,[[S]],X_LA,1))')
    # ---- 重大エラー
    a("EUN", "E未配置", '=IF(AND([[LA]]=1,[[MAIN]]=""),1,0)')
    a("EID", "E不正ID", ('=IF([[EX]]=0,0,IF(OR(AND([[MAIN]]<>"",[[TIM]]=0),AND([[SUB]]<>"",[[TIS]]=0),AND([[SUBJ]]<>"",[[SIS]]=0),'
                       'AND([[ROOM]]<>"",[[RIR]]=0),[[GN]]=-1),1,0))'))
    a("EDUP", "E教員重複", '=IF([[LA]]=0,0,IF(OR([[NM]]>1,[[NSB]]>1),1,0))')
    a("EABS", "E不在", '=IF([[LA]]=0,0,IF(OR([[AVM]]=6,[[AVS]]=6),1,0))')
    a("EOUT", "E勤務外", '=IF([[LA]]=0,0,IF(OR([[AVM]]=7,[[AVS]]=7),1,0))')
    a("EMEET", "E校務", '=IF([[LA]]=0,0,IF(OR([[AVM]]=5,[[AVS]]=5),1,0))')
    a("EROOM", "E教室", '=IF(AND([[LA]]=1,[[RIR]]>0),IF([[RCNT]]>[[RCAP]],1,0),0)')
    a("EQUAL", "E担当条件", ('=IF(AND([[KIND]]="授業",[[QCHK]]<>"しない",[[SREQ]]="要",[[TIM]]>0),'
                           'IF(ISNUMBER(SEARCH("|"&[[SUBJ]]&"|",INDEX(T_SLIST,[[TIM]]))),0,1),0)'))
    a("EDBL", "E二重登録", '=IF([[BR]]=0,0,IF(COUNTIF(B_KEY,[[CID]]&"|"&[[DOWE]]&"|"&[[P]])>1,1,0))')
    a("ESUP", "E支援人数", '=IF(AND([[REQ]]>0,[[KIND]]<>"行事",[[HAVE]]<[[REQ]]),1,0)')
    a("EFIX", "E固定配置", '=IF(AND([[FIX]]<>"",[[LA]]=1),IF(OR(AND([[MAIN]]=[[FIX]],[[AVM]]=0),AND([[SUB]]=[[FIX]],[[AVS]]=0)),0,1),0)')
    a("EGRP", "Eグループ", '=IF(AND([[GRP]]<>"",[[LA]]=1,[[GN]]>0),IF([[GC]]<>[[GN]],1,0),0)')
    a("WSAME", "W同教科", ('=IF(AND([[KIND]]="授業",[[SIS]]>0),IF(AND(INDEX(S_WARN2,[[SIS]])="○",'
                         'COUNTIFS(X_CID,[[CID]],X_DATE,[[DATE]],X_SUBJ,[[SUBJ]],X_KIND,"授業")>1),1,0),0)'))
    a("NERR", "重大件数", "=[[EUN]]+[[EID]]+[[EDUP]]+[[EABS]]+[[EOUT]]+[[EMEET]]+[[EROOM]]+[[EQUAL]]+[[EDBL]]+[[ESUP]]+[[EFIX]]+[[EGRP]]")
    a("NWARN", "警告件数", "=[[WSAME]]")
    a("MSG", "理由", ('=IF([[EUN]]=1,"担当教員が未配置；","")&IF([[EID]]=1,"存在しないID（教員・教科・教室・グループ）；","")'
                    '&IF([[EDUP]]=1,"教員の同時刻重複（"&IF([[NM]]>1,[[MNAME]],[[SNAME]])&"）；","")'
                    '&IF([[EABS]]=1,"不在の教員（"&IF([[AVM]]=6,[[MNAME]],[[SNAME]])&"）に授業；","")'
                    '&IF([[EOUT]]=1,"勤務時間外・他校勤務・移動時間中の教員（"&IF([[AVM]]=7,[[MNAME]],[[SNAME]])&"）に授業；","")'
                    '&IF([[EMEET]]=1,"会議・校務と重複（"&IF([[AVM]]=5,[[MNAME]],[[SNAME]])&"）；","")'
                    '&IF([[EROOM]]=1,"特別教室（"&[[RNAME]]&"）の同時使用 "&[[RCNT]]&"/"&[[RCAP]]&"；","")'
                    '&IF([[EQUAL]]=1,"担当条件に合わない（"&[[MNAME]]&"は"&[[SAB]]&"の担当外）；","")'
                    '&IF([[EDBL]]=1,"基本時間割の二重登録；","")'
                    '&IF([[ESUP]]=1,"特別支援の必要教員数不足 "&[[HAVE]]&"/"&[[REQ]]&"名；","")'
                    '&IF([[EFIX]]=1,"固定配置の教員（"&IFERROR(INDEX(T_SHOW,MATCH([[FIX]],T_ID,0)),[[FIX]])&"）がいない；","")'
                    '&IF([[EGRP]]=1,"交流・合同グループの学級がそろわない "&[[GC]]&"/"&[[GN]]&"；","")'
                    '&IF([[WSAME]]=1,"（警告）同じ教科が1日に複数回；","")'))
    a("HINT", "推奨する解決方法", ('=IF([[NERR]]+[[NWARN]]=0,"",IF([[EUN]]+[[EABS]]+[[EOUT]]+[[EMEET]]>0,"13 補欠候補で代わりの教員を選び 12 に「補欠」で登録（または 12 でコマ交換）",'
                                   'IF([[EDUP]]=1,"12 で一方を補欠・交換に変更",IF([[EROOM]]=1,"12 で新教室IDを指定して教室変更",'
                                   'IF([[ESUP]]+[[EFIX]]>0,"07 の条件を満たす教員を 12 で補助（新補助ID）に配置",'
                                   'IF([[EGRP]]=1,"相手学級の授業も同じ校時へ移す（12）か、グループIDを「なし」にする",'
                                   'IF([[EQUAL]]=1,"担当できる教員に変更するか 03 の担当教科を確認",'
                                   'IF([[EID]]=1,"マスタにIDを登録するか入力を修正",IF([[EDBL]]=1,"08 の重複行を削除","教務主任が確認")))))))))'))
    a("CHG", "変更あり", "=IF([[CR]]>0,1,0)")
    a("MARK", "記号", '=IF([[NERR]]>0,"✖",IF([[CHG]]=1,"★",IF([[NWARN]]>0,"△","")))')
    a("BODY", "本体", ('=IF([[CID]]="","",IF([[EX]]=0,"—",IF([[KIND]]="行事","◆"&INDEX(E_NAME,[[EVR]]),'
                     'IF([[KIND]]="空","",IF([[KIND]]="自習","自習:"&[[SAB]],[[SAB]])))))'))
    a("TT", "教員表示", '=[[MNAME]]&IF([[SNAME]]="","","・"&[[SNAME]])')
    a("D1", "表示:教科", '=IF(OR([[CID]]="",[[EX]]=0,[[KIND]]="行事"),[[BODY]],[[MARK]]&[[BODY]])')
    a("D4", "表示:教員", '=IF(OR([[CID]]="",[[EX]]=0,[[KIND]]="行事"),[[BODY]],IF([[LA]]=0,[[MARK]],[[MARK]]&[[TT]]))')
    a("D2", "表示:教科+教員", '=IF(OR([[CID]]="",[[EX]]=0,[[KIND]]="行事",[[LA]]=0),[[D1]],[[D1]]&CHAR(10)&[[TT]])')
    a("D3", "表示:教科+教員+教室", '=IF([[LA]]=0,[[D2]],[[D2]]&IF([[RNAME]]="","",CHAR(10)&[[RNAME]]))')
    a("DE", "表示:エラーのみ", '=IF([[NERR]]+[[NWARN]]>0,[[D2]],"")')
    a("DC", "表示:変更のみ", '=IF([[CHG]]=1,[[D2]],"")')
    a("BASED", "変更前の表示", ('=IF([[CID]]="","",IF([[EX]]=0,"—",IF([[BS]]="","",IFERROR(INDEX(S_AB,MATCH([[BS]],S_ID,0)),[[BS]])'
                              '&CHAR(10)&IFERROR(INDEX(T_SHOW,MATCH([[BM]],T_ID,0)),[[BM]]))))'))
    a("CURD", "変更後の表示", '=IF([[CID]]="","",IF(OR([[EX]]=0,[[KIND]]="行事",[[LA]]=0),[[BODY]],[[BODY]]&CHAR(10)&[[MNAME]]))')
    a("DIFF", "差あり", '=IF(AND([[CID]]<>"",[[EX]]=1,[[BASED]]<>[[CURD]]),1,0)')
    a("TLAB", "教員側の表示", ('=IF([[LA]]=0,"",IF([[GRP]]<>"",IFERROR(INDEX(G_DISP,MATCH([[GRP]],G_ID,0)),[[CNAME]]),[[CNAME]])'
                             '&" "&[[SAB]])'))
    a("SEV", "重大あり", "=IF([[NERR]]>0,1,0)")
    a("ANY", "問題あり", "=IF([[NERR]]+[[NWARN]]>0,1,0)")
    a("SKEY", "並び順", "=[[S]]*100+[[CI]]")
    a("RANKW", "週の順位", '=IF([[ANY]]=1,COUNTIFS(X_ANY,1,X_SKEY,"<"&[[SKEY]])+1,"")')
    a("RANKD", "当日重大の順位", '=IF(AND([[SEV]]=1,[[DI]]=S_DT),COUNTIFS(X_SEV,1,X_DI,S_DT,X_SKEY,"<"&[[SKEY]])+1,"")')
    a("FIXF", "要補欠", '=IF(AND([[DI]]=S_DT,[[LA]]=1,[[EUN]]+[[EABS]]+[[EOUT]]+[[EMEET]]>0),1,0)')
    a("RANKF", "要補欠の順位", '=IF([[FIXF]]=1,COUNTIFS(X_FIXF,1,X_SKEY,"<"&[[SKEY]])+1,"")')
    a("CHF", "連絡対象", '=IF(AND([[CHG]]=1,OR(V35_R="今週",[[DI]]=S_DT)),1,0)')
    a("RANKC", "連絡順位", '=IF([[CHF]]=1,COUNTIFS(X_CHF,1,X_SKEY,"<"&[[SKEY]])+1,"")')
    a("PROB", "問題の教員", '=IF([[FIXF]]=0,"",IF(OR([[AVM]]>0,[[MAIN]]=""),[[MAIN]],[[SUB]]))')
    return C


def build_calc(wb):
    ws = wb.create_sheet(CALC)
    ws.sheet_properties.tabColor = TAB["Z"]
    ws["A1"] = "内部：確定日課の計算（学級×42コマ）。基本時間割＋承認済みの変更＋行事を重ねて作ります。編集しないでください。"
    cols = calc_columns()
    colmap = {n: CL(i + 1) for i, (n, _, _) in enumerate(cols)}
    header_row(ws, 5, [h for _, h, _ in cols])
    last = FIRST + NCALC - 1
    for k in range(NCALC):
        r = FIRST + k
        ci = k // NSLOT + 1
        s = k % NSLOT + 1
        for i, (n, _, t) in enumerate(cols):
            if n == "CI":
                v = ci
            elif n == "S":
                v = s
            elif n == "DI":
                v = (s - 1) // NPER + 1
            elif n == "P":
                v = (s - 1) % NPER + 1
            else:
                v = render(t, colmap, r)
            ws.cell(r, i + 1, v)
    for n, c in colmap.items():
        define(wb, "X_" + n, rng(CALC, c, FIRST, last))
    ws.freeze_panes = "E6"
    ws.sheet_state = "hidden"
    return colmap


# ---------------------------------------------------------------- _教員状態
BLOCKS = ["AV", "N", "CODE", "LAB", "RUN", "FRUN"]
MAT0 = 45  # 行列の開始列（AS）
TR0 = 8    # 教員データの開始行


def block_col(block, s):
    return MAT0 + BLOCKS.index(block) * NSLOT + (s - 1)


def build_teacher_state(wb):
    ws = wb.create_sheet(TST)
    ws.sheet_properties.tabColor = TAB["Z"]
    ws["A1"] = "内部：教員×42コマの状態（AV＝可否、N＝授業数、CODE＝状態コード、LAB＝表示、RUN／FRUN＝連続数）。編集しないでください。"
    ws["A2"] = "状態コード：0 校時なし／1 空き／2 授業／3 補助／5 校務・会議／6 不在／7 勤務時間外／9 重複"
    left = ["番号", "教員ID", "表示名", "区分", "所属", "主教科", "教科リスト", "補欠対応", "勤務指定", "今週の不在登録",
            "月の授業", "火の授業", "水の授業", "木の授業", "金の授業", "土の授業", "当日の授業", "週の授業",
            "当日の最大連続", "週の最大連続", "当日不在", "今月の補欠", "今年度の補欠", "今年度の自習監督", "公平キー",
            "警告", "警告あり", "警告累計",
            "18該当", "18累計", "19該当", "19並び", "19順位", "20該当", "20並び", "20順位",
            "1校時空き累計", "2校時", "3校時", "4校時", "5校時", "6校時", "7校時", "予備"]
    header_row(ws, TR0 - 1, left)
    last = TR0 + NT - 1
    first_m = TR0
    # 見出し（行2〜7）
    for b in BLOCKS:
        for s in range(1, NSLOT + 1):
            c = block_col(b, s)
            ws.cell(2, c, s)
            ws.cell(TR0 - 1, c, f"{b}{s}")
            if b == "AV":
                L = CL(c)
                ws.cell(3, c, f"=INDEX(D_DATE,{L}$2)").number_format = "m/d"
                ws.cell(4, c, f"=INDEX(D_DOWA,{L}$2)")
                ws.cell(5, c, f"=INDEX(D_P,{L}$2)")
                ws.cell(6, c, f"=INDEX(D_SM,{L}$2)")
                ws.cell(7, c, f"=INDEX(D_EM,{L}$2)")
    for c in range(MAT0, MAT0 + len(BLOCKS) * NSLOT):
        ws.column_dimensions[CL(c)].width = 6

    def mrange(block, r, d1=None):
        """行 r の block 範囲（d1 が与えられたらその曜日の7列）。"""
        if d1 is None:
            return f"${CL(block_col(block, 1))}{r}:${CL(block_col(block, NSLOT))}{r}"
        return f"${CL(block_col(block, (d1 - 1) * 7 + 1))}{r}:${CL(block_col(block, d1 * 7))}{r}"

    def day_of_target(block, r):
        return (f"INDEX({mrange(block, r)},1,(S_DT-1)*7+1):INDEX({mrange(block, r)},1,S_DT*7)")

    for i in range(NT):
        r = TR0 + i
        R = str(r)
        ws.cell(r, 1, i + 1)
        ws.cell(r, 2, f'=IF(INDEX(T_ID,A{R})="","",INDEX(T_ID,A{R})&"")')
        ws.cell(r, 3, f'=IF(B{R}="","",INDEX(T_SHOW,A{R})&"")')
        ws.cell(r, 4, f'=IF(B{R}="","",INDEX(T_KIND,A{R})&"")')
        ws.cell(r, 5, f'=IF(B{R}="","",INDEX(T_GRADE,A{R})&"")')
        ws.cell(r, 6, f'=IF(B{R}="","",INDEX(T_S1,A{R})&"")')
        ws.cell(r, 7, f'=IF(B{R}="","",INDEX(T_SLIST,A{R})&"")')
        ws.cell(r, 8, f'=IF(B{R}="","",INDEX(T_SUBOK,A{R})&"")')
        ws.cell(r, 9, f'=IF(B{R}="","",INDEX(T_RESTR,A{R})&"")')
        ws.cell(r, 10, f'=IF(B{R}="",0,IF(COUNTIFS(A_T,B{R},A_OK,1,A_D1,"<="&S_WE,A_D2,">="&S_WS)>0,1,0))')
        for d in range(1, NDAY + 1):
            ws.cell(r, 10 + d, f'=IF($B{R}="",0,SUM(COUNTIF({mrange("CODE", r, d)},{{2,3,9}})))')
        ws.cell(r, 17, f'=IF(OR($B{R}="",S_DT>6),0,INDEX(K{R}:P{R},1,S_DT))')
        ws.cell(r, 18, f"=SUM(K{R}:P{R})")
        ws.cell(r, 19, f'=IF(OR($B{R}="",S_DT>6),0,MAX({day_of_target("RUN", r)}))')
        ws.cell(r, 20, f'=IF($B{R}="",0,MAX({mrange("RUN", r)}))')
        ws.cell(r, 21, f'=IF(OR($B{R}="",S_DT>6),0,IF(COUNTIF({day_of_target("AV", r)},6)>0,1,0))')
        mon = 'CH_D,">="&S_MS,CH_D,"<="&S_ME'
        fy = 'CH_D,">="&S_FS,CH_D,"<"&S_FN'
        ws.cell(r, 22, f'=IF($B{R}="",0,COUNTIFS(CH_M,$B{R},CH_TYPE,"補欠",CH_ST,"承認",{mon})+COUNTIFS(CH_M,$B{R},CH_TYPE,"自習監督",CH_ST,"承認",{mon}))')
        ws.cell(r, 23, f'=IF($B{R}="",0,COUNTIFS(CH_M,$B{R},CH_TYPE,"補欠",CH_ST,"承認",{fy})+COUNTIFS(CH_M,$B{R},CH_TYPE,"自習監督",CH_ST,"承認",{fy}))')
        ws.cell(r, 24, f'=IF($B{R}="",0,COUNTIFS(CH_M,$B{R},CH_TYPE,"自習監督",CH_ST,"承認",{fy}))')
        ws.cell(r, 25, f'=IF(AND($B{R}<>"",$H{R}="○"),V{R}*1000+Q{R}*10+A{R}/1000,"")')
        ws.cell(r, 26, (f'=IF($B{R}="","",IF(T{R}>S_CONSEC,"連続授業"&T{R}&"時間（上限"&S_CONSEC&"）；","")'
                        f'&IF(MAX(K{R}:P{R})>S_DAYMAX,"1日の授業"&MAX(K{R}:P{R})&"時間（上限"&S_DAYMAX&"）；","")'
                        f'&IF(V{R}>=S_SUBWARN,"今月の補欠・自習監督"&V{R}&"回（偏り注意）；",""))'))
        ws.cell(r, 27, f'=IF(OR($B{R}="",Z{R}=""),0,1)')
        ws.cell(r, 28, f"=AA{R}+N(AB{r-1})")
        ws.cell(r, 29, (f'=IF($B{R}="",0,IF($F{R}=V18_SUBJ,1,IF(AND(V18_INC="含む",ISNUMBER(SEARCH("|"&V18_SUBJ&"|",$G{R}))),1,0)))'))
        ws.cell(r, 30, f"=AC{R}+N(AD{r-1})")
        for base_col, v in ((31, "V19"), (34, "V20")):
            fcol, kcol, rcol = CL(base_col), CL(base_col + 1), CL(base_col + 2)
            ws.cell(r, base_col, (f'=IF($B{R}="",0,IF(AND(OR({v}_K="すべて",$D{R}={v}_K),OR({v}_G="すべて",$E{R}={v}_G),'
                                  f'OR({v}_S="すべて",ISNUMBER(SEARCH("|"&{v}_SID&"|",$G{R})))),1,0))'))
            ws.cell(r, base_col + 1, (f'=IF({fcol}{R}=1,CHOOSE(MATCH({v}_SORT,SORT_LIST,0),0,IFERROR(MATCH($E{R},GRADE_LIST,0),9),'
                                      f'IFERROR(MATCH($F{R},S_ID,0),99),IFERROR(MATCH($D{R},KIND_LIST,0),9))*1000+$A{R},"")'))
            ws.cell(r, base_col + 2, (f'=IF({fcol}{R}=1,COUNTIFS(${fcol}${TR0}:${fcol}${last},1,${kcol}${TR0}:${kcol}${last},"<"&{kcol}{R})+1,"")'))
        for p in range(1, NPER + 1):
            col = 36 + p
            code_cell = f"INDEX({mrange('CODE', r)},1,(S_DT-1)*7+{p})"
            ws.cell(r, col, f'=IF(OR($B{R}="",S_DT>6),0,IF({code_cell}=1,1,0))+N({CL(col)}{r-1})')
        # 行列
        for s in range(1, NSLOT + 1):
            av = CL(block_col("AV", s)); n = CL(block_col("N", s)); code = CL(block_col("CODE", s))
            lab = CL(block_col("LAB", s)); run = CL(block_col("RUN", s)); frun = CL(block_col("FRUN", s))
            A = av
            crit = (f'A_T,$B{R},A_OK,1,A_D1,"<="&{A}$3,A_D2,">="&{A}$3,A_TS,"<"&{A}$7,A_TE,">"&{A}$6,'
                    f'A_PS,"<="&{A}$5,A_PE,">="&{A}$5')
            ws.cell(r, block_col("AV", s), (
                f'=IF($B{R}="","",IF(INDEX(D_EX,{A}$2)=0,-1,MAX(IF($J{R}=1,MAX(_xlfn.MAXIFS(A_CODE,{crit},A_DOW,"全"),'
                f'_xlfn.MAXIFS(A_CODE,{crit},A_DOW,{A}$4)),0),IF($I{R}="○",IF(COUNTIFS(W_T,$B{R},W_DOW,{A}$4,'
                f'W_S,"<="&{A}$6,W_E,">="&{A}$7)=0,7,0),0))))'))
            ws.cell(r, block_col("N", s), f'=IF($B{R}="","",COUNTIF(X_KM,$B{R}&"|"&{n}$2)*10+COUNTIF(X_KS,$B{R}&"|"&{n}$2))')
            ws.cell(r, block_col("CODE", s), (
                f'=IF($B{R}="","",IF({av}{R}=-1,IF({n}{R}>0,9,0),IF(INT({n}{R}/10)+MOD({n}{R},10)>1,9,IF({n}{R}>=10,2,'
                f'IF({n}{R}=1,3,IF({av}{R}>0,{av}{R},1))))))'))
            ws.cell(r, block_col("LAB", s), (
                f'=IF($B{R}="","",IF({code}{R}=0,"",IF({code}{R}=1,"空き",IF({code}{R}=5,"◇校務",IF({code}{R}=6,"×不在",'
                f'IF({code}{R}=7,"－勤務外",IF({code}{R}=9,"✖重複:",IF({av}{R}>0,"✖",""))&IF({code}{R}=3,"(","")'
                f'&IFERROR(INDEX(X_TLAB,IFERROR(MATCH($B{R}&"|"&{lab}$2,X_KM,0),MATCH($B{R}&"|"&{lab}$2,X_KS,0))),"?")'
                f'&IF({code}{R}=3,")補","")))))))'))
            prev = CL(block_col("RUN", s - 1)) if s > 1 else None
            if s == 1 or (s - 1) % 7 == 0:
                ws.cell(r, block_col("RUN", s), f'=IF(OR({code}{R}=2,{code}{R}=3,{code}{R}=9),1,0)')
            else:
                ws.cell(r, block_col("RUN", s), f'=IF(OR({code}{R}=2,{code}{R}=3,{code}{R}=9),{prev}{R}+1,0)')
            if s % 7 == 0:
                ws.cell(r, block_col("FRUN", s), f'=IF(OR({code}{R}=2,{code}{R}=3,{code}{R}=9),1,0)')
            else:
                nxt = CL(block_col("FRUN", s + 1))
                ws.cell(r, block_col("FRUN", s), f'=IF(OR({code}{R}=2,{code}{R}=3,{code}{R}=9),{nxt}{R}+1,0)')
    names = {"ST_TID": 2, "ST_SHOW": 3, "ST_KIND": 4, "ST_GRADE": 5, "ST_S1": 6, "ST_SLIST": 7, "ST_SUBOK": 8,
             "ST_DLT": 17, "ST_WEEKL": 18, "ST_MCT": 19, "ST_MCW": 20, "ST_ABST": 21, "ST_SUBM": 22, "ST_SUBY": 23,
             "ST_JISY": 24, "ST_FK": 25, "ST_WMSG": 26, "ST_WF": 27, "ST_WCUM": 28, "ST_C18": 30, "ST_R19": 33,
             "ST_R20": 36}
    for nm, c in names.items():
        define(wb, nm, rng(TST, CL(c), TR0, last))
    for d in range(1, NDAY + 1):
        define(wb, f"ST_DL{d}", rng(TST, CL(10 + d), TR0, last))
    define(wb, "ST_DLALL", rng(TST, "K", TR0, last, "P"))
    define(wb, "ST_FC", rng(TST, CL(37), TR0, last, CL(43)))
    for b in BLOCKS:
        define(wb, "ST_" + b, rng(TST, CL(block_col(b, 1)), TR0, last, CL(block_col(b, NSLOT))))
    ws.freeze_panes = "D8"
    ws.sheet_state = "hidden"
