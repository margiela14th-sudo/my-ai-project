#!/usr/bin/env bash
# Codex に読み取り専用でコミット差分をレビューさせる。
# 使い方: scripts/codex-review.sh <比較元> <対象> [目的] [確認してほしい点]
#   比較元・対象はコミット SHA かブランチ名（実行時に SHA に解決する）。
# 終了コード: 0=レビュー完了 / 1=引数・git の誤り / 2=読み取り専用を強制できないので中止
#             3=Codex CLI が無い（クラウド用の依頼文だけ作成） / 4=レビュー中にファイルが変わった
set -euo pipefail

die() { echo "エラー: $*" >&2; exit "${2:-1}"; }

[ $# -ge 2 ] || die "使い方: $0 <比較元> <対象> [目的] [確認してほしい点]"
BASE_REF=$1; TARGET_REF=$2; PURPOSE=${3:-（記載なし）}; FOCUS=${4:-（特になし）}

GIT_COMMON=$(cd "$(git rev-parse --git-common-dir)" && pwd)
MAIN_DIR=$(dirname "$GIT_COMMON")
BASE=$(git rev-parse --verify "$BASE_REF^{commit}") || die "比較元 $BASE_REF が見つからない"
TARGET=$(git rev-parse --verify "$TARGET_REF^{commit}") || die "対象 $TARGET_REF が見つからない"
REVIEW_DIR=${CODEX_REVIEW_WORKTREE:-$MAIN_DIR/../$(basename "$MAIN_DIR")-codex-review}
OUT_DIR=$GIT_COMMON/codex-reviews
mkdir -p "$OUT_DIR"
STAMP=$(date +%Y%m%d-%H%M%S)
PROMPT_FILE=$OUT_DIR/${TARGET:0:8}-$STAMP.prompt.md
RESULT_FILE=$OUT_DIR/${TARGET:0:8}-$STAMP.review.md

# --- 依頼文 ---
cat >"$PROMPT_FILE" <<PROMPT
あなたはこのリポジトリのレビュー担当です。ファイルの作成・変更・削除、git のコミットや checkout は一切しないでください。
AGENTS.md のルール（架空の成果を作らない、出典・年度・単位の明記、過去の事実と提案の区別など）に照らして確認してください。

- 比較元: $BASE
- レビュー対象: $TARGET
- 変更の目的: $PURPOSE
- 特に確認してほしい点: $FOCUS

手順: \`git diff $BASE $TARGET\` と \`git log --oneline $BASE..$TARGET\` で差分を確認し、必要なら周辺のファイルも読んでください。

出力（日本語、指摘ごとに1項目）:
- 重要度: 高 / 中 / 低
- 場所: ファイルパス:行番号（対象コミット時点の行番号）
- 内容と理由
- 修正案
問題が無ければ「指摘なし」と書き、確認した範囲を一言添えてください。
PROMPT

# --- Codex CLI が無い場合：クラウド用の依頼文だけ用意して終了 ---
CODEX_BIN=${CODEX_BIN:-codex}
if ! command -v "$CODEX_BIN" >/dev/null 2>&1; then
  cat >&2 <<MSG
Codex CLI が見つからないため、自動レビューは実行しません。
依頼文: $PROMPT_FILE
クラウドの Codex に頼む場合（ユーザーの操作が必要）:
  1. 対象コミット $TARGET を含むブランチを GitHub に push し、PR を開く
  2. PR に「@codex review」と、上の依頼文の「目的」「確認してほしい点」をコメントする
     （ChatGPT の Codex 設定で、このリポジトリのコードレビューが有効になっている必要がある）
MSG
  exit 3
fi

# --- 読み取り専用サンドボックスを強制できるか、インストール済みのヘルプで確認 ---
HELP=$("$CODEX_BIN" exec --help 2>&1) || die "codex exec --help が失敗した" 2
grep -q -- '--sandbox' <<<"$HELP" && grep -q 'read-only' <<<"$HELP" \
  || die "この codex exec は --sandbox read-only を受け付けないため、自動起動を中止した（$("$CODEX_BIN" --version 2>&1)）" 2
EXTRA=()
grep -q -- '--ephemeral' <<<"$HELP" && EXTRA+=(--ephemeral)
USE_O=0; grep -q -- '--output-last-message' <<<"$HELP" && USE_O=1

# --- レビュー用 worktree（detached HEAD）を用意・再利用 ---
if [ -e "$REVIEW_DIR" ]; then
  git -C "$REVIEW_DIR" rev-parse --is-inside-work-tree >/dev/null 2>&1 \
    || die "$REVIEW_DIR は git の作業フォルダではない（使わずに中止）"
  [ "$(cd "$(git -C "$REVIEW_DIR" rev-parse --git-common-dir)" && pwd)" = "$GIT_COMMON" ] \
    || die "$REVIEW_DIR は別のリポジトリの worktree"
  [ -z "$(git -C "$REVIEW_DIR" status --porcelain --untracked-files=all)" ] \
    || die "$REVIEW_DIR に未コミットの変更があるため再利用しない"
  git -C "$REVIEW_DIR" checkout -q --detach "$TARGET"
else
  git worktree add -q --detach "$REVIEW_DIR" "$TARGET"
fi
REVIEW_DIR=$(cd "$REVIEW_DIR" && pwd)

snapshot() { # HEAD と作業ツリー（無視ファイル含む）の状態
  { git -C "$1" rev-parse HEAD; git -C "$1" status --porcelain=v1 --ignored --untracked-files=all; } | sha256sum
}
BEFORE_REVIEW=$(snapshot "$REVIEW_DIR"); BEFORE_MAIN=$(snapshot "$MAIN_DIR")

echo "Codex レビュー開始: $BASE..$TARGET（$REVIEW_DIR、sandbox=read-only）" >&2
CMD=("$CODEX_BIN" exec --sandbox read-only --cd "$REVIEW_DIR" "${EXTRA[@]}")
if [ $USE_O = 1 ]; then
  "${CMD[@]}" --output-last-message "$RESULT_FILE" - <"$PROMPT_FILE" >"$RESULT_FILE.log" 2>&1 \
    || { cat "$RESULT_FILE.log" >&2; die "codex exec が失敗した"; }
else
  "${CMD[@]}" - <"$PROMPT_FILE" >"$RESULT_FILE" 2>"$RESULT_FILE.log" \
    || { cat "$RESULT_FILE.log" >&2; die "codex exec が失敗した"; }
fi

[ "$(snapshot "$REVIEW_DIR")" = "$BEFORE_REVIEW" ] || die "レビュー用 worktree が変更された（$REVIEW_DIR）" 4
[ "$(snapshot "$MAIN_DIR")" = "$BEFORE_MAIN" ] || die "メインの作業フォルダが変更された（$MAIN_DIR）" 4

echo "レビュー結果: $RESULT_FILE" >&2
cat "$RESULT_FILE"
