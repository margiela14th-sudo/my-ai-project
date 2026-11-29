"use client";
import { useState, useTransition, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { ActionResult } from "@/app/actions";

type FormAction = (prev: ActionResult | null, form: FormData) => Promise<ActionResult>;

/**
 * Server Action のフォーム。結果（成功・エラー）を下に表示する。
 * 同じ Server Action を使うフォームが1画面に複数あると useActionState の結果が届かないことがあったため、
 * 送信処理を自前で行い、結果はこのコンポーネントの state に保持する。
 */
export function ActionForm({ action, children, submit = "保存", className = "", resetOnSuccess = false }: { action: FormAction; children: ReactNode; submit?: string; className?: string; resetOnSuccess?: boolean }) {
  const [state, setState] = useState<ActionResult | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    start(async () => {
      try {
        const r = await action(null, data);
        setState(r);
        if (r.ok) {
          if (resetOnSuccess) form.reset();
          router.refresh();
        }
      } catch {
        setState({ ok: false, error: "通信に失敗しました。接続を確認してもう一度お試しください" });
      }
    });
  };
  return (
    <form onSubmit={onSubmit} className={className} data-result={state ? (state.ok ? "ok" : "error") : "none"} aria-busy={pending}>
      {children}
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className="btn-primary">{pending ? "保存中…" : submit}</button>
        {state && (
          <p role={state.ok ? "status" : "alert"} className={`text-sm font-bold ${state.ok ? "text-up" : "text-down"}`}>
            {state.ok ? state.message ?? "保存しました" : state.error}
          </p>
        )}
      </div>
    </form>
  );
}

/**
 * 1クリックの操作ボタン（非表示切替・削除など）。
 * クライアントからは run（関数）、サーバーコンポーネントからは action（Server Action）＋ args を渡す。
 */
export function ActionButton<A extends unknown[]>({
  run: runFn,
  action,
  args,
  children,
  className = "btn-ghost",
  confirm,
}: {
  run?: () => Promise<ActionResult>;
  action?: (...a: A) => Promise<ActionResult>;
  args?: A;
  children: ReactNode;
  className?: string;
  confirm?: string;
}) {
  const run = runFn ?? (() => action!(...((args ?? []) as A)));
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <button
      type="button"
      disabled={pending}
      className={className}
      onClick={() => {
        if (confirm && !window.confirm(confirm)) return;
        start(async () => {
          const r = await run();
          if (!r.ok) window.alert(r.error);
          router.refresh();
        });
      }}
    >
      {pending ? "…" : children}
    </button>
  );
}
