// 知識検索：文字バイグラムの TF-IDF（外部依存なし）。
// 索引に入れるのは isMemberVisible を満たす項目だけ。毎回つくり直すので、承認取り消し・削除は即時に反映される。

import { bigrams } from './util.js';

export class Index {
  constructor(docs) {
    this.docs = docs.map((d) => ({ ...d, _tf: tf(bigrams(d.searchText)) }));
    const df = new Map();
    for (const d of this.docs) for (const g of d._tf.keys()) df.set(g, (df.get(g) || 0) + 1);
    const N = this.docs.length || 1;
    this.idf = new Map([...df].map(([g, n]) => [g, Math.log(1 + N / n)]));
  }

  search(query, { filter = () => true, limit = 5, minScore = 0.12, minCoverage = 0.3 } = {}) {
    // ひらがなだけのバイグラム（「てい」「ます」など文末・助詞）は、内容語があるときは使わない
    let grams = bigrams(query);
    const content = grams.filter((g) => !/^[\u3041-\u309f]+$/.test(g));
    if (content.length) grams = content;
    const q = tf(grams);
    // 被覆率は、ひらがなを含まない「強い」バイグラム（板書・構成・誤答など）で数える
    const strongAll = [...q.keys()].filter((g) => !/[\u3041-\u309f]/.test(g));
    const strong = strongAll.length ? strongAll : [...q.keys()];
    const qn = norm(q, this.idf);
    if (!qn) return [];
    return this.docs
      .filter(filter)
      .map((d) => {
        let dot = 0;
        for (const [g, c] of q) if (d._tf.has(g)) dot += c * d._tf.get(g) * (this.idf.get(g) || 0) ** 2;
        const s = dot / (qn * (norm(d._tf, this.idf) || 1));
        // 質問の語のうち、文書に含まれる割合（「指導」だけ一致、のような偶然の一致を除く）
        let hit = 0;
        for (const g of strong) if (d._tf.has(g)) hit++;
        return { doc: d, score: s, coverage: hit / strong.length };
      })
      .filter((r) => r.score >= minScore && r.coverage >= minCoverage)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);
  }
}

function tf(grams) {
  const m = new Map();
  for (const g of grams) m.set(g, (m.get(g) || 0) + 1);
  return m;
}
function norm(m, idf) {
  let s = 0;
  for (const [g, c] of m) s += (c * (idf.get(g) || 0)) ** 2;
  return Math.sqrt(s);
}
