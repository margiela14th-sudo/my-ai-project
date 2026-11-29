import Link from "next/link";
import { Card, Empty, Note, PageHeader, Val } from "@/components/ui";
import { addDays, todayJst } from "@/lib/dates";
import { STAGE_LABELS } from "@/lib/definitions";
import { fmtJpy, fmtNum, fmtPct } from "@/lib/format";
import { buildUtmUrl, summarizeFunnel, type FunnelSummary } from "@/lib/funnel";
import { loadCurrent } from "@/lib/server";
import { FUNNEL_STAGES } from "@/lib/types";
import { CampaignForm, ConversionForm } from "./FunnelForms";

function FunnelTable({ s }: { s: FunnelSummary }) {
  return (
    <div className="table-wrap">
      <table className="tbl">
        <thead>
          <tr><th>段階</th><th className="text-right">実測</th><th className="text-right">前段階からの移行率（実測）</th><th className="text-right">推定（別枠）</th></tr>
        </thead>
        <tbody>
          {FUNNEL_STAGES.map((st, i) => (
            <tr key={st}>
              <td className="font-bold">{i + 1}. {STAGE_LABELS[st]}</td>
              <td className="text-right"><Val v={s.stages[st].measured} text={fmtNum(s.stages[st].measured)} /></td>
              <td className="text-right num">{i === 0 ? "—" : fmtPct(s.stepRates[st])}</td>
              <td className="text-right text-gray-500"><Val v={s.stages[st].estimated} text={fmtNum(s.stages[st].estimated)} /></td>
            </tr>
          ))}
          <tr>
            <td className="font-bold">売上</td>
            <td className="text-right font-bold"><Val v={s.revenueMeasured} text={fmtJpy(s.revenueMeasured)} /></td>
            <td />
            <td className="text-right text-gray-500"><Val v={s.revenueEstimated} text={fmtJpy(s.revenueEstimated)} /></td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

export default async function FunnelPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { ds } = await loadCurrent();
  const today = todayJst();
  const days = sp.days === "7" ? 7 : sp.days === "90" ? 90 : 28;
  const to = addDays(today, -1);
  const from = addDays(to, -(days - 1));
  const total = summarizeFunnel(ds.conversion_events, null, from, to);
  const accounts = ds.social_accounts.filter((a) => !a.is_hidden);

  return (
    <div className="space-y-5">
      <PageHeader en="FUNNEL" title="集客・収益の導線">
        {[7, 28, 90].map((d) => (
          <Link key={d} href={`?days=${d}`} className={`rounded-full px-3 py-1.5 text-xs font-bold ${d === days ? "bg-navy-800 text-gold-300" : "border border-navy-100 bg-white text-navy-700"}`}>{d}日</Link>
        ))}
      </PageHeader>
      <p className="-mt-2 text-xs text-gray-600">SNS → 専用リンク → 無料教材 → LINE → オンライン副担任 ・ 期間 {from}〜{to}</p>

      <Card title="全キャンペーン合計">
        <FunnelTable s={total} />
        <Note>
          実測＝管理画面・決済記録など計測の根拠がある数値。推定＝個人を追跡できず推計した数値で、実測とは合算しません。移行率は前後の段階がどちらも実測のときだけ計算します。
          投稿ごとのコンバージョンは、その投稿専用のリンク（utm_content など）で計測した場合のみ投稿に結び付けます。LINE・Stripe 等の自動連携は承認後に実装します（現在は手入力・CSV）。
        </Note>
      </Card>

      {ds.campaigns.length === 0 ? (
        <Empty title="キャンペーンがまだありません">下のフォームで専用リンク（UTM付き）を作成してください。</Empty>
      ) : (
        ds.campaigns.map((c) => {
          const url = buildUtmUrl(c);
          return (
            <Card key={c.id} title={c.name} right={<code className="text-xs text-gray-500">{c.code}</code>}>
              <p className="mb-2 break-all rounded bg-navy-50 p-2 text-[11px]"><span className="font-bold">専用リンク：</span>{url ?? "URLが不正です"}</p>
              <FunnelTable s={summarizeFunnel(ds.conversion_events, c, from, to)} />
            </Card>
          );
        })
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="コンバージョンを手入力">
          {ds.campaigns.length ? <ConversionForm campaigns={ds.campaigns} today={to} /> : <p className="text-sm">先にキャンペーンを登録してください。</p>}
        </Card>
        <Card title="キャンペーン（専用リンク）を登録">
          <CampaignForm accounts={accounts} />
        </Card>
      </div>
    </div>
  );
}
