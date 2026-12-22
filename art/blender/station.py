"""The dead station of "Three Knocks". Game axes through G(): the docking port is the origin and looks at +z (towards you);
the corridor goes away along -z: first module, node (Nina, the window), stuck hatch, far module (Tito)."""
import math
import random

import bmesh
from mathutils import Matrix, Vector as V

from kit import Mesh, curve, lerp, TAU
from props import cube
from satellite import G, frieze, letters, rail, wall

R1, R2 = 1.3, 1.75
NODE = (-8.0, -12.0)
END = -22.6


def needles(m, at, out, n, size, spread=0.35, seed=1):
    """frost grows as needles when there is no weight"""
    rnd = random.Random(seed)
    out = V(out).normalized()
    a = out.orthogonal().normalized()
    b = out.cross(a)
    for _ in range(n):
        q, d = rnd.random() * TAU, spread * rnd.random() ** 0.6
        foot = V(at) + a * math.cos(q) * d + b * math.sin(q) * d
        tip = out + a * math.cos(q) * d * 1.3 + b * math.sin(q) * d * 1.3 + V((rnd.random() - 0.5, rnd.random() - 0.5, rnd.random() - 0.5)) * 0.6
        k = size * (0.35 + rnd.random() * 0.9) * (1.2 - d / spread * 0.6)
        a0, tip = foot - out * 0.02, foot + tip.normalized() * k
        m.loft([a0, tip], lambda t, _: lerp(k * 0.15, 0.002, t), 'FROST', 3, up=a, caps=(False, False), flat=True)


def ring_wall(m, z, r0, r1, mat, face, seg=8, turn=TAU / 16):
    """flat ring at depth z between an inner circle r0 and an octagon of apothem r1; face = +1 looks at +z"""
    b = bmesh.new()
    n = 32
    inner, outer = [], []
    for i in range(n):
        a = TAU * i / n
        k = ((a + TAU / 16) % (TAU / 8)) - TAU / 16
        o = r1 / math.cos(k) if seg == 8 else r1
        inner.append(b.verts.new(G(math.cos(a) * r0, math.sin(a) * r0, z)))
        outer.append(b.verts.new(G(math.cos(a) * o, math.sin(a) * o, z)))
    for i in range(n):
        j = (i + 1) % n
        f = [inner[i], outer[i], outer[j], inner[j]]
        b.faces.new(f if face > 0 else f[::-1])
    m.bm(b, mat)


def outside():
    m = Mesh(120)
    rnd = random.Random(12)
    A = 1.95
    prof = [(-23.4, 0.7), (-22.9, 1.5), (-22.4, A), (-12.9, A), (-12.5, 2.3), (-8.0, 2.3), (-7.6, A), (-0.55, A), (-0.35, A - 0.18)]
    m.loft([G(0, 0, z) for z, _ in prof], lambda t, a: prof[round(t * 8)][1], 'PALE', 36, up=(0, 0, 1), caps=(True, False))
    # front wall, the face you fly to
    ring_wall(m, -0.35, 0.6, A - 0.17, 'SUIT', 1, 0)
    m.ring(G(0, 0, -0.36), A - 0.16, 0.05, 'METAL', G(0, 0, 1), None, 40, 6)
    # the port: collar, painted ring, dark throat, three guide petals
    m.loft([G(0, 0, -0.36), G(0, 0, -0.02)], 0.72, 'METAL', 32, up=(0, 0, 1), caps=(False, False))
    m.loft([G(0, 0, -0.05), G(0, 0, 0)], lambda t, a: lerp(0.75, 0.72, t), 'MARK', 32, up=(0, 0, 1), caps=(False, False))
    ring_wall(m, 0.0, 0.54, 0.72, 'MARK', 1, 0)
    m.loft([G(0, 0, 0), G(0, 0, -0.5)], lambda t, a: lerp(0.55, 0.34, t), 'DARK', 32, up=(0, 0, 1), caps=(False, False), inward=True)
    m.loft([G(0, 0, -0.5), G(0, 0, -0.49)], 0.34, 'DARK', 24, up=(0, 0, 1))
    for k in range(3):
        a = k * TAU / 3 + TAU / 4
        c = lambda r, z: G(math.cos(a) * r, math.sin(a) * r, z)
        m.loft([c(0.6, -0.05), c(0.62, 0.12), c(0.5, 0.26)], lambda t, q: (lerp(0.17, 0.06, t), 0.025), 'METAL', 8, up=c(1, 0) - c(0, 0), flat=True)
    for k in range(12):
        a = k * TAU / 12 + 0.13
        if 1.9 < a < 3:
            continue  # the window is there
        m.rod(G(math.cos(a) * 0.82, math.sin(a) * 0.82, -0.36), G(math.cos(a) * 0.82, math.sin(a) * 0.82, -0.28), 0.04, 'DARK', None, 8)
    # aiming cross: black plate, white cross standing in front of it (the real way to see if you are straight)
    c = (0.98, 0.92)
    m.rod(G(c[0], c[1], -0.36), G(c[0], c[1], -0.33), 0.3, 'DARK', None, 26)
    for w, h in ((0.44, 0.05), (0.05, 0.44)):
        m.box(G(c[0], c[1], -0.05), (w, 0.03, h), 'SUIT', 0.006)
    m.rod(G(c[0], c[1], -0.33), G(c[0], c[1], -0.05), 0.014, 'METAL', None, 6)
    # the window: three faces will be there
    w = (-0.98, 0.76)
    m.rod(G(w[0], w[1], -0.37), G(w[0], w[1], -0.335), 0.47, 'DARK', None, 30)
    m.ring(G(w[0], w[1], -0.33), 0.47, 0.05, 'METAL', G(0, 0, 1), None, 30, 8)
    for k in range(10):
        a = k * TAU / 10
        m.rod(G(w[0] + math.cos(a) * 0.47, w[1] + math.sin(a) * 0.47, -0.3), G(w[0] + math.cos(a) * 0.47, w[1] + math.sin(a) * 0.47, -0.27), 0.018, 'DARK', None, 6)
    # vents, plates and rails on the front
    for x, y, sx, sy in ((-1.15, -0.55, 0.5, 0.34), (1.2, -0.4, 0.42, 0.5), (0.0, 1.42, 0.7, 0.26)):
        m.box(G(x, y, -0.33), (sx, 0.08, sy), 'METAL', 0.02)
        for k in range(3):
            m.box(G(x, y + (k - 1) * sy * 0.26, -0.285), (sx * 0.8, 0.03, 0.03), 'DARK', 0.005)
    rail(m, G(-0.75, -1.1, -0.35), G(0.75, -1.1, -0.35), G(0, 0, 0.14), 0.022)
    rail(m, G(1.5, 0.1, -0.35), G(1.25, 0.6, -0.35), G(0, 0, 0.14), 0.02)
    # hull: hoops, stepped band, pipes, boxes, rails
    for z in (-1.3, -4.2, -7.3, -13.4, -17.5, -21.8):
        m.ring(G(0, 0, z), A + 0.01, 0.05, 'MARK' if z in (-1.3, -21.8) else 'METAL', G(0, 0, 1), None, 40, 6)
    for z in (-8.6, -11.9):
        m.ring(G(0, 0, z), 2.32, 0.07, 'METAL', G(0, 0, 1), None, 44, 6)
    for k in range(26):
        a, z = rnd.random() * TAU, rnd.choice((-2.2, -3.2, -5.2, -6.2, -14.6, -15.6, -18.6, -20))
        f = Matrix.Translation(G(math.cos(a) * A, math.sin(a) * A, z)) @ Matrix.Rotation(-a, 4, 'Y')
        cube(m, f, V((0.03, 0, 0)), (0.12, 0.35 + rnd.random() * 0.4, 0.3 + rnd.random() * 0.3), rnd.choice(('PALE', 'GOLD', 'METAL', 'SUIT')), 0.02)
    for k in range(5):
        a = k * TAU / 5 + 0.4
        q = lambda r, z: G(math.cos(a) * r, math.sin(a) * r, z)
        rail(m, q(A, -1.8), q(A, -3.8), q(0.16, 0), 0.024)
        rail(m, q(A, -5.0), q(A, -6.9), q(0.16, 0), 0.024)
        m.loft(curve([q(A + 0.05, -1.5), q(A + 0.09, -4.0), q(A + 0.06, -7.2), q(2.38, -8.4)], 14), 0.035, 'DARK', 6, up=(0, 0, 1))
    # masts of the solar wings and two aerials
    for s in (-1, 1):
        m.rod(G(s * 2.25, 0, -10.2), G(s * 3.05, 0, -10.2), 0.13, 'METAL', None, 12)
        m.box(G(s * 3.05, 0, -10.2), (0.2, 0.7, 0.5), 'DARK', 0.03)
    m.rod(G(0.9, 2.1, -9), G(1.7, 3.9, -8.4), 0.03, 'METAL', None, 6)
    m.rod(G(-0.7, -2.2, -11), G(-1.3, -4.0, -11.6), 0.03, 'METAL', None, 6)
    m.ball(G(1.7, 3.9, -8.4), 0.07, 'RED', None, 10, 8)
    # frost: it leaks out of the port and the window
    for i, (x, y, r) in enumerate(((0.6, -0.42, 0.2), (-0.62, -0.38, 0.18), (0.1, 0.78, 0.16), (-1.42, 0.62, 0.15), (-0.75, 1.12, 0.14), (-1.2, 0.36, 0.12), (1.3, 1.1, 0.1), (0.9, -1.2, 0.2))):
        needles(m, G(x, y, -0.33), G(x * 0.2, y * 0.2, 1), 16, 0.16, r, 30 + i)
    m.object('Sta_out', None, 0.5, 0.5)
    t = Mesh(121)
    letters(t, 'ILLARI', wall(0, -1.42, -0.33), 0.4, 'RED')
    letters(t, 'PERÚ', wall(1.12, 0.45, -0.335), 0.15, 'DARK')
    t.object('Sta_name', None, 0.1, 0.1)


def side(k, R, z, tilt=0.0):
    """frame on wall k of the octagon: x along the wall, y down the corridor, z towards the middle"""
    a = k * TAU / 8
    f = Matrix((G(-math.sin(a), math.cos(a), 0), G(0, 0, -1), G(-math.cos(a), -math.sin(a), 0))).transposed().to_4x4()
    return Matrix.Translation(G(math.cos(a) * R, math.sin(a) * R, z)) @ f


def racks(m, lamps, z0, z1, R, rnd, skip=(), old=False):
    """walls made of padded doors and drawers, dark behind them"""
    cells = max(1, round(abs(z1 - z0)))
    L = abs(z1 - z0) / cells
    w = 2 * R * math.tan(TAU / 16)
    for i in range(cells):
        z = z0 - (i + 0.5) * L
        for k in range(8):
            if (i, k) in skip:
                continue
            f = side(k, R, z)
            b = bmesh.new()
            b.faces.new([b.verts.new((x * (w / 2 + 0.05), y * (L / 2 + 0.005), -0.08)) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
            m.bm(b, 'DARK', f)
            if k == 2 and i % 2 == 0:
                cube(m, f, V((0, 0, -0.02)), (w - 0.06, L - 0.05, 0.06), 'METAL', 0.015)
                cube(lamps, f, V((0, 0, 0.025)), (w * 0.34, L * 0.74, 0.03), 'LIGHT', 0.01)
                continue
            mat = rnd.choices(('SUIT', 'PALE', 'METAL', 'LEATHER' if old else 'PALE'), (5, 4, 2, 2))[0]
            split = rnd.random()
            parts = [(0, 0, w - 0.05, L - 0.05)] if split < 0.4 else [(s * w / 4, 0, w / 2 - 0.05, L - 0.05) for s in (-1, 1)] if split < 0.7 else [(0, s * L / 4, w - 0.05, L / 2 - 0.05) for s in (-1, 1)]
            for x, y, sx, sy in parts:
                gone = rnd.random() < (0.16 if old else 0.07)
                if gone:
                    # an open locker: black hole with cables hanging out
                    for q in range(3):
                        p = [f @ V((x + (rnd.random() - 0.5) * sx * 0.6, y + (rnd.random() - 0.5) * sy * 0.6, h)) for h in (-0.08, 0.1, 0.18 + rnd.random() * 0.14, 0.12)]
                        m.loft(curve(p, 7), 0.011, rnd.choice(('RED', 'GOLD', 'METAL')), 5, up=(0.3, 0.2, 1))
                    continue
                d = rnd.random() * 0.05
                cube(m, f, V((x, y, d / 2 - 0.02)), (sx, sy, 0.08 + d), mat, 0.022)
                top = d + 0.02
                q = rnd.random()
                if q < 0.45:
                    cube(m, f, V((x, y + sy * 0.28, top + 0.012)), (sx * 0.45, 0.035, 0.03), 'MARK' if rnd.random() < 0.4 else 'DARK', 0)
                elif q < 0.65 and sx > 0.4:
                    for h in range(4):
                        cube(m, f, V((x, y - sy * 0.25 + h * 0.07, top + 0.004)), (sx * 0.6, 0.025, 0.015), 'DARK', 0)
                elif q < 0.8:
                    for h in range(3):
                        m.rod(f @ V((x - sx * 0.25 + h * 0.09, y, top - 0.01)), f @ V((x - sx * 0.25 + h * 0.09, y, top + 0.02)), 0.02, rnd.choice(('RED', 'METAL', 'GOLD')), None, 6)
        # hoop between cells
        if i:
            pts = [G(math.cos(TAU * (k + 0.5) / 8) * R / math.cos(TAU / 16) * 0.985, math.sin(TAU * (k + 0.5) / 8) * R / math.cos(TAU / 16) * 0.985, z0 - i * L) for k in range(8)]
            for a, b in zip(pts, pts[1:] + pts[:1]):
                m.rod(a, b, 0.022, 'METAL', None, 5)


def inside():
    m, lamps = Mesh(122), Mesh(123)
    rnd = random.Random(5)
    racks(m, lamps, 0, NODE[0], R1, rnd)
    # the window of the node is wall 4 (left), second and third cells
    racks(m, lamps, NODE[0], NODE[1], R2, rnd, {(1, 4), (2, 4)})
    racks(m, lamps, -12.4, END, R1, rnd, old=True)
    # end walls
    ring_wall(m, 0.0, 0.62, R1 + 0.1, 'METAL', -1)
    ring_wall(m, NODE[0] - 0.01, R1 - 0.02, R2 + 0.1, 'METAL', -1)
    ring_wall(m, NODE[1] + 0.01, 0.6, R2 + 0.1, 'PALE', 1)
    ring_wall(m, -12.4, 0.6, R1 + 0.1, 'PALE', -1)
    m.loft([G(0, 0, NODE[1]), G(0, 0, -12.4)], 0.6, 'DARK', 28, up=(0, 0, 1), caps=(False, False), inward=True)
    ring_wall(m, END, 0.01, R1 + 0.1, 'DARK', 1)
    for z, r in ((0, 0.64), (NODE[1], 0.63), (-12.4, 0.63)):
        m.ring(G(0, 0, z + (0.02 if z == NODE[1] else -0.02)), r, 0.05, 'MARK', G(0, 0, 1), None, 32, 8)
    for z, R in ((NODE[1] + 0.02, 1.2), (-12.42, 0.98)):
        for k in range(8):
            a = (k + 0.5) * TAU / 8
            m.rod(G(math.cos(a) * R, math.sin(a) * R, z), G(math.cos(a) * R, math.sin(a) * R, z + (0.05 if z > -12.2 else -0.05)), 0.05, 'DARK', None, 8)
    # the tunnel home, padded
    m.loft([G(0, 0, 1.5), G(0, 0, 0)], 0.62, 'SUIT', 28, up=(0, 0, 1), caps=(False, False), inward=True)
    for z in (0.35, 0.8, 1.2):
        m.ring(G(0, 0, z), 0.62, 0.03, 'GOLD', G(0, 0, 1), None, 30, 6)
    # rails to pull yourself along
    for z0, z1, R in ((-0.6, -3.6, R1), (-4.2, -7.6, R1), (-8.5, -11.5, R2), (-12.9, -16.4, R1), (-17.0, -21.6, R1)):
        for k in (1, 3, 5, 7):
            a = k * TAU / 8 + 0.12
            q = lambda r, z: G(math.cos(a) * r, math.sin(a) * r, z)
            rail(m, q(R - 0.02, z0), q(R - 0.02, z1), q(-0.12, 0), 0.02)
    # cables from the first module to the far one
    for i, (mat, r) in enumerate((('RED', 0.022), ('DARK', 0.03), ('GOLD', 0.016))):
        a = -0.62 - i * 0.07
        pts = []
        for z in [0.0 - j * 1.1 for j in range(8)]:
            pts.append(G(math.cos(a) * (R1 - 0.05), math.sin(a) * (R1 - 0.05) + 0.05 * math.sin(z * 2.1 + i), z))
        m.loft(curve(pts, 40), r, mat, 6, up=(0, 0, 1))
        pts = [G(math.cos(a) * (R1 - 0.05), math.sin(a) * (R1 - 0.05) + 0.06 * math.sin(z * 1.7 + i), z) for z in [-12.6 - j * 1.1 for j in range(8)]]
        m.loft(curve(pts, 40), r, mat, 6, up=(0, 0, 1))
    # frame of the window, with frost in its corners
    zc = (NODE[0] + NODE[1]) / 2
    hy = R2 * math.tan(TAU / 16)
    c = [(hy, zc + 1), (hy, zc - 1), (-hy, zc - 1), (-hy, zc + 1)]
    x = -R2 + 0.02
    for (y0, z0), (y1, z1) in zip(c, c[1:] + c[:1]):
        m.rod(G(x, y0, z0), G(x, y1, z1), 0.075, 'PALE', None, 8)
        m.rod(G(x + 0.06, y0 * 0.93, zc + (z0 - zc) * 0.95), G(x + 0.06, y1 * 0.93, zc + (z1 - zc) * 0.95), 0.03, 'METAL', None, 6)
        needles(m, G(x + 0.04, y0 * 0.88, zc + (z0 - zc) * 0.88), G(1, 0, 0), 26, 0.13, 0.32, int(50 + y0 * 10 + z0))
    m.rod(G(x, hy, zc), G(x, -hy, zc), 0.045, 'PALE', None, 8)
    # frost: little near the ship, a lot at the far end
    for i in range(54):
        z = -1.5 - 20.8 * rnd.random() ** 0.65
        if NODE[1] - 0.6 < z < NODE[1] + 0.2:
            continue
        R = R2 if NODE[0] > z > NODE[1] else R1
        a = rnd.random() * TAU
        k = lerp(0.09, 0.26, min(1, -z / 20))
        needles(m, G(math.cos(a) * R, math.sin(a) * R, z), G(-math.cos(a), -math.sin(a), 0), 13, k, 0.26 + k * 0.5, 80 + i)
    for i in range(9):
        a = i * TAU / 9
        needles(m, G(math.cos(a) * 0.85, math.sin(a) * 0.85, END + 0.02), G(0, 0, 1), 16, 0.3, 0.34, 150 + i)
        needles(m, G(math.cos(a) * 0.7, math.sin(a) * 0.7, NODE[1] + 0.03), G(0, 0, 1), 8, 0.12, 0.16, 170 + i)
    m.object('Sta_in', None, 0.6, 0.45)
    lamps.object('Sta_lamps', None, 0.1, 0.1)


def hatch():
    """hinge at the origin, the door goes to the right"""
    m = Mesh(124)
    c = 0.66
    m.loft([G(c, 0, -0.06), G(c, 0, 0.02), G(c, 0, 0.09)], lambda t, a: [0.6, 0.62, 0.45][round(t * 2)], 'PALE', 32, up=(0, 0, 1), flat=True)
    m.ring(G(c, 0, 0.15), 0.24, 0.026, 'GOLD', G(0, 0, 1), None, 26, 8)
    for k in range(3):
        a = k * TAU / 3
        m.rod(G(c, 0, 0.14), G(c + math.cos(a) * 0.24, math.sin(a) * 0.24, 0.15), 0.02, 'GOLD', None, 6)
    m.rod(G(c, 0, 0.05), G(c, 0, 0.17), 0.045, 'METAL', None, 12)
    m.rod(G(c, 0.36, 0.07), G(c, 0.36, 0.1), 0.085, 'DARK', None, 18)
    m.ring(G(c, 0.36, 0.1), 0.09, 0.016, 'METAL', G(0, 0, 1), None, 20, 6)
    for y in (-0.22, 0.22):
        m.box(G(0.04, y, 0), (0.16, 0.12, 0.1), 'METAL', 0.02)
    # the side nobody saw for nine days: ribs, a seal, and the marks of someone who knocked
    m.ring(G(c, 0, -0.065), 0.52, 0.03, 'RED', G(0, 0, 1), None, 32, 6)
    for k in range(6):
        a = k * TAU / 6 + 0.26
        m.rod(G(c + math.cos(a) * 0.12, math.sin(a) * 0.12, -0.075), G(c + math.cos(a) * 0.48, math.sin(a) * 0.48, -0.075), 0.022, 'METAL', None, 6)
    m.rod(G(c, 0, -0.06), G(c, 0, -0.12), 0.12, 'DARK', None, 18)
    for k in range(3):
        m.rod(G(c - 0.16 + k * 0.16, -0.3, -0.05), G(c - 0.16 + k * 0.16, -0.3, -0.068), 0.045, 'DARK', None, 7)
    for i, (x, y) in enumerate(((c - 0.4, -0.25), (c + 0.35, 0.3), (c + 0.2, -0.42))):
        needles(m, G(x, y, 0.06), G(0, 0, 1), 12, 0.13, 0.17, 200 + i)
    m.object('Sta_hatch', None, 0.45, 0.2)


def plug():
    """battery connection: +z looks at the middle of the corridor. Loose cable, joined cable and its little lamp apart."""
    m = Mesh(125)
    f = wall(0, 0, 0)
    cube(m, f, V((0, 0, 0.05)), (0.62, 0.46, 0.1), 'DARK', 0.02)
    cube(m, f, V((0, 0.2, 0.108)), (0.62, 0.05, 0.02), 'MARK', 0.004)
    for x in (-0.17, 0.17):
        m.ring(f @ V((x, -0.04, 0.11)), 0.075, 0.018, 'GOLD', G(0, 0, 1), None, 20, 6)
        m.rod(f @ V((x, -0.04, 0.1)), f @ V((x, -0.04, 0.106)), 0.07, 'METAL', None, 16)
    m.object('Sta_plug', None, 0.35, 0.15)

    def cable(name, pts, end, back):
        c = Mesh(126)
        c.loft(curve([f @ V(p) for p in pts], 26), 0.026, 'RED', 8, up=(0.2, 0.1, 1))
        a, b = f @ V(end), f @ V(back)
        c.rod(b, a, 0.062, 'GOLD', None, 14)
        c.rod(lerp(b, a, -0.5), b, 0.045, 'DARK', None, 12)
        c.object(name, None, 0.25, 0.1)

    cable('Sta_loose', [(-0.17, -0.04, 0.1), (-0.17, -0.04, 0.24), (-0.32, -0.12, 0.42), (-0.1, -0.3, 0.52), (0.12, -0.2, 0.42), (0.1, -0.12, 0.36)], (0.1, -0.02, 0.4), (0.1, -0.12, 0.36))
    cable('Sta_joined', [(-0.17, -0.04, 0.1), (-0.17, -0.04, 0.24), (-0.05, -0.1, 0.33), (0.08, -0.08, 0.32), (0.17, -0.04, 0.24)], (0.17, -0.04, 0.11), (0.17, -0.04, 0.22))
    l = Mesh(127)
    l.rod(f @ V((0, 0.1, 0.1)), f @ V((0, 0.1, 0.125)), 0.035, 'LIGHT', None, 14)
    l.object('Sta_led', None, 0.05, 0.05)


def junk():
    """what floats in a house nobody tidies"""
    m = Mesh(130)
    st = len(m.v)
    m.box(G(0, 0, 0), (0.46, 0.22, 0.32), 'SUIT', 0.07, segs=3)
    m.shake(0.03, 5, st)
    m.box(G(0, 0, 0), (0.06, 0.245, 0.34), 'MARK', 0.02)
    m.object('Sta_junk0', None, 0.35, 0.1)
    m = Mesh(131)
    m.box(G(-0.075, 0, 0.012), (0.15, 0.012, 0.21), 'PALE', 0.003, (0, 0.18, 0))
    m.box(G(0.075, 0, 0.012), (0.15, 0.012, 0.21), 'PALE', 0.003, (0, -0.18, 0))
    m.box(G(0, 0, 0), (0.31, 0.008, 0.22), 'LEATHER', 0.003)
    for k in range(6):
        m.box(G(0.08, 0.07 - k * 0.025, 0.026), (0.1, 0.003, 0.006), 'DARK', 0)
    m.object('Sta_junk1', None, 0.3, 0.08)
    m = Mesh(132)
    m.loft([G(0, y, 0) for y in (-0.06, -0.055, 0.06)], lambda t, a: [0.036, 0.04, 0.045][round(t * 2)], 'METAL', 20, up=(1, 0, 0), caps=(True, False))
    m.loft([G(0, y, 0) for y in (0.06, -0.04)], 0.04, 'DARK', 20, up=(1, 0, 0), caps=(False, True), inward=True)
    m.ring(G(0.062, 0, 0), 0.028, 0.008, 'METAL', G(0, 0, 1), None, 14, 6)
    m.ball(G(0, 0.05, 0), 0.036, 'FROST', None, 12, 8)
    m.object('Sta_junk2', None, 0.3, 0.08)
    # a plant that froze in its bag
    m = Mesh(133)
    st = len(m.v)
    m.ball(G(0, -0.09, 0), 0.09, 'LEATHER', None, 14, 10, None, (1, 0.8, 1))
    m.shake(0.02, 9, st)
    rnd = random.Random(3)
    for k in range(7):
        a = k * TAU / 7
        tip = G(math.cos(a) * (0.08 + rnd.random() * 0.07), 0.08 + rnd.random() * 0.12, math.sin(a) * 0.12)
        m.rod(G(0, -0.04, 0), tip, 0.007, 'LEATHER', None, 5, 0.004)
        m.ball(tip, 0.03, 'FROST' if k % 2 else 'MARK', None, 8, 6, None, (1, 0.35, 1.5))
    m.object('Sta_junk3', None, 0.3, 0.08)


def build():
    outside()
    inside()
    hatch()
    plug()
    junk()
