#!/usr/bin/env bash
# Phase 0 環境チェック（読み取り専用）
# - 文字起こし・要約は取得しない。外部AIにもシートにも何も送らない。
# - 録音一覧のうち、タイトルに「EITO思考ログ」を含む件数だけを数える。
set -u
export PLAUD_TELEMETRY_DISABLED=1 DO_NOT_TRACK=1
PREFIX="${EITO_TITLE_PREFIX:-EITO思考ログ}"
ok(){ printf '  [OK] %s\n' "$1"; }; ng(){ printf '  [NG] %s\n' "$1"; }

echo "== 1. 実行環境"
[ "$(uname)" = "Darwin" ] && ok "macOS $(sw_vers -productVersion 2>/dev/null)" || ng "macOS ではありません（launchd は macOS 専用）"
if command -v node >/dev/null; then
  v=$(node -v); major=${v#v}; major=${major%%.*}
  [ "$major" -ge 20 ] && ok "Node.js $v" || ng "Node.js $v（20 以上を推奨）"
else ng "Node.js が未インストール（brew install node）"; fi

echo "== 2. 公式 PLAUD CLI"
if command -v plaud >/dev/null; then
  ok "plaud: $(plaud version 2>/dev/null | head -1)"
else
  ng "未インストール → npm install -g @plaud-ai/cli"; exit 1
fi

echo "== 3. PLAUD 認証"
if plaud me >/dev/null 2>&1; then ok "ログイン済み（アカウント情報は表示しません）"
else ng "未ログイン → plaud login（ブラウザで OAuth）"; exit 1; fi

echo "== 4. 直近7日の録音（件数のみ）"
list=$(plaud recent --days 7 2>/dev/null) || { ng "一覧取得に失敗"; exit 1; }
total=$(printf '%s\n' "$list" | grep -c . || true)
cand=$(printf '%s\n' "$list" | grep -c -- "$PREFIX" || true)
ok "出力行数: $total（見出し行を含む）"
ok "タイトルに「$PREFIX」を含む候補: $cand 件"
[ "$cand" -eq 0 ] && echo "  → PLAUD アプリで、本人だけの安全な録音1件のタイトル先頭を「$PREFIX」に変更してください。"

echo "== 5. 設定ファイル"
cfg="$HOME/.config/eito-brain/.env"
if [ -f "$cfg" ]; then
  perm=$(stat -f '%Lp' "$cfg" 2>/dev/null || stat -c '%a' "$cfg")
  [ "$perm" = "600" ] && ok "$cfg（権限 600）" || ng "$cfg の権限が $perm → chmod 600"
else ng "$cfg が未作成（.env.example をコピー）"; fi
echo "完了（何も送信していません）"
