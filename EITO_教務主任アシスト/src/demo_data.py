"""EITO 教務主任アシスト：デモデータと基本時間割の自動生成。

すべて架空の学校・人物である。
基本時間割は制約（教員・教室・学級の重複禁止、勤務条件、固定の校務）を
満たすように、MRV（残り候補が最も少ない授業から置く）付きの
バックトラック探索で生成する。仕様書 22 章「基本時間割の自動生成」の参照実装を兼ねる。
"""
from __future__ import annotations

import datetime as dt
import random

DOWS = ["月", "火", "水", "木", "金", "土"]

SCHOOL = {
    "学校名": "架空市立えいと中学校（デモ）",
    "校長名": "（デモ）",
    "年度": 2026,
    "対象日": dt.date(2026, 12, 17),
}

# ---------------------------------------------------------------- 日課パターン
def _t(h, m):
    return dt.time(h, m)

NORMAL = [(_t(8, 45), _t(9, 35)), (_t(9, 45), _t(10, 35)), (_t(10, 45), _t(11, 35)),
          (_t(11, 45), _t(12, 35)), (_t(13, 25), _t(14, 15)), (_t(14, 25), _t(15, 15)),
          (_t(15, 25), _t(16, 15))]
SHORT45 = [(_t(8, 45), _t(9, 30)), (_t(9, 40), _t(10, 25)), (_t(10, 35), _t(11, 20)),
           (_t(11, 30), _t(12, 15)), (_t(13, 5), _t(13, 50)), (_t(14, 0), _t(14, 45))]

PATTERNS = {  # パターンID: (名称, [(開始,終了)...])
    "P6": ("通常6時間（50分）", NORMAL[:6]),
    "P5": ("5時間（50分）", NORMAL[:5]),
    "P7": ("7時間（50分）", NORMAL[:7]),
    "S6": ("短縮6時間（45分）", SHORT45),
    "A4": ("午前4時間（50分）", NORMAL[:4]),
}
STD_PATTERN = {"月": "P6", "火": "P6", "水": "P5", "木": "P6", "金": "P6", "土": ""}

# ---------------------------------------------------------------- 教科・教室
# 教科ID, 教科名, 略称, 担当条件, 標準時数(1,2,3年), 1日複数回警告, 既定教室, 区分
# 標準時数は学校教育法施行規則 別表第二（中学校）の値を設定値として入れている。
# 学校で必ず確認・修正すること（docs/データ構造定義.md 参照）。
SUBJECTS = [
    ("KOK", "国語", "国", "要", 140, 140, 105, "○", "", "教科"),
    ("SHA", "社会", "社", "要", 105, 105, 140, "○", "", "教科"),
    ("SUU", "数学", "数", "要", 140, 105, 140, "○", "", "教科"),
    ("RIK", "理科", "理", "要", 105, 140, 140, "○", "", "教科"),
    ("ONG", "音楽", "音", "要", 45, 35, 35, "○", "R02", "教科"),
    ("BIJ", "美術", "美", "要", 45, 35, 35, "○", "R03", "教科"),
    ("HOT", "保健体育", "保体", "要", 105, 105, 105, "○", "R06", "教科"),
    ("GIJ", "技術", "技", "要", 35, 35, 17.5, "○", "R04", "教科"),
    ("KAT", "家庭", "家", "要", 35, 35, 17.5, "○", "R05", "教科"),
    ("EIG", "英語", "英", "要", 140, 140, 140, "○", "", "教科"),
    ("DOT", "道徳", "道", "不要", 35, 35, 35, "○", "", "道徳"),
    ("SOG", "総合的な学習の時間", "総合", "不要", 50, 70, 70, "", "", "総合"),
    ("GAK", "学級活動", "学活", "不要", 35, 35, 35, "○", "", "特活"),
    ("JIR", "自立活動", "自立", "不要", 0, 0, 0, "", "", "自立活動"),
    ("SEI", "生活単元学習", "生単", "不要", 0, 0, 0, "", "", "その他"),
]

ROOMS = [  # 教室ID, 教室名, 同時使用可能数, 種別
    ("R01", "理科室", 1, "特別教室"),
    ("R02", "音楽室", 1, "特別教室"),
    ("R03", "美術室", 1, "特別教室"),
    ("R04", "技術室", 1, "特別教室"),
    ("R05", "家庭科室", 1, "特別教室"),
    ("R06", "体育館", 2, "体育施設"),
    ("R07", "多目的室", 1, "特別教室"),
]

# ---------------------------------------------------------------- 学級
# 学級ID, 学年, 組, 学級名, 区分, 種別, 担任ID, 副担任ID, 時数参照学年, 担当条件チェック
CLASSES = [
    ("C101", 1, 1, "1-1", "通常", "", "T04", "T07", 1, "する"),
    ("C102", 1, 2, "1-2", "通常", "", "T08", "", 1, "する"),
    ("C103", 1, 3, "1-3", "通常", "", "T11", "T03", 1, "する"),
    ("C201", 2, 1, "2-1", "通常", "", "T05", "", 2, "する"),
    ("C202", 2, 2, "2-2", "通常", "", "T09", "T27", 2, "する"),
    ("C203", 2, 3, "2-3", "通常", "", "T12", "", 2, "する"),
    ("C301", 3, 1, "3-1", "通常", "", "T06", "", 3, "する"),
    ("C302", 3, 2, "3-2", "通常", "", "T10", "T35", 3, "する"),
    ("C303", 3, 3, "3-3", "通常", "", "T13", "", 3, "する"),
    ("S01", "", 1, "ひまわり", "特別支援", "知的", "T29", "T32", 1, "しない"),
    ("S02", "", 2, "あおぞら", "特別支援", "自閉・情緒", "T30", "T33", 2, "しない"),
    ("S03", "", 3, "わかば", "特別支援", "知的", "T31", "", 3, "しない"),
]

# ---------------------------------------------------------------- 教員（すべて架空）
# 教員ID, 氏名, 表示名, 区分, 所属, 主教科, 副1, 副2, 補欠対応, 勤務時間指定
TEACHERS = [
    ("T01", "青木 健一", "青木", "管理職", "なし", "", "", "", "×", ""),
    ("T02", "石川 由美", "石川", "管理職", "なし", "", "", "", "○", ""),
    ("T03", "上田 誠", "上田", "常勤", "なし", "SUU", "", "", "○", ""),
    ("T04", "江藤 真理", "江藤", "常勤", "1年", "KOK", "", "", "○", ""),
    ("T05", "大野 翔太", "大野", "常勤", "2年", "KOK", "", "", "○", ""),
    ("T06", "加藤 恵子", "加藤", "常勤", "3年", "KOK", "", "", "○", ""),
    ("T07", "木村 直樹", "木村", "常勤", "1年", "KOK", "SHA", "", "○", ""),
    ("T08", "工藤 拓也", "工藤", "常勤", "1年", "SHA", "", "", "○", ""),
    ("T09", "小林 亜希", "小林", "常勤", "2年", "SHA", "", "", "○", ""),
    ("T10", "斉藤 大輔", "斉藤", "常勤", "3年", "SHA", "", "", "○", ""),
    ("T11", "佐々木 美穂", "佐々木", "常勤", "1年", "SUU", "RIK", "", "○", ""),
    ("T12", "清水 陽介", "清水", "常勤", "2年", "SUU", "", "", "○", ""),
    ("T13", "鈴木 花子", "鈴木", "常勤", "3年", "SUU", "", "", "○", ""),
    ("T14", "瀬戸 浩二", "瀬戸", "非常勤講師", "3年", "SUU", "", "", "○", "○"),
    ("T15", "高橋 修", "高橋", "常勤", "1年", "RIK", "", "", "○", ""),
    ("T16", "田中 一郎", "田中(一)", "常勤", "2年", "RIK", "SUU", "", "○", ""),
    ("T17", "田中 美咲", "田中(美)", "常勤", "3年", "RIK", "", "", "○", ""),
    ("T18", "千葉 麻衣", "千葉", "常勤", "1年", "EIG", "", "", "○", ""),
    ("T19", "土屋 健", "土屋", "常勤", "2年", "EIG", "", "", "○", ""),
    ("T20", "寺田 悠", "寺田", "常勤", "3年", "EIG", "", "", "○", ""),
    ("T21", "中村 さくら", "中村", "非常勤講師", "3年", "EIG", "", "", "○", "○"),
    ("T22", "西田 歌織", "西田", "渡り教員", "なし", "ONG", "", "", "○", "○"),
    ("T23", "野口 彩", "野口", "非常勤講師", "なし", "BIJ", "", "", "○", "○"),
    ("T24", "橋本 勇", "橋本", "常勤", "1年", "HOT", "", "", "○", ""),
    ("T25", "林 美和", "林", "常勤", "2年", "HOT", "", "", "○", ""),
    ("T26", "原田 剛", "原田", "常勤", "3年", "HOT", "", "", "○", ""),
    ("T27", "平野 誠也", "平野", "常勤", "2年", "GIJ", "", "", "○", ""),
    ("T28", "福田 典子", "福田", "非常勤講師", "なし", "KAT", "", "", "○", "○"),
    ("T29", "藤井 優子", "藤井", "特別支援担当", "特支", "KOK", "JIR", "", "○", ""),
    ("T30", "前田 光", "前田", "特別支援担当", "特支", "SUU", "JIR", "", "○", ""),
    ("T31", "松本 和也", "松本", "特別支援担当", "特支", "SHA", "JIR", "", "○", ""),
    ("T32", "宮本 愛", "宮本", "特別支援担当", "特支", "EIG", "JIR", "", "○", ""),
    ("T33", "村上 由香", "村上", "支援職員", "特支", "", "", "", "×", ""),
    ("T34", "森 千夏", "森", "その他", "なし", "", "", "", "×", ""),
    ("T35", "山口 達也", "山口", "常勤", "3年", "SHA", "HOT", "", "○", ""),
]

# 勤務条件（勤務時間指定○の教員）：教員ID, 曜日, 校内勤務開始, 終了, 到着後移動(分), 出発前移動(分), 備考
WORKTIME = [
    ("T14", "火", _t(8, 30), _t(15, 30), 0, 0, "非常勤講師"),
    ("T14", "水", _t(8, 30), _t(15, 30), 0, 0, "非常勤講師"),
    ("T14", "木", _t(8, 30), _t(15, 30), 0, 0, "非常勤講師"),
    ("T14", "金", _t(8, 30), _t(15, 30), 0, 0, "非常勤講師"),
    ("T21", "月", _t(8, 30), _t(12, 40), 0, 0, "非常勤講師（午前）"),
    ("T21", "火", _t(8, 30), _t(12, 40), 0, 0, "非常勤講師（午前）"),
    ("T21", "水", _t(8, 30), _t(12, 40), 0, 0, "非常勤講師（午前）"),
    ("T21", "金", _t(8, 30), _t(12, 40), 0, 0, "非常勤講師（午前）"),
    ("T22", "月", _t(8, 20), _t(16, 30), 0, 0, "渡り教員（本校勤務日）"),
    ("T22", "水", _t(8, 20), _t(12, 40), 0, 30, "渡り教員（午後は他校へ移動）"),
    ("T22", "金", _t(8, 20), _t(16, 30), 0, 0, "渡り教員（本校勤務日）"),
    ("T23", "火", _t(8, 30), _t(16, 30), 0, 0, "非常勤講師"),
    ("T23", "木", _t(8, 30), _t(16, 30), 0, 0, "非常勤講師"),
    ("T28", "月", _t(8, 30), _t(16, 30), 0, 0, "非常勤講師"),
    ("T28", "水", _t(8, 30), _t(16, 30), 0, 0, "非常勤講師"),
    ("T28", "金", _t(8, 30), _t(16, 30), 0, 0, "非常勤講師"),
]

# 毎週の固定校務（不在・校務テーブルの「毎週」行として登録）
WEEKLY_DUTIES = [
    # 教員ID, 区分, 曜日, 開始校時, 終了校時, 備考
    ("T03", "校務", "月", 6, 6, "教務部会（毎週）"),
    ("T02", "校務", "金", 1, 2, "管理職打合せ（毎週）"),
]

# グループ（意図された同時配置）：グループID, 種類, 構成学級数, 表示名, 説明
GROUPS = [
    ("K1", "交流及び共同学習", 2, "1-1+ひまわり", "1-1 とひまわり学級の交流"),
    ("K2", "交流及び共同学習", 2, "2-1+あおぞら", "2-1 とあおぞら学級の交流"),
    ("K3", "交流及び共同学習", 2, "3-3+わかば", "3-3 とわかば学級の交流"),
    ("H3", "合同授業", 2, "3-1・3-2合同", "3年保健体育 1・2組合同（男女別）"),
]


# ---------------------------------------------------------------- 授業単位
def lesson_units():
    """週の授業単位を返す。各要素: dict(classes, subj, main, sub, room, grp, n)."""
    U = []

    def add(classes, subj, main, n, sub="", room=None, grp=""):
        if room is None:
            room = next(s[8] for s in SUBJECTS if s[0] == subj)
        U.append(dict(classes=list(classes), subj=subj, main=main, sub=sub, room=room, grp=grp, n=n))

    hr = {c[0]: c[6] for c in CLASSES}
    weekly = {
        1: dict(KOK=4, SHA=3, SUU=4, RIK=3, ONG=1, BIJ=1, HOT=3, GIJ=1, KAT=1, EIG=4, DOT=1, SOG=2, GAK=1),
        2: dict(KOK=4, SHA=3, SUU=3, RIK=4, ONG=1, BIJ=1, HOT=3, GIJ=1, KAT=1, EIG=4, DOT=1, SOG=2, GAK=1),
        3: dict(KOK=3, SHA=4, SUU=4, RIK=4, ONG=1, BIJ=1, HOT=3, GIJ=1, KAT=1, EIG=4, DOT=1, SOG=1, GAK=1),
    }
    teach = {  # (学級, 教科) -> 教員
        "C101": dict(KOK="T04", SHA="T08", SUU="T11", RIK="T15", EIG="T18", HOT="T24"),
        "C102": dict(KOK="T04", SHA="T08", SUU="T11", RIK="T15", EIG="T18", HOT="T24"),
        "C103": dict(KOK="T07", SHA="T07", SUU="T03", RIK="T11", EIG="T18", HOT="T24"),
        "C201": dict(KOK="T05", SHA="T09", SUU="T12", RIK="T16", EIG="T19", HOT="T25"),
        "C202": dict(KOK="T05", SHA="T09", SUU="T12", RIK="T16", EIG="T19", HOT="T25"),
        "C203": dict(KOK="T05", SHA="T09", SUU="T12", RIK="T16", EIG="T19", HOT="T25"),
        "C301": dict(KOK="T06", SHA="T10", SUU="T13", RIK="T17", EIG="T20", HOT="T26"),
        "C302": dict(KOK="T06", SHA="T10", SUU="T13", RIK="T17", EIG="T20", HOT="T26"),
        "C303": dict(KOK="T06", SHA="T35", SUU="T14", RIK="T17", EIG="T21", HOT="T26"),
    }
    common = dict(ONG="T22", BIJ="T23", GIJ="T27", KAT="T28")
    kouryu = {"C101": ("S01", "T29", "K1"), "C201": ("S02", "T30", "K2"), "C303": ("S03", "T31", "K3")}
    for cid, grade, *_ in CLASSES:
        if not cid.startswith("C"):
            continue
        for subj, n in weekly[grade].items():
            if subj in ("DOT", "SOG", "GAK"):
                main = hr[cid]
            else:
                main = teach[cid].get(subj) or common[subj]
            if cid == "C301" and subj == "HOT":
                add(["C301", "C302"], "HOT", "T26", n, sub="T35", grp="H3")
                continue
            if cid == "C302" and subj == "HOT":
                continue
            if cid in kouryu and subj in ("ONG", "BIJ", "HOT"):
                sid, st, g = kouryu[cid]
                add([cid, sid], subj, main, n, sub=st, grp=g)
                continue
            room = None
            if subj == "RIK":
                # 理科は週1回だけ理科室、残りは教室
                add([cid], subj, main, 1, room="R01")
                add([cid], subj, main, n - 1, room="")
                continue
            add([cid], subj, main, n, room=room)

    # 特別支援学級（交流5コマ以外の24コマ）
    sp = {
        "S01": dict(t="T29", own=dict(KOK=4, SHA=2, RIK=2, JIR=4, DOT=1, GAK=1), extra=[("SUU", 4, "T32"), ("EIG", 2, "T32"), ("SEI", 4, "T32")]),
        "S02": dict(t="T30", own=dict(KOK=4, SUU=4, SHA=2, DOT=1, GAK=1), extra=[("RIK", 2, "T32"), ("EIG", 2, "T32"), ("SEI", 4, "T33*"), ("JIR", 4, "T30*")]),
        "S03": dict(t="T31", own=dict(KOK=4, SUU=4, RIK=2, JIR=4, DOT=1, GAK=1), extra=[("SHA", 2, "T32"), ("EIG", 2, "T32"), ("SEI", 2, "T29"), ("SEI2", 2, "T30")]),
    }
    for sid, d in sp.items():
        for subj, n in d["own"].items():
            add([sid], subj, d["t"], n, room="")
        for subj, n, t in d["extra"]:
            if t == "T30*":  # 自立活動は担任＋支援員の2名体制
                add([sid], subj, "T30", n, sub="T33", room="R07")
            elif subj == "SEI2":
                add([sid], "SEI", t, n, room="")
            elif t == "T33*":  # 生活単元学習は宮本が担当し支援員が補助
                add([sid], subj, "T32", n, sub="T33", room="")
            else:
                add([sid], subj, t, n, room="")
    return U


# ---------------------------------------------------------------- 可用性
def slots():
    out = []
    for d in DOWS:
        pat = STD_PATTERN[d]
        if not pat:
            continue
        for p, (s, e) in enumerate(PATTERNS[pat][1], start=1):
            out.append((d, p, s, e))
    return out


def _mins(t):
    return t.hour * 60 + t.minute


def teacher_available(t, dow, p, start, end):
    restricted = next(x[9] for x in TEACHERS if x[0] == t) == "○"
    if restricted:
        ok = False
        for wt, wd, ws, we, before, after, _ in WORKTIME:
            if wt == t and wd == dow and _mins(ws) + before <= _mins(start) and _mins(we) - after >= _mins(end):
                ok = True
        if not ok:
            return False
    for wt, _, wd, p1, p2, _ in WEEKLY_DUTIES:
        if wt == t and wd == dow and p1 <= p <= p2:
            return False
    return True


# ---------------------------------------------------------------- ソルバ
MAX_DAY = 5   # 1日の授業数の上限（02 の既定値と同じ）
MAX_RUN = 5   # 生成時の連続授業の上限（警告の既定値4より1大きい。4では解が見つかりにくいため）


def solve(seed=7, attempts=400):
    """基本時間割を生成する（MRV 貪欲法＋再スタート）。戻り値: {(学級, 曜日, 校時): unit}。"""
    units = lesson_units()
    S = slots()
    cap = {r[0]: r[2] for r in ROOMS}
    avail = {}
    for u in units:
        for t in (u["main"], u["sub"]):
            if t and t not in avail:
                avail[t] = [teacher_available(t, d, p, s, e) for d, p, s, e in S]
    for attempt in range(attempts):
        rng = random.Random(seed * 1000 + attempt)
        need = {ui: u["n"] for ui, u in enumerate(units)}
        cls_busy, t_busy, r_used, subj_day = set(), set(), {}, set()
        placed = []

        def feasible(ui, si):
            u = units[ui]
            d = S[si][0]
            for c in u["classes"]:
                if (c, si) in cls_busy:
                    return False
                if u["subj"] != "SOG" and (c, d, u["subj"]) in subj_day:
                    return False
            for t in (u["main"], u["sub"]):
                if t and ((t, si) in t_busy or not avail[t][si]):
                    return False
                if t:
                    day = [x for x in range(len(S)) if S[x][0] == d]
                    busy = [(t, x) in t_busy or x == si for x in day]
                    if sum(busy) > MAX_DAY:
                        return False
                    run = best_run = 0
                    for b in busy:
                        run = run + 1 if b else 0
                        best_run = max(best_run, run)
                    if best_run > MAX_RUN:
                        return False
            if u["room"] and r_used.get((u["room"], si), 0) >= cap[u["room"]]:
                return False
            return True

        ok = True
        while any(need.values()):
            best, opts_best, score_best = None, None, None
            for ui, n in need.items():
                if not n:
                    continue
                opts = [si for si in range(len(S)) if feasible(ui, si)]
                sc = (len(opts) - n * 2, -len(units[ui]["classes"]), rng.random())
                if score_best is None or sc < score_best:
                    best, opts_best, score_best = ui, opts, sc
            if len(opts_best) == 0:
                ok = False
                break
            si = rng.choice(opts_best)
            u = units[best]
            d = S[si][0]
            for c in u["classes"]:
                cls_busy.add((c, si)); subj_day.add((c, d, u["subj"]))
            for t in (u["main"], u["sub"]):
                if t:
                    t_busy.add((t, si))
            if u["room"]:
                r_used[(u["room"], si)] = r_used.get((u["room"], si), 0) + 1
            need[best] -= 1
            placed.append((best, si))
        if ok:
            out = {}
            for ui, si in placed:
                d, p, _, _ = S[si]
                for c in units[ui]["classes"]:
                    out[(c, d, p)] = units[ui]
            return out
    raise RuntimeError("基本時間割を生成できませんでした")


def base_rows():
    """基本時間割の行（学級マスタ順・曜日・校時）を返す。"""
    tt = solve()
    rows = []
    for c in CLASSES:
        for d, p, s, e in slots():
            u = tt.get((c[0], d, p))
            if u is None:
                rows.append((c[0], d, p, "", "", "", "", "", "", ""))
                continue
            if u["grp"] and c[0].startswith("S") and u["grp"].startswith("K"):
                main, sub = u["main"], u["sub"]
            elif u["grp"].startswith("K"):
                main, sub = u["main"], ""
            else:
                main, sub = u["main"], u["sub"]
            lock = "○" if u["subj"] == "JIR" and c[0] == "S02" else ""
            rows.append((c[0], d, p, u["subj"], main, sub, u["room"], u["grp"], lock, ""))
    return rows


if __name__ == "__main__":
    r = base_rows()
    print(len(r), "rows")
    from collections import Counter
    print(Counter(x[0] for x in r if x[3]))
