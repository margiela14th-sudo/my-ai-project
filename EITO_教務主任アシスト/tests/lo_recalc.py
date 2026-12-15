"""LibreOffice（ヘッドレス）で .xlsx の全数式を再計算し、計算結果を保存した .xlsx を作る。

一時プロファイルに「Excel 2007 以降のファイルは読み込み時に常に再計算」を設定してから
--convert-to xlsx で変換する。Excel 実機の代わりに数式ロジックを検証するための道具。
"""
from __future__ import annotations

import os
import shutil
import subprocess
import tempfile
import time

XCU = """<?xml version="1.0" encoding="UTF-8"?>
<oor:items xmlns:oor="http://openoffice.org/2001/registry" xmlns:xs="http://www.w3.org/2001/XMLSchema" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
<item oor:path="/org.openoffice.Office.Calc/Formula/Load"><prop oor:name="OOXMLRecalcMode" oor:op="fuse"><value>0</value></prop></item>
<item oor:path="/org.openoffice.Office.Calc/Formula/Load"><prop oor:name="ODFRecalcMode" oor:op="fuse"><value>0</value></prop></item>
</oor:items>
"""


def recalc(src: str, dst: str, timeout: int = 900) -> float:
    """src を再計算して dst に保存。かかった秒数を返す。"""
    soffice = shutil.which("soffice") or shutil.which("libreoffice")
    if not soffice:
        raise RuntimeError("LibreOffice（soffice）が見つかりません")
    work = tempfile.mkdtemp(prefix="eito_lo_")
    prof = os.path.join(work, "profile")
    os.makedirs(os.path.join(prof, "user"))
    with open(os.path.join(prof, "user", "registrymodifications.xcu"), "w", encoding="utf-8") as f:
        f.write(XCU)
    inp = os.path.join(work, "in.xlsx")
    shutil.copy(src, inp)
    out = os.path.join(work, "out")
    os.makedirs(out)
    t0 = time.time()
    cmd = [soffice, f"-env:UserInstallation=file://{prof}", "--headless", "--norestore",
           "--convert-to", "xlsx:Calc MS Excel 2007 XML", "--outdir", out, inp]
    subprocess.run(cmd, check=True, capture_output=True, timeout=timeout)
    dt = time.time() - t0
    shutil.move(os.path.join(out, "in.xlsx"), dst)
    shutil.rmtree(work, ignore_errors=True)
    return dt
