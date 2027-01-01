#!/bin/sh
# Excel版のひな形を作り、LibreOffice で再計算して値を保存する。引数1＝recalc.py の場所
cd "$(dirname "$0")" && python3 build_xlsx.py template.xlsx default_bells.json && python3 "$1" template.xlsx 240
