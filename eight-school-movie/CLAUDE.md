# CLAUDE.md — エイト先生の思い出動画メーカー

共通ルールは AGENTS.md（Codex と共有）。

@AGENTS.md

## Claude Code 向けメモ
- 作業前に `docs/specification.md` の「実装状況」と `docs/improvements.md` を確認し、同じコードを作り直さない
- 見た目を変えたら `npm run frames` でコマ画像を作り、`tests/output/` で目視確認する
- 上映に関わる変更をしたら `npm run test:screening`（約1分）
- 動画保存に関わる変更をしたら `npm run test:e2e -- --quick`（約5分）で実際の動画を ffprobe で確認する
- Codex は MCP（`.mcp.json`）経由。クラウド環境では接続できないことがある → その場合は自分で確認し「Codex 未実施」と書く
- 大きなファイル（renderer.js など）は必要な関数だけ読む
