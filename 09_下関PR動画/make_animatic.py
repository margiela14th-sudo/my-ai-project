"""下関PR動画のVコンテ（文字と簡単な図だけの試作）を作る。
本番では背景を実写・素材に差し替える前提。
使い方: python3 make_animatic.py 出力フォルダ
"""
import math, os, subprocess, sys
from PIL import Image, ImageDraw, ImageFilter, ImageFont

W, H, FPS = 1080, 1920, 30
FONT = "/usr/share/fonts/opentype/ipafont-gothic/ipag.ttf"
ORANGE, WHITE, SUB = (255, 150, 60), (255, 255, 255), (220, 225, 235)
out = sys.argv[1]
os.makedirs(f"{out}/frames", exist_ok=True)

def font(s): return ImageFont.truetype(FONT, s)

def ease(t): return 1 - (1 - min(max(t, 0), 1)) ** 3

def bg(top, bottom):
    im = Image.new("RGB", (W, H))
    d = ImageDraw.Draw(im)
    for y in range(H):
        k = y / H
        d.line([(0, y), (W, y)], fill=tuple(int(top[i] * (1 - k) + bottom[i] * k) for i in range(3)))
    return im

BG = {
    "sea": bg((8, 20, 45), (2, 6, 15)),
    "deep": bg((2, 10, 30), (0, 0, 0)),
    "dawn": bg((40, 30, 70), (10, 10, 25)),
    "warm": bg((60, 25, 20), (10, 8, 12)),
}

def rich(d, y, parts, size, alpha):
    """色分けした1行を中央に描く。parts=[(文字, 色)]"""
    f = font(size)
    total = sum(d.textlength(t, font=f) for t, _ in parts)
    x = (W - total) / 2
    for t, c in parts:
        d.text((x + 3, y + 3), t, font=f, fill=(0, 0, 0, int(160 * alpha)))
        d.text((x, y), t, font=f, fill=c + (int(255 * alpha),))
        x += d.textlength(t, font=f)

def caption(im, small, big_lines, lt, y0=260):
    """参考動画と同じ二段テロップ: 小見出し → 大見出し(遅れて出る)"""
    layer = Image.new("RGBA", im.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    a1 = ease(lt / 0.3)
    rich(d, y0, [(small, SUB)], 52, a1)
    for i, line in enumerate(big_lines):
        a = ease((lt - 0.5 - 0.25 * i) / 0.3)
        if a > 0:
            rich(d, y0 + 90 + i * 115 - int((1 - a) * 30), line, 96, a)
    im.alpha_composite(layer)

def scene1(im, lt):  # もし海の底を歩いて県境をこえられたら？
    d = ImageDraw.Draw(im)
    for k in range(3):  # 海面の波
        pts = [(x, 820 + k * 18 + 12 * math.sin(x / 70 + lt * 3 + k)) for x in range(0, W + 10, 10)]
        d.line(pts, fill=(80, 140, 200, 200 - k * 60), width=4)
    d.rectangle([0, 1500, W, 1560], fill=(40, 50, 70, 255))  # 海底の道
    x = 100 + lt * 120
    d.ellipse([x - 22, 1430, x + 22, 1474], fill=ORANGE + (255,))
    caption(im, "もし 海の底を歩いて", [[("県境", ORANGE), ("をこえられたら？", WHITE)]], lt)

def scene2(im, lt):  # 海面下 約58m
    d = ImageDraw.Draw(im)
    d.line([(0, 760), (W, 760)], fill=(80, 140, 200, 255), width=5)
    depth = ease(lt / 1.8) * 780
    d.rectangle([500, 760, 580, 760 + depth], fill=(255, 150, 60, 120))
    d.text((620, 740 + depth), f"-{int(58 * depth / 780)}m", font=font(70), fill=ORANGE + (255,))
    caption(im, "実は 本当に歩ける。深さは", [[("海面下 約", WHITE), ("58", ORANGE), ("m", WHITE)]], lt)

def scene3(im, lt):  # 780m 歩いて約15分
    d = ImageDraw.Draw(im)
    d.rounded_rectangle([90, 1100, 990, 1220], 60, outline=(150, 170, 200, 255), width=5)
    d.line([(540, 1060), (540, 1260)], fill=ORANGE + (255,), width=6)
    d.text((150, 1290), "山口県", font=font(60), fill=WHITE + (255,))
    d.text((750, 1290), "福岡県", font=font(60), fill=WHITE + (255,))
    x = 160 + ease(lt / 3.2) * 760
    d.ellipse([x - 25, 1135, x + 25, 1185], fill=ORANGE + (255,))
    caption(im, "長さは", [[("780", ORANGE), ("m", WHITE)], [("歩いて 約", WHITE), ("15", ORANGE), ("分", WHITE)]], lt)

def scene4(im, lt):  # 入口がある街は 下関
    glow = Image.new("RGBA", im.size, (0, 0, 0, 0))
    r = 80 + ease(lt / 1.2) * 380
    ImageDraw.Draw(glow).ellipse([W/2 - r, 1150 - r, W/2 + r, 1150 + r], fill=(255, 200, 120, 110))
    im.alpha_composite(glow.filter(ImageFilter.GaussianBlur(60)))
    caption(im, "その入口がある街は", [[("山口県 ", WHITE)], [("下関", ORANGE)]], lt, y0=420)

def scene5(im, lt):  # この冬 ゆっくり
    d = ImageDraw.Draw(im)
    spots = ["唐戸市場", "関門トンネル人道", "火の山公園", "巌流島"]
    for i, s in enumerate(spots):
        a = ease((lt - 1.4 - 0.25 * i) / 0.3)
        if a > 0:
            y = 1000 + i * 120
            d.ellipse([260, y + 18, 290, y + 48], fill=ORANGE + (int(255 * a),))
            d.text((320, y), s, font=font(64), fill=WHITE + (int(255 * a),))
    caption(im, "海の下は 15分。", [[("海の上は ", WHITE), ("ゆっくり", ORANGE)], [("見に来てください", WHITE)]], lt)

SCENES = [(scene1, 3.5, "sea"), (scene2, 3.5, "deep"), (scene3, 4.0, "deep"),
          (scene4, 3.0, "dawn"), (scene5, 6.0, "warm")]

n = 0
for fn, dur, key in SCENES:
    for i in range(int(dur * FPS)):
        lt = i / FPS
        z = 1 + 0.04 * lt / dur  # ゆっくりズーム
        base = BG[key].resize((int(W * z), int(H * z)))
        base = base.crop(((base.width - W) // 2, (base.height - H) // 2,
                          (base.width - W) // 2 + W, (base.height - H) // 2 + H)).convert("RGBA")
        fn(base, lt)
        if i < 4:  # カット頭の白フラッシュ(参考動画の切り替えに近い)
            base.alpha_composite(Image.new("RGBA", base.size, (255, 255, 255, int(120 * (1 - i / 4)))))
        base.convert("RGB").resize((540, 960)).save(f"{out}/frames/{n:05d}.png")
        n += 1

subprocess.run(["ffmpeg", "-v", "error", "-y", "-framerate", str(FPS), "-i", f"{out}/frames/%05d.png",
                "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "20", f"{out}/animatic.mp4"], check=True)
print("done", n / FPS, "sec")
