"""数式エンジンとは独立に、Python で確定日課とエラー判定を計算する参照実装。

入力シートの値だけを読み、_計算 シートと同じ意味の結果を返す。
テストでは LibreOffice が再計算した _計算 シートの値と、行ごとに突き合わせる。
（数式を移植したのではなく、仕様から書き直した実装。グループ内の重複は「授業単位」で数える。）
"""
from __future__ import annotations

import datetime as dt
from collections import defaultdict

import openpyxl

DOWS = ["月", "火", "水", "木", "金", "土"]
FIRST = 6


def _rows(ws, c1, c2, first=FIRST, last=None, key_col=None):
    out = []
    last = last or ws.max_row
    for r in range(first, last + 1):
        vals = [ws.cell(r, c).value for c in range(c1, c2 + 1)]
        out.append(vals)
    return out


def _s(v):
    return "" if v is None else str(v)


def _date(v):
    if isinstance(v, dt.datetime):
        return v.date()
    return v


def _mins(t):
    if t is None or t == "":
        return None
    if isinstance(t, dt.datetime):
        t = t.time()
    if isinstance(t, dt.time):
        return t.hour * 60 + t.minute
    return round(float(t) * 1440)


class Model:
    def __init__(self, path):
        wb = openpyxl.load_workbook(path)  # 入力値だけを読む（数式セルは使わない）
        self.wb = wb
        st = wb["02_学校基本設定"]
        self.set = {st.cell(r, 1).value: st.cell(r, 2).value for r in range(5, 22)}
        self.days = int(self.set["使用する曜日数"])
        self.pmax = int(self.set["最大校時数"])
        self.amend = _mins(self.set["午前の終了時刻"])
        self.std = {st.cell(r, 5).value: _s(st.cell(r, 6).value) for r in range(6, 12)}
        self.mcode = {st.cell(r, 8).value: st.cell(r, 9).value for r in range(6, 21) if st.cell(r, 8).value}
        home = wb["01_ホーム"]
        self.date = _date(home["C4"].value)
        self.preview = _s(home["C5"].value) or "なし"
        self.teachers = [r for r in _rows(wb["03_教員マスタ"], 1, 10) if r[0]]
        self.tidx = {}
        for i, r in enumerate(self.teachers):
            self.tidx.setdefault(r[0], i)
        self.classes = [r for r in _rows(wb["04_学級マスタ"], 1, 10) if r[0]]
        subj = wb["05_教科・教室マスタ"]
        self.subjects = {}
        for r in _rows(subj, 1, 10):
            if r[0] and r[0] not in self.subjects:
                self.subjects[r[0]] = r
        self.rooms = {}
        for r in _rows(subj, 13, 15):
            if r[0] and r[0] not in self.rooms:
                self.rooms[r[0]] = r
        self.work = [r for r in _rows(wb["06_勤務条件設定"], 1, 6) if r[0]]
        sp = wb["07_特別支援条件設定"]
        self.support = [(i + 1, r) for i, r in enumerate(_rows(sp, 1, 7)) if r[0]]
        self.groups = {}
        for r in _rows(sp, 15, 18):
            if r[0] and r[0] not in self.groups:
                self.groups[r[0]] = r
        self.base = _rows(wb["08_基本時間割"], 1, 9)
        self.absences = _rows(wb["10_年休・出張・欠勤登録"], 1, 10)
        ev = wb["11_学校行事・変則日課"]
        self.events = _rows(ev, 1, 5, last=FIRST + 199)
        self.dpat = [r for r in _rows(ev, 12, 14, last=FIRST + 199) if r[0]]
        self.pat = {}
        for r in _rows(ev, 18, 22, last=FIRST + 119):
            if r[0]:
                self.pat.setdefault((r[0], int(r[2])), (_mins(r[3]), _mins(r[4])))
        self.changes = _rows(wb["12_日課変更・コマ交換"], 1, 17, last=FIRST + 499)

    # -------------------------------------------------------------- 週のコマ
    def slots(self):
        ws = self.date - dt.timedelta(days=self.date.weekday())
        out = []
        for di in range(1, 7):
            day = ws + dt.timedelta(days=di - 1)
            dowa = DOWS[di - 1]
            dp = next((r for r in self.dpat if _date(r[0]) == day), None)
            dowe = _s(dp[2]) if dp and dp[2] else dowa
            pat = _s(dp[1]) if dp and dp[1] else self.std.get(dowa, "")
            for p in range(1, 8):
                se = self.pat.get((pat, p))
                ex = 1 if (di <= self.days and p <= self.pmax and se) else 0
                out.append(dict(s=(di - 1) * 7 + p, di=di, p=p, date=day, dowa=dowa, dowe=dowe,
                                start=se[0] if se else None, end=se[1] if se else None, ex=ex))
        return out

    # -------------------------------------------------------------- 教員の可否
    def availability(self, tid, sl):
        """0 可／5 校務／6 不在／7 勤務外／-1 校時なし"""
        if not sl["ex"]:
            return -1
        i = self.tidx[tid]
        t = self.teachers[i]
        code = 0
        for r in self.absences:
            if not r[0] or r[0] != tid:
                continue
            kind, d1, d2, unit, p1, p2, h1, h2, wdow = r[1], _date(r[2]), _date(r[3]), r[4], r[5], r[6], r[7], r[8], r[9]
            if unit not in ("終日", "午前", "午後", "校時指定", "時間指定"):
                continue
            if d1 is None and not wdow:
                continue
            if unit == "時間指定" and (h1 is None or h2 is None):
                continue
            if unit == "校時指定" and p1 is None:
                continue
            lo = d1 if d1 else dt.date(1900, 1, 1)
            hi = d2 if d2 else (d1 if d1 else dt.date(2999, 1, 1))
            if not (lo <= sl["date"] <= hi):
                continue
            if wdow and wdow != sl["dowa"]:
                continue
            if unit == "校時指定":
                pe = p2 if p2 is not None else p1
                if not (p1 <= sl["p"] <= pe):
                    continue
            else:
                ts = {"終日": 0, "午前": 0, "午後": self.amend, "時間指定": _mins(h1)}[unit]
                te = {"終日": 1440, "午前": self.amend, "午後": 1440, "時間指定": _mins(h2)}[unit]
                if not (ts < sl["end"] and te > sl["start"]):
                    continue
            code = max(code, self.mcode.get(kind, 6))
        if t[9] == "○":
            ok = any(w[0] == tid and w[1] == sl["dowa"] and _mins(w[2]) + (w[4] or 0) <= sl["start"]
                     and _mins(w[3]) - (w[5] or 0) >= sl["end"] for w in self.work)
            if not ok:
                code = max(code, 7)
        return code

    # -------------------------------------------------------------- 確定日課
    def compute(self):
        S = self.slots()
        bkey = {}
        bcount = defaultdict(int)
        for i, r in enumerate(self.base):
            if r[0]:
                k = (r[0], r[1], r[2])
                bcount[k] += 1
                bkey.setdefault(k, i)
        rows = []
        for ci, c in enumerate(self.classes, start=1):
            cid = c[0]
            gk = "特支" if c[4] == "特別支援" else f"{c[1]}年"
            for sl in S:
                row = dict(ci=ci, s=sl["s"], di=sl["di"], p=sl["p"], cid=cid, ex=sl["ex"], date=sl["date"])
                if not sl["ex"]:
                    row.update(kind="", subj="", main="", sub="", room="", grp="", la=0, chg=0, br=None)
                    rows.append(row)
                    continue
                evs = [k for k, e in enumerate(self.events) if e[0] and _date(e[0]) == sl["date"] and e[3] <= sl["p"] <= e[4]
                       and _s(e[2]) in ("全校", gk, cid)]
                br = bkey.get((cid, sl["dowe"], sl["p"]))
                b = self.base[br] if br is not None else [None] * 9
                fields = dict(subj=_s(b[3]), main=_s(b[4]), sub=_s(b[5]), room=_s(b[6]), grp=_s(b[7]))
                cr = None
                for k, ch in enumerate(self.changes):
                    if not (ch[2] and ch[3] and ch[4]):
                        continue
                    if _date(ch[2]) != sl["date"] or ch[3] != cid or ch[4] != sl["p"]:
                        continue
                    st = _s(ch[11])
                    applied = st == "承認" or (st == "案" and self.preview != "なし" and (self.preview == "すべて" or _s(ch[12]) == self.preview))
                    if applied:
                        cr = k
                ctype = ""
                if cr is not None:
                    ch = self.changes[cr]
                    ctype = _s(ch[5])
                    for name, col in (("subj", 6), ("main", 7), ("sub", 8), ("room", 9), ("grp", 10)):
                        v = _s(ch[col])
                        if v == "なし":
                            fields[name] = ""
                        elif v:
                            fields[name] = v
                if evs:
                    kind = "行事"
                elif fields["subj"] == "":
                    kind = "空"
                elif ctype == "自習監督":
                    kind = "自習"
                else:
                    kind = "授業"
                row.update(fields, kind=kind, la=1 if kind in ("授業", "自習") else 0, chg=1 if cr is not None else 0,
                           br=br, dbl=bcount.get((cid, sl["dowe"], sl["p"]), 0) > 1, gk=gk, qchk=_s(c[9]))
                rows.append(row)
        # 授業単位で教員・教室の使用数を数える
        tunits = defaultdict(set)
        runits = defaultdict(set)
        for k, r in enumerate(rows):
            if not r["la"]:
                continue
            unit = ("G", r["grp"]) if r["grp"] else ("R", k)
            for t in {r["main"], r["sub"]} - {""}:
                tunits[(t, r["s"])].add(unit)
            if r["room"]:
                runits[(r["room"], r["s"])].add(unit)
        gcount = defaultdict(int)
        for r in rows:
            if r["la"] and r["grp"]:
                gcount[(r["grp"], r["s"])] += 1
        avcache = {}

        def av(t, s):
            if t not in self.tidx:
                return 0
            if (t, s) not in avcache:
                avcache[(t, s)] = self.availability(t, S[s - 1])
            return avcache[(t, s)]
        for r in rows:
            e = dict.fromkeys(["EUN", "EID", "EDUP", "EABS", "EOUT", "EMEET", "EROOM", "EQUAL", "EDBL", "ESUP", "EFIX", "EGRP", "WSAME"], 0)
            r["err"] = e
            if not r["ex"]:
                continue
            m, sb, s = r["main"], r["sub"], r["s"]
            avm = av(m, s) if m else 0
            avs = av(sb, s) if sb else 0
            gn = 0
            if r["grp"]:
                gn = int(self.groups[r["grp"]][2]) if r["grp"] in self.groups else -1
            if (m and m not in self.tidx) or (sb and sb not in self.tidx) or (r["subj"] and r["subj"] not in self.subjects) \
                    or (r["room"] and r["room"] not in self.rooms) or gn == -1:
                e["EID"] = 1
            e["EDBL"] = 1 if r["br"] is not None and r["dbl"] else 0
            # 特別支援の条件
            req = 0
            fix = ""
            fixrow = 0
            for no, sp in self.support:
                if sp[0] != r["cid"]:
                    continue
                if sp[1] and sp[1] != S[s - 1]["dowe"]:
                    continue
                if not (sp[2] <= r["p"] <= sp[3]):
                    continue
                req = max(req, sp[4] or 0)
                if sp[5] and no > fixrow:
                    fixrow, fix = no, sp[5]
            have = 0
            if r["la"]:
                have = (1 if m and m in self.tidx and avm == 0 else 0) + (1 if sb and sb in self.tidx and avs == 0 else 0)
            if req > 0 and r["kind"] != "行事" and have < req:
                e["ESUP"] = 1
            if not r["la"]:
                continue
            e["EUN"] = 1 if m == "" else 0
            nm = len(tunits[(m, s)]) if m in self.tidx else 0
            ns = len(tunits[(sb, s)]) if sb in self.tidx else 0
            e["EDUP"] = 1 if nm > 1 or ns > 1 else 0
            e["EABS"] = 1 if 6 in (avm, avs) else 0
            e["EOUT"] = 1 if 7 in (avm, avs) else 0
            e["EMEET"] = 1 if 5 in (avm, avs) else 0
            if r["room"] in self.rooms:
                e["EROOM"] = 1 if len(runits[(r["room"], s)]) > int(self.rooms[r["room"]][2] or 0) else 0
            subj = self.subjects.get(r["subj"])
            if r["kind"] == "授業" and r["qchk"] != "しない" and subj and subj[3] == "要" and m in self.tidx:
                t = self.teachers[self.tidx[m]]
                e["EQUAL"] = 0 if r["subj"] in (t[5], t[6], t[7]) else 1
            if fix:
                e["EFIX"] = 0 if (m == fix and avm == 0) or (sb == fix and avs == 0) else 1
            if r["grp"] and gn > 0:
                e["EGRP"] = 1 if gcount[(r["grp"], s)] != gn else 0
            if r["kind"] == "授業" and subj and subj[7] == "○":
                same = sum(1 for x in rows if x["cid"] == r["cid"] and x["date"] == r["date"] and x["subj"] == r["subj"] and x["kind"] == "授業")
                e["WSAME"] = 1 if same > 1 else 0
        return rows


def read_calc(path):
    """再計算済みファイルの _計算 シートを {(ci, s): dict} で返す。"""
    wb = openpyxl.load_workbook(path, data_only=True, read_only=True)
    ws = wb["_計算"]
    it = ws.iter_rows(min_row=5, values_only=True)
    head = next(it)
    # 見出し → 内部名は build_engine.calc_columns の順
    import sys, os
    sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "src"))
    import build_engine
    names = [n for n, _, _ in build_engine.calc_columns()]
    out = {}
    for vals in it:
        if vals[0] is None:
            break
        d = dict(zip(names, vals))
        out[(d["CI"], d["S"])] = d
    return out


def compare(model_rows, calc):
    """参照実装と数式エンジンの差を返す。"""
    diffs = []
    keys = ["EUN", "EID", "EDUP", "EABS", "EOUT", "EMEET", "EROOM", "EQUAL", "EDBL", "ESUP", "EFIX", "EGRP", "WSAME"]
    for r in model_rows:
        c = calc[(r["ci"], r["s"])]
        if (c["KIND"] or "") != r["kind"]:
            diffs.append((r["cid"], r["s"], "KIND", r["kind"], c["KIND"]))
        for f, n in (("subj", "SUBJ"), ("main", "MAIN"), ("sub", "SUB"), ("room", "ROOM"), ("grp", "GRP")):
            if r["ex"] and (c[n] or "") != r[f]:
                diffs.append((r["cid"], r["s"], n, r[f], c[n]))
        for k in keys:
            if int(c[k] or 0) != r["err"][k]:
                diffs.append((r["cid"], r["s"], k, r["err"][k], c[k]))
    return diffs
