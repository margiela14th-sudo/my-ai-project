"""下関「ふく」PR動画（縦長・60秒）の試作を作る。
背景: Canva の画像生成AIで作ったイラスト（img/ 01〜05.png）
文字・図・動き・BGM: このスクリプト（Pillow / numpy / ffmpeg）
使い方: python3 make_fuku60.py <画像フォルダ> <出力フォルダ>
"""
import math, os, subprocess, sys, wave
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

W, H, FPS = 720, 1280, 30          # 書き出しサイズ（縦長 9:16）
S = W / 1080                       # 1080基準の座標を縮める係数
FONT = "/usr/share/fonts/opentype/ipafont-gothic/ipag.ttf"
ORANGE, WHITE, SUB = (255, 160, 60), (255, 255, 255), (225, 230, 240)
imgdir, out = sys.argv[1], sys.argv[2]
os.makedirs(f"{out}/frames", exist_ok=True)
F = {}
def font(s):
    s = int(s * S)
    if s not in F: F[s] = ImageFont.truetype(FONT, s)
    return F[s]
def ease(t): return 1 - (1 - min(max(t, 0), 1)) ** 3
def pop(t):  # 少し行きすぎて戻る動き
    t = min(max(t, 0), 1); return 1 + 0.25 * math.sin(t * math.pi) * (1 - t)

def grad(top, bottom, w, h):
    im = Image.new("RGB", (w, h)); d = ImageDraw.Draw(im)
    for y in range(h):
        k = y / h
        d.line([(0, y), (w, y)], fill=tuple(int(top[i] * (1 - k) + bottom[i] * k) for i in range(3)))
    return im

def draw_fugu(d, cx, cy, r, puffed):
    """トラフグ風の簡単なイラスト（実写に見えない図）"""
    body = (235, 215, 170); back = (70, 75, 70)
    if puffed:
        for a in range(0, 360, 15):
            x1, y1 = cx + r * math.cos(math.radians(a)), cy + r * math.sin(math.radians(a))
            x2, y2 = cx + r * 1.15 * math.cos(math.radians(a)), cy + r * 1.15 * math.sin(math.radians(a))
            d.line([(x1, y1), (x2, y2)], fill=(200, 180, 140), width=int(r * 0.04))
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=body)
        d.chord([cx - r, cy - r, cx + r, cy + r], 180, 360, fill=back)
        ex = cx + r * 0.35
    else:
        d.polygon([(cx - r * 1.0, cy), (cx - r * 1.5, cy - r * 0.45), (cx - r * 1.5, cy + r * 0.45)], fill=back)
        d.ellipse([cx - r, cy - r * 0.6, cx + r, cy + r * 0.6], fill=body)
        d.chord([cx - r, cy - r * 0.6, cx + r, cy + r * 0.6], 180, 360, fill=back)
        ex = cx + r * 0.5
    d.ellipse([cx - r * 0.15, cy - r * 0.05, cx + r * 0.15, cy + r * 0.25], fill=(25, 25, 25))  # 黒い紋
    for sx in [-0.5, 0.0, -0.2]:
        d.ellipse([cx + r * sx - r * 0.06, cy - r * 0.45, cx + r * sx + r * 0.06, cy - r * 0.33], fill=(250, 245, 230))
    er = r * (0.2 if puffed else 0.16)
    d.ellipse([ex - er, cy - r * 0.35 - er, ex + er, cy - r * 0.35 + er], fill=(255, 255, 255))
    d.ellipse([ex - er * 0.5, cy - r * 0.35 - er * 0.5, ex + er * 0.5, cy - r * 0.35 + er * 0.5], fill=(20, 20, 20))
    d.ellipse([ex + r * 0.15, cy + r * 0.05, ex + r * 0.35, cy + r * (0.3 if puffed else 0.2)], fill=(200, 100, 90))

def make_bg(key):
    """Canvaの画像が無いときに描く背景イラスト（1.12倍の大きさで作りズーム用に余白を持つ）"""
    w, h = int(W * 1.12), int(H * 1.12)
    if key in ("01", "02"):
        im = grad((20, 70, 130), (5, 20, 50), w, h); d = ImageDraw.Draw(im)
        for i in range(18):
            x, y = (i * 137) % w, int(h * 0.45) + (i * 241) % int(h * 0.5)
            r = 6 + i % 10
            d.ellipse([x, y, x + r, y + r], outline=(120, 180, 220), width=2)
        draw_fugu(d, w * 0.52, h * 0.66, w * (0.3 if key == "02" else 0.2), key == "02")
    elif key == "03":
        im = grad((15, 20, 55), (5, 8, 20), w, h); d = ImageDraw.Draw(im)
        for i in range(120):
            x, y = (i * 97) % w, (i * 53) % int(h * 0.5)
            d.point((x, y), fill=(255, 255, 230))
        sea = int(h * 0.68)
        d.rectangle([0, sea, w, h], fill=(8, 18, 40))
        tw1, tw2, top = w * 0.18, w * 0.82, h * 0.42
        for tx in (tw1, tw2):
            d.rectangle([tx - 12, top, tx + 12, sea], fill=(60, 70, 90))
        deck = h * 0.6
        d.line([(0, deck), (w, deck)], fill=(120, 130, 150), width=10)
        pts = [(x, top + (deck - top) * (1 - ((x - (tw1 + tw2) / 2) / ((tw2 - tw1) / 2)) ** 2) * 0.9) for x in range(int(tw1), int(tw2), 8)]
        d.line([(0, deck - 20), (tw1, top)] + pts + [(tw2, top), (w, deck - 20)], fill=(150, 160, 180), width=5)
        for x in range(0, w, 36):
            d.ellipse([x - 5, deck - 5, x + 5, deck + 5], fill=(255, 210, 120))
            d.line([(x, sea + 10), (x, sea + 10 + (x * 7) % 90)], fill=(255, 200, 120), width=3)
        for x in range(0, w, 50):
            d.rectangle([x, sea - 30 - (x * 13) % 60, x + 30, sea], fill=(30, 35, 55))
            d.rectangle([x + 8, sea - 20 - (x * 13) % 40, x + 14, sea - 14 - (x * 13) % 40], fill=(255, 220, 140))
    elif key == "04":
        im = grad((50, 30, 20), (20, 12, 8), w, h); d = ImageDraw.Draw(im)
        cx, cy, R = w / 2, h * 0.66, w * 0.42
        d.ellipse([cx - R, cy - R, cx + R, cy + R], fill=(245, 245, 250), outline=(40, 70, 140), width=24)
        for ring, n in [(0.82, 22), (0.6, 16), (0.38, 10)]:
            for i in range(n):
                a = 2 * math.pi * i / n
                px, py = cx + R * ring * math.cos(a), cy + R * ring * math.sin(a)
                pr = R * 0.13
                d.ellipse([px - pr, py - pr * 0.55, px + pr, py + pr * 0.55], fill=(240, 228, 225), outline=(225, 200, 200), width=2)
        d.ellipse([cx - R * 0.17, cy - R * 0.17, cx + R * 0.17, cy + R * 0.17], fill=(230, 120, 70))
        d.ellipse([cx - R * 0.08, cy - R * 0.08, cx + R * 0.08, cy + R * 0.08], fill=(110, 170, 80))
    else:
        im = grad((45, 25, 15), (15, 8, 5), w, h); d = ImageDraw.Draw(im)
        cx, cy, R = w / 2, h * 0.72, w * 0.4
        d.ellipse([cx - R, cy - R * 0.45, cx + R, cy + R * 0.45], fill=(70, 45, 35))
        d.ellipse([cx - R * 0.9, cy - R * 0.38, cx + R * 0.9, cy + R * 0.3], fill=(225, 210, 170))
        for i, (col, dx, dy) in enumerate([((250, 250, 245), -0.4, -0.1), ((120, 170, 80), 0.3, -0.05),
                                           ((250, 245, 235), 0.0, 0.05), ((230, 220, 190), 0.45, 0.08), ((90, 150, 70), -0.1, -0.15)]):
            d.ellipse([cx + R * dx - R * 0.2, cy + R * dy - R * 0.1, cx + R * dx + R * 0.2, cy + R * dy + R * 0.1], fill=col)
        im = im.convert("RGBA")
        st = Image.new("RGBA", im.size, (0, 0, 0, 0)); sd = ImageDraw.Draw(st)
        for i in range(6):
            x = cx - R * 0.5 + i * R * 0.2
            sd.ellipse([x - 60, cy - R * 0.9 - i * 30, x + 60, cy - R * 0.4 - i * 20], fill=(255, 255, 255, 70))
        im.alpha_composite(st.filter(ImageFilter.GaussianBlur(30)))
        im = im.convert("RGB")
    return im

def load(name):
    p = f"{imgdir}/{name}.png"
    if not os.path.exists(p):
        return make_bg(name)
    im = Image.open(p).convert("RGB")
    r = max(W / im.width, H / im.height) * 1.12
    return im.resize((int(im.width * r), int(im.height * r)), Image.LANCZOS)
IMG = {k: load(k) for k in ["01", "02", "03", "04", "05"]}

def bg_img(key, lt, dur, zoom=(1.0, 1.08), dim=0.35):
    im = IMG[key]
    z = zoom[0] + (zoom[1] - zoom[0]) * lt / dur
    w, h = int(W * 1.0 / z * (im.width / W) / (im.width / W)), 0
    cw, ch = int(im.width / z), int(im.height / z)
    x, y = (im.width - cw) // 2, (im.height - ch) // 2
    frame = im.crop((x, y, x + cw, y + ch)).resize((W, H)).convert("RGBA")
    shade = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(shade)
    for yy in range(0, int(H * 0.45)):  # 上部を暗くして文字を読みやすく
        d.line([(0, yy), (W, yy)], fill=(0, 0, 0, int(200 * (1 - yy / (H * 0.45)) + 255 * dim * 0.3)))
    frame.alpha_composite(shade)
    return frame

def bg_plain(top, bottom):
    im = Image.new("RGBA", (W, H)); d = ImageDraw.Draw(im)
    for y in range(H):
        k = y / H
        d.line([(0, y), (W, y)], fill=tuple(int(top[i] * (1 - k) + bottom[i] * k) for i in range(3)) + (255,))
    return im
PLAIN = {"navy": bg_plain((10, 25, 55), (2, 6, 18)), "ink": bg_plain((25, 20, 30), (5, 5, 8)),
         "red": bg_plain((70, 20, 20), (12, 6, 8))}

def rich(d, y, parts, size, a, scale=1.0):
    f = font(size * scale)
    total = sum(d.textlength(t, font=f) for t, _ in parts)
    if total > W * 0.9:  # 画面からはみ出すときは縮める
        f = ImageFont.truetype(FONT, int(f.size * W * 0.9 / total))
        total = sum(d.textlength(t, font=f) for t, _ in parts)
    x = (W - total) / 2
    for t, c in parts:
        for dx, dy in [(-3, 0), (3, 0), (0, -3), (0, 3), (4, 4)]:
            d.text((x + dx * S, y + dy * S), t, font=f, fill=(0, 0, 0, int(170 * a)))
        d.text((x, y), t, font=f, fill=c + (int(255 * a),))
        x += d.textlength(t, font=f)

def caption(im, small, bigs, lt, y0=230, big=100):
    """参考動画と同じ二段テロップ。大見出しは0.5秒遅れてポップ"""
    lay = Image.new("RGBA", im.size, (0, 0, 0, 0)); d = ImageDraw.Draw(lay)
    rich(d, y0 * S, [(small, SUB)], 54, ease(lt / 0.3))
    for i, line in enumerate(bigs):
        t0 = 0.5 + 0.35 * i
        a = ease((lt - t0) / 0.25)
        if a > 0:
            rich(d, (y0 + 95 + i * (big + 22)) * S, line, big, a, pop((lt - t0) / 0.4))
    im.alpha_composite(lay)

O = lambda t: (t, ORANGE)
Wt = lambda t: (t, WHITE)

# ---- 各場面 ------------------------------------------------------------
def s01(lt, d):  # つかみ
    im = bg_img("01", lt, d, (1.0, 1.12))
    caption(im, "もし 目の前の ふぐが", [[O("本気で"), Wt(" ふくらんだら？")]], lt)
    return im
def s02(lt, d):  # ふくらむ（ズームでポンと大きく）
    z = 1.0 + 0.35 * ease((lt - 0.3) / 0.5)
    im = bg_img("02", lt, d, (z, z + 0.03))
    caption(im, "ふぐは 危険を感じると", [[Wt("水を "), O("飲みこんで")], [Wt("体を まんまるに")]], lt)
    return im
def s03(lt, d):  # 数字（円が大きくなる図）
    im = PLAIN["navy"].copy(); dd = ImageDraw.Draw(im)
    cx, cy = W / 2, 1150 * S
    r0 = 110 * S; k = 1 + 1.0 * ease((lt - 0.6) / 1.2)   # 2〜4倍のイメージ（図は目安）
    dd.ellipse([cx - r0, cy - r0 * 0.6, cx + r0, cy + r0 * 0.6], outline=(140, 170, 210, 255), width=int(4 * S))
    r = r0 * k * 1.25
    dd.ellipse([cx - r, cy - r, cx + r, cy + r], outline=ORANGE + (255,), width=int(8 * S))
    dd.text((cx - 95 * S, cy + r + 30 * S), "ふだん → ふくらむ", font=font(46), fill=SUB + (255,))
    caption(im, "ふくらんだ体は", [[Wt("ふだんの "), O("約2〜4倍")]], lt)
    return im
def s04(lt, d):
    im = bg_img("02", lt, d, (1.25, 1.3), dim=0.6)
    caption(im, "まんまるになるのは", [[Wt("食べられないように")], [O("身を守るため")]], lt)
    return im
def s05(lt, d):  # 着地
    im = bg_img("03", lt, d, (1.15, 1.0))
    glow = Image.new("RGBA", im.size, (0, 0, 0, 0))
    a = ease((lt - 2.0) / 0.6)
    r = (150 + 350 * a) * S
    ImageDraw.Draw(glow).ellipse([W/2 - r, 640*S - r, W/2 + r, 640*S + r], fill=(255, 200, 120, int(90 * a)))
    im.alpha_composite(glow.filter(ImageFilter.GaussianBlur(50)))
    if lt < 2.0:
        caption(im, "そんな ふぐが", [[Wt("たくさん "), O("集まる")], [Wt("港町がある")]], lt)
    else:
        caption(im, "それが", [[Wt("山口県 "), O("下関")]], lt - 2.0, big=130)
    return im
def s06(lt, d):  # ふく と呼ぶ
    im = PLAIN["red"].copy(); dd = ImageDraw.Draw(im)
    a = ease((lt - 2.2) / 0.4)
    f = font(360)
    t = "福"
    tw = dd.textlength(t, font=f)
    dd.text(((W - tw) / 2, 700 * S), t, font=f, fill=(255, 190, 90, int(200 * a)))
    caption(im, "下関では ふぐを", [[Wt("“"), O("ふく"), Wt("”と呼ぶ")]], lt)
    if lt > 2.2:
        lay = Image.new("RGBA", im.size, (0, 0, 0, 0))
        rich(ImageDraw.Draw(lay), 1250 * S, [(t_, SUB) for t_ in ["「福」につながる 縁起もの"]], 56, a)
        im.alpha_composite(lay)
    return im
def s07(lt, d):  # 袋競り（図）
    im = PLAIN["ink"].copy(); dd = ImageDraw.Draw(im)
    x0, x1, y0, y1 = 300 * S, 780 * S, 820 * S, 1060 * S
    dd.rounded_rectangle([x0, y0, x1, y1], int(110 * S), fill=(30, 30, 34, 255), outline=(90, 90, 100, 255), width=int(4 * S))
    m = ease((lt - 0.8) / 1.2)
    for side, col in [(-1, (230, 200, 170)), (1, (215, 185, 155))]:
        cx = W / 2 + side * (300 * S - 230 * S * m)
        dd.rounded_rectangle([cx - 70 * S, 900 * S, cx + 70 * S, 980 * S], int(35 * S), fill=col + (255,))
    if m > 0.95:
        n = int((lt * 3) % 3)
        dd.text((W / 2 - 40 * S, 1110 * S), ["・", "・・", "・・・"][n], font=font(60), fill=SUB + (255,))
    caption(im, "市場では 筒の袋の中で 指を握って", [[Wt("値段を決める")], [O("“袋競り”")]], lt)
    return im
def s08(lt, d):
    im = bg_img("04", lt, d, (1.0, 1.1))
    caption(im, "透けるほど 薄く引いた", [[O("ふく刺し")]], lt, big=130)
    return im
def s09(lt, d):
    im = bg_img("05", lt, d, (1.1, 1.0))
    caption(im, "冬は 湯気の向こうに", [[O("ふくちり")]], lt, big=130)
    return im
def s10(lt, d):  # 締め（冒頭の問いを回収）
    im = bg_img("03", lt, d, (1.0, 1.05), dim=0.8)
    if lt < 2.4:
        caption(im, "本気で ふくらむのは", [[Wt("ふぐに "), O("まかせて")]], lt)
    else:
        caption(im, "あなたは ゆっくり", [[O("福"), Wt("を食べに")], [Wt("下関へ")]], lt - 2.4, big=120)
    return im

SCENES = [(s01, 5), (s02, 6), (s03, 6), (s04, 6), (s05, 7), (s06, 7), (s07, 7), (s08, 6), (s09, 5), (s10, 5)]
assert sum(d for _, d in SCENES) == 60

n = 0; cuts = []
for fn, dur in SCENES:
    cuts.append(n / FPS)
    for i in range(dur * FPS):
        lt = i / FPS
        im = fn(lt, dur)
        if i < 5:  # カット頭の白フラッシュ
            im.alpha_composite(Image.new("RGBA", im.size, (255, 255, 255, int(110 * (1 - i / 5)))))
        if dur * FPS - i <= 6 and fn is SCENES[-1][0]:  # 最後は冒頭に戻れるよう暗転
            im.alpha_composite(Image.new("RGBA", im.size, (0, 0, 0, int(255 * (1 - (dur * FPS - i) / 6)))))
        im.convert("RGB").save(f"{out}/frames/{n:05d}.jpg", quality=90)
        n += 1

# ---- BGM（オリジナル・自作）: ペンタトニックの穏やかなループ＋カット頭の効果音 ----
SR = 44100
t_all = np.zeros(SR * 60)
def note(f, start, length, vol):
    t = np.arange(int(SR * length)) / SR
    env = np.minimum(1, t * 40) * np.exp(-t * 3.0)
    w = (np.sin(2 * np.pi * f * t) + 0.3 * np.sin(4 * np.pi * f * t)) * env * vol
    s = int(start * SR); t_all[s:s + len(w)] += w[:len(t_all) - s]
scale = [293.66, 329.63, 392.0, 440.0, 523.25, 587.33]          # D E G A C D
melody = [0, 2, 3, 2, 4, 3, 2, 1, 0, 2, 3, 5, 4, 3, 2, 3]
beat = 60 / 96
for k in range(int(60 / beat)):
    note(scale[melody[k % len(melody)]], k * beat, 1.2, 0.18)
    if k % 4 == 0: note(scale[0] / 2, k * beat, 2.4, 0.22)      # ベース
for c in cuts[1:]:                                              # 切り替え音
    t = np.arange(int(SR * 0.25)) / SR
    sw = np.sin(2 * np.pi * (1800 - 5000 * t) * t) * np.exp(-t * 18) * 0.25
    s = int(c * SR); t_all[s:s + len(sw)] += sw
fade = np.ones_like(t_all); fade[-SR:] = np.linspace(1, 0, SR)
pcm = np.int16(np.clip(t_all * fade, -1, 1) * 32000)
with wave.open(f"{out}/bgm.wav", "wb") as wf:
    wf.setnchannels(1); wf.setsampwidth(2); wf.setframerate(SR); wf.writeframes(pcm.tobytes())

subprocess.run(["ffmpeg", "-v", "error", "-y", "-framerate", str(FPS), "-i", f"{out}/frames/%05d.jpg",
                "-i", f"{out}/bgm.wav", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "21",
                "-c:a", "aac", "-b:a", "128k", "-shortest", f"{out}/fuku60.mp4"], check=True)
print("done", n / FPS, "sec")
