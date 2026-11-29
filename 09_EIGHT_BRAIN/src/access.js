// アクセス制御（RBAC）
// role:
//   owner  … 録音の本人。自分のデータの閲覧・承認・公開範囲の変更・削除ができる唯一の人
//   admin  … 0→1LAB 運営。メタデータと監査ログの閲覧、削除依頼の代行のみ。原文の閲覧・承認はできない
//   member … 会員。契約した校種（plans）の、本人承認済み・会員公開の知識だけを検索できる
//   guest  … 未ログイン。何もできない

export class AccessError extends Error {
  constructor(message) {
    super(message);
    this.name = 'AccessError';
    this.status = 403;
  }
}

const PERMS = {
  owner: ['ingest', 'read_own_raw', 'analyze', 'approve', 'set_visibility', 'delete_own', 'search', 'read_audit_own'],
  admin: ['read_metadata', 'read_audit', 'delete_on_request', 'search'],
  member: ['search'],
  guest: [],
};

export function can(user, perm) {
  return !!user && (PERMS[user.role] || []).includes(perm);
}

export function assert(user, perm, msg) {
  if (!can(user, perm)) throw new AccessError(msg || `この操作（${perm}）の権限がありません`);
}

export function assertOwnerOf(user, ownerId) {
  if (!user || user.role !== 'owner' || user.id !== ownerId) throw new AccessError('本人以外は、この録音の内容を閲覧・承認できません');
}

/** 会員が検索できる校種モード */
export function allowedModes(user) {
  if (!user) return [];
  if (user.role === 'owner' || user.role === 'admin') return ['elementary', 'junior_high'];
  if (user.role === 'member') return user.plans || [];
  return [];
}

/**
 * 会員向けの知識検索に載せてよいか（唯一の判定点）。
 * 本人の発言 かつ 本人が承認 かつ 会員公開 かつ 隔離されていない もののみ。
 */
export function isMemberVisible(item) {
  return item.approval === 'approved' && item.visibility === 'members' && item.status !== 'quarantined' && item.status !== 'deleted' && (item.speakerType ?? 'self') === 'self';
}
