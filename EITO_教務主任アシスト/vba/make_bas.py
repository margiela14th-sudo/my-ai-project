"""vba/utf8/*.bas（UTF-8・編集用）から、Excel の VBE に読み込める
Shift_JIS(CP932)・CRLF の vba/*.bas を作る。
日本語版 Excel の「ファイルのインポート」は CP932 として読むため。"""
import pathlib, sys
HERE = pathlib.Path(__file__).parent
# CP932 にない文字の置き換え
REPL = {"〜": "～", "✖": "×", "−": "－", "‐": "-", "—": "―", "•": "・"}
bad = 0
for src in sorted((HERE / "utf8").glob("*.bas")):
    text = src.read_text(encoding="utf-8")
    for a, b in REPL.items():
        text = text.replace(a, b)
    text = text.replace("\r\n", "\n").replace("\n", "\r\n")
    try:
        data = text.encode("cp932")
    except UnicodeEncodeError as e:
        print(f"{src.name}: CP932 にない文字 {text[e.start:e.end]!r}（{e.start}文字目）")
        bad += 1
        continue
    (HERE / src.name).write_bytes(data)
    print(f"{src.name} -> {src.name}（CP932, {len(data)} bytes）")
sys.exit(1 if bad else 0)
