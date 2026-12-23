# The theaters behind the levels: art/theaters/<name>.webp
#   python tools/art/pack_theaters.py <folder with theater-*.png>
# Then add the name to config/theaters.js (that list sets the order).
import glob
import os
import sys
from PIL import Image

dst = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'art', 'theaters')
os.makedirs(dst, exist_ok=True)
for f in sorted(glob.glob(os.path.join(sys.argv[1], 'theater-*.png'))):
    im = Image.open(f).convert('RGB')
    if im.width > 1000:
        im = im.resize((1000, round(im.height * 1000 / im.width)), Image.LANCZOS)
    out = os.path.join(dst, os.path.basename(f)[8:-4].replace('_', '-') + '.webp')
    im.save(out, quality=80, method=6)
    print(os.path.basename(out), im.size, os.path.getsize(out) // 1024, 'KB')
