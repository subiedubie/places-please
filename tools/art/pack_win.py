# The win screen (ui/finish.js): three scenes, their animals, ten bouquets.
#   art/win/bg-<scene>.webp, <animal>-work.webp, <animal>-cheer.webp,
#   trophy.webp, frontrow-1.webp, frontrow-2.webp, bouquet-01.webp ... -10.webp
# Every picture keeps its whole painted frame, so the places in ui/finish.js
# are in the painting's own 1080 x 2340 measure.
#   python tools/art/pack_win.py <folder with the pieces>
import os
import sys
import numpy as np
from PIL import Image

src = sys.argv[1]
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'art', 'win')
os.makedirs(out, exist_ok=True)
ROPE_UP = 1800  # how much rope is added above the mouse


def load(name):
    return Image.open(os.path.join(src, name + '.png'))


def save(im, name, size, q):
    f = os.path.join(out, name + '.webp')
    im.resize(size, Image.LANCZOS).save(f, quality=q, method=6)
    print(name, size, os.path.getsize(f) // 1024, 'KB')


def longer_rope(im):
    """The painted rope is cut straight at its top: carry the same twist on upward."""
    a = np.array(im.convert('RGBA')).astype(np.float32)
    solid = a[..., 3] > 128
    top = int(np.argmax(solid.any(1))) + 6
    mid = lambda y: np.where(solid[y])[0].mean()
    # The twist repeats: find the step (down, across) where the rope matches itself.
    x0, x1 = int(mid(top)) - 45, int(mid(top)) + 45
    band = a[top:top + 70, x0:x1]
    best = min(((np.abs(band - a[top + p:top + p + 70, x0 + d:x1 + d]).mean(), p, d)
                for p in range(24, 130) for d in range(-30, 12)), key=lambda t: t[0])
    _, p, d = best
    print('rope: repeats every', p, 'down', d, 'across, difference', round(float(best[0]), 1))
    big = np.zeros((a.shape[0] + ROPE_UP, a.shape[1], 4), np.float32)
    big[ROPE_UP + top:] = a[top:]
    for y in range(ROPE_UP + top - 1, -1, -1):
        row = big[y + p]
        big[y] = np.roll(row, -d, 0)
        big[y, :max(0, x0 - 400)] = 0
    return Image.fromarray(big.clip(0, 255).astype(np.uint8))


for s in ('curtain', 'cast', 'garden'):
    save(load(f'win-bg-{s}').convert('RGB'), f'bg-{s}', (900, 1950), 80)
for a in ('bear', 'bunny', 'kitten', 'puppy', 'duckling'):
    for pose in ('work', 'cheer'):
        save(load(f'win-{a}-{pose}').convert('RGBA'), f'{a}-{pose}', (560, 672), 84)
m = longer_rope(load('win-mouse-work'))
save(m, 'mouse-work', (560, round(m.height * 0.56)), 84)
save(load('win-mouse-cheer').convert('RGBA'), 'mouse-cheer', (560, 840), 84)
save(load('win-trophy').convert('RGBA'), 'trophy', (560, 560), 84)
for i in (1, 2):
    save(load(f'win-frontrow-{i}').convert('RGBA'), f'frontrow-{i}', (1080, 540), 84)
for i in range(1, 11):
    save(load(f'bouquet_{i:02}').convert('RGBA'), f'bouquet-{i:02}', (700, 840), 84)
