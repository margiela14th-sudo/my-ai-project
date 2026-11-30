'use strict';
const test = require('node:test');
const assert = require('node:assert');
const T = require('../../js/templates.js');
const L = require('../../js/timeline.js');

const CAPS = ['一人ひとりが、物語の主人公。', '何気ない毎日も、大切な思い出。', 'ありがとう、2学期。'];

test('15種類の行事テンプレートと5種類のデザインがある', () => {
  assert.strictEqual(T.OCCASIONS.length, 15);
  assert.strictEqual(new Set(T.OCCASIONS.map(o => o.id)).size, 15);
  assert.strictEqual(T.DESIGNS.length, 5);
  for (const o of T.OCCASIONS) {
    assert.ok(o.titles.length >= 1, o.id);
    assert.ok(T.DESIGNS.some(d => d.id === o.design), o.id + ' のおすすめデザイン');
  }
});

test('年度の表示（4月はじまり）', () => {
  assert.strictEqual(T.schoolYearLabel(new Date(2026, 10, 30)), '令和8年度');
  assert.strictEqual(T.schoolYearLabel(new Date(2027, 2, 31)), '令和8年度');
  assert.strictEqual(T.schoolYearLabel(new Date(2027, 3, 1)), '令和9年度');
});

for (const d of T.DESIGNS) {
  test(`[${d.id}] 指定した長さちょうどになり、すべての写真を順番どおり1回ずつ使う`, () => {
    for (const n of [1, 3, 10, 30, 50, 100]) {
      for (const dur of [30, 60, 120, 180, 300]) {
        for (const [op, en] of [[true, true], [false, false], [true, false]]) {
          const tl = L.build({ count: n, design: d, duration: dur, opening: op, ending: en, captions: CAPS });
          assert.ok(Math.abs(tl.duration - dur) < 1e-6, `${n}枚 ${dur}秒 → ${tl.duration}`);
          const used = tl.segments.flatMap(s => s.photos || []);
          assert.deepStrictEqual(used, [...Array(n).keys()], `${n}枚 ${dur}秒`);
          tl.segments.forEach(s => { if (s.photos) assert.ok(s.photos.length >= 1 && s.photos.length <= 4); });
          tl.segments.forEach(s => assert.ok(s.dur > 0));
        }
      }
    }
  });

  test(`[${d.id}] おまかせは5分以内で、写真が見える長さを確保する`, () => {
    for (const n of [1, 5, 20, 60, 100]) {
      const tl = L.build({ count: n, design: d, duration: 'auto', opening: true, ending: true, captions: CAPS });
      assert.ok(tl.duration <= L.MAX_AUTO + 1e-6 && tl.duration >= 10, `${n}枚 → ${tl.duration}`);
      assert.strictEqual(tl.segments.flatMap(s => s.photos || []).length, n);
      if (n <= 40) assert.ok(tl.stats.visiblePerSlot >= d.timing.minSingle * 0.99, `${n}枚 ${tl.stats.visiblePerSlot}`);
    }
  });
}

test('写真が多すぎて短いときは警告し、長い時間を提案する（写真は削除しない）', () => {
  const tl = L.build({ count: 100, design: T.getDesign('emotional'), duration: 30, opening: true, ending: true, captions: [] });
  const w = tl.warnings.find(x => x.code === 'too-short');
  assert.ok(w, '警告が出る');
  assert.ok(w.suggest >= 60);
  assert.strictEqual(tl.segments.flatMap(s => s.photos || []).length, 100);
  // 提案された長さにすると警告が消える
  const tl2 = L.build({ count: 100, design: T.getDesign('emotional'), duration: w.suggest, opening: true, ending: true, captions: [] });
  assert.ok(!tl2.warnings.some(x => x.code === 'too-short'), '提案どおりなら警告なし');
});

test('写真が少なく長すぎるときは「おまかせ」を提案する', () => {
  const tl = L.build({ count: 3, design: T.getDesign('simple'), duration: 300, opening: true, ending: true, captions: [] });
  assert.ok(tl.warnings.some(x => x.code === 'too-long' && x.suggest === 'auto'));
});

test('写真が足りないときは複数枚の同時表示を使う', () => {
  const tl = L.build({ count: 50, design: T.getDesign('fresh'), duration: 60, opening: true, ending: true, captions: [] });
  assert.ok(tl.stats.multiSlots > 0);
  assert.ok(tl.warnings.some(x => x.code === 'grouped'));
});

test('ポップは2〜4枚ずつ表示する', () => {
  const tl = L.build({ count: 12, design: T.getDesign('pop'), duration: 'auto', opening: true, ending: true, captions: [] });
  tl.segments.filter(s => s.type === 'slide').forEach(s => assert.ok(s.photos.length >= 2 && s.photos.length <= 4));
});

test('映画予告編はテロップを字幕カードとして挟む／他は写真の上に重ねる', () => {
  const tr = L.build({ count: 20, design: T.getDesign('trailer'), duration: 120, opening: true, ending: true, captions: CAPS });
  assert.strictEqual(tr.segments.filter(s => s.type === 'card').length, 3);
  const em = L.build({ count: 20, design: T.getDesign('emotional'), duration: 120, opening: true, ending: true, captions: CAPS });
  assert.strictEqual(em.segments.filter(s => s.caption).length, 3);
  const none = L.build({ count: 20, design: T.getDesign('emotional'), duration: 120, opening: true, ending: true, captions: [] });
  assert.strictEqual(none.segments.filter(s => s.caption).length, 0);
});

test('オープニング・エンディングなしの構成', () => {
  const tl = L.build({ count: 5, design: T.getDesign('simple'), duration: 60, opening: false, ending: false, captions: [] });
  assert.ok(tl.segments.every(s => s.type === 'slide'));
  assert.strictEqual(tl.segments[0].start, 0);
});

test('activeAt は切り替え中に2つの場面を返す', () => {
  const tl = L.build({ count: 3, design: T.getDesign('emotional'), duration: 30, opening: true, ending: true, captions: [] });
  const b = tl.segments[1];
  assert.strictEqual(L.activeAt(tl, b.start + 0.1).length, 2);
  assert.strictEqual(L.activeAt(tl, b.start + b.trIn + 0.1).length, 1);
  assert.strictEqual(L.activeAt(tl, tl.duration + 5).length, 1);
});

test('distribute は均等に分け、合計が一致する', () => {
  for (const [n, s] of [[10, 3], [100, 25], [7, 7], [30, 12]]) {
    const d = L.distribute(n, s);
    assert.strictEqual(d.length, s);
    assert.strictEqual(d.reduce((a, b) => a + b, 0), n);
    assert.ok(Math.max(...d) - Math.min(...d) <= 1);
  }
});

test('時間の表示（繰り上がり）', () => {
  assert.strictEqual(L.fmt(119.6), '2分');
  assert.strictEqual(L.fmt(59.6), '1分');
  assert.strictEqual(L.fmt(90), '1分30秒');
  assert.strictEqual(L.fmt(12.2), '12秒');
});
