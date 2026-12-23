"""Draws the cord that burns in the crewed missions (one tile for each dye) as small SVG files in src/assets/ui.

Cords mean one thing: a person tied to you, or what you have left. Frames and buttons are ink (ink.py). Run: python art/ui/cords.py
"""
import math, random
from pathlib import Path

OUT = Path(__file__).resolve().parents[2] / 'src' / 'assets' / 'ui'
INK = '#08060c'
# base, light strand, dark strand
DYE = {
    'cotton': ('#b9aa8b', '#e2d6bb', '#6f6250'),
    'gold': ('#c98f22', '#f0c25a', '#7a4f10'),
    'red': ('#9c1b2a', '#d6404c', '#4f0a14'),
    'blue': ('#3f6da3', '#86b4e2', '#1d3a5f'),
}
N = 'vector-effect="non-scaling-stroke"'


def path(pts, close=False):
    return 'M' + 'L'.join(f'{x:.1f} {y:.1f}' for x, y in pts) + ('Z' if close else '')


def cord(pts, w, dye, seed=1, fuzz=0.5):
    """A twisted cord along the points: ink edge, dyed body, diagonal strands and loose fibres."""
    base, light, dark = DYE[dye]
    r = random.Random(seed)
    d = path(pts)
    out = [f'<path d="{d}" stroke="{INK}" stroke-width="{w + 4}" {N}/>', f'<path d="{d}" stroke="{base}" stroke-width="{w}" {N}/>']
    strands, lights, hairs = [], [], []
    run, step = 0.0, w * 0.95
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        L = math.hypot(x1 - x0, y1 - y0)
        if not L:
            continue
        tx, ty = (x1 - x0) / L, (y1 - y0) / L
        nx, ny = -ty, tx
        run += L
        if run >= step:
            run -= step
            h = w * 0.46
            a = (x1 + nx * h - tx * h * 0.8, y1 + ny * h - ty * h * 0.8)
            b = (x1 - nx * h + tx * h * 0.8, y1 - ny * h + ty * h * 0.8)
            strands.append(f'M{a[0]:.1f} {a[1]:.1f}L{b[0]:.1f} {b[1]:.1f}')
            k = w * 0.36
            lights.append(f'M{a[0] + tx * k:.1f} {a[1] + ty * k:.1f}L{x1 + tx * k:.1f} {y1 + ty * k:.1f}')
            if r.random() < fuzz * 0.4:
                s = r.choice((-1, 1))
                l = w * r.uniform(0.7, 1.5)
                lean = r.uniform(-0.9, 0.9)
                hx, hy = x1 + nx * h * s, y1 + ny * h * s
                hairs.append(f'M{hx:.1f} {hy:.1f}l{(nx * s + tx * lean) * l:.1f} {(ny * s + ty * lean) * l:.1f}')
    out.append(f'<path d="{"".join(strands)}" stroke="{dark}" stroke-width="{max(1.3, w * 0.2):.1f}" {N}/>')
    out.append(f'<path d="{"".join(lights)}" stroke="{light}" stroke-width="{max(1.1, w * 0.18):.1f}" {N}/>')
    if hairs:
        out.append(f'<path d="{"".join(hairs)}" stroke="{base}" stroke-width="0.9" {N}/>')
    return ''.join(out)


def svg(name, w, h, body, stretch=False):
    par = ' preserveAspectRatio="none"' if stretch else ''
    (OUT / name).write_text(f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}" fill="none" stroke-linecap="round" stroke-linejoin="round"{par}>{body}</svg>\n', encoding='utf8', newline='\n')


OUT.mkdir(parents=True, exist_ok=True)
for dye in DYE:
    svg(f'cord-{dye}.svg', 57, 14, cord([(i, 7) for i in range(-6, 64)], 6, dye, 2, 0))
