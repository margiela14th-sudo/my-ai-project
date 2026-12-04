// 研究報告書（河村先生の報告書と同じ形：1段組・「０．キーワード」「１．はじめに」…「４．終わりに」）
// 実行：cd 06_制作途中/deck && NODE_PATH=$PWD/node_modules node build_report.js
// 内容は県大会発表（第14版）・研究資料に基づく。リメイクした授業は未実践のため、成果は書かず「考察」と「今後の検証」として書く。
const fs = require("fs"), path = require("path"), sharp = require("sharp");
const { Document, Packer, Paragraph, TextRun, ImageRun, Table, TableRow, TableCell, WidthType, AlignmentType, BorderStyle,
  Footer, PageNumber, TableLayoutType, VerticalAlign, LineRuleType } = require("docx");

const ROOT = path.resolve(__dirname, "..", "..");
const IMG = path.join(ROOT, "01_過去資料", "画像");
const OUT = path.join(ROOT, "07_完成資料", "研究報告書_生成AIを活用した関数指導.docx");
const MIN = "ＭＳ 明朝", GOT = "ＭＳ ゴシック";
const mm = v => Math.round(v * 56.7);
const PAGE_W = 11906, ML = mm(22), MR = mm(22), FULL = PAGE_W - ML - MR;
const r = (text, o = {}) => new TextRun(Object.assign({ text, font: { name: o.got ? GOT : MIN, eastAsia: o.got ? GOT : MIN } }, o));
const K = [];
let fig = 0, tbl = 0;
const P = (t, o = {}) => K.push(new Paragraph({ indent: { firstLine: o.noIndent ? 0 : 210, left: o.left || 0 }, spacing: { after: 0 }, alignment: o.left0 ? AlignmentType.LEFT : AlignmentType.BOTH, children: Array.isArray(t) ? t : [r(t)] }));
const H = t => K.push(new Paragraph({ keepNext: true, spacing: { before: 180, after: 20 }, children: [r(t, { got: true, bold: true, size: 22 })] }));
const H2 = t => K.push(new Paragraph({ keepNext: true, spacing: { before: 80, after: 20 }, children: [r(t, { got: true, size: 21 })] }));
const H3 = t => K.push(new Paragraph({ keepNext: true, spacing: { before: 60, after: 0 }, indent: { left: 210 }, children: [r(t, { size: 21 })] }));
const KANAH = (mark, t) => K.push(new Paragraph({ keepNext: true, indent: { left: 420, hanging: 420 }, spacing: { before: 40, after: 0 }, children: [r(mark + "　" + t, { got: true })] }));
const KANA = (mark, t) => K.push(new Paragraph({ indent: { left: 420, hanging: 420 }, spacing: { after: 0 }, alignment: AlignmentType.BOTH, children: [r(mark + "　" + t)] }));
const SP = () => K.push(new Paragraph({ spacing: { after: 0 }, children: [] }));
const noB = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
async function img(file, wMm) {
  const buf = fs.readFileSync(file), m = await sharp(buf).metadata();
  const w = Math.round(wMm * 3.78), h = Math.round(w * m.height / m.width);
  return new ImageRun({ type: "png", data: buf, transformation: { width: w, height: h }, altText: { title: path.basename(file), description: path.basename(file), name: path.basename(file) } });
}
// 図を横に並べる（枠なしの表）
async function FIGS(list) {
  const cw = Math.floor(FULL / list.length);
  const cells = [];
  for (const [file, cap, wMm] of list) {
    fig++;
    cells.push(new TableCell({ width: { size: cw, type: WidthType.DXA }, borders: { top: noB, bottom: noB, left: noB, right: noB }, verticalAlign: VerticalAlign.BOTTOM, children: [
      new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 80, after: 20, line: 240, lineRule: LineRuleType.AUTO }, children: [await img(file, wMm)] }),
      new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 60 }, children: [r(`図${fig}　${cap}`, { got: true, size: 16 })] })] }));
  }
  K.push(new Table({ width: { size: FULL, type: WidthType.DXA }, columnWidths: list.map(() => cw), layout: TableLayoutType.FIXED, borders: { top: noB, bottom: noB, left: noB, right: noB, insideHorizontal: noB, insideVertical: noB }, rows: [new TableRow({ children: cells })] }));
}
function TABLE(cap, rows, ratios, fs_ = 18) {
  tbl++;
  const line = { style: BorderStyle.SINGLE, size: 6, color: "000000" };
  const tot = ratios.reduce((a, b) => a + b, 0), cw = ratios.map(x => Math.floor(x / tot * FULL)); cw[cw.length - 1] += FULL - cw.reduce((a, b) => a + b, 0);
  if (cap) K.push(new Paragraph({ alignment: AlignmentType.CENTER, keepNext: true, spacing: { before: 100, after: 30 }, children: [r(`表${tbl}　${cap}`, { got: true, size: 16 })] }));
  K.push(new Table({ width: { size: FULL, type: WidthType.DXA }, columnWidths: cw, layout: TableLayoutType.FIXED, borders: { top: line, bottom: line, left: line, right: line, insideHorizontal: line, insideVertical: line },
    rows: rows.map((row, ri) => new TableRow({ cantSplit: true, children: row.map((v, ci) => new TableCell({ width: { size: cw[ci], type: WidthType.DXA }, verticalAlign: VerticalAlign.CENTER, margins: { top: 30, bottom: 30, left: 60, right: 60 },
      children: [new Paragraph({ keepNext: ri < rows.length - 1, alignment: ci === 0 ? AlignmentType.LEFT : AlignmentType.CENTER, spacing: { after: 0, line: 260, lineRule: LineRuleType.AUTO }, children: [r(v, { size: fs_ })] })] })) })) }));
  K.push(new Paragraph({ spacing: { after: 40 }, children: [] }));
}

(async () => {
  // ===== 表題 =====
  K.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 0 }, children: [r("生成AIを活用した数学科授業の改善と新たな授業モデルの提案", { got: true, bold: true, size: 26 })] }));
  K.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 120 }, children: [r("～関数分野における従来の授業実践を通して～", { got: true, size: 22 })] }));
  K.push(new Paragraph({ alignment: AlignmentType.RIGHT, spacing: { after: 200 }, children: [r("下関市立名陵中学校　新　田　正　幸", { size: 22 })] }));
  K.push(new Paragraph({ spacing: { after: 0 }, children: [r("０．キーワード　　", { got: true, bold: true, size: 22 }), r("関数　二乗に比例する関数　ふりこ　生成AI　授業の再構築", { got: true, bold: true, size: 21 })] }));

  // ===== １．はじめに =====（2ページ版）
  H("１．はじめに");
  P("筆者はこれまで、現実の事象を関数とみなし、予測し、確かめる授業を大切にしてきた。2021年の全国大会では、ふりこの授業でGeoGebraを用い、「2乗に比例する関数とみなす」活動がしやすくなったことを報告したが、ICTの効果を計る項目がないこと、教材を毎年作り直す時間などの課題が残った。また、公立中学校の教員採用倍率は令和7年度に3.6倍と過去最低となり〔文献1〕（受験者数の推移であり、教員の総数の推移ではない）、中学校教諭の授業準備の時間はほとんど変わっておらず（1日1時間26分→1時間23分）〔文献2〕、授業等でAIを使用した中学校教員は日本で17.4％と、OECD平均36.3％の約半分である〔文献3〕。そこで本研究では、以下の２つの観点で授業づくりに取り組んだ。");
  KANA("ア", "従来の授業実践がもつ数学的な価値や教師の指導意図を継承しながら、生成AIを活用して授業と教材を再構築すること。");
  KANA("イ", "生徒が生成AIの答えをうのみにせず、データや表・式・グラフを根拠に確かめる場面を設定すること。");

  // ===== ２．研究の内容と方法 =====
  H("２．研究の内容と方法");
  P("3年生の「2乗に比例する関数」における『ふりこの長さと周期の関係』の授業（2021年の実践）を土台とし、①資料をAIに入力、②良い点の整理、③課題の整理、④AIによる改善案、⑤教師の吟味、⑥残す・変える・削るの判断、⑦実践・検証の7段階で再構築した。⑤⑥は教師が判断し、AIには任せない。なお、再構築した授業は未実践であり、本稿では⑥までと⑦の計画を述べる。");

  // ===== ３．実践事例 =====
  H("３．実践事例");
  H2("(1) 従来の授業の流れ（2021年の実践）");
  P([r("①学習のきっかけ：", { got: true }), r("巨大ブランコの写真と動画を示し、「何メートルの高さから吊されているだろうか」と問うた。生徒は、周期がわかれば長さが求められそうだと考えた。")], { noIndent: true, left: 0 });
  P([r("②実験：", { got: true }), r("糸と5円玉でふりこをつくり、長さを10～40cmで変えて周期を測り、表にまとめた（表1）〔文献4〕。")], { noIndent: true });
  TABLE("2021年の授業で測定したふりこの周期と長さ（10組）", [
    ["周期 x（秒）", "0.65", "0.90", "1.01", "1.08", "1.14", "1.39", "1.59", "1.70", "1.72", "1.81"],
    ["長さ y（m）", "0.10", "0.19", "0.27", "0.31", "0.38", "0.50", "0.64", "0.72", "0.78", "0.84"]], [20, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8]);
  P([r("③解決：", { got: true }), r("x を周期、y を長さとして点をとり、GeoGebraで比例・一次関数・反比例・y＝ax² のグラフを重ねて、「y＝ax² とみなす」とし、a≒0.25 を得た。")], { noIndent: true });
  P([r("④共有と確かめ：", { got: true }), r("周期2秒のふりこの長さを y＝0.25×2²＝1（m）と予想し、実際につくって確かめた。さらに、巨大ブランコの動画で周期を測り、長さを求めた。")], { noIndent: true });
  P([r("⑤振り返り：", { got: true }), r("グラフを重ねることで誤差を視覚的に考えられた一方、「みなす」根拠が見た目に頼りやすいこと、ICTの効果を計る項目がないことが課題として残った。")], { noIndent: true });

  H2("(2) 生成AIによる再構築");
  P("中心発問、実物のふりこを測る体験、「関数とみなす」という本質は残した。変えたのは、GeoGebraで自作していた教材である。生成AIと一緒に、ブラウザで動く教材「振り子ラボ」を作成した（図2）。生徒は関数を選んで a を動かし、点に最も合うグラフを探す。点とグラフのずれが数値で表示され、2021年のデータでは y＝0.25x² が0.025m、比例（最も合う a≒0.39）が0.108mとなり（筆者が計算）、数値を根拠に「みなす」ことができる。ヒントは3段階とし、押したときだけ表示して、3つ目で「y÷x² がほぼ一定」に気付かせる。1つのHTMLファイルで、インストールや通信は必要ない。加えたのは、「ある生成AIは『ふりこの長さは周期に比例する』と答えた。本当か」と問い、データで確かめさせる場面である。また、1往復にちょうど2秒かかるふりこの長さを式から求め、教材と実物で確かめさせる（理論値は約0.99m）。実物を測る体験は時間がかかるが、ばらつきに悩む経験こそ数学で現実を考える出発点であると考え、あえて残した。");
  await FIGS([[path.join(IMG, "2021_板書計画_振り子.png"), "2021年の板書計画", 62], [path.join(ROOT, "05_数学教材", "振り子ラボ_画面.png"), "生成AIと作成した「振り子ラボ」", 74]]);

  H2("(3) 再構築を終えて");
  KANAH("ア", "数学的な価値や指導意図の継承");
  P("授業の本質を、教師の判断で残すことができた。周期の式 T＝2π√(L/g) から L＝(g/4π²)T²、g/4π²≒0.248 となり、2021年の実測から求めた a（約0.258）との差は約4％であった（筆者が計算）。一方、AIの出力には誤りが混ざることがあり、数値は原典で確かめ直した。また、2017年に筆者が手作業で作成した桜の開花日のワークシートにも誤記（2015年の開花日を3月27日と記載。気象庁の下関の記録は3月25日）が見つかった。確かめる力が必要なのは、AIの出力に限らない。負担の軽減は、時間を測定していないため、まだ言えない。", { left0: true });
  KANAH("イ", "生成AIの答えを、数学を根拠に確かめる場面の設定");
  P("数値でずれを比べる場面や、AIの答えをデータで確かめる場面を教材として設計できた。ただし、生徒への効果は未検証であり、今後の実践で振り返りに具体的な項目を設けて確かめる。");

  // ===== ４．終わりに =====
  H("４．終わりに");
  P("授業の質は「土台×AI」で決まると考える。土台とは、成功も失敗も含めた自分の授業の記録であり、土台が0ならAIをかけても0である。筆者は以前、生徒への振り返りのプリントに「このたかが１枚の積み重ねが，大きな差をうむのです。」と書いていた。土台とは、この積み重ねである。AIによる効率化は時間を短くすること自体が目的ではなく、生まれた時間を、学ぶことと目の前の子どもに向き合うことに使いたい。教員の魅力とは何かを問い直したとき、学び続ける姿そのものが、その答えの一つになると考える。今後は再構築した授業を実践し、授業準備の時間と、生徒の到達度・説明・振り返りで効果を確かめながら、学び続ける教師として研究を重ねていきたい。");

  // ===== 文献 =====
  K.push(new Paragraph({ keepNext: true, spacing: { before: 120, after: 20 }, children: [r("＜参考・引用文献＞", { got: true, bold: true, size: 19 })] }));
  for (const t of [
    "〔文献1〕文部科学省（2025）「令和7年度（令和6年度実施）公立学校教員採用選考試験の実施状況について」参考資料1 第7表 p.9",
    "〔文献2〕文部科学省（2024）「教員勤務実態調査（令和4年度）集計【確定値】」p.2",
    "〔文献3〕文部科学省・国立教育政策研究所（2025）「OECD国際教員指導環境調査（TALIS）2024報告書のポイント」p.7",
    "〔文献4〕新田正幸・山本剛（2021）第103回全国算数・数学教育研究（埼玉）大会 発表資料",
    "※本稿は、令和8年度山口県中学校数学教育第二地区研究協議会（2026年11月26日）での発表に基づく。"])
    K.push(new Paragraph({ indent: { left: 200, hanging: 200 }, spacing: { after: 0 }, children: [r(t, { size: 16 })] }));

  const doc = new Document({ creator: "新田正幸", title: "生成AIを活用した数学科授業の改善と新たな授業モデルの提案",
    styles: { default: { document: { run: { font: { name: MIN, eastAsia: MIN }, size: 21 }, paragraph: { spacing: { line: 380, lineRule: LineRuleType.AUTO } } } } },
    sections: [{ properties: { page: { size: { width: PAGE_W, height: 16838 }, margin: { top: mm(18), bottom: mm(16), left: ML, right: MR } } },
      footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ children: ["－ ", PageNumber.CURRENT, " －"], size: 18, font: MIN })] })] }) },
      children: K }] });
  fs.writeFileSync(OUT, await Packer.toBuffer(doc));
  console.log("saved", OUT, "figs", fig, "tables", tbl);
})();
