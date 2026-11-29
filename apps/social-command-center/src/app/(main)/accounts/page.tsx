import { AccountDot, Badge, Card, Note, PageHeader, Val } from "@/components/ui";
import { addDays, dateRange, fmtDateTimeJp, fmtYmdJp, todayJst } from "@/lib/dates";
import { ACCOUNT_METRIC_DEFS, PLATFORM_LABELS } from "@/lib/definitions";
import { fmtNum } from "@/lib/format";
import { indexDaily } from "@/lib/metrics";
import { loadCurrent } from "@/lib/server";
import { ACCOUNT_METRICS } from "@/lib/types";
import { AccountControls, AccountEditor, DailyInput } from "./AccountForms";

export default async function AccountsPage() {
  const { ds } = await loadCurrent();
  const accounts = [...ds.social_accounts].sort((a, b) => a.sort_order - b.sort_order);
  const idx = indexDaily(ds.account_daily_metrics);
  const yesterday = addDays(todayJst(), -1);
  const days = dateRange(addDays(yesterday, -6), yesterday).reverse();

  return (
    <div className="space-y-5">
      <PageHeader en="ACCOUNTS" title="アカウント管理" />

      <Card title="日次KPIの手入力">
        {accounts.filter((a) => !a.is_hidden).length ? <DailyInput accounts={accounts.filter((a) => !a.is_hidden)} defaultDate={yesterday} /> : <p className="text-sm">表示中のアカウントがありません。</p>}
      </Card>

      {accounts.map((a, i) => (
        <Card
          key={a.id}
          title={
            <span className="flex flex-wrap items-center gap-2">
              <AccountDot color={a.color} />
              {a.display_name}
              {a.is_hidden && <Badge tone="gray">非表示</Badge>}
            </span>
          }
          right={<AccountControls account={a} first={i === 0} last={i === accounts.length - 1} />}
        >
          <p className="mb-3 text-xs text-gray-600">
            {PLATFORM_LABELS[a.platform]} {a.handle && `@${a.handle}`} ・ {a.category || "カテゴリ未設定"} ・ 連携：{a.connection_status === "manual" ? "未連携（手入力・CSV）" : a.connection_status} ・ 最終同期 {fmtDateTimeJp(a.last_synced_at)}
          </p>
          <div className="table-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>日付</th>
                  {ACCOUNT_METRICS.map((m) => (
                    <th key={m} className="text-right">{ACCOUNT_METRIC_DEFS[m].label}</th>
                  ))}
                  <th>取得元</th>
                </tr>
              </thead>
              <tbody>
                {days.map((d) => {
                  const src = new Set(ACCOUNT_METRICS.map((m) => idx.get(`${a.id}|${m}|${d}`)?.source).filter(Boolean));
                  return (
                    <tr key={d}>
                      <td>{fmtYmdJp(d)}</td>
                      {ACCOUNT_METRICS.map((m) => {
                        const v = idx.get(`${a.id}|${m}|${d}`)?.value ?? null;
                        return (
                          <td key={m} className="text-right">
                            <Val v={v} text={fmtNum(v)} />
                          </td>
                        );
                      })}
                      <td className="text-xs text-gray-500">{[...src].join("・") || "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <details className="mt-3">
            <summary className="cursor-pointer text-sm font-bold text-navy-700">アカウント情報を編集</summary>
            <div className="mt-3">
              <AccountEditor account={a} />
            </div>
          </details>
        </Card>
      ))}

      <Card title="アカウントを追加">
        <AccountEditor />
        <Note>X・Threads・Facebook・YouTube・TikTok・note・公式LINE を追加できます。API連携は Phase 6 以降（Instagram が最優先）。未連携でも手入力とCSVで使えます。</Note>
      </Card>
    </div>
  );
}
