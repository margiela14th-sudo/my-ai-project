"use client";
import { ActionButton, ActionForm } from "@/components/ActionForm";
import { resetDemoAction, saveTargetAction } from "@/app/actions";
import type { SocialAccount } from "@/lib/types";

export function ResetDemoButton() {
  return <ActionButton className="btn-ghost" confirm="デモデータを作り直します（実データは変わりません）。よろしいですか？" run={resetDemoAction}>デモデータを作り直す</ActionButton>;
}

export function TargetForm({ accounts, month }: { accounts: Pick<SocialAccount, "id" | "display_name">[]; month: string }) {
  return (
    <ActionForm action={saveTargetAction} submit="目標を保存">
      <div className="grid gap-3 sm:grid-cols-4">
        <div>
          <label className="label">対象</label>
          <select name="account_id" className="input"><option value="">全体</option>{accounts.map((a) => <option key={a.id} value={a.id}>{a.display_name}</option>)}</select>
        </div>
        <div>
          <label className="label">指標</label>
          <select name="metric" className="input">
            <option value="followers">月末フォロワー数</option>
            <option value="posts">投稿数</option>
            <option value="material_download">教材DL数</option>
            <option value="line_signup">LINE登録数</option>
            <option value="member_signup">会員登録数</option>
            <option value="revenue_jpy">売上（円）</option>
          </select>
        </div>
        <div><label className="label">月</label><input name="month" type="month" defaultValue={month} required className="input" /></div>
        <div><label className="label">目標値</label><input name="value" inputMode="numeric" required className="input num" /></div>
      </div>
    </ActionForm>
  );
}
