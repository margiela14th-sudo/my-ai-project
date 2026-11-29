"use client";
import { ActionForm } from "@/components/ActionForm";
import { saveCampaignAction, saveConversionAction } from "@/app/actions";
import { STAGE_LABELS } from "@/lib/definitions";
import { FUNNEL_STAGES, type Campaign, type SocialAccount } from "@/lib/types";

export function CampaignForm({ accounts }: { accounts: Pick<SocialAccount, "id" | "display_name">[] }) {
  return (
    <ActionForm action={saveCampaignAction} submit="キャンペーンを登録" resetOnSuccess>
      <div className="grid gap-3 sm:grid-cols-2">
        <div><label className="label">名前</label><input name="name" required className="input" placeholder="無料教材「関数のつまずき診断」" /></div>
        <div><label className="label">識別子（utm_campaign）</label><input name="code" required className="input" placeholder="kansu-lp" pattern="[A-Za-z0-9][A-Za-z0-9_\-]{1,40}" /></div>
        <div className="sm:col-span-2"><label className="label">リンク先URL（専用リンク）</label><input name="destination_url" type="url" required className="input" placeholder="https://..." /></div>
        <div>
          <label className="label">アカウント</label>
          <select name="account_id" className="input"><option value="">指定なし</option>{accounts.map((a) => <option key={a.id} value={a.id}>{a.display_name}</option>)}</select>
        </div>
        <div><label className="label">utm_source</label><input name="utm_source" className="input" placeholder="instagram" /></div>
        <div><label className="label">utm_medium</label><input name="utm_medium" className="input" placeholder="social" /></div>
        <div><label className="label">utm_content</label><input name="utm_content" className="input" placeholder="profile_link / reel_1128" /></div>
      </div>
    </ActionForm>
  );
}

export function ConversionForm({ campaigns, today }: { campaigns: Campaign[]; today: string }) {
  return (
    <ActionForm action={saveConversionAction} submit="記録する">
      <div className="grid gap-3 sm:grid-cols-3">
        <div><label className="label">日付</label><input name="date" type="date" required defaultValue={today} max={today} className="input" /></div>
        <div>
          <label className="label">キャンペーン</label>
          <select name="campaign_id" required className="input">{campaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        </div>
        <div>
          <label className="label">段階</label>
          <select name="stage" className="input">{FUNNEL_STAGES.map((s) => <option key={s} value={s}>{STAGE_LABELS[s]}</option>)}</select>
        </div>
        <div><label className="label">件数</label><input name="count" required inputMode="numeric" className="input num" /></div>
        <div><label className="label">売上（円・購入のとき）</label><input name="revenue_jpy" inputMode="numeric" className="input num" placeholder="空欄＝なし" /></div>
        <div>
          <label className="label">計測区分</label>
          <select name="measurement" className="input">
            <option value="measured">実測（管理画面などの記録がある）</option>
            <option value="estimated">推定（個人を追跡できない）</option>
          </select>
        </div>
        <div className="sm:col-span-3"><label className="label">根拠メモ（どこの数値か）</label><input name="note" className="input" placeholder="例：LINE公式アカウント管理画面の友だち追加数（流入経路: kansu-lp）" /></div>
      </div>
    </ActionForm>
  );
}
