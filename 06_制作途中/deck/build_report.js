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
const P = (t, o = {}) => K.push(new Paragraph({ indent: { firstLine: o.noIndent ? 0 : 210, left: o.left || 0 }, spacing: { after: 0 }, alignment: AlignmentType.BOTH, children: Array.isArray(t) ? t : [r(t)] }));
const H = t => K.push(new Paragraph({ keepNext: true, spacing: { before: 180, after: 20 }, children: [r(t, { got: true, bold: true, size: 22 })] }));
const H2 = t => K.push(new Paragraph({ keepNext: true, spacing: { before: 80, after: 20 }, children: [r(t, { got: true, size: 21 })] }));
const H3 = t => K.push(new Paragraph({ keepNext: true, spacing: { before: 60, after: 0 }, indent: { left: 210 }, children: [r(t, { size: 21 })] }));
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

  // ===== １．はじめに =====
  H("１．はじめに");
  P("筆者はこれまで、関数の学習において、現実の事象を関数とみなし、予測し、確かめる授業を大切にしてきた。1年の地震（初期微動継続時間と震源からの距離）、2年の桜の開花日（2月の平均気温と開花日）、3年のふりこ（周期と長さ）がその例である。2021年の全国大会では、ふりこの授業でGeoGebraを用い、「2乗に比例する関数とみなす」活動がしやすくなったことを報告した。一方で、ICTの効果を計る項目がないこと、ICTを使うタイミング、そして教材を毎年作り直す時間という課題が残った。");
  P("また、教員を取り巻く状況も変化している。公立中学校の教員採用倍率は、令和7年度に3.6倍と過去最低となった〔文献1〕（受験者数の推移であり、教員の総数の推移ではない）。中学校教諭の平日1日当たりの授業準備の時間は、平成28年度の1時間26分から令和4年度の1時間23分と、ほとんど変わっていない〔文献2〕。一方、過去1年間に授業等でAIを使用した中学校教員は日本で17.4％と、OECD平均36.3％の約半分である〔文献3〕。AIへの期待はあるが、授業づくりにはまだ十分に生かされていない。");
  P("そこで本研究では、以下の２つの観点で授業づくりに取り組んだ。");
  KANA("ア", "従来の授業実践がもつ数学的な価値や教師の指導意図を継承しながら、生成AIを活用して授業と教材を再構築すること。");
  KANA("イ", "生徒が生成AIの答えをうのみにせず、データや表・式・グラフを根拠に確かめる場面を設定すること。");

  // ===== ２．研究の内容と方法 =====
  H("２．研究の内容と方法");
  P("3年生の「2乗に比例する関数」の単元における『ふりこの長さと周期の関係』の授業（2021年の実践）を土台とし、次の7つのステップ（AI LESSON REMAKE）で再構築した。");
  P("①これまでの資料をAIに入力する　②良い点を整理する　③課題を整理する　④AIが改善案を出す　⑤教師が数学的な妥当性と教育的な価値を吟味する　⑥残す・変える・削るを決めて再構築する　⑦実践し検証する", { left: 210 });
  P("このうち⑤⑥は教師が判断し、AIには任せない。判断の基準は、「残す＝授業の本質」「変える＝本質にたどり着くための手段」「削る＝本質に役立たない作業」とした。なお、再構築した授業は現時点で未実践であり、本稿では⑥までの内容と⑦の検証計画を述べる。");

  // ===== ３．実践事例 =====
  H("３．実践事例");
  H2("(1) 従来の授業の流れ（2021年の実践）");
  H3("①　学習のきっかけ");
  P("巨大ブランコの写真と動画を示し、「何メートルの高さから吊されているだろうか」と問うた。生徒は、1往復にかかる時間（周期）がわかれば長さが求められそうだと考えた。");
  H3("②　実験");
  P("糸と5円玉でふりこをつくり、長さを10～40cmで変えて、ストップウォッチで周期を測った。平均の取り方は生徒と相談して決め、結果を表にまとめた（表1）。");
  TABLE("2021年の授業で測定したふりこの周期と長さ（10組）", [
    ["周期 x（秒）", "0.65", "0.90", "1.01", "1.08", "1.14", "1.39", "1.59", "1.70", "1.72", "1.81"],
    ["長さ y（m）", "0.10", "0.19", "0.27", "0.31", "0.38", "0.50", "0.64", "0.72", "0.78", "0.84"]], [20, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8]);
  H3("③　解決");
  P("x を周期（秒）、y を長さ（m）として点をとり、グラフの形を予想した。周期を x、長さを y にとることで、y＝ax² の形になる。GeoGebraで比例・一次関数・反比例・y＝ax² のグラフを重ね、点に最も近いものを選んで「y＝ax² とみなす」とし、a≒0.25 を得た。");
  H3("④　共有と確かめ");
  P("「周期2秒のふりこの長さは」と問い、y＝0.25×2²＝1（m）と予想して、実際につくって確かめた。さらに、巨大ブランコの動画で周期を測り、長さを求めた。");
  await FIGS([[path.join(IMG, "2021_板書計画_振り子.png"), "2021年の板書計画", 66], [path.join(IMG, "2021_発表スライド_関数を取り出す.png"), "GeoGebraで関数を比べる（2021年）", 70]]);

  H2("(2) 生成AIによる再構築");
  P("⑥の判断として、中心発問、実物のふりこを測る体験、「関数とみなす」という本質は残した。実物を測るのは時間がかかるが、自分の手で測り、ばらつきに悩む経験こそ、数学で現実を考える出発点であると考えたからである。");
  P("変えたのは、GeoGebraで自作していた教材である。生成AIと一緒に、ブラウザで動く教材「振り子ラボ」を作成した（図3）。1つのHTMLファイルで、インストールや通信は必要ない。測ったデータを入力すると表とグラフに点が表示され、生徒は関数を選んで a を動かし、点に最も合うグラフを探す。「ずれを確かめる」を押すと、点とグラフのずれの大きさが数値で表示される。2021年のデータでは、y＝0.25x² のずれが0.025m、比例（最も合う a≒0.39）のずれが0.108mとなり（筆者が計算）、見た目だけでなく数値を根拠に「y＝ax² とみなす」と説明できる。ヒントは3段階とし、3つ目で「y÷x² がほぼ一定」に気付かせる。");
  P("加えたのは、生成AIの答えを確かめる場面である。「ある生成AIは『ふりこの長さは周期に比例する』と答えた。本当か」と問い、表とグラフで確かめさせる。また、1往復にちょうど2秒かかるふりこの長さを式から求め、教材と実物で確かめさせる（理論値は約0.99m）。");
  await FIGS([[path.join(ROOT, "05_数学教材", "振り子ラボ_画面.png"), "生成AIと作成した教材「振り子ラボ」（2021年のデータに y＝0.25x² を当てはめた画面）", 88]]);

  H2("(3) 再構築を終えて");
  KANA("ア", "従来の授業実践がもつ数学的な価値や教師の指導意図の継承");
  P("中心発問、実物の体験、「関数とみなす」という本質を、教師の判断で残すことができた。数学的にも、ふりこの周期の式 T＝2π√(L/g) から L＝(g/4π²)T² で、g/4π²≒0.248 となる。2021年の実測データから最小二乗法で求めた a は約0.258であり（筆者が計算）、差は約4％であった。授業の数学的な価値を保ったまま、教材を作り直せたことは、今回の事例について言える。");
  P("一方で、生成AIの出力には人の確認が必要であった。資料を作る過程で、グラフの値の表示の誤り、資料のURLの移動などがあり、数値は元の資料で確かめ直した。また、2017年に筆者が手作業で作成した桜の開花日のワークシートにも、2015年の開花日の誤記（3月27日。気象庁の下関の記録は3月25日）が見つかった。確かめる力が必要なのは、AIの出力に限らない。準備の負担が軽減できたかは、時間を測定していないため、まだ言えない。");
  KANA("イ", "生成AIの答えを、数学を根拠に確かめる場面の設定");
  P("数値でずれを比べる場面、生成AIの答えをデータで確かめる場面、周期2秒のふりこを式から予想し実物で確かめる場面を、教材として設計することができた。ただし、生徒の学びへの効果は未検証である。2021年の課題であった「効果を計る項目」については、今後の実践で振り返りに具体的な項目を設け、確かめていく。");

  // ===== ４．終わりに =====
  H("４．終わりに");
  P("本研究を通して、授業の質は「土台×AI」で決まると考えるようになった。土台とは、成功も失敗も含めた自分の授業の記録であり、生徒の反応である。土台が0であれば、AIをかけても0である。筆者は以前、生徒への振り返りのプリントに「このたかが１枚の積み重ねが，大きな差をうむのです。」と書いていた。土台とは、まさにこの積み重ねである。");
  P("また、AIによる効率化は、時間を短くすること自体が目的ではない。生まれた時間を、教師が学ぶことと、目の前の子どもに向き合うことに使いたい。教員の魅力とは何かを問い直したとき、学び続ける姿そのものが、その答えの一つになると考える。");
  P("今後は、再構築した授業を実践し、授業準備の時間を改善の前後で記録して時間削減率（（改善前－改善後）÷改善前×100）を求めるとともに、生徒の到達度、数学的な説明、振り返りの内容で効果を確かめたい。生徒が数学のよさを実感し、数学を生活や学習に生かそうとする態度を育てられるように、生成AIと共存しながら、今後も研究を重ねていきたい。");

  // ===== 文献 =====
  K.push(new Paragraph({ keepNext: true, spacing: { before: 200, after: 40 }, children: [r("＜参考・引用文献＞", { got: true, bold: true, size: 20 })] }));
  for (const t of [
    "〔文献1〕文部科学省（2025）「令和7年度（令和6年度実施）公立学校教員採用選考試験の実施状況について」参考資料1 第7表 p.9",
    "〔文献2〕文部科学省（2024）「教員勤務実態調査（令和4年度）集計【確定値】」p.2",
    "〔文献3〕文部科学省・国立教育政策研究所（2025）「OECD国際教員指導環境調査（TALIS）2024報告書のポイント」p.7",
    "〔文献4〕新田正幸・山本剛（2021）第103回全国算数・数学教育研究（埼玉）大会 発表資料（ふりこの実測データ）",
    "〔文献5〕気象庁「さくらの開花日」（生物季節観測，下関）",
    "啓林館「未来へひろがる数学3」",
    "※本稿の内容は、令和8年度山口県中学校数学教育第二地区研究協議会（2026年11月26日）で発表した。資料の作成には生成AIを活用し、数値と出典は筆者が原典で確認した。"])
    K.push(new Paragraph({ indent: { left: 200, hanging: 200 }, spacing: { after: 0 }, children: [r((/^[〔※]/.test(t) ? "" : "・") + t, { size: 17 })] }));

  const doc = new Document({ creator: "新田正幸", title: "生成AIを活用した数学科授業の改善と新たな授業モデルの提案",
    styles: { default: { document: { run: { font: { name: MIN, eastAsia: MIN }, size: 21 }, paragraph: { spacing: { line: 276, lineRule: LineRuleType.AUTO } } } } },
    sections: [{ properties: { page: { size: { width: PAGE_W, height: 16838 }, margin: { top: mm(18), bottom: mm(16), left: ML, right: MR } } },
      footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ children: ["－ ", PageNumber.CURRENT, " －"], size: 18, font: MIN })] })] }) },
      children: K }] });
  fs.writeFileSync(OUT, await Packer.toBuffer(doc));
  console.log("saved", OUT, "figs", fig, "tables", tbl);
})();
