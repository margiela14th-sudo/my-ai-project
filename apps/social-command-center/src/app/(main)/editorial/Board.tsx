"use client";
import { DndContext, PointerSensor, TouchSensor, KeyboardSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { deletePlanAction, movePlanAction, savePlanAction } from "@/app/actions";
import { ActionButton, ActionForm } from "@/components/ActionForm";
import { isoToLocalInput, todayJst } from "@/lib/dates";
import { FORMAT_LABELS, STATUS_LABELS } from "@/lib/definitions";
import { PLAN_STATUSES, POST_FORMATS, type ContentPlan, type PlanStatus, type SocialAccount } from "@/lib/types";

type Acc = Pick<SocialAccount, "id" | "display_name" | "color">;

export function Board({ plans: initial, accounts }: { plans: ContentPlan[]; accounts: Acc[] }) {
  const [plans, setPlans] = useState(initial);
  const [editing, setEditing] = useState<ContentPlan | "new" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [, start] = useTransition();
  const router = useRouter();
  useEffect(() => setPlans(initial), [initial]);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 6 } }),
    useSensor(KeyboardSensor),
  );
  const acc = new Map(accounts.map((a) => [a.id, a]));

  const move = (id: string, status: PlanStatus) => {
    const before = plans;
    const p = plans.find((x) => x.id === id);
    if (!p || p.status === status) return;
    setPlans(plans.map((x) => (x.id === id ? { ...x, status } : x)));
    setError(null);
    start(async () => {
      const r = await movePlanAction(id, status);
      if (!r.ok) {
        setPlans(before); // 失敗したら元に戻す
        setError(r.error);
      } else router.refresh();
    });
  };
  const onDragEnd = (e: DragEndEvent) => {
    if (e.over) move(String(e.active.id), e.over.id as PlanStatus);
  };

  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-2">
        <p className="text-xs text-gray-600">カードをドラッグして移動（スマホは長押し）。各カードの選択欄からも変更できます。</p>
        <button className="btn-gold" onClick={() => setEditing("new")}>＋ 企画を追加</button>
      </div>
      {error && <p role="alert" className="mb-3 rounded-lg bg-red-50 p-2 text-sm font-bold text-red-700">{error}</p>}
      <DndContext sensors={sensors} onDragEnd={onDragEnd}>
        <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-3 lg:mx-0 lg:grid lg:grid-cols-7 lg:overflow-visible lg:px-0">
          {PLAN_STATUSES.map((s) => (
            <Column key={s} status={s} count={plans.filter((p) => p.status === s).length}>
              {plans
                .filter((p) => p.status === s)
                .sort((a, b) => (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999"))
                .map((p) => (
                  <PlanCard key={p.id} plan={p} acc={p.account_id ? acc.get(p.account_id) : undefined} onOpen={() => setEditing(p)} onMove={move} />
                ))}
            </Column>
          ))}
        </div>
      </DndContext>
      {editing && <PlanDialog plan={editing === "new" ? null : editing} accounts={accounts} onClose={() => { setEditing(null); router.refresh(); }} />}
    </div>
  );
}

function Column({ status, count, children }: { status: PlanStatus; count: number; children: React.ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  return (
    <section ref={setNodeRef} aria-label={STATUS_LABELS[status]} className={`w-64 shrink-0 snap-start rounded-xl p-2 lg:w-auto ${isOver ? "bg-gold-100" : "bg-navy-50"}`}>
      <h3 className="mb-2 flex items-center justify-between px-1 text-xs font-extrabold text-navy-800">
        {STATUS_LABELS[status]}
        <span className="rounded-full bg-white px-2 text-[10px]">{count}</span>
      </h3>
      <div className="min-h-24 space-y-2">{children}</div>
    </section>
  );
}

function PlanCard({ plan, acc, onOpen, onMove }: { plan: ContentPlan; acc?: Acc; onOpen: () => void; onMove: (id: string, s: PlanStatus) => void }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: plan.id });
  const overdue = plan.status !== "published" && plan.due_date && plan.due_date < todayJst();
  return (
    <article
      ref={setNodeRef}
      style={transform ? { transform: `translate(${transform.x}px, ${transform.y}px)`, zIndex: 50 } : undefined}
      className={`touch-manipulation rounded-lg border bg-white p-2.5 shadow-sm ${isDragging ? "opacity-80 shadow-lg" : ""} ${overdue ? "border-red-300" : "border-navy-100"}`}
    >
      <div {...listeners} {...attributes} className="cursor-grab" aria-label={`${plan.title} をドラッグ`}>
        <p className="text-sm font-bold leading-snug">{plan.title}</p>
        <p className="mt-1 flex flex-wrap items-center gap-1 text-[10px] text-gray-600">
          {acc && <span className="inline-block h-2 w-2 rounded-full" style={{ background: acc.color }} />}
          {acc?.display_name ?? "アカウント未定"} ・ {FORMAT_LABELS[plan.format]}
          {plan.genre && ` ・ ${plan.genre}`}
        </p>
        <p className={`mt-1 text-[10px] ${overdue ? "font-bold text-red-700" : "text-gray-500"}`}>
          {plan.due_date ? `期限 ${plan.due_date}` : "期限なし"}
          {plan.scheduled_at && ` ・ 予定 ${plan.scheduled_at.slice(5, 16).replace("T", " ")}`}
        </p>
      </div>
      <div className="mt-2 flex items-center gap-1">
        <select aria-label="ステータス" value={plan.status} onChange={(e) => onMove(plan.id, e.target.value as PlanStatus)} className="min-h-9 min-w-0 flex-1 rounded border border-navy-100 bg-white px-1 text-xs">
          {PLAN_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
        </select>
        <button onClick={onOpen} className="min-h-9 shrink-0 whitespace-nowrap rounded border border-navy-100 px-2 text-xs font-bold text-navy-700">開く</button>
      </div>
    </article>
  );
}

function PlanDialog({ plan, accounts, onClose }: { plan: ContentPlan | null; accounts: Acc[]; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-navy-950/60 sm:items-center" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="企画の編集" className="max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-t-2xl bg-white p-4 sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-extrabold">{plan ? "企画を編集" : "企画を追加"}</h2>
          <button onClick={onClose} className="min-h-11 px-3 text-sm" aria-label="閉じる">✕</button>
        </div>
        <ActionForm action={savePlanAction} submit="企画を保存">
          {plan && <input type="hidden" name="id" value={plan.id} />}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2"><label className="label">タイトル（必須）</label><input name="title" required defaultValue={plan?.title} className="input" /></div>
            <div>
              <label className="label">担当アカウント</label>
              <select name="account_id" defaultValue={plan?.account_id ?? ""} className="input">
                <option value="">未定</option>
                {accounts.map((a) => <option key={a.id} value={a.id}>{a.display_name}</option>)}
              </select>
            </div>
            <div>
              <label className="label">形式</label>
              <select name="format" defaultValue={plan?.format ?? "reel"} className="input">
                {POST_FORMATS.map((f) => <option key={f} value={f}>{FORMAT_LABELS[f]}</option>)}
              </select>
            </div>
            <div><label className="label">ジャンル</label><input name="genre" defaultValue={plan?.genre} className="input" /></div>
            <div>
              <label className="label">ステータス</label>
              <select name="status" defaultValue={plan?.status ?? "idea"} className="input">
                {PLAN_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
              </select>
            </div>
            <div><label className="label">制作期限</label><input name="due_date" type="date" defaultValue={plan?.due_date ?? ""} className="input" /></div>
            <div><label className="label">投稿予定日時（東京時間）</label><input name="scheduled_at" type="datetime-local" defaultValue={isoToLocalInput(plan?.scheduled_at ?? null)} className="input" /></div>
            <div className="sm:col-span-2"><label className="label">投稿URL（公開済みにするときは必須）</label><input name="post_url" type="url" defaultValue={plan?.post_url ?? ""} className="input" /></div>
            <div className="sm:col-span-2"><label className="label">台本</label><textarea name="script" rows={5} defaultValue={plan?.script} className="input" /></div>
            <div className="sm:col-span-2"><label className="label">メモ</label><textarea name="notes" rows={3} defaultValue={plan?.notes} className="input" /></div>
          </div>
        </ActionForm>
        {plan && (
          <div className="mt-4 border-t border-navy-50 pt-3">
            <ActionButton className="text-sm font-bold text-down underline" confirm="この企画を削除しますか？" run={async () => { const r = await deletePlanAction(plan.id); if (r.ok) onClose(); return r; }}>この企画を削除</ActionButton>
          </div>
        )}
      </div>
    </div>
  );
}
