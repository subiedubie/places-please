"""Builds the painted Playbill cards (needs Pillow and numpy).

  python pack_cards.py ART_FOLDER REPO_FOLDER birds [flowers ...]

ART_FOLDER holds card-frame.png, card-frame-gold.png, card-back.png, pack.png
and set-<name>-0.png ... set-<name>-8.png (number 8 is the gold card).
Writes art/cards-common.webp (red back, gold back, red pack, gold pack) and one
art/cards/<name>.webp per set: three rows of three cards, painting and frame
together. The game writes the names and stars itself (ui/cards.js).
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

CW, CH = 400, 560          # one card in the finished sheet
F = 1000, 1400             # the size of the frame pictures
# Where the painting goes behind each frame: left, top, right, bottom, corner.
PLAIN = (36, 46, 964, 1354, 46)
GOLD = (92, 150, 908, 1190, 10)
QUALITY = 86
# Paintings whose subject sits too low, behind the ribbon: moved up by this
# part of their height (what is then missing below is mirrored; the ribbon
# covers nearly all of it).
UP = {'fables-0': 0.17, 'fables-4': 0.13, 'wonderland-3': 0.06}

src, repo, names = Path(sys.argv[1]), Path(sys.argv[2]), sys.argv[3:]
out = repo / 'art' / 'cards'
out.mkdir(parents=True, exist_ok=True)

def cover(im, w, h, top=0.35):
    """Fill w x h, cutting off what does not fit (more from the bottom)."""
    k = max(w / im.width, h / im.height)
    im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
    x, y = (im.width - w) // 2, round((im.height - h) * top)
    return im.crop((x, y, x + w, y + h))

def moved_up(im, part):
    n = round(im.height * part)
    if not n: return im
    c = Image.new('RGB', im.size)
    c.paste(im.crop((0, n, im.width, im.height)), (0, 0))
    c.paste(im.crop((0, im.height - n, im.width, im.height)).transpose(Image.FLIP_TOP_BOTTOM), (0, im.height - n))
    return c

def card(painting, frame, box):
    l, t, r, b, corner = box
    c = Image.new('RGBA', F, (0, 0, 0, 0))
    mask = Image.new('L', (r - l, b - t), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, r - l - 1, b - t - 1), corner, fill=255)
    c.paste(cover(painting.convert('RGB'), r - l, b - t), (l, t), mask)
    c.alpha_composite(frame)
    return c.resize((CW, CH), Image.LANCZOS)

def golden(im):
    """The red parts turned to gold; the gold masks turned to crimson."""
    a = np.asarray(im.convert('RGBA')).astype(float)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    red = np.clip((r - g * 1.9) / (r + 1) * 3, 0, 1)[..., None]
    seen = r[(red[..., 0] > 0.6) & (a[..., 3] > 200)]
    lo, hi = np.percentile(seen, 2), np.percentile(seen, 97)
    v = np.clip((r - lo) / (hi - lo), 0, 1)
    ramp = lambda t, stops: np.stack([np.interp(t, [p for p, _ in stops], [c[i] for _, c in stops]) for i in range(3)], -1)
    gold = ramp(v, [(0, (176, 104, 12)), (0.45, (240, 172, 30)), (0.8, (255, 214, 84)), (1, (255, 244, 190))])
    lum = np.clip((0.5 * r + 0.4 * g + 0.1 * b) / 235, 0, 1)
    crimson = ramp(lum, [(0, (52, 0, 14)), (0.6, (176, 16, 48)), (0.85, (222, 50, 78)), (1, (255, 170, 180))])
    a[..., :3] = np.clip(gold * red + crimson * (1 - red), 0, 255)
    return Image.fromarray(a.astype('uint8'), 'RGBA')

def load(name):
    return Image.open(src / name).convert('RGBA').resize(F, Image.LANCZOS)

back, pack = load('card-back.png'), load('pack.png')
sheet = Image.new('RGBA', (CW * 4, CH), (0, 0, 0, 0))
for i, im in enumerate((back, golden(back), pack, golden(pack))):
    sheet.paste(im.resize((CW, CH), Image.LANCZOS), (CW * i, 0))
sheet.save(repo / 'art' / 'cards-common.webp', quality=QUALITY, method=6)

plain, gold = load('card-frame.png'), load('card-frame-gold.png')
for name in names:
    sheet = Image.new('RGBA', (CW * 3, CH * 3), (0, 0, 0, 0))
    for k in range(9):
        p = moved_up(Image.open(src / f'set-{name}-{k}.png').convert('RGB'), UP.get(f'{name}-{k}', 0))
        sheet.paste(card(p, gold if k == 8 else plain, GOLD if k == 8 else PLAIN), (k % 3 * CW, k // 3 * CH))
    f = out / f'{name}.webp'
    sheet.save(f, quality=QUALITY, method=6)
    print(name, f.stat().st_size // 1024, 'KB')
