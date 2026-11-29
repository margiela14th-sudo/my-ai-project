"use client";
import { ActionButton, ActionForm } from "@/components/ActionForm";
import { moveAccountAction, saveAccountAction, saveDailyMetricsAction, toggleAccountHiddenAction } from "@/app/actions";
import { ACCOUNT_METRIC_DEFS, PLATFORM_LABELS } from "@/lib/definitions";
import { ACCOUNT_METRICS, PLATFORMS, type SocialAccount } from "@/lib/types";

export function AccountEditor({ account }: { account?: SocialAccount }) {
  return (
    <ActionForm action={saveAccountAction} submit={account ? "変更を保存" : "アカウントを追加"} resetOnSuccess={!account}>
      {account && <input type="hidden" name="id" value={account.id} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label">媒体</label>
          <select name="platform" defaultValue={account?.platform ?? "instagram"} className="input">
            {PLATFORMS.map((p) => (
              <option key={p} value={p}>{PLATFORM_LABELS[p]}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">表示名（必須）</label>
          <input name="display_name" required defaultValue={account?.display_name} className="input" placeholder="例：Instagram 教育・先生向け" />
        </div>
        <div>
          <label className="label">アカウント名（@なし）</label>
          <input name="handle" defaultValue={account?.handle} className="input" placeholder="your_account" />
        </div>
        <div>
          <label className="label">カテゴリ</label>
          <input name="category" defaultValue={account?.category} className="input" placeholder="例：教育・先生向け" />
        </div>
        <div>
          <label className="label">識別色</label>
          <input name="color" type="color" defaultValue={account?.color ?? "#3B82F6"} className="h-11 w-20 rounded-lg border border-navy-100" />
        </div>
      </div>
    </ActionForm>
  );
}

export function AccountControls({ account, first, last }: { account: SocialAccount; first: boolean; last: boolean }) {
  return (
    <div className="flex flex-wrap gap-2">
      <ActionButton run={() => toggleAccountHiddenAction(account.id)}>{account.is_hidden ? "表示する" : "非表示にする"}</ActionButton>
      {!first && <ActionButton run={() => moveAccountAction(account.id, -1)}>↑</ActionButton>}
      {!last && <ActionButton run={() => moveAccountAction(account.id, 1)}>↓</ActionButton>}
    </div>
  );
}

export function DailyInput({ accounts, defaultDate }: { accounts: SocialAccount[]; defaultDate: string }) {
  return (
    <ActionForm action={saveDailyMetricsAction} submit="この日の数値を保存">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label">アカウント</label>
          <select name="account_id" required className="input">
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>{a.display_name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">日付（東京時間）</label>
          <input name="date" type="date" required defaultValue={defaultDate} max={defaultDate} className="input" />
        </div>
        {ACCOUNT_METRICS.map((m) => (
          <div key={m}>
            <label className="label">
              {ACCOUNT_METRIC_DEFS[m].label}（{ACCOUNT_METRIC_DEFS[m].unit}）
            </label>
            <input name={m} inputMode="numeric" pattern="[0-9,]*" className="input num" placeholder="空欄＝未取得" />
          </div>
        ))}
      </div>
      <p className="mt-2 text-[11px] text-gray-500">空欄の項目は「未取得」のまま（0としては保存しません）。同じ日をもう一度保存すると上書きされ、重複はできません。</p>
    </ActionForm>
  );
}
