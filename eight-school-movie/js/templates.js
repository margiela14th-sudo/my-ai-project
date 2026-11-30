/*
 * templates.js — 学校行事テンプレート（原稿データ）とデザイン定義
 * 15種類の行事は「原稿データの切り替え」だけで実現する（動画処理エンジンは共通）。
 * テンプレートを増やすときは OCCASIONS に1件追加するだけでよい。
 *
 * 注意：写真の内容は解析していないため、写真に写っている出来事を断定する文は入れない。
 */
(function (root) {
  'use strict';

  // ───────── 15種類の学校行事テンプレート ─────────
  // titles / subtitles / captions / endings は候補（先生が選んだり、自由に書き換えたりできる）
  const OCCASIONS = [
    {
      id: 'term1', label: '1学期の振り返り', group: '学期・年間', event: '1学期', design: 'fresh', duration: 120,
      titles: ['私たちの、1学期。', '僕たちの、1学期。', 'はじまりの季節。'],
      subtitles: ['一人ひとりが、物語の主人公。', '新しい仲間と、新しい毎日。'],
      captions: ['何気ない毎日も、大切な思い出。', '一人ひとりが、物語の主人公。', '少しずつ、仲間になっていく。', '一歩ずつ、前へ。'],
      endings: ['ありがとう、1学期。\n次の物語は、2学期へ。', 'ありがとう、1学期。']
    },
    {
      id: 'term2', label: '2学期の振り返り', group: '学期・年間', event: '2学期', design: 'emotional', duration: 120,
      titles: ['僕たちの、2学期。', '私たちの、2学期。', '仲間と駆け抜けた、2学期。'],
      subtitles: ['一人ひとりが、物語の主人公。', '何気ない毎日も、大切な思い出。'],
      captions: ['一人ひとりが、物語の主人公。', '何気ない毎日も、大切な思い出。', '仲間とともに、全力で。', 'ありがとう、2学期。'],
      endings: ['ありがとう、2学期。\n次の物語は、3学期へ。', 'ありがとう、2学期。']
    },
    {
      id: 'term3', label: '3学期の振り返り', group: '学期・年間', event: '3学期', design: 'emotional', duration: 120,
      titles: ['私たちの、3学期。', '僕たちの、3学期。', 'このクラスの、最後の季節。'],
      subtitles: ['一人ひとりが、物語の主人公。', '何気ない毎日も、大切な思い出。'],
      captions: ['何気ない毎日も、大切な思い出。', '一人ひとりが、物語の主人公。', 'このクラスで、よかった。'],
      endings: ['ありがとう、3学期。\n次の物語は、新しい学年へ。', 'ありがとう、このクラス。']
    },
    {
      id: 'year', label: '年間の振り返り', group: '学期・年間', event: '1年間のあゆみ', design: 'emotional', duration: 180,
      titles: ['私たちの一年。', '僕たちの一年。', 'ともに歩んだ、この一年。'],
      subtitles: ['春から冬へ、ともに過ごした日々。', '一人ひとりが、物語の主人公。'],
      captions: ['春。新しい出会い。', '夏。仲間とともに。', '秋。全力で。', '冬。それぞれの成長。', '何気ない毎日も、大切な思い出。'],
      endings: ['ありがとう、この一年。\nこのクラスで、よかった。', 'ありがとう、この一年。']
    },
    {
      id: 'sports', label: '体育祭・運動会', group: '学校行事', event: '体育祭', design: 'fresh', duration: 120,
      titles: ['全力の、その先へ。', '仲間とともに、全力で。', '心をひとつに。'],
      subtitles: ['仲間とともに、全力で。', '最後まで、諦めなかった。'],
      captions: ['仲間とともに、全力で。', '最後まで、諦めなかった。', '心をひとつに。', 'この瞬間を、忘れない。'],
      endings: ['最高の仲間と、最高の一日。', 'ありがとう、みんな。']
    },
    {
      id: 'culture', label: '文化祭・学習発表会', group: '学校行事', event: '文化祭', design: 'pop', duration: 120,
      titles: ['想いを、カタチに。', 'みんなでつくった、特別な舞台。'],
      subtitles: ['一人ひとりの力が、ひとつに。', 'みんなでつくった、特別な時間。'],
      captions: ['準備の時間も、大切な思い出。', '一人ひとりの力が、ひとつに。', 'それぞれの役割で、輝いた。'],
      endings: ['最高の舞台を、ありがとう。', 'ありがとう、みんな。']
    },
    {
      id: 'chorus', label: '合唱コンクール', group: '学校行事', event: '合唱コンクール', design: 'emotional', duration: 120,
      titles: ['響け、私たちの歌。', 'ひとつの声に、心を重ねて。'],
      subtitles: ['ひとつの声に、心を重ねて。', '声を重ねて、心を重ねて。'],
      captions: ['声を重ねて、心を重ねて。', '練習の日々も、宝物。', '心をひとつに。'],
      endings: ['この歌声を、忘れない。', 'ありがとう、最高のハーモニー。']
    },
    {
      id: 'trip', label: '修学旅行', group: '学校行事', event: '修学旅行', design: 'trailer', duration: 180,
      titles: ['旅の記憶。', 'あの日の旅は、続いていく。'],
      subtitles: ['仲間と過ごした、特別な日々。', 'いつもと違う景色の中で。'],
      captions: ['いつもと違う景色の中で。', '笑顔の数だけ、思い出がある。', '仲間と過ごした、特別な日々。'],
      endings: ['ただいま。\nかけがえのない旅を、ありがとう。', '旅の思い出は、これからも。']
    },
    {
      id: 'camp', label: '宿泊学習', group: '学校行事', event: '宿泊学習', design: 'fresh', duration: 120,
      titles: ['仲間と過ごした、特別な時間。', 'ともに過ごした、〇日間。'],
      subtitles: ['協力すること、支え合うこと。', 'いつもと違う場所で。'],
      captions: ['協力すること、支え合うこと。', 'いつもと違う場所で。', '仲間の新しい一面。'],
      endings: ['この経験を、これからの毎日へ。', 'ありがとう、みんな。']
    },
    {
      id: 'council', label: '生徒会活動報告', group: '委員会・部活動', event: '生徒会活動報告', design: 'simple', duration: 180,
      titles: ['誰かのために、動いた日々。', '自分たちの学校を、自分たちの手で。'],
      subtitles: ['自分たちの学校を、自分たちの手で。', '生徒会の一年間のあゆみ'],
      captions: ['誰かのために、動いた日々。', '自分たちの学校を、自分たちの手で。', '小さな一歩が、学校を変えていく。'],
      endings: ['支えてくれた皆さんに、ありがとう。\n生徒会の歩みは、これからも続きます。', 'ご協力、ありがとうございました。']
    },
    {
      id: 'club', label: '部活動の思い出', group: '委員会・部活動', event: '部活動', design: 'trailer', duration: 120,
      titles: ['仲間と、ひとつの目標へ。', '積み重ねた日々。'],
      subtitles: ['積み重ねた毎日が、力になる。', '仲間がいたから、がんばれた。'],
      captions: ['積み重ねた毎日が、力になる。', '仲間がいたから、がんばれた。', 'ひとつの目標へ。'],
      endings: ['この仲間で、よかった。', 'ありがとう、仲間たち。']
    },
    {
      id: 'farewell', label: '3年生を送る会・6年生を送る会', group: '卒業・入学', event: '3年生を送る会', design: 'emotional', duration: 180,
      titles: ['先輩、ありがとう。', '3年生のみなさん、ありがとう。', '6年生のみなさん、ありがとう。'],
      subtitles: ['その背中を、ずっと見てきました。', 'たくさんのことを、教えてもらいました。'],
      captions: ['たくさんのことを、教えてもらいました。', 'いつも、私たちの目標でした。', 'その背中を、ずっと見てきました。'],
      endings: ['ご卒業、おめでとうございます。\nいつまでも、応援しています。', 'ありがとうございました。']
    },
    {
      id: 'graduation', label: '卒業記念', group: '卒業・入学', event: '卒業記念', design: 'emotional', duration: 300,
      titles: ['ともに過ごした日々。', '出会えたことに、ありがとう。'],
      subtitles: ['出会えたことに、ありがとう。', 'それぞれの未来へ。'],
      captions: ['ともに過ごした日々。', '何気ない毎日も、大切な思い出。', '出会えたことに、ありがとう。', 'それぞれの未来へ。'],
      endings: ['それぞれの未来へ。\n卒業、おめでとう。', '出会えたことに、ありがとう。']
    },
    {
      id: 'welcome', label: '入学・新入生歓迎', group: '卒業・入学', event: '新入生歓迎', design: 'fresh', duration: 60,
      titles: ['新しい物語が、はじまる。', 'ようこそ、私たちの学校へ。'],
      subtitles: ['入学、おめでとう。', 'たくさんの出会いが、待っています。'],
      captions: ['ここから、はじまる。', 'たくさんの出会いが、待っています。', 'いっしょに、すてきな学校をつくろう。'],
      endings: ['ようこそ。\nいっしょに、すてきな学校をつくろう。', '入学、おめでとう。']
    },
    {
      id: 'original', label: 'オリジナル動画', group: 'その他', event: '', design: 'simple', duration: 'auto',
      titles: ['私たちの思い出。', '思い出のアルバム'],
      subtitles: [''],
      captions: [],
      endings: ['ありがとう。', '']
    }
  ];

  // ───────── 5種類のデザイン ─────────
  // timing はタイムライン計算用（秒）。描画の違いは renderer.js の STYLES にある。
  //   open/end   : オープニング・エンディングの長さ
  //   tr         : 切り替え（重なり）の長さ
  //   ideal      : 1枚表示のときの理想の長さ（おまかせ時）
  //   minSingle  : 1枚ずつ見せられる最短の見える時間。これを下回ると複数同時表示にする
  //   minGroup   : 複数同時表示1画面の最短の見える時間
  //   groupPref  : 常に複数枚で見せる（ポップ）
  //   captionMode: overlay（写真の上に文字）/ card（黒い字幕カードを挟む）
  //   rhythm     : 写真ごとの長さの緩急（平均1になるよう正規化される）
  const DESIGNS = [
    {
      id: 'emotional', no: '01', name: '感動・思い出', short: 'ゆっくりとしたフェードと穏やかなズーム。卒業・学期末に。',
      timing: { open: 6, end: 7, tr: 1.4, ideal: 5, minSingle: 2.6, minGroup: 3.2, groupPref: false, captionMode: 'overlay', cardDur: 0, rhythm: [1] }
    },
    {
      id: 'fresh', no: '02', name: '青春・爽やか', short: '白と青の明るい画面。軽快な切り替え。体育祭・修学旅行に。',
      timing: { open: 4.5, end: 5.5, tr: 0.7, ideal: 3.2, minSingle: 1.8, minGroup: 2.6, groupPref: false, captionMode: 'overlay', cardDur: 0, rhythm: [1] }
    },
    {
      id: 'trailer', no: '03', name: '映画予告編', short: '黒い画面に白い文字。シネマ風の余白と緩急のある切り替え。',
      timing: { open: 6.5, end: 6.5, tr: 0.8, ideal: 3.4, minSingle: 1.6, minGroup: 2.6, groupPref: false, captionMode: 'card', cardDur: 3, rhythm: [1.25, 0.8, 1, 0.75, 1.2] }
    },
    {
      id: 'pop', no: '04', name: 'ポップ・アルバム', short: 'ポラロイド風の写真を2〜4枚ずつ。明るく親しみやすく。',
      timing: { open: 5, end: 6, tr: 0.8, ideal: 5.5, minSingle: 2.6, minGroup: 3.2, groupPref: true, captionMode: 'overlay', cardDur: 0, rhythm: [1] }
    },
    {
      id: 'simple', no: '05', name: 'シンプル・上品', short: '白・黒・グレーで写真が主役。自然なフェード。どの行事にも。',
      timing: { open: 5, end: 6, tr: 1.1, ideal: 4.2, minSingle: 2.2, minGroup: 3, groupPref: false, captionMode: 'overlay', cardDur: 0, rhythm: [1] }
    }
  ];

  const DURATIONS = [
    { value: 30, label: '30秒' },
    { value: 60, label: '1分' },
    { value: 120, label: '2分' },
    { value: 180, label: '3分' },
    { value: 300, label: '5分' },
    { value: 'auto', label: 'おまかせ' }
  ];

  function getOccasion(id) { return OCCASIONS.find(o => o.id === id) || OCCASIONS[OCCASIONS.length - 1]; }
  function getDesign(id) { return DESIGNS.find(d => d.id === id) || DESIGNS[0]; }

  /** 学校の年度（4月はじまり）を「令和○年度」で返す */
  function schoolYearLabel(date) {
    const d = date || new Date();
    const fy = d.getMonth() + 1 >= 4 ? d.getFullYear() : d.getFullYear() - 1;
    const r = fy - 2018;
    return r >= 1 ? '令和' + (r === 1 ? '元' : r) + '年度' : fy + '年度';
  }

  const api = { OCCASIONS, DESIGNS, DURATIONS, getOccasion, getDesign, schoolYearLabel };
  root.ESM = root.ESM || {};
  root.ESM.Templates = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
