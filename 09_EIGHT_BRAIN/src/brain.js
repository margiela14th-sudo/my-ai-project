// EIGHT BRAIN 本体
// 録音取込 → 分析（Clone AI）→ 検証（Critic AI）→ 本人承認 → 知識検索 → 回答
// を一つにまとめる。すべての操作は user を受け取り、access.js で権限を確認する。

import { newId, nowIso, addSeconds, formatOffset, toJst, MODES, MODE_LABEL, deepClone } from './util.js';
import { scanConfidential, redactPII, validateAttestation } from './guard.js';
import { parseTranscript, parseSummary } from './ingest/plaud.js';
import { extractInsightsLocal, extractStyle, CATEGORIES } from './clone.js';
import { critique, verifySummary } from './critic.js';
import { assert, assertOwnerOf, allowedModes, isMemberVisible, AccessError, can } from './access.js';
import { Index } from './search.js';

export class ValidationError extends Error {
  constructor(message, details) {
    const list = Array.isArray(details) && details.every((d) => typeof d === 'string') ? details : null;
    super(list ? `${message}：${list.join('／')}` : message);
    this.name = 'ValidationError';
    this.status = 400;
    this.details = details;
  }
}

const EMPTY = () => ({ users: [], recordings: [], utterances: [], insights: [], external: [], audit: [] });

const STOP = /(について|に関して|教えてください|教えて|ください|ですか|ますか|でしょうか|どのように|どんな|どう|何を|なにを|ありますか|していますか|考えていますか|先生|本人|の考え|考え方|工夫|？|\?)/g;

export class EightBrain {
  /**
   * @param {object} opts
   * @param {object} [opts.state] 保存済みの状態
   * @param {function} [opts.onChange] 状態が変わったときに呼ばれる（永続化用）
   * @param {object} [opts.llm] LLMエンジン（extractInsights / suggest）。省略時はオフラインの規則エンジン
   * @param {function} [opts.clock] テスト用の時計
   */
  constructor({ state, onChange, llm, clock } = {}) {
    this.s = state ? deepClone(state) : EMPTY();
    this.onChange = onChange || (() => {});
    this.llm = llm || null;
    this.clock = clock;
  }

  // ---------- 利用者 ----------
  addUser(u) {
    if (!['owner', 'admin', 'member', 'guest'].includes(u.role)) throw new ValidationError('role が不正です');
    if (u.role === 'member' && !(u.plans || []).every((p) => MODES.includes(p))) throw new ValidationError('plans は elementary / junior_high');
    this.s.users = this.s.users.filter((x) => x.id !== u.id).concat([{ ...u }]);
    this._save();
    return u;
  }
  user(id) {
    return this.s.users.find((u) => u.id === id) || { id: 'guest', role: 'guest' };
  }

  // ---------- 1. 録音取込 ----------
  /**
   * PLAUD の公式エクスポートを取り込む。
   * @param {object} user
   * @param {object} input { manifest, transcript, summary }
   *   manifest: { recordingId, ownerId, title, recordedAt, schoolLevel, source, speakers: { "Speaker 1": {type:'self'} , ... }, attestation }
   */
  ingestPlaudExport(user, { manifest, transcript, summary }) {
    assert(user, 'ingest', '録音の取り込みは本人（owner）だけができます');
    const m = manifest || {};
    if (m.ownerId !== user.id) throw new AccessError('他の人の録音は取り込めません（manifest.ownerId が本人と一致しません）');
    const attErr = validateAttestation(m.attestation, user.id);
    if (attErr.length) throw new ValidationError('取り込みの条件を満たしていません', attErr);
    for (const k of ['recordingId', 'recordedAt', 'schoolLevel']) if (!m[k]) throw new ValidationError(`manifest.${k} がありません`);
    if (!['elementary', 'junior_high', 'common'].includes(m.schoolLevel)) throw new ValidationError('schoolLevel は elementary / junior_high / common');
    if (Number.isNaN(Date.parse(m.recordedAt))) throw new ValidationError('recordedAt は ISO 8601 の日時で指定してください');
    if (this.s.recordings.some((r) => r.id === m.recordingId)) throw new ValidationError(`録音ID ${m.recordingId} は取り込み済みです`);

    const { segments, errors } = parseTranscript(transcript || '');
    if (segments.length === 0) throw new ValidationError('文字起こしから発言を読み取れませんでした', errors);
    const speakers = m.speakers || {};
    const unknown = [...new Set(segments.map((s) => s.speakerLabel))].filter((l) => !speakers[l]);
    if (!segments.some((s) => speakers[s.speakerLabel]?.type === 'self')) {
      throw new ValidationError('本人（type: self）の発言が含まれていません。本人の録音以外は取り込めません');
    }

    const informed = m.attestation.participantsInformed === true;
    const utterances = segments.map((seg, i) => {
      const map = speakers[seg.speakerLabel];
      const speakerType = map?.type === 'self' ? 'self' : 'other'; // 対応づけのない話者は他者扱い（安全側）
      const conf = scanConfidential(seg.text);
      const { text, redactions } = redactPII(seg.text);
      const quarantined = conf.length > 0;
      // 他者の発言：参加者への説明が無ければ原文を保存しない。説明済みでも会員には公開しない
      const keepText = !quarantined && (speakerType === 'self' || informed);
      return {
        id: `${m.recordingId}-U${String(i + 1).padStart(3, '0')}`,
        recordingId: m.recordingId,
        ownerId: user.id,
        seq: i + 1,
        offset: formatOffset(seg.offsetSec ?? 0),
        recordedAt: addSeconds(m.recordedAt, seg.offsetSec ?? 0),
        speakerLabel: seg.speakerLabel,
        speakerType,
        speakerName: speakerType === 'self' ? '本人' : map?.name || '他者',
        original: keepText ? text : null, // 原文（個人情報のみ伏せ字）
        text: keepText ? text : '',
        textAvailable: keepText,
        redactions,
        flags: conf,
        status: quarantined ? 'quarantined' : 'active',
        approval: 'pending',
        visibility: 'private',
        schoolLevel: m.schoolLevel,
      };
    });

    const summaryItems = parseSummary(summary);
    const rec = {
      id: m.recordingId,
      ownerId: user.id,
      title: m.title || '',
      recordedAt: new Date(m.recordedAt).toISOString(),
      schoolLevel: m.schoolLevel,
      source: m.source || { type: 'plaud_export' },
      attestation: { ...m.attestation },
      importedAt: nowIso(this.clock),
      parseErrors: errors,
      unmappedSpeakers: unknown,
      summary: { origin: 'plaud_ai_summary', items: verifySummary(summaryItems, utterances) },
    };
    this.s.recordings.push(rec);
    this.s.utterances.push(...utterances);
    this._audit(user, 'ingest', rec.id, {
      utterances: utterances.length,
      quarantined: utterances.filter((u) => u.status === 'quarantined').length,
      otherSpeakers: utterances.filter((u) => u.speakerType === 'other').length,
    });
    this._save();
    return this._recordingReport(rec);
  }

  _recordingReport(rec) {
    const us = this.s.utterances.filter((u) => u.recordingId === rec.id);
    return {
      recordingId: rec.id,
      utterances: us.length,
      self: us.filter((u) => u.speakerType === 'self').length,
      other: us.filter((u) => u.speakerType === 'other').length,
      quarantined: us.filter((u) => u.status === 'quarantined').map((u) => ({ id: u.id, reasons: u.flags.map((f) => f.label) })),
      redacted: us.filter((u) => u.redactions.length).map((u) => u.id),
      unmappedSpeakers: rec.unmappedSpeakers,
      parseErrors: rec.parseErrors,
      summaryCheck: rec.summary.items,
    };
  }

  // ---------- 2. 分析（Clone AI）＋検証（Critic AI） ----------
  async analyze(user) {
    assert(user, 'analyze', '分析は本人だけが実行できます');
    const mine = this.s.utterances.filter((u) => u.ownerId === user.id);
    const usable = mine.filter((u) => u.speakerType === 'self' && u.status === 'active' && u.approval !== 'rejected' && u.textAvailable);

    let candidates;
    if (this.llm?.extractInsights) {
      candidates = await this.llm.extractInsights(usable);
      // LLMの出力は根拠IDを必ず実在の本人発言に限定する（作り話の根拠を捨てる）
      const ok = new Set(usable.map((u) => u.id));
      candidates = candidates.filter((c) => CATEGORIES[c.category] && c.evidence?.length && c.evidence.every((id) => ok.has(id)));
    } else {
      candidates = extractInsightsLocal(usable).filter((c) => c.category !== 'style');
    }
    // 発信の特徴は、本人が承認した発言だけから集計する（未承認の発言の統計を公開しない）
    const style = extractStyle(usable.filter((u) => u.approval === 'approved'));
    if (style) candidates.push(style);

    const existing = this.s.insights.filter((i) => i.ownerId === user.id);
    const key = (c) => `${c.category}|${c.statement}`;
    const byKey = new Map(existing.map((i) => [key(i), i]));
    let added = 0;
    for (const c of candidates) {
      if (c.category === 'style') {
        // 発信の特徴は1件だけ持ち、作り直す（内容が変われば承認をやり直す）
        const old = existing.find((i) => i.category === 'style');
        if (old) {
          if (old.statement !== c.statement) Object.assign(old, c, { approval: 'pending', visibility: 'private' });
          continue;
        }
      } else if (byKey.has(key(c))) continue;
      this.s.insights.push({ id: newId('INS'), ownerId: user.id, ...c, approval: 'pending', visibility: 'private', createdAt: nowIso(this.clock) });
      added++;
    }
    this._recritique(user.id);
    this._audit(user, 'analyze', user.id, { candidates: candidates.length, added });
    this._save();
    return { added, total: this.s.insights.filter((i) => i.ownerId === user.id).length };
  }

  _recritique(ownerId) {
    const utterances = this.s.utterances.filter((u) => u.ownerId === ownerId);
    const insights = this.s.insights.filter((i) => i.ownerId === ownerId);
    for (const ins of insights) ins.critic = critique(ins, { utterances, insights, now: nowIso(this.clock) });
  }

  // ---------- 3. 承認 ----------
  /** 本人の確認画面用：自分の発言・抽出結果・Critic の検証結果 */
  review(user) {
    assert(user, 'read_own_raw', '確認画面は本人だけが開けます');
    return {
      recordings: this.s.recordings.filter((r) => r.ownerId === user.id),
      utterances: this.s.utterances.filter((u) => u.ownerId === user.id),
      insights: this.s.insights.filter((i) => i.ownerId === user.id),
    };
  }

  /**
   * @param {object} p { kind: 'utterance'|'insight', id, decision: 'approved'|'rejected'|'pending', visibility?: 'members'|'private', acknowledge?: boolean }
   */
  approve(user, { kind, id, decision, visibility = 'members', acknowledge = false }) {
    assert(user, 'approve', '承認できるのは本人だけです（運営も代理承認できません）');
    if (!['approved', 'rejected', 'pending'].includes(decision)) throw new ValidationError('decision が不正です');
    if (!['members', 'private'].includes(visibility)) throw new ValidationError('visibility は members / private');
    const list = kind === 'utterance' ? this.s.utterances : kind === 'insight' ? this.s.insights : null;
    if (!list) throw new ValidationError('kind は utterance / insight');
    const item = list.find((x) => x.id === id);
    if (!item) throw new ValidationError(`${id} が見つかりません`);
    assertOwnerOf(user, item.ownerId);

    if (decision === 'approved') {
      if (kind === 'utterance') {
        if (item.status === 'quarantined') throw new ValidationError('学校機密・個人情報の可能性がある発言は承認できません。削除してください', item.flags);
        if (item.speakerType !== 'self') throw new ValidationError('他者の発言は承認・公開できません');
      } else {
        const byId = new Map(this.s.utterances.map((u) => [u.id, u]));
        const notReady = item.evidence.filter((eid) => byId.get(eid)?.approval !== 'approved');
        if (notReady.length) throw new ValidationError('根拠の発言がまだ承認されていません。先に発言を承認してください', notReady);
        if (item.critic?.verdict === 'reject') throw new ValidationError('Critic AI が根拠不備と判定した項目は承認できません', item.critic.issues);
        if (item.critic?.verdict === 'contested' && !acknowledge) throw new ValidationError('矛盾の指摘があります。内容を確認したうえで acknowledge: true を付けて承認してください', item.critic.issues);
      }
    }
    item.approval = decision;
    item.visibility = decision === 'approved' ? visibility : 'private';
    item.approvedBy = decision === 'approved' ? user.id : null;
    item.approvedAt = decision === 'approved' ? nowIso(this.clock) : null;

    // 発言の承認を取り消したら、それを根拠にする抽出結果も公開をやめる
    if (kind === 'utterance' && decision !== 'approved') {
      for (const ins of this.s.insights) {
        if (ins.evidence.includes(id) && ins.approval === 'approved') {
          ins.approval = 'pending';
          ins.visibility = 'private';
        }
      }
    }
    this._audit(user, `approve:${decision}`, id, { kind, visibility: item.visibility });
    this._save();
    return { id, approval: item.approval, visibility: item.visibility };
  }

  // ---------- 4. 削除 ----------
  deleteRecording(user, recordingId, { reason = '' } = {}) {
    const rec = this.s.recordings.find((r) => r.id === recordingId);
    if (!rec) throw new ValidationError(`録音 ${recordingId} が見つかりません`);
    this._assertCanDelete(user, rec.ownerId);
    const uids = new Set(this.s.utterances.filter((u) => u.recordingId === recordingId).map((u) => u.id));
    this.s.utterances = this.s.utterances.filter((u) => u.recordingId !== recordingId);
    this.s.recordings = this.s.recordings.filter((r) => r.id !== recordingId);
    const affected = this._dropEvidence(uids, rec.ownerId);
    this._audit(user, 'delete:recording', recordingId, { utterances: uids.size, insightsRemoved: affected.removed, insightsReset: affected.reset, reason });
    this._save();
    return { deletedUtterances: uids.size, ...affected };
  }

  deleteUtterance(user, utteranceId, { reason = '' } = {}) {
    const u = this.s.utterances.find((x) => x.id === utteranceId);
    if (!u) throw new ValidationError(`発言 ${utteranceId} が見つかりません`);
    this._assertCanDelete(user, u.ownerId);
    this.s.utterances = this.s.utterances.filter((x) => x.id !== utteranceId);
    const affected = this._dropEvidence(new Set([utteranceId]), u.ownerId);
    this._audit(user, 'delete:utterance', utteranceId, { ...affected, reason });
    this._save();
    return affected;
  }

  deleteInsight(user, insightId) {
    const ins = this.s.insights.find((x) => x.id === insightId);
    if (!ins) throw new ValidationError(`${insightId} が見つかりません`);
    this._assertCanDelete(user, ins.ownerId);
    this.s.insights = this.s.insights.filter((x) => x.id !== insightId);
    this._audit(user, 'delete:insight', insightId, {});
    this._save();
    return { deleted: insightId };
  }

  /** 本人のデータをすべて削除（退会・同意撤回） */
  deleteAllOwnerData(user, ownerId, { reason = '' } = {}) {
    this._assertCanDelete(user, ownerId);
    const counts = {
      recordings: this.s.recordings.filter((r) => r.ownerId === ownerId).length,
      utterances: this.s.utterances.filter((u) => u.ownerId === ownerId).length,
      insights: this.s.insights.filter((i) => i.ownerId === ownerId).length,
    };
    this.s.recordings = this.s.recordings.filter((r) => r.ownerId !== ownerId);
    this.s.utterances = this.s.utterances.filter((u) => u.ownerId !== ownerId);
    this.s.insights = this.s.insights.filter((i) => i.ownerId !== ownerId);
    this._audit(user, 'delete:all', ownerId, { ...counts, reason });
    this._save();
    return counts;
  }

  _assertCanDelete(user, ownerId) {
    if (user?.role === 'owner' && user.id === ownerId) return;
    if (can(user, 'delete_on_request')) return; // 運営は本人の依頼による代行のみ（監査ログに残る）
    throw new AccessError('削除できるのは本人（または本人の依頼を受けた運営）だけです');
  }

  /** 根拠の発言が消えたら、抽出結果から根拠を外す。根拠ゼロなら削除、残れば承認をやり直す */
  _dropEvidence(uids, ownerId) {
    let removed = 0;
    let reset = 0;
    this.s.insights = this.s.insights.filter((ins) => {
      if (!ins.evidence.some((e) => uids.has(e))) return true;
      ins.evidence = ins.evidence.filter((e) => !uids.has(e));
      if (ins.evidence.length === 0) {
        removed++;
        return false;
      }
      ins.approval = 'pending';
      ins.visibility = 'private';
      reset++;
      return true;
    });
    this._recritique(ownerId);
    return { removed, reset };
  }

  // ---------- 外部資料（運営が登録。出典を必須にする） ----------
  addExternalSource(user, doc) {
    if (!(user?.role === 'admin' || user?.role === 'owner')) throw new AccessError('外部資料の登録は運営または本人だけです');
    for (const k of ['title', 'publisher', 'year', 'text', 'schoolLevel']) if (!doc[k]) throw new ValidationError(`外部資料の ${k} がありません（出典を必ず付けます）`);
    const d = { id: doc.id || newId('EXT'), url: '', ...doc, addedBy: user.id };
    this.s.external = this.s.external.filter((x) => x.id !== d.id).concat([d]);
    this._save();
    return d;
  }

  // ---------- 5. 知識検索 ----------
  _checkMode(user, mode) {
    if (!MODES.includes(mode)) throw new ValidationError('mode は elementary（小学校）/ junior_high（中学校）');
    assert(user, 'search', 'ログインが必要です');
    if (!allowedModes(user).includes(mode)) throw new AccessError(`${MODE_LABEL[mode]}モードはご契約の範囲外です`);
  }

  /** 会員に見せてよい知識だけで索引をつくる（承認済み・会員公開・本人の発言のみ） */
  _knowledgeIndex(mode) {
    const levelOk = (l) => l === mode || l === 'common';
    const ub = new Map(this.s.utterances.map((u) => [u.id, u]));
    const docs = [];
    for (const u of this.s.utterances) {
      if (!isMemberVisible(u) || !levelOk(u.schoolLevel)) continue;
      docs.push({ kind: 'utterance', id: u.id, searchText: u.original, item: u });
    }
    for (const i of this.s.insights) {
      if (!isMemberVisible(i) || !levelOk(i.schoolLevel)) continue;
      const ev = i.evidence.map((e) => ub.get(e)).filter((u) => u && isMemberVisible(u));
      if (ev.length !== i.evidence.length) continue; // 根拠が1つでも非公開なら出さない
      const text = i.category === 'style' ? `${CATEGORIES.style} 話し方 伝え方 発信 ${i.statement}` : `${CATEGORIES[i.category]} ${i.statement}`;
      docs.push({ kind: 'insight', id: i.id, searchText: text, item: i, evidence: ev });
    }
    return new Index(docs);
  }

  search(user, query, { mode, limit = 5 } = {}) {
    this._checkMode(user, mode);
    const q = cleanQuery(query);
    const index = this._knowledgeIndex(mode);
    const self = index.search(q, { limit });
    const ext = new Index(this.s.external.filter((d) => d.schoolLevel === mode || d.schoolLevel === 'common').map((d) => ({ kind: 'external', id: d.id, searchText: `${d.title} ${d.text}`, item: d }))).search(q, { limit: 3, minScore: 0.15 });
    return { self, external: ext, index };
  }

  // ---------- 6. 回答（本人の実践／外部資料／AIの提案 を分けて返す） ----------
  async answer(user, question, { mode } = {}) {
    const { self, external, index } = this.search(user, question, { mode });
    const shown = new Set();
    const selfPractice = [];
    // 発言が当たったときは、その発言を根拠にする（公開済みの）抽出結果に引き上げて、分類つきで示す
    const lifted = [];
    for (const r of self) {
      if (r.doc.kind !== 'utterance') continue;
      for (const d of index.docs) {
        if (d.kind === 'insight' && d.item.category !== 'style' && d.item.evidence.includes(r.doc.id) && !self.some((x) => x.doc === d) && !lifted.some((x) => x.doc === d)) {
          lifted.push({ doc: d, score: r.score });
        }
      }
    }
    const hits = [...self, ...lifted].sort((a, b) => b.score - a.score);
    for (const r of hits) {
      const d = r.doc;
      if (d.kind === 'insight') {
        d.evidence.forEach((u) => shown.add(u.id));
        selfPractice.push({
          type: 'insight',
          category: CATEGORIES[d.item.category],
          statement: d.item.statement,
          critic: d.item.critic?.verdict,
          citations: (d.item.category === 'style' ? d.evidence.slice(0, 3) : d.evidence).map(cite),
          citationCount: d.evidence.length,
          score: round(r.score),
        });
      }
    }
    for (const r of hits) {
      const d = r.doc;
      if (d.kind === 'utterance' && !shown.has(d.id)) {
        shown.add(d.id);
        selfPractice.push({ type: 'utterance', statement: d.item.original, citations: [cite(d.item)], score: round(r.score) });
      }
    }
    const externalItems = external.map((r) => ({
      id: r.doc.item.id,
      title: r.doc.item.title,
      publisher: r.doc.item.publisher,
      year: r.doc.item.year,
      url: r.doc.item.url,
      excerpt: r.doc.item.text.slice(0, 120),
      score: round(r.score),
    }));

    const ctx = { question, mode, modeLabel: MODE_LABEL[mode], learner: mode === 'elementary' ? '児童' : '生徒', selfPractice, external: externalItems };
    const suggestion = this.llm?.suggest ? await this.llm.suggest(ctx) : localSuggestion(ctx);

    const res = {
      mode,
      modeLabel: MODE_LABEL[mode],
      question,
      selfPractice,
      selfPracticeNote: selfPractice.length ? '本人が承認した録音の発言と、その発言に基づく抽出結果です。' : '本人が承認した録音の中に、この質問に当たる実践は見つかりませんでした。',
      external: externalItems,
      aiSuggestion: {
        text: suggestion,
        note: 'AIによる提案です。本人の発言・実践ではありません。授業や学級の状況に合わせて判断してください。',
      },
    };
    this._audit(user, 'answer', mode, { selfHits: selfPractice.length, externalHits: externalItems.length });
    return res;
  }

  // ---------- 監査ログ・メタデータ ----------
  auditLog(user) {
    if (can(user, 'read_audit')) return this.s.audit;
    if (can(user, 'read_audit_own')) return this.s.audit.filter((a) => a.ownerId === user.id || a.actor === user.id);
    throw new AccessError('監査ログを見る権限がありません');
  }

  /** 運営向け：原文を含まないメタデータ */
  metadata(user) {
    assert(user, 'read_metadata', '運営だけが見られます');
    return this.s.recordings.map((r) => {
      const us = this.s.utterances.filter((u) => u.recordingId === r.id);
      return {
        recordingId: r.id,
        ownerId: r.ownerId,
        recordedAt: r.recordedAt,
        schoolLevel: r.schoolLevel,
        utterances: us.length,
        approved: us.filter((u) => u.approval === 'approved').length,
        quarantined: us.filter((u) => u.status === 'quarantined').length,
      };
    });
  }

  _audit(user, action, target, detail) {
    const ownerId = this.s.recordings.find((r) => r.id === target)?.ownerId || this.s.utterances.find((u) => u.id === target)?.ownerId || this.s.insights.find((i) => i.id === target)?.ownerId || (user?.role === 'owner' ? user.id : null);
    this.s.audit.push({ at: nowIso(this.clock), actor: user?.id ?? 'guest', role: user?.role ?? 'guest', action, target, ownerId, detail }); // 本文は記録しない
  }

  _save() {
    this.onChange(this.s);
  }

  snapshot() {
    return deepClone(this.s);
  }
}

function cite(u) {
  return {
    recordingId: u.recordingId,
    utteranceId: u.id,
    recordedAt: toJst(u.recordedAt),
    offset: u.offset,
    schoolLevel: MODE_LABEL[u.schoolLevel],
    original: u.original,
  };
}

function round(x) {
  return Math.round(x * 1000) / 1000;
}

export function cleanQuery(q) {
  const c = String(q).replace(STOP, ' ').trim();
  return c.length >= 2 ? c : String(q);
}

/** オフライン用のAI提案（定型）。本人の発言を言い換えて本人の考えとして示すことはしない */
function localSuggestion({ modeLabel, learner, selfPractice, external }) {
  const lines = [];
  if (selfPractice.length) {
    lines.push(`上の「本人の実践」を${modeLabel}の${learner}の実態に合わせて試す場合、まず1時間・1単元など小さな範囲で行い、${learner}の様子を記録して振り返ることを提案します。`);
  } else {
    lines.push(`本人の承認済みの実践が無いため、一般的な進め方として提案します。${modeLabel}の${learner}の実態を確かめてから、小さく試して振り返ってください。`);
  }
  if (external.length) lines.push(`「外部資料」の${external.map((e) => `『${e.title}』`).join('、')}も確認してください。`);
  return lines.join('');
}
