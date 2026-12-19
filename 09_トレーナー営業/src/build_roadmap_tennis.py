"""ソフトテニス部：インターハイベスト4へのロードマップ（1〜3月・毎週月曜）活動提案モデル。16:9。"""
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from common import *
ACC, ACCD, NAVY, RED, BLUE = "#c8e63c", "#6f8c00", "#0f2340", "#e5484d", "#3b82f6"
S = []
T = lambda rows, head, w: '<table><tr>' + "".join(f'<th style="width:{x}">{h}</th>' for h, x in zip(head, w)) + '</tr>' + "".join('<tr>' + "".join(f'<td>{c}</td>' for c in r) + '</tr>' for r in rows) + '</table>'

# 1 表紙
S.append(f'''<section class="s dark">
<svg style="position:absolute;right:40px;top:90px" width="520" height="520">
{''.join(f'<rect x="{40+i*92}" y="{420-i*80}" width="86" height="{80+i*80}" rx="8" fill="{ACC if i==4 else "#16305a"}" stroke="{ACC}" stroke-opacity=".5"/><text x="{83+i*92}" y="{448-i*80}" font-size="15" text-anchor="middle" fill="{NAVY if i==4 else "#fff"}" font-weight="bold">{a}</text><text x="{83+i*92}" y="{470-i*80}" font-size="13" text-anchor="middle" fill="{NAVY if i==4 else "#c7d2e3"}">{b}</text>' for i,(a,b) in enumerate([("1〜3月","土台"),("4〜5月","県で1位"),("6月","中国で優勝"),("7月","仕上げ"),("8月","IH ベスト4")]))}
</svg>
<div style="position:relative;margin-top:80px;max-width:640px"><p class="k" style="color:{ACC}">ソフトテニス部　活動提案モデル　｜　1月〜3月・毎週月曜</p>
<h1 style="font-size:50px;margin-top:16px"><span style="color:{ACC}">インターハイ ベスト4</span>へ<br>冬の12週ロードマップ</h1>
<p style="font-size:22px">ライフキネティック × スポーツリズムトレーニング</p></div>
<p style="position:absolute;left:72px;bottom:56px;font-size:19px;color:#c7d2e3">フォロワーシップコーチ　〇〇 〇〇</p></section>''')

# 2 逆算
steps = [("8月","インターハイ ベスト4","全国の上位と、競った場面で判断を崩さずに戦える", NAVY, "#fff"),
         ("6月","中国大会で優勝できる力","ここで勝ち切れることが、ベスト4を狙う目安", "#16305a", "#fff"),
         ("5〜6月","山口県で1位","県大会は通過点。追われる立場でも崩れない", "#2c4a78", "#fff"),
         ("4月","春の大会で試す","冬に鍛えた判断・分離・リズムを試合で確かめる", "#c3cad6", NAVY),
         ("1〜3月","冬の12週（この資料）","判断の土台・上下の分離・リズムをつくり、数字で確かめる", ACC, NAVY)]
stair = "".join(f'<div style="margin-left:{i*70}px;background:{bg};color:{fg};border-radius:12px;padding:10px 18px;margin-bottom:8px;display:flex;gap:18px;align-items:center">'
                f'<b style="font-size:20px;width:90px">{a}</b><b style="font-size:21px;width:300px">{b}</b><span style="font-size:16px">{c}</span></div>'
                for i, (a, b, c, bg, fg) in enumerate(steps))
S.append(slide(1, "目標から逆算する", "ゴールは<em>インターハイ ベスト4</em>。だから冬から全国の目線で",
 stair, "インターハイの出場は県予選で決まります。「中国大会で優勝できる力」は、ベスト4を狙うための力の目安として置いています。各大会の日程は年間計画で確認します。"))

# 3 全国の目線で求められるもの
S.append(slide(1, "全国上位の目線", "ベスト4の選手は、<em>何がちがうのか</em>",
 '<div class="row" style="gap:16px">' + "".join(f'<div class="card" style="flex:1;border-top:8px solid {c}"><h3 style="font-size:21px">{a}</h3><p style="font-size:17px">{b}</p><p style="font-size:15px;color:var(--accD);margin-top:8px">→ {d}</p></div>' for a,b,d,c in [
  ("0.39秒の判断","前衛の勝負は反応からインパクトまで約0.39秒。読みが半歩早い選手が上に残る","ライフキネティック：予測・周辺視・切り替え",ACC),
  ("足と手の分離","速く動きながら、面のタッチはぶれない。足につられる選手は競った場面でミスが出る","上下の分離：分離力を数字で追う",RED),
  ("ペアのリズム","2人の動き出しとコールがそろい、ペアとして1つに動ける","スポーツリズム：スプリットとペア同期",BLUE),
  ("最後の1本","ゲームポイント・ファイナルで、普段どおりの判断と手元を保てる","本番の条件：疲労・緊張・騒音の中で",NAVY)]) + '</div>'
 + '<p style="margin-top:18px">技術と戦術は監督の領域。この12週は、その技術を<b>全国の舞台で出し切るための土台</b>をつくります。</p>',
 "0.39秒は、ソフトテニスのボレー動作を計測した研究の計測例です（畠山、北翔大学）。"))

# 4 年間の流れ（スイムレーン）
months = ["1月","2月","3月","4〜5月","6月","7〜8月"]
lanes = [("全体テーマ", ["診断と土台","分離と統合","競技化","本番化","勝ち切る","仕上げ"], NAVY),
         ("ライフキネティック", ["見る・数える・切り替える基礎","二つの指示を同時に","コートで予測と判断","緊張・疲労の中で","相手ごとの読み","短時間で整える"], ACC),
         ("スポーツリズム", ["一定のテンポで足をそろえる","テンポ変化・ポリリズム","相手の打球間隔に合わせる","ペアで同期","試合のリズムに合わせる","大会前のリズム調整"], BLUE)]
grid = '<div style="display:grid;grid-template-columns:170px repeat(6,1fr);gap:6px">' + '<div></div>' + "".join(f'<div style="text-align:center;font-weight:bold;color:{NAVY};font-size:16px;background:{"#eef3d6" if i<3 else "var(--bg)"};border-radius:8px;padding:6px">{m}</div>' for i,m in enumerate(months))
for name, cells, col in lanes:
    grid += f'<div style="font-weight:bold;font-size:16px;color:{NAVY};display:flex;align-items:center">{name}</div>' + "".join(f'<div style="background:{col if i<3 else "var(--bg)"};color:{"#fff" if (col in (NAVY,BLUE) and i<3) else NAVY};border-radius:8px;padding:10px 8px;font-size:14.5px;line-height:1.4;min-height:66px">{c}</div>' for i,c in enumerate(cells))
grid += '</div>'
S.append(slide(1, "8月までの全体の流れ", "冬の12週は、<em>8月から逆算した最初の3段</em>",
 grid + '<p style="margin-top:14px;font-size:17px">色のついた1〜3月が、この資料の範囲です。4月以降は、3月末の測定結果をもとに先生と一緒に組み立てます。</p>'))

# 5 毎週月曜の基本形
seg = [("5分","測定","#9aa6b8",5),("10分","スポーツリズム",BLUE,10),("15分","ライフキネティック",ACC,15),("20分","上下の分離→コートの形",RED,20),("10分","ふりかえり・宿題","#9aa6b8",10)]
bar = "".join(f'<div style="flex:{w};min-width:110px;background:{c};color:{"#fff" if c in (BLUE,RED) else NAVY};padding:14px 8px;text-align:center"><b style="font-size:22px">{a}</b><p style="font-size:15px">{b}</p></div>' for a,b,c,w in seg)
S.append(slide(1, "毎週月曜の基本形", "1回<em>60分</em>の型を毎週くり返し、中身だけを進めていく",
 f'''<div style="display:flex;border-radius:14px;overflow:hidden">{bar}</div>
 <div class="row" style="margin-top:20px">
 <div class="card" style="flex:1"><h3>測定（5分）</h3><p style="font-size:16px">分離力と、反応のミニテストを毎回。その日の状態と、週ごとの変化が見えます。</p></div>
 <div class="card" style="flex:1"><h3>真ん中の45分</h3><p style="font-size:16px">リズム → 脳 → 足×手 → コートの順に、だんだん競技に近づける。成功率60〜80%で難しさを調整。</p></div>
 <div class="card" style="flex:1"><h3>宿題（毎日5分）</h3><p style="font-size:16px">月曜から次の月曜まで、家や練習前にできるメニューを1つ渡し、続けた日数を記録。</p></div></div>''',
 "場所・時間は現在の取り決めどおり。60分は基本形の例で、実際の時間に合わせて各パートを伸び縮みさせます。"))

# 6-11 月別
def month(kicker, title, theme, vision, rows, lk, srt, check, note=""):
    S.append(slide(1, kicker, title,
     f'''<div class="row" style="gap:16px;margin-bottom:14px"><div class="card" style="flex:1;background:{NAVY};color:#fff"><p style="font-size:15px;color:{ACC}">テーマ</p><b style="font-size:24px">{theme}</b></div>
     <div class="card" style="flex:2;border-left:8px solid {ACC}"><p style="font-size:15px;color:var(--sub)">この月の終わりに、こうなっている</p><p style="font-size:18px">{vision}</p></div></div>'''
     + T(rows, ["回・日付（例）","ねらい","主な活動"], ["18%","24%","58%"]), note))
    S.append(slide(1, kicker + "　活動の詳細", "ライフキネティックと<em>スポーツリズム</em>の中身",
     f'''<div class="row" style="gap:16px">
     <div class="card" style="flex:1;border-top:8px solid {ACC}"><h3 style="font-size:21px">ライフキネティック</h3><ul style="padding-left:1.2em;font-size:16px;line-height:1.6">{"".join(f"<li>{x}</li>" for x in lk)}</ul></div>
     <div class="card" style="flex:1;border-top:8px solid {BLUE}"><h3 style="font-size:21px">スポーツリズムトレーニング</h3><ul style="padding-left:1.2em;font-size:16px;line-height:1.6">{"".join(f"<li>{x}</li>" for x in srt)}</ul></div>
     <div class="card" style="flex:.9;border-top:8px solid {NAVY}"><h3 style="font-size:21px">月末のチェック</h3><ul style="padding-left:1.2em;font-size:16px;line-height:1.6">{"".join(f"<li>{x}</li>" for x in check)}</ul></div></div>'''))

month("1月版", "1月：<em>診断と土台</em> ― 全員の「判断の弱点」を見える化する", "診断と土台",
 "全員の「判断の7つの輪」と分離力の基準値がそろい、選手ごとの重点が決まっている。リズムに合わせて足をそろえられる。",
 [["第1回　1/4","初回診断","7つの輪のテスト・分離力・練習試合の映像。体験メニューで「間違えてOK」の文化をつくる"],
  ["第2回　1/11<br><span style='font-size:13px;color:#5a6476'>成人の日（実施は要相談）</span>","土台①","クロス・タッチ カウント、周辺視フィンガー、一定テンポの足ぶみ"],
  ["第3回　1/18","土台②","速足・静面（ボール乗せステップ）、カラー・トス＆キャッチ、リズム・スプリット"],
  ["第4回　1/25","重点の決定","選手ごとの重点の輪を2つ決めて、前衛・後衛で分かれたメニューを開始"]],
 ["見る・数える・切り替える基礎（クロス・タッチ、周辺視フィンガー）", "ボール1個で、言葉の指示に反応（カラー・トス＆キャッチ）", "速足・静面で「上下の分離」の感覚をつかむ", "ルールはできたらすぐ変える。ミスを笑える雰囲気づくり"],
 ["メトロノーム90〜100で、右・左・右・スプリット", "拍に合わせた足ぶみを、ずれずに30秒", "ペアで同じテンポに合わせる", "4拍目のスプリットを「両足で軽く」"],
 ["全員の基準値（7つの輪・分離力）がそろった", "選手ごとの重点の輪が決まった", "宿題を続けた日数", "先生への1月レポート"],
 "日付は2027年の月曜日。冬休み・祝日の実施は、部の予定に合わせて調整します。")

month("2月版", "2月：<em>分離と統合</em> ― 二つのことを同時にやっても崩れない", "分離と統合",
 "足を速く動かしても面がぶれない。二つの指示（耳と目）を同時に処理できる。6週の中間測定で、1月からの変化が数字で見えている。",
 [["第5回　2/1","二つの指示","ナンバーは足、カラーは面。数字（耳）と色（目）を同時に"],
  ["第6回　2/8","ポリリズム","3拍の足・2拍の手。テンポ変化への追従"],
  ["第7回　2/15","中間測定","6週の測定（7つの輪・分離力）→ 重点の見直し"],
  ["第8回　2/22","移動しながら","サイドステップ・ソフトキャッチ、前衛チェック・ラリー（後衛）"]],
 ["二つの指示を同時に：ナンバーは足、カラーは面", "ルールの入れかえ（逆ルール）で、止める・切り替える力", "選択肢を2つ→4つに増やす（2択→4択カラー）", "前衛：面読みボレーの入り口（見せる時間を長めに）"],
 ["3拍の足・2拍の手（ポリリズム）", "テンポ100→110への変化に、足を合わせ直す", "不規則な拍でのスプリットステップ", "ペアで交互にコールし、リズムをそろえるフットワーク"],
 ["6週の中間測定と、1月との比較", "分離力の推移（毎回の記録）", "重点の輪の見直し", "先生への中間レポート"])

month("3月版", "3月：<em>競技化と本番の条件</em> ― 春の大会で使える形にする", "競技化と本番",
 "冬に鍛えた判断・分離・リズムが、ボレーやラリーの中で出ている。疲労や緊張の中でも成功率が落ちにくい。12週の結果と、4月からの計画が先生の手元にある。",
 [["第9回　3/1","コートで判断","面読みボレー、ストップ・ボレー、4コース・ボレー"],
  ["第10回　3/8","足×手をコートで","反応ステップ・タッチボレー、拍スプリット（相手の打球間隔に合わせる）"],
  ["第11回　3/15","本番の条件","ラストポイント・タッチ（ダッシュ直後・応援の音声・この1本で決まる設定）"],
  ["第12回　3/22<br><span style='font-size:13px;color:#5a6476'>振替休日（実施は要相談）</span>","12週の測定","7つの輪・分離力・重要場面の落ち幅"],
  ["第13回　3/29","報告と次の計画","12週の結果を選手に返し、4〜5月（県大会）に向けた重点を決める"]],
 ["コートで予測：面読みボレー（見せる時間を短く）", "止める判断：ストップ・ボレー", "選ぶ力：4コース・ボレー", "本番の条件：ラストポイント・タッチ"],
 ["拍スプリット：相手の打球音・打球間隔に合わせる", "ペアの同期：2人の動き出しとコールをそろえる", "試合のテンポ（ポイント間の間）のリズムづくり", "緊張したときに戻る「自分のテンポ」を決める"],
 ["12週の最終測定（1月・2月との比較）", "重要場面の落ち幅（本番の条件あり／なし）", "4〜5月の重点の提案", "先生への12週レポート"])

# 12 LKロードマップ
S.append(slide(1, "ライフキネティック ロードマップ", "同じ活動でも、<em>難しさのつまみ</em>で月ごとに進める",
 T([["<b>見る・数える</b>","周辺視フィンガー（顔の近く）","指を外側へ・答えながら片足立ち","ラリー中に指の本数を答える（フィンガー・ラリー）"],
    ["<b>指示に反応</b>","色コール1つ（カラー・トス）","数字と色の二つの指示","球出しの面を読んでコール（面読みボレー）"],
    ["<b>止める・切り替える</b>","ルールを途中で1回入れかえ","逆ルールをくり返す","ポーチの後の「ストップ」（ストップ・ボレー）"],
    ["<b>選ぶ</b>","2択","4択","4コース・ボレー"],
    ["<b>本番の条件</b>","—","時間制限","ダッシュ直後・応援の音声（ラストポイント・タッチ）"]],
   ["力","1月","2月","3月"], ["18%","27%","27%","28%"])
 + '<p style="margin-top:14px;font-size:17px">難しさを上げる5つのつまみ：<b>選択肢の数／見える時間の短さ／ルールの入れかえ／同時に行う課題の数／緊張・疲労・騒音</b></p>'))

# 13 SRTロードマップ
S.append(slide(1, "スポーツリズムトレーニング ロードマップ", "一定のテンポから、<em>相手と試合のリズム</em>へ",
 T([["<b>テンポ</b>","一定（90〜100）","変化（100→110）","不規則・相手の打球間隔"],
    ["<b>足</b>","右・左・右・スプリット","4拍目を左右の1歩に","打球音に合わせて着地（拍スプリット）"],
    ["<b>上下</b>","足だけ","3拍の足・2拍の手（ポリリズム）","足のリズムを保ったままボレー"],
    ["<b>ペア</b>","同じテンポで足ぶみ","交互コールでフットワーク","2人の動き出しとコールの同期"],
    ["<b>自分のテンポ</b>","—","—","緊張したときに戻るポイント間のリズムを決める"]],
   ["要素","1月","2月","3月"], ["18%","27%","27%","28%"])))

# 14 月曜以外
S.append(slide(1, "月曜以外の6日", "週1回でも伸ばすために、<em>毎日5分</em>をつなぐ",
 '<div class="row" style="gap:16px">' + "".join(f'<div class="card" style="flex:1;border-top:8px solid {c}"><h3 style="font-size:20px">{a}</h3><p style="font-size:16px">{b}</p></div>' for a,b,c in [
  ("1月の宿題","クロス・タッチ カウント（数を逆から）／一定テンポの足ぶみ30秒×3",ACC),
  ("2月の宿題","速足・静面（面の持ちかえ）／3拍の足・2拍の手",RED),
  ("3月の宿題","面を使ったボールつき＋拍スプリット／ポイント間の自分のテンポの練習",BLUE)]) + '</div>'
 + '<div class="row" style="margin-top:16px"><div class="honest" style="flex:1">続けた日数を記録（スマホで1タップ）。月曜の最初に全員で確認します。</div><div class="honest" style="flex:1">希望があれば、睡眠時間と練習のきつさの記録も同時に（コンディション管理）。</div></div>'))

# 15 測定と目指す変化
S.append(slide(1, "測定と目指す変化", "目標の数字は、<em>1月の実測値</em>を見てから先生と決める",
 T([["分離力（ステップ中÷静止時）","毎回","1月の値から上がっていく（足につられない）"],
    ["判断の7つの輪","1月・2月・3月","重点の輪のスコアが上がる"],
    ["ボレーの的中数（タッチボレー）","3月","足を全力にしても的中が落ちない"],
    ["重要場面の落ち幅","1月・3月","本番の条件あり／なしの差が小さくなる"],
    ["宿題を続けた日数","毎週","週5日以上を目安に"]],
   ["指標","測る時期","目指す変化"], ["32%","18%","50%"])
 + '<p style="margin-top:14px;font-size:17px">変化は「テスト」「練習の中」「試合」の3段階に分けて報告し、どこまで効果が届いたかを正直にお伝えします。</p>',
 "今の時点で目標の数値は決めていません。1月の実測値（基準）を見てから、無理のない目標を先生と設定します。勝敗・大会成績を保証するものではありません。"))

# 16 指導側の約束
S.append(slide(1, "全国の目線で指導するために", "選手に高い目標を求めるなら、<em>指導する側も高い基準で</em>",
 '<div class="row" style="gap:16px">' + "".join(f'<div class="card" style="flex:1"><h3 style="font-size:20px">{a}</h3><p style="font-size:16px">{b}</p></div>' for a,b in [
  ("毎回の記録","全員の成功率と、難しさの段階を毎回記録。次の月曜のメニューに反映"),
  ("毎週の報告","月曜の夜までに、1枚のミニレポートを先生へ"),
  ("毎月の振り返り","月末に先生と15分。翌月の重点と、練習計画とのすり合わせ"),
  ("映像での確認","練習試合の映像で、判断のミスの型を確認（同意の範囲で）")]) + '</div>'
 + f'<div class="card" style="margin-top:18px;background:{NAVY};color:#fff"><p style="font-size:19px;color:#fff">主役は先生と選手。私は「最強のNo.2」として、インターハイ ベスト4に必要な判断の土台を、<b style="color:{ACC}">毎週の数字で支えます。</b></p></div>'))

# 17 クロージング
S.append(f'''<section class="s dark"><div style="margin-top:150px;max-width:900px"><p class="k" style="color:{ACC}">1月4日（月）から</p>
<h1 style="font-size:48px">8月のベスト4から逆算した、<br>最初の12週を始めましょう</h1>
<p style="font-size:22px">1月：診断と土台　→　2月：分離と統合　→　3月：競技化と本番</p>
<p style="margin-top:40px;font-size:19px;color:#c7d2e3">フォロワーシップコーチ　〇〇 〇〇</p></div></section>''')

out = os.path.join(os.path.dirname(__file__), "..", "ロードマップ_ソフトテニス部_1-3月.html")
open(out, "w", encoding="utf-8").write(page("ソフトテニス部 ロードマップ", ACC, ACCD, S))
print(len(S))
