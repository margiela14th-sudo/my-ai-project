import { ActionButton } from "@/components/ActionForm";
import { decideInsightAction, generateInsightsAction } from "@/app/actions";
import { Badge, Card, Empty, Note, PageHeader } from "@/components/ui";
import { fmtDateTimeJp } from "@/lib/dates";
import { loadCurrent } from "@/lib/server";

const KIND: Record<string, string> = {
  top_common: "伸びた投稿の共通点",
  improve: "改善案",
  next_theme: "次回のテーマ",
  priority: "制作優先度",
  weekly_review: "週次レビュー",
  data_gap: "データ不足",
};

export default async function AiEditorPage() {
  const { ds, mode } = await loadCurrent();
  const postTitle = new Map(ds.posts.map((p) => [p.id, p.title || p.url || p.id]));
  const proposed = ds.ai_insights.filter((i) => i.status === "proposed");
  const history = ds.ai_insights.filter((i) => i.status !== "proposed").slice(-10).reverse();
  const llmReady = !!process.env.AI_API_KEY;

  return (
    <div className="space-y-5">
      <PageHeader en="AI EDITOR" title="AI編集長">
        <ActionButton className="btn-gold" action={generateInsightsAction} args={[null]}>分析を作成（直近28日）</ActionButton>
      </PageHeader>
      <Card>
        <p className="text-sm leading-relaxed">
          現在の分析方式：<Badge tone="navy">ルールベース（外部送信なし）</Badge>
          {" "}・ 生成AI：{llmReady ? <Badge tone="green">キー設定済み（Phase 5 で有効化）</Badge> : <Badge tone="gray">設定待ち</Badge>}
        </p>
        <Note>
          登録されている数値だけを使って傾向を説明します。各提案に、根拠にした期間・投稿・KPIを表示します。データが足りないときは不足を明示し、推測で補いません。
          {mode === "demo" ? " ※現在は DEMO データの分析です（実績ではありません）。" : " 実データモードでは DEMO データは一切使いません。"}
        </Note>
      </Card>

      {proposed.length === 0 ? (
        <Empty title="未確認の提案はありません">「分析を作成」を押すと、現在のデータから提案を作ります。</Empty>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {proposed.map((i) => (
            <Card key={i.id} title={i.title} right={<Badge tone={i.kind === "data_gap" ? "red" : "gold"}>{KIND[i.kind]}</Badge>}>
              <p className="whitespace-pre-line text-sm leading-relaxed">{i.body}</p>
              <div className="mt-3 rounded-lg bg-navy-50 p-3 text-[11px] leading-relaxed text-navy-700">
                <p className="font-bold">根拠</p>
                <p>期間：{i.evidence.period.from}〜{i.evidence.period.to}</p>
                <p>KPI：{i.evidence.kpis.join("・")}</p>
                {i.evidence.note && <p>{i.evidence.note}</p>}
                {i.evidence.post_ids.length > 0 && (
                  <details>
                    <summary className="cursor-pointer">対象の投稿（{i.evidence.post_ids.length}件）</summary>
                    <ul className="mt-1 list-disc pl-4">
                      {i.evidence.post_ids.slice(0, 20).map((id) => <li key={id}>{postTitle.get(id) ?? "削除された投稿"}</li>)}
                    </ul>
                  </details>
                )}
              </div>
              {i.kind !== "data_gap" && (
                <div className="mt-3 flex gap-2">
                  <ActionButton className="btn-primary" action={decideInsightAction} args={[i.id, "approved"]}>承認して企画に追加</ActionButton>
                  <ActionButton action={decideInsightAction} args={[i.id, "dismissed"]}>却下</ActionButton>
                </div>
              )}
              <p className="mt-2 text-[10px] text-gray-400">作成 {fmtDateTimeJp(i.created_at)} ・ 方式 {i.engine === "rules" ? "ルールベース" : "生成AI"}</p>
            </Card>
          ))}
        </div>
      )}

      {history.length > 0 && (
        <Card title="処理済みの提案（最新10件）">
          <ul className="divide-y divide-navy-50 text-sm">
            {history.map((i) => (
              <li key={i.id} className="flex items-center justify-between gap-2 py-2">
                <span>{i.title}</span>
                <Badge tone={i.status === "approved" ? "green" : "gray"}>{i.status === "approved" ? "承認→企画中" : "却下"}</Badge>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
