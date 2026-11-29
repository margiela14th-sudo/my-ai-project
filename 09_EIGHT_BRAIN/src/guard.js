// 取り込みガード：本人確認・同意・学校機密・個人情報
// 方針：判定できないものは「安全側」に倒す（隔離して本人が確認する）。

/** 学校機密・児童生徒の個人情報の手がかり。ヒットした発言は隔離（承認不可）。 */
export const CONFIDENTIAL_RULES = [
  { code: 'grades', label: '成績・評定', re: /(評定|通知表の|内申|成績(が|は|を)|テストの点(が|は)\d|[0-9０-９]+点(だった|でした|しか))/ },
  { code: 'personnel', label: '人事・職員会議', re: /(人事|異動の内示|職員会議で決ま|管理職から|校長から(言われ|指示))/ },
  { code: 'student_case', label: '個別の生徒指導・家庭事情', re: /(いじめ(事案|の件)|不登校の.{0,6}(さん|くん|君)|家庭の事情|虐待|通報|診断(名|を受け))/ },
  { code: 'named_student', label: '児童生徒の個人を特定する表現', re: /([A-ZＡ-Ｚ一-龥]{1,4}(さん|くん|君|ちゃん)(が|は|の|に)).{0,20}(成績|点|評定|家庭|病|休|指導|問題)/ },
  { code: 'offrecord', label: 'オフレコ発言', re: /(ここだけの話|オフレコ|外では言えない|内緒(です|だけど))/ },
];

/** 自動で伏せ字にする個人情報（発言自体は残す） */
export const PII_RULES = [
  { code: 'phone', re: /0\d{1,4}-\d{1,4}-\d{3,4}/g, mask: '［電話番号］' },
  { code: 'email', re: /[\w.+-]+@[\w-]+\.[\w.-]+/g, mask: '［メール］' },
  { code: 'address', re: /[一-龥]{2,3}(県|市|区|町)[一-龥0-9０-９]{1,10}(丁目|番地|番)/g, mask: '［住所］' },
];

export function scanConfidential(text) {
  return CONFIDENTIAL_RULES.filter((r) => r.re.test(text)).map((r) => ({ code: r.code, label: r.label }));
}

export function redactPII(text) {
  let out = text;
  const hits = [];
  for (const r of PII_RULES) {
    out = out.replace(r.re, () => {
      hits.push(r.code);
      return r.mask;
    });
  }
  return { text: out, redactions: hits };
}

/**
 * 取り込み前の宣言（アテステーション）を検証する。
 * - ownRecording: 本人が録音した（本人が話者として参加した）録音であること
 * - participantsInformed: 他の参加者に録音と利用目的を伝えていること
 * - noSchoolConfidential: 学校機密・個人情報を含まない（含む部分は削除する）ことを確認したこと
 */
export function validateAttestation(att, ownerId) {
  const errors = [];
  if (!att) errors.push('取り込みの宣言（attestation）がありません');
  else {
    if (att.ownRecording !== true) errors.push('本人の録音であることが宣言されていません（本人の録音以外は取り込めません）');
    if (att.attestedBy !== ownerId) errors.push('宣言者が録音の本人と一致しません');
    if (att.noSchoolConfidential !== true) errors.push('学校機密・個人情報を含まないことの確認がありません');
    if (typeof att.participantsInformed !== 'boolean') errors.push('他の参加者への説明の有無（participantsInformed）を指定してください');
  }
  return errors;
}
