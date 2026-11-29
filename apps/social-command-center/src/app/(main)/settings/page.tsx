import { Badge, Card, Note, PageHeader } from "@/components/ui";
import { IMPORT_KINDS, TEMPLATES } from "@/lib/csv";
import { fmtDateTimeJp, todayJst } from "@/lib/dates";
import { PLATFORM_LABELS } from "@/lib/definitions";
import { fmtNum } from "@/lib/format";
import { loadCurrent } from "@/lib/server";
import { ImportPanel } from "./ImportPanel";
import { ResetDemoButton, TargetForm } from "./SettingsForms";

const TARGET_LABEL: Record<string, string> = { followers: "月末フォロワー数", posts: "投稿数", material_download: "教材DL数", line_signup: "LINE登録数", member_signup: "会員登録数", revenue_jpy: "売上（円）" };

export default async function SettingsPage() {
  const { ds, mode } = await loadCurrent();
  const accName = new Map(ds.social_accounts.map((a) => [a.id, a.display_name]));
  const metaReady = !!(process.env.META_APP_ID && process.env.META_APP_SECRET && process.env.META_REDIRECT_URI && process.env.TOKEN_ENCRYPTION_KEY);
  const supabaseReady = !!(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
  const notes = Object.fromEntries(IMPORT_KINDS.map((k) => [k, TEMPLATES[k].note])) as Record<(typeof IMPORT_KINDS)[number], string>;

  return (
    <div className="space-y-5">
      <PageHeader en="SETTINGS" title="設定・データ取込" />

      <Card title="データの切り替え">
        <p className="text-sm leading-relaxed">
          現在：{mode === "demo" ? <Badge tone="gold">DEMO（架空データ）</Badge> : <Badge tone="green">実データ</Badge>}。画面右上で切り替えます。
          デモデータと実データは別々に保存し、集計・AI分析・CSV出力で混ざることはありません。
        </p>
        {mode === "demo" && <div className="mt-3"><ResetDemoButton /></div>}
      </Card>

      <Card title="CSV取込" className="scroll-mt-20">
        <div id="import" />
        <ImportPanel notes={notes} modeLabel={mode === "demo" ? "DEMO データ" : "実データ"} />
      </Card>

      <Card title="目標">
        <TargetForm accounts={ds.social_accounts.filter((a) => !a.is_hidden)} month={todayJst().slice(0, 7)} />
        {ds.targets.length > 0 && (
          <div className="table-wrap mt-4">
            <table className="tbl">
              <thead><tr><th>月</th><th>対象</th><th>指標</th><th className="text-right">目標値</th></tr></thead>
              <tbody>
                {[...ds.targets].sort((a, b) => b.month.localeCompare(a.month)).map((t) => (
                  <tr key={t.id}><td>{t.month}</td><td>{t.account_id ? accName.get(t.account_id) : "全体"}</td><td>{TARGET_LABEL[t.metric]}</td><td className="text-right num">{fmtNum(t.value)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card title="SNS連携">
        <p className="text-sm">
          Instagram（Meta公式API）：{metaReady ? <Badge tone="gold">設定値あり・実装は Phase 6</Badge> : <Badge tone="gray">設定待ち</Badge>}
        </p>
        <Note>スクレイピングやパスワードの入力による取得は行いません。公式のOAuth認証のみを使い、アクセストークンはサーバー側で暗号化して保存します（docs/INSTAGRAM_API.md）。未連携でも手入力・CSVですべての機能が使えます。</Note>
        <div className="table-wrap mt-3">
          <table className="tbl">
            <thead><tr><th>アカウント</th><th>媒体</th><th>状態</th><th>最終同期</th><th>トークン期限</th><th>エラー</th></tr></thead>
            <tbody>
              {ds.social_accounts.map((a) => (
                <tr key={a.id}>
                  <td>{a.display_name}</td>
                  <td>{PLATFORM_LABELS[a.platform]}</td>
                  <td>{{ manual: "未連携", connected: "連携中", expired: "期限切れ", error: "エラー" }[a.connection_status]}</td>
                  <td className="text-xs">{fmtDateTimeJp(a.last_synced_at)}</td>
                  <td className="text-xs">{fmtDateTimeJp(a.token_expires_at)}</td>
                  <td className="text-xs text-down">{a.last_sync_error ?? ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {ds.sync_jobs.length === 0 && <p className="mt-2 text-xs text-gray-500">同期の履歴はまだありません。</p>}
      </Card>

      <Card title="セキュリティ">
        <ul className="space-y-1 text-sm">
          <li>管理者ログイン：<Badge tone="green">有効</Badge>（セッション12時間・ログイン試行は15分に10回まで）</li>
          <li>データベース（Supabase）：{supabaseReady ? <Badge tone="gold">設定値あり</Badge> : <Badge tone="gray">設定待ち（ローカル保存で動作中）</Badge>}</li>
          <li>APIキー・トークン：サーバー側の環境変数のみ。画面・ブラウザには送りません。</li>
          <li>外部への投稿・課金・SNS接続：本人の承認があるまで実行しません。</li>
        </ul>
        <details className="mt-3">
          <summary className="cursor-pointer text-sm font-bold text-navy-700">操作ログ（最新30件）</summary>
          <div className="table-wrap mt-2">
            <table className="tbl">
              <thead><tr><th>日時</th><th>操作</th><th>対象</th><th>詳細</th></tr></thead>
              <tbody>
                {ds.audit_logs.slice(-30).reverse().map((l) => (
                  <tr key={l.id}><td className="text-xs">{fmtDateTimeJp(l.at)}</td><td>{l.action}</td><td>{l.entity}</td><td className="max-w-64 truncate text-xs">{l.detail}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          {mode === "live" ? null : <Note>ログインの記録は実データ側の操作ログに残ります。</Note>}
        </details>
      </Card>
    </div>
  );
}
