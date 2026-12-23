"""Flight 4: turns the paintings of paint.py into the pictures of the game (src/assets/flight/lift_*.webp).

    python art/flight/cabin.py <folder with lift_*.png>

The cabin was painted with green windows: they become holes, and the sky goes behind. The second parachute of the
splashdown is painted out: there is only one capsule."""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

SRC, OUT = Path(sys.argv[1]), Path(__file__).resolve().parents[2] / 'src/assets/flight'


def smooth(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def cabin():
    im = np.asarray(Image.open(SRC / 'lift_cabin.png').convert('RGB')).astype(np.float32) / 255
    r, g, b = im[..., 0], im[..., 1], im[..., 2]
    rest = np.maximum(r, b)
    a = 1 - smooth(g - rest, 0.1, 0.3)
    # what is left of the green light on the edges and on the helmets goes away
    im[..., 1] = np.minimum(g, rest * 1.02)
    # only the two windows are open, not a lamp that happens to be green
    y, x = np.mgrid[0:im.shape[0], 0:im.shape[1]]
    a = np.where((y < im.shape[0] * 0.63) & (x > im.shape[1] * 0.05) & (x < im.shape[1] * 0.95), a, 1)
    out = Image.fromarray((np.dstack([im, a]) * 255 + 0.5).astype(np.uint8), 'RGBA')
    out.save(OUT / 'lift_cabin.webp', quality=84, method=6)


def fall():
    im = np.asarray(Image.open(SRC / 'lift_fall.png').convert('RGB')).astype(np.float32)
    grain = im[60:560, 200:560] - np.asarray(Image.fromarray(im[60:560, 200:560].astype(np.uint8)).filter(ImageFilter.GaussianBlur(6))).astype(np.float32)

    def paint_out(x0, x1, y0, y1, right=True):
        a = im[y0:y1, x0 - 14:x0].mean(1, keepdims=True)
        b = im[y0:y1, x1:x1 + 14].mean(1, keepdims=True) if right else a
        k = np.linspace(0, 1, x1 - x0)[None, :, None]
        patch = a * (1 - k) + b * k + grain[: y1 - y0, : x1 - x0] * 0.8
        yy, xx = np.mgrid[0:y1 - y0, 0:x1 - x0]
        m = smooth(np.minimum(np.minimum(xx, x1 - x0 - 1 - xx), np.minimum(yy, y1 - y0 - 1 - yy)), 0, 10)[..., None]
        im[y0:y1, x0:x1] = im[y0:y1, x0:x1] * (1 - m) + patch * m

    paint_out(500, 826, 345, 430, right=False)
    paint_out(500, 826, 415, 560)
    paint_out(580, 760, 545, 760)
    return Image.fromarray(np.clip(im, 0, 255).astype(np.uint8))


cabin()
for f in sorted(SRC.glob('lift_*.png')):
    if f.stem == 'lift_cabin' or f.stem.count('_') > 1:
        continue
    im = fall() if f.stem == 'lift_fall' else Image.open(f).convert('RGB')
    im.resize((1600, 907), Image.LANCZOS).save(OUT / f'{f.stem}.webp', quality=80, method=6)
for f in sorted(OUT.glob('lift_*.webp')):
    print(f.name, f.stat().st_size // 1024, 'KB')
