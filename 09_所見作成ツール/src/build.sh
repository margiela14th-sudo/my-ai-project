#!/bin/sh
# 成果物をまとめて作り直す
set -e; cd "$(dirname "$0")"; node make_dict.js; node build_html.js; python3 build_xlsx.py
