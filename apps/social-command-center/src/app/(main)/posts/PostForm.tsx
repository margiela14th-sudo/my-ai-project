"use client";
import { ActionForm } from "@/components/ActionForm";
import { savePostAction } from "@/app/actions";
import { FORMAT_LABELS, POST_METRIC_DEFS } from "@/lib/definitions";
import { POST_FORMATS, POST_METRICS, type SocialAccount } from "@/lib/types";

export function PostForm({ accounts, today }: { accounts: SocialAccount[]; today: string }) {
  return (
    <ActionForm action={savePostAction} submit="投稿と指標を保存" resetOnSuccess>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label className="label">アカウント</label>
          <select name="account_id" required className="input">
            {accounts.map((a) => <option key={a.id} value={a.id}>{a.display_name}</option>)}
          </select>
        </div>
        <div>
          <label className="label">投稿日時（東京時間）</label>
          <input name="posted_at" type="datetime-local" required className="input" />
        </div>
        <div>
          <label className="label">形式</label>
          <select name="format" className="input">
            {POST_FORMATS.map((f) => <option key={f} value={f}>{FORMAT_LABELS[f]}</option>)}
          </select>
        </div>
        <div>
          <label className="label">ジャンル</label>
          <input name="genre" className="input" placeholder="例：授業づくり" />
        </div>
        <div className="sm:col-span-2">
          <label className="label">タイトル・内容メモ</label>
          <input name="title" className="input" />
        </div>
        <div className="sm:col-span-2">
          <label className="label">投稿URL（同じURLは同じ投稿として更新）</label>
          <input name="url" type="url" className="input" placeholder="https://www.instagram.com/p/..." />
        </div>
        <div>
          <label className="label">計測日</label>
          <input name="measured_on" type="date" defaultValue={today} max={today} className="input" />
        </div>
        {POST_METRICS.map((m) => (
          <div key={m}>
            <label className="label">{POST_METRIC_DEFS[m].label}</label>
            <input name={m} inputMode="numeric" className="input num" placeholder="空欄＝未取得" />
          </div>
        ))}
      </div>
      <p className="mt-2 text-[11px] text-gray-500">指標は計測日ごとに履歴として残ります（同じ計測日は上書き）。取得できない項目は空欄のままにしてください。</p>
    </ActionForm>
  );
}
