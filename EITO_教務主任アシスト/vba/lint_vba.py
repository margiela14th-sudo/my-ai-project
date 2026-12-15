"""VBA の簡易構文チェック（Excel がない環境での代わり。コンパイルの代わりにはならない）
- Sub/Function/If/For/Do/With/Select のブロック対応
- 呼んでいる Pro 内の手続き名が定義されているか
"""
import pathlib, re, sys
HERE = pathlib.Path(__file__).parent
OPEN = [(r"^(Public |Private )?(Sub|Function) ", "PROC"), (r"^For ", "FOR"), (r"^For Each ", "FOR"),
        (r"^Do\b", "DO"), (r"^With ", "WITH"), (r"^Select Case ", "SEL")]
CLOSE = [(r"^End (Sub|Function)\b", "PROC"), (r"^Next\b", "FOR"), (r"^Loop\b", "DO"),
         (r"^End With\b", "WITH"), (r"^End Select\b", "SEL"), (r"^End If\b", "IF")]
errs, defs, calls = [], set(), []
for f in sorted((HERE / "utf8").glob("*.bas")):
    stack = []
    joined, buf, start = [], "", 0
    for no, raw in enumerate(f.read_text(encoding="utf-8").splitlines(), 1):
        if not buf: start = no
        if raw.rstrip().endswith(" _"):
            buf += raw.rstrip()[:-2] + " "; continue
        joined.append((start, buf + raw)); buf = ""
    for no, raw in joined:
        line = re.sub(r'"[^"]*"', '""', raw).split("'")[0].strip()
        if not line or line.startswith("Attribute "):
            continue
        m = re.match(r"^(?:Public |Private )?(?:Sub|Function) (\w+)", line)
        if m:
            defs.add(m.group(1))
        for stmt in [s.strip() for s in line.split(":") if s.strip()] if not line.startswith("If ") else [line]:
            if re.match(r"^(ElseIf|Else)\b", stmt):
                continue
            if re.match(r"^If .* Then$", stmt):
                stack.append(("IF", no)); continue
            if stmt.startswith("If "):
                continue  # 1行 If
            hit = False
            for pat, k in CLOSE:
                if re.match(pat, stmt):
                    if not stack or stack[-1][0] != k:
                        errs.append(f"{f.name}:{no}: {stmt} の対応がない（{stack[-1] if stack else '空'}）")
                    else:
                        stack.pop()
                    hit = True; break
            if hit: continue
            for pat, k in OPEN:
                if re.match(pat, stmt):
                    stack.append((k, no)); break
        for c in re.findall(r"\b(Pro_\w+|[A-Z][A-Za-z]+(?=\s|\())", line):
            calls.append((f.name, no, c))
    if stack:
        errs.append(f"{f.name}: 閉じていないブロック {stack}")
known_internal = {"BeginWork","EndWork","SheetByNo","NR","TargetDate","TargetDow","UserName","UnprotectIf","ReprotectIf",
    "MakeBackup","Record","LastChangeRow","NextChangeNo","AddChange","CompactChanges","IsRemovable","DayErrors","DayWarnings",
    "SimJudge","SimOK","RegisterSimRows","AskRegister","ChangeSelectedState","EvalPlan","TrySwap","MoveDate"}
for k in known_internal:
    if k not in defs:
        errs.append(f"未定義の手続き：{k}")
for fn, no, c in calls:
    if c.startswith("Pro_") and c not in defs:
        errs.append(f"{fn}:{no}: 未定義の Pro 手続き {c}")
print("\n".join(errs) if errs else f"OK：ブロック対応・手続き名に問題なし（手続き {len(defs)} 個）")
sys.exit(1 if errs else 0)
