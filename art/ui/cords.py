"""Draws the cords of the interface (loops, knots, lashed frames) as small SVG files in src/assets/ui.

The interface speaks in quipu: cotton cords dyed with cochineal, q'olle flower and indigo. Run: python art/ui/cords.py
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


def bez(p0, p1, p2, p3, n=16):
    return [tuple((1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t * t * c + t ** 3 * d for a, b, c, d in zip(p0, p1, p2, p3)) for t in (i / n for i in range(n + 1))]


def knot(x, y, s, w, dye, tails=True, seed=3):
    """An overhand knot: two loops biting each other, and what is left of the cord hanging."""
    P = lambda *q: [(x + a * s, y + b * s) for a, b in q]
    out = ''
    if tails:
        out += cord(bez(*P((-3, 2), (-9, 14), (-3, 22), (-9, 34))), w * 0.85, dye, seed, 1)
        out += cord(bez(*P((3, 2), (8, 12), (12, 16), (10, 26))), w * 0.85, dye, seed + 1, 1)
    out += cord(bez(*P((-13, 1), (-9, -13), (8, -12), (9, 1))), w, dye, seed + 2, 0)
    out += cord(bez(*P((13, 0), (9, 12), (-8, 13), (-9, 0))), w, dye, seed + 3, 0)
    out += cord(bez(*P((-7, -7), (-1, 2), (3, 0), (8, 8))), w, dye, seed + 4, 0)
    return out


def svg(name, w, h, body, stretch=False):
    par = ' preserveAspectRatio="none"' if stretch else ''
    (OUT / name).write_text(f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}" fill="none" stroke-linecap="round" stroke-linejoin="round"{par}>{body}</svg>\n', encoding='utf8', newline='\n')


def loop(w, h, m, tight, seed):
    """A lasso laid around a word: never a clean ellipse, one side slacker than the other."""
    r = random.Random(seed)
    ph = [r.uniform(0, 6.28) for _ in range(3)]
    cx, cy, a, b = w / 2, h / 2, w / 2 - m, h / 2 - m
    out = []
    for i in range(181):
        t = 1.15 + i / 180 * math.tau
        c, s = math.cos(t), math.sin(t)
        p = 0.52 if tight else 0.62
        wob = 1 + (0.012 if tight else 0.045) * math.sin(3 * t + ph[0]) + (0.008 if tight else 0.03) * math.sin(5 * t + ph[1])
        out.append((cx + a * math.copysign(abs(c) ** p, c) * wob, cy + b * math.copysign(abs(s) ** p, s) * wob))
    return out


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for dye in DYE:
        # the loop of a button, loose and pulled tight (stretches to the size of the word)
        for tight in (False, True):
            pts = loop(300, 84, 9, tight, 11)
            svg(f'loop-{dye}{"-tight" if tight else ""}.svg', 300, 84, cord(pts, 6, dye, 5, 0.9), stretch=True)
        svg(f'knot-{dye}.svg', 44, 60, knot(22, 18, 1.05, 5.5, dye))
        svg(f'ring-{dye}.svg', 120, 120, cord([(60 + (50 + 1.4 * math.sin(3 * t)) * math.cos(t), 58 + (49 + 1.6 * math.sin(2 * t + 1)) * math.sin(t)) for t in (1.7 + i / 120 * math.tau for i in range(121))], 6, dye, 9, 0.7) + knot(60, 106, 0.6, 4, dye, tails=False))
        # one tile of straight cord, for anything long
        svg(f'cord-{dye}.svg', 57, 14, cord([(i, 7) for i in range(-6, 64)], 6, dye, 2, 0))
        svg(f'rope-{dye}.svg', 14, 57, cord([(7, i) for i in range(-6, 64)], 6, dye, 2, 0))
        # a frame lashed at the corners, like sticks tied by hand: nine-slice, 30 px corners
        S, c = 117, 15
        body = ''
        for a0, a1 in ((3, S - 3),):
            for y in (c, S - c):
                body += cord([(x, y + 0.7 * math.sin(x * math.tau / 57)) for x in range(a0, a1 + 1)], 4, dye, int(y), 0.25)
            for x in (c, S - c):
                body += cord([(x + 0.7 * math.sin(y * math.tau / 57), y) for y in range(a0, a1 + 1)], 4, dye, int(x) + 40, 0.25)
        for x in (c, S - c):
            for y in (c, S - c):
                for k in (-1, 1):
                    body += cord(bez((x - 6, y - 6 * k), (x - 2, y - 1 * k), (x + 2, y + 1 * k), (x + 6, y + 6 * k), 8), 3, dye, 7, 0)
        # a patch sewn by hand: running stitches, no two alike (nine-slice, 16 px corners)
        q = random.Random(21)
        base, light, _ = {**DYE, 'cotton': ('#6f6250', '#8f8069', '')}[dye]
        sewn = ''
        for k in range(5):
            u = 8 + k * 16
            for x, y, vert in ((u, 6, 0), (u, 74, 0), (6, u, 1), (74, u, 1)):
                l, j, w = q.uniform(8, 11), q.uniform(-1.3, 1.3), q.uniform(1.7, 2.5)
                dx, dy = (j, l / 2) if vert else (l / 2, j)
                if k in (0, 4):
                    dx, dy = dx * 0.7, dy * 0.7
                a, b = (x - dx, y - dy), (x + dx, y + dy)
                sewn += f'<path d="{path([a, b])}" stroke="{INK}" stroke-width="{w + 2:.1f}"/><path d="{path([a, b])}" stroke="{base}" stroke-width="{w:.1f}"/><path d="M{a[0]:.1f} {a[1] - 0.5:.1f}L{x:.1f} {y - 0.5:.1f}" stroke="{light}" stroke-width="0.8"/>'
        svg(f'stitch-{dye}.svg', 80, 80, sewn)
        if dye != 'blue':
            svg(f'frame-{dye}.svg', S, S, body)
    print(sum(f.stat().st_size for f in OUT.glob('*.svg')) // 1024, 'KB', len(list(OUT.glob('*.svg'))))


main()
