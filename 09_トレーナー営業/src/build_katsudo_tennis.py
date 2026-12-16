"""ソフトテニス部向け：具体的な活動案のプレゼン（16:9）。"""
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from common import *
ACC, ACCD, NAVY, RED = "#c8e63c", "#6f8c00", "#0f2340", "#e5484d"
TEACHER = "小室先生"
S = []

def court(drawing, caption):
    return f'''<svg width="430" height="360" viewBox="0 0 430 360"><rect x="10" y="10" width="410" height="320" rx="8" fill="#2c6e49"/>
<rect x="40" y="30" width="350" height="280" fill="none" stroke="#fff" stroke-width="3"/><line x1="40" y1="170" x2="390" y2="170" stroke="#fff" stroke-width="6"/>
<line x1="40" y1="100" x2="390" y2="100" stroke="#fff" stroke-width="2"/><line x1="40" y1="240" x2="390" y2="240" stroke="#fff" stroke-width="2"/><line x1="215" y1="100" x2="215" y2="240" stroke="#fff" stroke-width="2"/>
<defs><marker id="ar" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0L10 5L0 10z" fill="#fff"/></marker></defs>
{drawing}<text x="215" y="352" font-size="14" text-anchor="middle" fill="#5a6476">{caption}</text></svg>'''
P = lambda x, y, t, c=ACC: f'<circle cx="{x}" cy="{y}" r="15" fill="{c}"/><text x="{x}" y="{y+5}" font-size="13" text-anchor="middle" fill="{NAVY}">{t}</text>'

def act_slide(kicker, h1, fig, acts, note=""):
    rows = "".join(f'<div class="card" style="margin-bottom:10px;padding:12px 16px"><h3 style="font-size:19px;margin-bottom:4px">{a}</h3><p style="font-size:16px">{b}</p><p style="font-size:14px;color:var(--accD);margin-top:2px">記録：{c}</p></div>' for a, b, c in acts)
    return slide(1, kicker, h1, f'<div class="row" style="gap:22px"><div style="flex:none">{fig}</div><div style="flex:1">{rows}</div></div>', note)

# 1 表紙
S.append(f'''<section class="s dark">
<svg style="position:absolute;right:40px;top:110px" width="480" height="480">
 <circle cx="240" cy="240" r="230" fill="#16305a"/><circle cx="240" cy="240" r="150" fill="none" stroke="{ACC}" stroke-width="3" stroke-dasharray="8 10"/>
 {''.join(f'<circle cx="{x}" cy="{y}" r="58" fill="{c}"/><text x="{x}" y="{y-4}" font-size="18" text-anchor="middle" fill="{NAVY}" font-weight="bold">{a}</text><text x="{x}" y="{y+20}" font-size="15" text-anchor="middle" fill="{NAVY}">{b}</text>' for x,y,c,a,b in [(240,90,ACC,"判断","脳を鍛える"),(110,330,"#fff","足×手","上下の分離"),(370,330,"#fff","リズム","間を合わせる")])}
 <circle cx="240" cy="250" r="44" fill="{NAVY}" stroke="{ACC}" stroke-width="3"/><text x="240" y="246" font-size="15" text-anchor="middle" fill="#fff">測って</text><text x="240" y="266" font-size="15" text-anchor="middle" fill="#fff">見せる</text>
</svg>
<div style="position:relative;margin-top:84px;max-width:640px"><p class="k" style="color:{ACC}">ソフトテニス部　{TEACHER}へ　／　具体的な活動案</p>
<h1 style="font-size:52px;margin-top:16px">次に取り入れるなら、<br><span style="color:{ACC}">この活動</span>から</h1>
<p style="font-size:23px">1回25分・週2回。練習の流れを変えずに始められる形にしました。</p></div>
<p style="position:absolute;left:72px;bottom:56px;font-size:19px;color:#c7d2e3">2026年12月19日　｜　フォロワーシップコーチ　〇〇 〇〇</p></section>''')

# 2 全体像
pill = lambda c, t: f'<span style="display:inline-block;border-radius:99px;padding:4px 14px;background:{c};color:{NAVY};font-size:15px;margin:3px">{t}</span>'
S.append(slide(1, "活動の全体像", "3つの活動を、<em>「測って見せる」</em>で支える",
 f'''<div class="row" style="gap:18px">
 {''.join(f'<div class="card" style="flex:1;border-top:8px solid {c}"><p style="font-size:15px;color:var(--sub)">{k}</p><h3 style="font-size:24px">{t}</h3><p style="font-size:17px">{d}</p><div style="margin-top:8px">{"".join(pill("#eef3d6",x) for x in xs)}</div></div>'
  for k,t,d,xs,c in [("活動A　ライフキネティック","判断を速く・正確に","見る→判断→動くを、情報が多い中でも崩さない",["予測","周辺視","切り替え"],ACC),
                      ("活動B　上下の分離","足は速く、ラケットは繊細に","足の忙しさに、手元をつられさせない",["面の安定","タッチ","分離力"],RED),
                      ("活動C　スポーツリズム","動き出しの間をそろえる","スプリットステップとペアのリズムを合わせる",["スプリット","ペア連携","テンポ"],"#3b82f6")])}</div>
 <div class="card" style="margin-top:18px;background:{NAVY};color:#fff;display:flex;align-items:center;gap:20px"><b style="font-size:22px;color:{ACC};white-space:nowrap">土台：測って見せる</b><p style="font-size:17px;color:#fff">最初に「判断の7つの輪」と「分離力」を診断 → 選手ごとに重点を決める → 6週ごとに数字でご報告</p></div>'''))

# 3 1回の流れ
seg = [("1分","分離力チェック","#9aa6b8",1),("5分","脳の土台（活動A）",ACC,5),("8分","足×手（活動B）",RED,8),("8分","コートで競技の形",NAVY,8),("3分","ふりかえり","#9aa6b8",3)]
bar = "".join(f'<div style="flex:{w};min-width:130px;background:{c};color:{"#fff" if c in (NAVY,RED) else NAVY};padding:14px 10px;text-align:center"><b style="font-size:22px">{a}</b><p style="font-size:15px">{b}</p></div>' for a,b,c,w in seg)
S.append(slide(1, "1回の練習の流れ", "1回<em>25分</em>。ウォームアップ枠に入れて、技術練習の時間は削らない",
 f'''<div style="display:flex;border-radius:14px;overflow:hidden">{bar}</div>
 <div class="row" style="margin-top:22px">
 <div class="card" style="flex:1"><h3>はじめに1分</h3><p style="font-size:17px">足を止めて／ステップしながら、ラケットでボールをつく回数を比べる「分離力」を毎回記録。その日の状態が分かります。</p></div>
 <div class="card" style="flex:1"><h3>真ん中は「できない」が中心</h3><p style="font-size:17px">成功率60〜80%になるよう、選手ごとに難しさを調整。できたらすぐルールを変えます。</p></div>
 <div class="card" style="flex:1"><h3>最後はコートで</h3><p style="font-size:17px">脳の課題を、ボレー・ラリー・スプリットステップの形に移して終わる。試合につなげるための順番です。</p></div></div>'''))

# 4 週の組み立て
S.append(slide(1, "週と月の組み立て（例）", "<em>週2回</em>＋月1回の測定日",
 '''<table><tr><th style="width:16%">曜日</th><th style="width:34%">内容</th><th>ねらい</th></tr>
 <tr><td><b>1回目（例：火）</b></td><td>活動A＋活動B（25分）</td><td>判断と上下の分離。前衛・後衛で分かれて実施</td></tr>
 <tr><td><b>2回目（例：木）</b></td><td>活動C＋活動B（25分）</td><td>リズムとペアの連携。最後はペアで</td></tr>
 <tr><td><b>月1回</b></td><td>測定日（30分）</td><td>判断の7つの輪のテスト・分離力・練習試合の映像</td></tr>
 <tr><td><b>自主練</b></td><td>家でできるメニュー（5分）</td><td>速足・静面、3拍の足・2拍の手など道具が少ないもの</td></tr></table>
 <div class="row" style="margin-top:18px"><div class="card" style="flex:1"><p style="font-size:17px"><b>冬（12〜3月）：</b>コート外でもできる活動A・Bを中心に、土台をつくる時期。</p></div>
 <div class="card" style="flex:1"><p style="font-size:17px"><b>春〜夏：</b>コートでの競技の形と、本番の条件（疲労・緊張）の比重を上げる。</p></div></div>''',
 "曜日・時間は部の練習計画に合わせて決めます。"))

# 5 前衛
S.append(act_slide("活動の中身 ①　前衛", "前衛：<em>読んで、出て、やわらかく</em>",
 court(P(215,60,"C","#fff")+P(150,200,"前")+'<path d="M150 186 L110 120" stroke="#fff" stroke-width="4" marker-end="url(#ar)"/><path d="M150 186 L270 120" stroke="#fff" stroke-width="4" marker-end="url(#ar)" stroke-dasharray="6 5"/><ellipse cx="300" cy="215" rx="34" ry="14" fill="none" stroke="'+ACC+'" stroke-width="4"/><text x="300" y="262" font-size="13" fill="#fff" text-anchor="middle">的（フラフープ）</text>', "例：球出しの合図で動き、小さな的へタッチボレー"),
 [("面読みボレー","球出しの面が見えた瞬間に「右・左」をコール → ボレー。見せる時間をだんだん短く","コールの正答率"),
  ("ストップ・ボレー","ポーチに出た後、「ストップ」の色が出たら止まって戻る。出る勇気と戻る判断の両方","止まれた割合"),
  ("反応ステップ・タッチボレー","合図の方向へ2歩＋スプリット → 小さな的へやわらかいボレー。足は全力、手元は5割","10球中の的中数")]))

# 6 後衛
S.append(act_slide("活動の中身 ②　後衛", "後衛：<em>見て、感じて、間を合わせる</em>",
 court(P(150,280,"後")+P(280,60,"相前",RED)+'<path d="M150 266 Q200 170 270 75" stroke="#fff" stroke-width="3" stroke-dasharray="6 5" fill="none"/><text x="300" y="100" font-size="13" fill="#fff">位置をコール</text><g fill="#fff"><rect x="330" y="250" width="8" height="26" rx="4"/><rect x="342" y="246" width="8" height="30" rx="4"/></g><text x="345" y="296" font-size="13" fill="#fff" text-anchor="middle">指の本数</text>', "例：打つ前に相手前衛の位置をコールしてから打つ"),
 [("前衛チェック・ラリー","打つ前に、相手前衛の位置（ストレート・センター・クロス）をコールしてから打つ","コールできた割合"),
  ("フィンガー・ラリー","ラリー中に、横で出す指の本数を答える。ボールから目を離さず周りを感じる","正答率とラリーの続く回数"),
  ("拍スプリット","相手の打球音に合わせてスプリットステップを着地。メトロノームを打球間隔に合わせる","着地と打球のずれ（映像）")]))

# 7 ペア
S.append(act_slide("活動の中身 ③　ペア", "ペア：<em>声とリズムで、2人を1つに</em>",
 court(P(150,200,"前")+P(260,285,"後")+'<path d="M165 210 Q215 250 248 275" stroke="'+ACC+'" stroke-width="4" fill="none"/><text x="230" y="232" font-size="14" fill="#fff">コール</text><rect x="300" y="40" width="80" height="34" rx="17" fill="#fff"/><text x="340" y="63" font-size="13" text-anchor="middle" fill="'+NAVY+'">応援音声</text>', "例：ペアのコールがないと打てないルールで、重要場面の設定"),
 [("交互コール・フットワーク","ペアで交互に色・数字をコールし、そのリズムでフットワークをそろえる","2人のずれ（映像）"),
  ("ラストポイント・タッチ","ダッシュ直後・応援の音声の中で「この1本で決まる」設定。ペアが足・手元どちらが崩れたかを伝える","ありとなしの成功率の差"),
  ("コールの見える化（試験導入）","小型録音機で、ポイント間・ラリー中のコールの回数とタイミングを記録","競った場面でコールが減るか")],
 "録音・録画は、学校の許可と保護者・本人の同意を得てから行います。"))

# 8 コート外・雨の日
S.append(slide(1, "活動の中身 ④　全員・コート外", "雨の日・冬の体育館でも<em>そのままできる</em>",
 '<div class="row" style="gap:16px">' + "".join(f'<div class="card" style="flex:1;border-top:8px solid {c}"><h3 style="font-size:21px">{a}</h3><p style="font-size:16px;color:var(--sub)">{m}</p><p style="font-size:17px;margin-top:6px">{b}</p></div>' for a,m,b,c in [
  ("速足・静面","ラケット・ボール1個","面にボールを乗せたまま、その場で細かく速いステップ。コールで前後左右へ1歩",RED),
  ("3拍の足・2拍の手","＋メトロノームアプリ","足は「右・左・両足」の3拍、手は2拍に1回ボールをつく。合図で入れかえ","#3b82f6"),
  ("ナンバーは足、カラーは面","＋色カード","数字（耳）で足の方向、色（目）で面を変える。赤＝フォア面、青＝バック面、黄＝止める",ACC),
  ("クロス・タッチ カウント","道具なし","数を数えながら、奇数は右手で左ひざ、偶数は左手で右ひざ。3の倍数は手をたたく",NAVY)]) + '</div>'
 + '<p style="margin-top:18px">どれも<b>2m四方</b>あればできます。ミスしても足は止めず、手元だけやり直すのがルールです。</p>'))

# 9 最初の診断
def radar_blank():
    import math
    g = "".join(f'<polygon points="{" ".join(f"{150+110*r*math.cos(2*math.pi*i/7-math.pi/2)},{140+110*r*math.sin(2*math.pi*i/7-math.pi/2)}" for i in range(7))}" fill="none" stroke="#c3cad6" stroke-dasharray="{"" if r==1 else "4 4"}"/>' for r in (0.5, 1))
    lab = "".join(f'<text x="{150+132*math.cos(2*math.pi*i/7-math.pi/2)}" y="{145+132*math.sin(2*math.pi*i/7-math.pi/2)}" font-size="13" text-anchor="middle" fill="#5a6476">{t}</text>' for i, t in enumerate(["予測","探す","感じる","選ぶ","止める","間","本番"]))
    return f'<svg width="300" height="290">{g}{lab}<text x="150" y="146" font-size="14" text-anchor="middle" fill="{ACCD}">選手ごとの</text><text x="150" y="166" font-size="14" text-anchor="middle" fill="{ACCD}">実測値が入ります</text></svg>'
S.append(slide(1, "最初にやること（0週）", "まず<em>選手ごとの弱点</em>を診断してから始める",
 f'''<div class="row" style="align-items:center">{radar_blank()}<div style="flex:1"><table>
 <tr><th style="width:30%">診断</th><th>内容（全員で約30分）</th></tr>
 <tr><td><b>判断の7つの輪</b></td><td>予測・探す・感じる・選ぶ・止める・間・本番の7項目を、短いテストで測る</td></tr>
 <tr><td><b>分離力</b></td><td>足を止めたとき／ステップ中のボールつきの成功数の比</td></tr>
 <tr><td><b>練習試合の映像</b></td><td>ミスを「どの輪が切れたか」で分類（例：ポーチで逆を突かれた → 予測か止める）</td></tr></table>
 <div class="card" style="margin-top:12px"><p style="font-size:17px">結果から、選手ごとに<b>重点の活動を2つ</b>決めます。全員同じメニューではなく、同じ25分の中で重点を変えます。</p></div></div></div>''',
 "図は記入用の枠で、数値はありません。診断結果は個人が特定できない形で管理し、外部には出しません。"))

# 10 6週トライアル
wk = [("0週","診断","7つの輪・分離力・練習試合の映像。重点の活動を決める"),
      ("1〜2週","土台","活動A・Bのコート外メニュー中心。上下を分ける感覚をつくる"),
      ("3〜4週","広げる","二つの指示（ナンバーは足、カラーは面）、ソフトキャッチ。前衛・後衛別のメニュー開始"),
      ("5〜6週","コートへ","タッチボレー、前衛チェック・ラリー、拍スプリット。ペアの活動"),
      ("6週","中間測定・報告","0週と同じ診断をして、変化をレポートでご報告")]
S.append(slide(1, "無料トライアル（6週）の中身", "6週間で、<em>数字の変化</em>まで見ていただく",
 '<table><tr><th style="width:12%">週</th><th style="width:18%">段階</th><th>内容</th></tr>' + "".join(f'<tr><td><b>{a}</b></td><td>{b}</td><td>{c}</td></tr>' for a,b,c in wk) + '</table>'
 + '<p style="margin-top:16px">開始は<b>1月上旬</b>（学校の許可と同意書がそろい次第）、中間報告は<b>2月中旬</b>の見込みです。<b>トライアル中の費用はかかりません。</b></p>',
 "日程は部の予定（テスト・大会・行事）に合わせて調整します。"))

# 11 レポート
def blank(title):
    bars = "".join(f'<rect x="{30+i*80}" y="30" width="50" height="120" rx="4" fill="none" stroke="#9aa6b8" stroke-dasharray="5 5"/><text x="{55+i*80}" y="172" font-size="13" text-anchor="middle" fill="#5a6476">{t}</text>' for i, t in enumerate(["0週", "6週"]))
    return f'<div class="card" style="padding:12px 14px;flex:1"><p style="font-size:16px;font-weight:bold;color:{NAVY}">{title}</p><svg width="200" height="180">{bars}<text x="95" y="95" font-size="13" text-anchor="middle" fill="{ACCD}">実測値</text></svg></div>'
S.append(slide(1, "先生にお渡しするもの", "6週後、<em>この形</em>で変化をお見せします",
 '<div class="row" style="gap:12px">' + "".join(blank(t) for t in ["分離力", "選択反応時間", "ボレーの的中数", "重要場面の落ち幅", "前衛チェックの割合"]) + '</div>'
 + '<div class="row" style="margin-top:16px"><div class="honest" style="flex:1">毎週：1枚のミニレポート（実施内容・成功率・気になった選手）</div><div class="honest" style="flex:1">6週：選手ごとの変化と、次の6週の重点の提案</div></div>',
 "レポートの枠の見本です。数値はトライアルで測った実測値だけを記入します。勝敗・大会成績を保証するものではありません。"))

# 12 先生の負担
S.append(slide(1, "役割分担", "先生にお願いするのは<em>2つだけ</em>",
 f'''<div class="row"><div class="card" style="flex:1;border-top:8px solid {ACC}"><h3 style="font-size:23px">先生にお願いすること</h3><ol style="padding-left:1.3em;font-size:19px;line-height:1.8"><li>練習の中の<b>25分×週2回</b>の枠</li><li>保護者向けの<b>説明文と同意書の配布</b>へのご協力</li></ol><p style="font-size:16px;color:var(--sub);margin-top:6px">練習内容・技術指導・選手起用は、これまでどおり先生が決めます。</p></div>
 <div class="card" style="flex:1;border-top:8px solid {NAVY}"><h3 style="font-size:23px">私がやること</h3><ul style="padding-left:1.3em;font-size:18px;line-height:1.7"><li>メニューの準備・道具の持ち込み</li><li>診断・測定・集計・映像の整理</li><li>毎週のミニレポート、6週の報告</li><li>データの管理（匿名化・外に出さない）</li></ul></div></div>'''))

# 13 はじめるまで
steps = [("ステップ1","12月","学校への説明・許可。保護者向けの説明文と同意書を準備"),("ステップ2","1月上旬","体験セッション（30分）と0週の診断"),("ステップ3","1月〜2月","6週トライアル → 2月中旬に中間報告"),("その後","3月","続けるかどうかを先生がご判断。続ける場合は4月から")]
S.append(slide(1, "はじめるまで", "<em>3ステップ</em>で、1月から始められます",
 timeline([(a + "<br><span style='font-size:15px'>" + b + "</span>", "無料" if i < 3 else "", c, i == 3) for i, (a, b, c) in enumerate(steps)], ACC)
 + '<p style="margin-top:26px">まずは選手で一度試して、<b>反応を見てから</b>決めていただければ十分です。</p>'))

# 14 クロージング
S.append(f'''<section class="s dark"><div style="margin-top:140px;max-width:900px"><p class="k" style="color:{ACC}">{TEACHER}へ</p>
<h1 style="font-size:50px">まずは1回、<br>選手で試させてください</h1>
<p style="font-size:22px">体験セッション30分 → 0週の診断 → 6週トライアル（無料）</p>
<p style="margin-top:40px;font-size:19px;color:#c7d2e3">フォロワーシップコーチ　〇〇 〇〇<br>連絡先：〇〇〇〇（メール／電話）</p></div></section>''')

out = os.path.join(os.path.dirname(__file__), "..", "活動案_ソフトテニス部.html")
open(out, "w", encoding="utf-8").write(page("ソフトテニス部 活動案", ACC, ACCD, S))
print(len(S))
