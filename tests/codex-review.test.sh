#!/usr/bin/env bash
# scripts/codex-review.sh のテスト（偽の codex を使う。本物の Codex は呼ばない）
# 実行: bash tests/codex-review.test.sh
set -uo pipefail
SCRIPT=$(cd "$(dirname "$0")/.." && pwd)/scripts/codex-review.sh
TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
FAIL=0
ok() { echo "ok   - $1"; }; ng() { echo "FAIL - $1"; FAIL=1; }

# 使い捨てのリポジトリ（コミット2つ）
REPO=$TMP/repo; git init -q "$REPO"; cd "$REPO"
git config user.email t@example.com; git config user.name t
echo a >f.txt; git add f.txt; git commit -qm one; B=$(git rev-parse HEAD)
echo b >>f.txt; git commit -qam two; T=$(git rev-parse HEAD)

# 偽の codex: 引数と実行場所を記録する。MODE で振る舞いを変える
mkdir "$TMP/bin"; cat >"$TMP/bin/codex" <<'STUB'
#!/usr/bin/env bash
if [ "$1" = --version ]; then echo "codex-stub 0.0"; exit; fi
if [ "$2" = --help ]; then
  [ "${MODE:-}" = nosandbox ] && { echo "Usage: codex exec [PROMPT]"; exit; }
  echo "  -s, --sandbox <SANDBOX_MODE> [possible values: read-only, workspace-write, danger-full-access]"
  echo "  -C, --cd <DIR>"; echo "  -o, --output-last-message <FILE>"; exit
fi
echo "$@" >"$STUB_LOG"; pwd >>"$STUB_LOG"; cat >"$STUB_LOG.prompt"
out=""; while [ $# -gt 0 ]; do [ "$1" = --output-last-message ] && out=$2; [ "$1" = --cd ] && cd "$2"; shift; done
[ "${MODE:-}" = write ] && echo x >>f.txt
echo "指摘なし" >"$out"
STUB
chmod +x "$TMP/bin/codex"
export PATH=$TMP/bin:$PATH STUB_LOG=$TMP/stub.log CODEX_REVIEW_WORKTREE=$TMP/review

# 1. 正常系：read-only で、detached HEAD のレビュー用 worktree から実行される
out=$("$SCRIPT" "$B" "$T" "目的X" "観点Y" 2>/dev/null); rc=$?
[ $rc = 0 ] && [ "$out" = "指摘なし" ] && ok "正常にレビュー結果を返す" || ng "正常系 rc=$rc out=$out"
grep -q -- "--sandbox read-only" "$STUB_LOG" && ok "--sandbox read-only を渡す" || ng "read-only が無い"
grep -qx "$TMP/review" "$STUB_LOG" || grep -q -- "--cd $TMP/review" "$STUB_LOG" && ok "レビュー用フォルダを指定" || ng "cd 先"
[ "$(git -C "$TMP/review" rev-parse HEAD)" = "$T" ] && ! git -C "$TMP/review" symbolic-ref -q HEAD >/dev/null \
  && ok "対象 SHA を detached HEAD で参照" || ng "detached でない"
grep -q "$B" "$STUB_LOG.prompt" && grep -q "$T" "$STUB_LOG.prompt" && grep -q 目的X "$STUB_LOG.prompt" && grep -q 観点Y "$STUB_LOG.prompt" \
  && ok "依頼文に SHA・目的・観点が入る" || ng "依頼文"

# 2. 再利用：既存のレビュー用 worktree を使い回せる
"$SCRIPT" "$B" "$B" >/dev/null 2>&1 && [ "$(git -C "$TMP/review" rev-parse HEAD)" = "$B" ] && ok "worktree を再利用" || ng "再利用"

# 3. 読み取り専用を強制できない codex なら起動しない
rm -f "$STUB_LOG"; MODE=nosandbox "$SCRIPT" "$B" "$T" >/dev/null 2>&1; rc=$?
[ $rc = 2 ] && [ ! -e "$STUB_LOG" ] && ok "read-only 非対応なら中止（exit 2）" || ng "非対応 rc=$rc"

# 4. レビュー中にファイルが変わったら検出する
MODE=write "$SCRIPT" "$B" "$T" >/dev/null 2>&1; rc=$?
[ $rc = 4 ] && ok "書き込みを検出（exit 4）" || ng "書き込み検出 rc=$rc"

# 5. 未コミットの変更があるレビュー用 worktree は再利用しない
"$SCRIPT" "$B" "$T" >/dev/null 2>&1; rc=$?
[ $rc = 1 ] && [ -n "$(git -C "$TMP/review" status --porcelain)" ] && ok "変更のある worktree は触らない" || ng "dirty rc=$rc"

# 6. codex が無ければ依頼文だけ作る
PATH=/usr/bin:/bin CODEX_BIN=codex-none "$SCRIPT" "$B" "$T" >/dev/null 2>&1; rc=$?
[ $rc = 3 ] && ls "$REPO"/.git/codex-reviews/*.prompt.md >/dev/null 2>&1 && ok "Codex 無し：依頼文を作成（exit 3）" || ng "codex 無し rc=$rc"

# 7. 存在しないコミットは拒否
"$SCRIPT" "$B" deadbeef >/dev/null 2>&1; [ $? = 1 ] && ok "存在しないコミットを拒否" || ng "不正 SHA"

exit $FAIL
