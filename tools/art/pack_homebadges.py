# Packs the painted Home badges (v67+) into their own sheet:
# art/homebadges.webp + art/homebadges.js. Kept apart from the main atlas, so
# the power-up and gem pictures there are never touched by a badge change.
#   py -3.12 tools/art/pack_homebadges.py <folder with badge-*.png>
# Every PNG named badge-<picture>.png in the folder is packed, where <picture>
# is a name from ui/eventicons.js (trophy, ladder, ...) or a side game's own
# badge (dig, lives, team, ...). A badge left out keeps its older picture.
# The PNGs are badges on a clear background. Each is trimmed to its picture and
# scaled so the disc is FILL of the badge's width, so every ring is one size.
import glob, os, sys
from PIL import Image

SIZE = 288        # each badge, in pixels (the featured card draws one at 92 px = 276 real px on a 3x phone)
COLS = 6
FILL = 0.96      # the disc's width as a share of the badge (the old atlas badges' size)
src = sys.argv[1]
dst = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'art')
files = sorted(glob.glob(os.path.join(src, 'badge-*.png')))
if not files:
    sys.exit('no badge-*.png in ' + src)
rows = (len(files) + COLS - 1) // COLS
sheet = Image.new('RGBA', (COLS * (SIZE + 2), rows * (SIZE + 2)))
frames = {}
for k, path in enumerate(files):
    name = os.path.splitext(os.path.basename(path))[0][len('badge-'):]
    im = Image.open(path).convert('RGBA')
    im = im.crop(im.getchannel('A').point(lambda a: 255 if a > 24 else 0).getbbox())
    # The disc's width sets the scale, so every badge's ring is one size even
    # when its subject pokes up over the top; it sits on the bottom margin.
    scale = SIZE * FILL / im.width
    if im.height * scale > SIZE:
        scale = SIZE / im.height
    w, h = round(im.width * scale), round(im.height * scale)
    im = im.resize((w, h), Image.Resampling.LANCZOS)
    cell = Image.new('RGBA', (SIZE, SIZE))
    cell.paste(im, ((SIZE - w) // 2, SIZE - h - round(SIZE * (1 - FILL) / 2)), im)
    im = cell
    x, y = (k % COLS) * (SIZE + 2), (k // COLS) * (SIZE + 2)
    sheet.paste(im, (x, y))
    frames[name] = [x, y, SIZE, SIZE]
sheet.save(os.path.join(dst, 'homebadges.webp'), quality=90, method=6)
with open(os.path.join(dst, 'homebadges.js'), 'w', newline='\n') as f:
    f.write('// Made by tools/art/pack_homebadges.py. Picture name: [x, y, w, h] in\n')
    f.write('// homebadges.webp; each is one whole round badge.\n')
    f.write('export const HOME_BADGES = {\n')
    for k, at in frames.items():
        f.write(f"  '{k}': {at},\n")
    f.write('};\n')
print(len(frames), 'badges', sheet.size, os.path.getsize(os.path.join(dst, 'homebadges.webp')) // 1024, 'KB')
