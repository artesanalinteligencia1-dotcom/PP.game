"""Draws the pen and brush pieces of the interface (panel frames, button strokes) as small SVG files in src/assets/ui.

The menus are pages of the notebook: panels are ruled by hand in ink, a button is one stroke of paint. Cords are kept for
people and for what you have left in a mission (cords.py). Run: python art/ui/ink.py
"""
import math, random
from pathlib import Path

OUT = Path(__file__).resolve().parents[2] / 'src' / 'assets' / 'ui'
PAINT = {'gold': ('#d99a2b', '#f0c25a', '#8f5a12'), 'red': ('#a01c2c', '#d6404c', '#560b16'), 'dark': ('#2a1f2b', '#463443', '#120c14')}
PEN = {'cotton': '#8d8069', 'gold': '#d9a441', 'red': '#d0394a', 'blue': '#6f9fd0'}


def save(name, body, w, h, extra=''):
    (OUT / f'{name}.svg').write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}"{extra} fill="none">{body}</svg>\n', encoding='utf8', newline='\n')


def brush(name, dye, seed):
    """One stroke from left to right: loaded with paint where it starts, dry and split into bristles where it leaves."""
    r = random.Random(seed)
    base, light, dark = PAINT[dye]
    w, h, rows = 320, 80, 26
    body, top, low = [], [], []
    phase = r.random() * 6
    for i in range(rows):
        u = i / (rows - 1)
        y = 7 + u * (h - 14)
        belly = math.sin(math.pi * u) ** 0.45  # the ends of the stroke are round
        x0 = 6 + 15 * (1 - belly) + r.random() * 5
        x1 = w - 5 - 26 * (1 - belly) - r.random() ** 2 * 34
        wave = lambda x: y + 2.2 * math.sin(x / 70 + phase) + 0.8 * math.sin(x / 23 + i)
        pts = [(x0 + (x1 - x0) * k / 9, wave(x0 + (x1 - x0) * k / 9)) for k in range(10)]
        d = 'M' + 'L'.join(f'{a:.0f} {b:.1f}' for a, b in pts)
        body.append(d)
        if r.random() < 0.34:  # a bristle that carried less paint shows near the end
            a = w * (0.52 + r.random() * 0.3)
            low.append(f'M{a:.0f} {wave(a) + 1.4:.1f}L{x1:.0f} {wave(x1) + 1.4:.1f}')
        if 0.1 < u < 0.5 and r.random() < 0.5:
            a = x0 + r.random() * 90
            top.append(f'M{a:.0f} {wave(a):.1f}L{a + 60 + r.random() * 110:.0f} {wave(a + 90):.1f}')
    svg = (f'<g stroke-linecap="round"><path d="{"".join(body)}" stroke="{base}" stroke-width="4.6"/>'
           f'<path d="{"".join(low)}" stroke="{dark}" stroke-width="1.3" opacity=".75"/><path d="{"".join(top)}" stroke="{light}" stroke-width="1.5" opacity=".5"/></g>')
    save(f'brush-{name}', svg, w, h, ' preserveAspectRatio="none"')


def frame(dye, seed=3):
    """border-image, 30 px corners: a rule drawn twice by a hand that does not stop exactly at the corner."""
    r = random.Random(seed)
    c = PEN[dye]
    s = 90
    wob = lambda x, a, p: a * math.sin(x * 2 * math.pi / 30 + p)  # the middle third repeats: the wobble has its period
    out = []
    for inset, width, op, amp in ((11, 2.1, 0.95, 0.7), (15.5, 1.0, 0.5, 0.55)):
        for side in range(4):
            over = 5 + r.random() * 4 if width > 1.5 else -1
            p = r.random() * 6
            pts = []
            x = inset - over
            while x <= s - inset + over:
                pts.append((x, inset + wob(x, amp, p)))
                x += 3
            turn = {0: lambda a, b: (a, b), 1: lambda a, b: (s - b, a), 2: lambda a, b: (s - a, s - b), 3: lambda a, b: (b, s - a)}[side]
            d = 'M' + 'L'.join('{:.1f} {:.1f}'.format(*turn(a, b)) for a, b in pts)
            out.append(f'<path d="{d}" stroke="{c}" stroke-width="{width}" stroke-linecap="round" opacity="{op}"/>')
    save(f'ink-{dye}', ''.join(out), s, s)


def rule(dye, seed):
    """A loose pen line to put under a word (60 px long, repeats)."""
    r = random.Random(seed)
    p = r.random() * 6
    d = 'M' + 'L'.join(f'{x} {4 + 0.9 * math.sin(x * math.pi / 30 + p):.1f}' for x in range(0, 61, 4))
    save(f'rule-{dye}', f'<path d="{d}" stroke="{PEN[dye]}" stroke-width="2"/>', 60, 8, ' preserveAspectRatio="none"')


if __name__ == '__main__':
    brush('gold', 'gold', 4)
    brush('red', 'red', 9)
    brush('dark', 'dark', 14)
    for k in PEN:
        frame(k)
    rule('cotton', 1)
    rule('gold', 2)
