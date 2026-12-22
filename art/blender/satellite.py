"""The spacewalk of "The Thread": the Earth Watch satellite with its jammed wing, the open hatch and the tools.
Written in the game's own axes (x right, y up, z back) through G(), with the satellite's centre at the origin."""
import math

import bmesh
from mathutils import Matrix, Vector as V

from kit import Mesh, curve, lerp, noise, TAU
from props import quad_panel, text


def G(x, y, z):
    return V((x, -z, y))


def rail(m, a, b, out, r=0.026):
    """handrail: a bar held away from the wall by two feet"""
    a, b, out = V(a), V(b), V(out)
    k = (b - a) * 0.12
    m.loft(curve([a, a + out * 0.8 + k * 0.2, a + out + k, b + out - k, b + out * 0.8 - k * 0.2, b], 16), r, 'GOLD', 8, up=(0.3, 0.2, 1))
    for p in (a, b):
        m.box(p, (0.09, 0.09, 0.09), 'METAL', 0.012)


def frieze(m, frame, n, w, mat='MARK', depth=0.03):
    """stepped Andean band: frame maps (x, y) to the wall, +z = out"""
    for i in range(-n, n + 1):
        h = (0.1, 0.18, 0.26, 0.34)[3 - abs((i + 3 * n + 3) % 7 - 3)]
        b = bmesh.new()
        bmesh.ops.create_cube(b, size=1)
        for v in b.verts:
            v.co = V((v.co.x * w + i * w, v.co.y * h - h / 2, v.co.z * depth))
        m.bm(b, mat, frame)


def wall(x, y, z, ry=0.0):
    """frame on a wall whose outward side is +z in game axes, turned `ry` around the vertical"""
    f = Matrix((G(1, 0, 0), G(0, 1, 0), G(0, 0, 1))).transposed().to_4x4()
    return Matrix.Translation(G(x, y, z)) @ Matrix.Rotation(ry, 4, 'Z') @ f


def letters(m, words, frame, size, mat):
    import bpy
    o = text(words, size, mat)
    b = bmesh.new()
    b.from_mesh(o.data)
    bpy.data.objects.remove(o)
    m.bm(b, mat, frame)


def body():
    m = Mesh(90)
    X, Y, Z = 1.3, 1.85, 1.45
    # four walls of gold foil in two rows, metal frame
    c = [(X, Z), (X, -Z), (-X, -Z), (-X, Z)]
    for i in range(4):
        (x0, z0), (x1, z1) = c[i], c[(i + 1) % 4]
        for j, (y0, y1) in enumerate(((-Y, 0.05), (0.05, Y))):
            front = i == 3
            quad_panel(m, G(x0, y0, z0), G(x1, y0, z1), G(x1, y1, z1), G(x0, y1, z0), 'PALE' if front and j else 'GOLD', 8 if front and j else 7, 0 if front and j else 0.075, i * 5 + j)
        m.rod(G(x0, -Y, z0), G(x0, Y, z0), 0.06, 'METAL', None, 6)
        for y in (-Y, 0.05, Y):
            m.rod(G(x0, y, z0), G(x1, y, z1), 0.045, 'METAL', None, 6)
    m.box(G(0, Y + 0.03, 0), (2 * X + 0.1, 2 * Z + 0.1, 0.1), 'PALE', 0.02)
    m.box(G(0, -Y - 0.03, 0), (2 * X + 0.1, 2 * Z + 0.1, 0.1), 'DARK', 0.02)
    # name plate and stepped band on the side you arrive at
    f = wall(0, 0, Z)
    frieze(m, f @ Matrix.Translation(V((0, 1.72, 0.03))), 7, 0.165)
    for i, (x, y) in enumerate(((-0.95, -0.55), (0.95, -0.55), (-0.95, -1.5), (0.95, -1.5))):
        m.box(G(x, y, Z + 0.05), (0.34, 0.16, 0.3), 'METAL', 0.02)
        m.rod(G(x, y, Z + 0.1), G(x, y, Z + 0.17), 0.06, 'DARK', None, 10)
    m.box(G(0, -0.95, Z + 0.06), (1.15, 0.14, 1.1), 'PALE', 0.025)
    for k in range(5):
        m.box(G(0, -1.32 + k * 0.19, Z + 0.14), (0.95, 0.05, 0.07), 'DARK', 0.01)
    # handrails: the yellow bars every spacewalker holds
    for x in (-1.12, 1.12):
        rail(m, G(x, -0.25, Z), G(x, 0.95, Z), G(0, 0, 0.16))
    rail(m, G(-0.6, -0.18, Z), G(0.6, -0.18, Z), G(0, 0, 0.16))
    rail(m, G(-0.7, Y + 0.06, 0.9), G(0.7, Y + 0.06, 0.9), G(0, 0.16, 0))
    rail(m, G(-0.7, Y + 0.06, -0.9), G(0.7, Y + 0.06, -0.9), G(0, 0.16, 0))
    # camera looking down at the Earth
    prof = [(-1.9, 0.98), (-2.15, 1.02), (-2.3, 0.94), (-3.7, 0.94), (-3.74, 1.0), (-3.95, 1.0), (-4.0, 0.95), (-4.6, 1.08)]
    m.loft([G(0, y, 0) for y, _ in prof], lambda t, a: prof[round(t * 7)][1], 'PALE', 30, up=(0, -1, 0), caps=(True, False))
    m.loft([G(0, y, 0) for y in (-4.6, -3.2)], lambda t, a: lerp(1.05, 0.85, t), 'DARK', 30, up=(0, -1, 0), caps=(False, True))
    m.ring(G(0, -4.6, 0), 1.065, 0.035, 'METAL', (0, 0, 1), None, 36, 6)
    m.ring(G(0, -2.75, 0), 0.95, 0.05, 'MARK', (0, 0, 1), None, 36, 6)
    for k in range(4):
        a = k * TAU / 4 + 0.78
        m.rod(G(math.cos(a) * 1.05, -1.9, math.sin(a) * 1.05), G(math.cos(a) * 0.96, -3.75, math.sin(a) * 0.96), 0.035, 'METAL', None, 6)
    # dish and masts on top
    m.rod(G(-0.55, Y, -0.3), G(-0.55, Y + 0.75, -0.3), 0.05, 'METAL', None, 8)
    d = G(-0.55, Y + 0.95, -0.2)
    ax = G(-0.25, 0.8, 0.5).normalized()
    m.loft([d + ax * h for h in (0, 0.05, 0.16, 0.32)], lambda t, a: [0.1, 0.34, 0.58, 0.74][round(t * 3)], 'PALE', 26, up=(1, 0, 0), caps=(True, False))
    m.loft([d + ax * h for h in (0.325, 0.18, 0.08)], lambda t, a: [0.735, 0.55, 0.05][round(t * 2)], 'MARK', 26, up=(1, 0, 0), caps=(False, True))
    m.rod(d, d + ax * 0.55, 0.02, 'METAL', None, 6)
    m.ball(d + ax * 0.55, 0.06, 'DARK', None, 10, 8)
    m.rod(G(0.8, Y, -1.0), G(1.0, Y + 1.5, -1.2), 0.018, 'METAL', None, 5)
    m.ball(G(1.0, Y + 1.5, -1.2), 0.05, 'RED', None, 8, 6)
    # wing roots
    for s in (-1, 1):
        m.box(G(s * 1.36, 0.3, 0), (0.12, 0.5, 2.2), 'METAL', 0.03)
        for y in (-0.6, 1.2):
            m.rod(G(s * 1.36, y, -0.25), G(s * 1.36, y, 0.25), 0.07, 'DARK', None, 10)
    # boom with the camera's memory at its end, out of the line's reach
    end = -4.95
    for x, y in ((-0.22, 0.95), (0.22, 0.95), (0, 1.34)):
        m.rod(G(x, y, -Z), G(x * 0.8, y, end), 0.028, 'METAL', None, 6)
    pts = [(-0.22, 0.95), (0.22, 0.95), (0, 1.34)]
    for k in range(6):
        za, zb = lerp(-Z, end, k / 6), lerp(-Z, end, (k + 1) / 6)
        for q in range(3):
            (xa, ya), (xb, yb) = pts[q], pts[(q + 1) % 3]
            m.rod(G(xa, ya, za), G(xb, yb, zb), 0.014, 'METAL', None, 5)
    m.box(G(0, 1.1, end - 0.05), (0.62, 0.1, 0.62), 'DARK', 0.02)
    o = m.object('Eva_body', None, 0.5, 0.6)
    t = Mesh(91)
    letters(t, 'VIGÍA 1', wall(0, 0.74, 1.47), 0.44, 'DARK')
    letters(t, 'PERÚ', wall(0, 0.28, 1.47), 0.22, 'RED')
    t.object('Eva_name', None, 0.1, 0.1)
    return o


def panel():
    """One leaf of the wing: hinge at the origin, 1.6 m to the right, solar cells looking at +z."""
    m = Mesh(92)
    lo, hi, w = -1.0, 1.6, 1.6
    m.box(G(w / 2, (lo + hi) / 2, 0), (w - 0.04, 0.05, hi - lo), 'PALE', 0.012)
    nx, ny = 4, 6
    for i in range(nx):
        for j in range(ny):
            cw, ch = (w - 0.14) / nx, (hi - lo - 0.1) / ny
            x0, y0 = 0.07 + i * cw, lo + 0.05 + j * ch
            for s in (1, -1):
                f = Matrix((G(1, 0, 0), G(0, 1, 0), G(0, 0, 1))).transposed().to_4x4()
                g = 0.018
                q = [(x0 + g, y0 + g), (x0 + cw - g, y0 + g), (x0 + cw - g, y0 + ch - g), (x0 + g, y0 + ch - g)]
                if s > 0:
                    m.prism(q, 0.02, 0.036, 'CELL', f)
    for y in (lo + 0.35, hi - 0.35):
        m.rod(G(0, y - 0.12, 0), G(0, y + 0.12, 0), 0.045, 'METAL', None, 8)
    for y in (lo, hi):
        m.rod(G(0.02, y, 0), G(w - 0.02, y, 0), 0.032, 'GOLD', None, 6)
    # ribs behind
    for x in (0.4, 0.8, 1.2):
        m.box(G(x, (lo + hi) / 2, -0.04), (0.05, 0.04, hi - lo - 0.1), 'METAL', 0.008)
    m.object('Eva_panel', None, 0.35, 0.12)


def strap():
    """The bent scrap of shield that ties the folded wing: two halves that open when it is cut."""
    for s, name in ((1, 'Eva_strap0'), (-1, 'Eva_strap1')):
        m = Mesh(93 + s)
        pts = curve([G(0, 0, 0.02 * s), G(0.05, 0.03 * s, 0.3 * s), G(-0.02, -0.03, 0.62 * s), G(-0.05, 0.02, 0.92 * s), G(-0.3, 0.03, 1.12 * s), G(-0.62, 0.0, 1.32 * s)], 22)
        st = len(m.v)
        m.loft(pts, lambda t, a: (0.115 + 0.02 * math.sin(t * 23), 0.02), 'RED', 8, up=G(1, 0, 0.001), flat=True)
        m.loft([p + G(0.012, 0, 0) for p in pts], lambda t, a: (0.05, 0.022), 'METAL', 8, up=G(1, 0, 0.001), flat=True)
        m.shake(0.03, 6, st)
        for k in (5, 12):
            m.rod(pts[k] + G(0.0, 0, 0), pts[k] + G(0.05, 0, 0), 0.028, 'DARK', None, 8)
        m.object(name, None, 0.3, 0.2)


def latch():
    m = Mesh(96)
    m.box(G(-0.1, 0, -0.02), (0.5, 0.12, 0.34), 'METAL', 0.03)
    m.box(G(0.12, 0, 0.06), (0.2, 0.14, 0.16), 'DARK', 0.02)
    m.ring(G(0.12, 0, 0.15), 0.11, 0.022, 'GOLD', G(0, 0, 1), None, 20, 6)
    m.rod(G(-0.28, 0.1, 0.05), G(-0.28, 0.1, 0.09), 0.035, 'LIGHT', None, 10)
    m.object('Eva_latch', None, 0.4, 0.2)
    m = Mesh(97)
    m.rod(G(0, 0, 0.03), G(0, 0.42, 0.1), 0.03, 'METAL', None, 8)
    m.rod(G(-0.14, 0.44, 0.105), G(0.14, 0.44, 0.105), 0.042, 'MARK', None, 10)
    m.ball(G(0, 0, 0.03), 0.06, 'METAL', None, 12, 8)
    m.object('Eva_lever', None, 0.3, 0.1)


def memory():
    m = Mesh(98)
    m.box(G(0, 0, 0), (0.56, 0.36, 0.44), 'MARK', 0.04)
    m.box(G(0, 0, 0.0), (0.6, 0.12, 0.48), 'DARK', 0.03)
    for x in (-0.2, 0.2):
        m.rod(G(x, 0.2, 0), G(x, 0.34, 0), 0.02, 'METAL', None, 6)
    m.rod(G(-0.22, 0.35, 0), G(0.22, 0.35, 0), 0.03, 'GOLD', None, 8)
    m.rod(G(0.18, 0.08, 0.17), G(0.18, 0.08, 0.195), 0.03, 'LIGHT', None, 10)
    m.object('Eva_memory', None, 0.35, 0.2)


def ship():
    """Home: the airlock with its round hatch open and warm light inside. Front face at z = 1.2."""
    m = Mesh(99)
    z0, R, r = 1.2, 1.5, 0.62
    prof = [(z0 + 0.12, R - 0.12), (z0 + 0.3, R), (3.4, R), (3.45, R + 0.07), (3.7, R + 0.07), (3.75, R), (6.0, R), (6.5, 1.1), (6.9, 1.05)]
    m.loft([G(0, 0, z) for z, _ in prof][::-1], lambda t, a: prof[8 - round(t * 8)][1], 'PALE', 34, up=(0, 0, 1), caps=(True, False))
    # front ring wall with a hole
    m.loft([G(0, 0, z0 + 0.12), G(0, 0, z0), G(0, 0, z0), G(0, 0, z0 + 0.5)], lambda t, a: [R - 0.12, R - 0.3, r + 0.14, r + 0.02][round(t * 3)], 'METAL', 34, up=(0, 0, 1), caps=(False, False), flat=True)
    m.ring(G(0, 0, z0 - 0.02), r + 0.13, 0.065, 'MARK', G(0, 0, 1), None, 36, 8)
    m.loft([G(0, 0, z0 + 0.05), G(0, 0, z0 + 1.5)], r + 0.03, 'PALE', 26, up=(0, 0, 1), caps=(False, False), inward=True)
    m.loft([G(0, 0, z0 + 1.5), G(0, 0, z0 + 1.52)], r + 0.03, 'LIGHT', 26, up=(0, 0, 1))
    for k in range(8):
        a = k * TAU / 8 + 0.2
        m.rod(G(math.cos(a) * 1.02, math.sin(a) * 1.02, z0 - 0.03), G(math.cos(a) * 1.02, math.sin(a) * 1.02, z0 + 0.05), 0.045, 'DARK', None, 8)
    # the door, folded back
    d = Matrix.Translation(G(-1.42, 0.0, 0.72)) @ Matrix.Rotation(-0.55, 4, 'Z')
    st = len(m.v)
    m.loft([G(0, 0, 0), G(0, 0, 0.1), G(0, 0, 0.16)], lambda t, a: [0.68, 0.68, 0.5][round(t * 2)], 'PALE', 26, up=(0, 0, 1))
    m.ring(G(0, 0, -0.02), 0.3, 0.03, 'GOLD', G(0, 0, 1), None, 20, 6)
    m.box(G(0, 0, -0.02), (0.6, 0.04, 0.05), 'GOLD', 0.01)
    m.box(G(0, 0, -0.02), (0.05, 0.04, 0.6), 'GOLD', 0.01)
    for i in range(st, len(m.v)):
        m.v[i] = d @ m.v[i]
    m.box(G(-0.82, 0, z0 - 0.06), (0.26, 0.16, 0.2), 'METAL', 0.02)
    rail(m, G(-0.5, 1.02, z0), G(0.5, 1.02, z0), G(0, 0.02, -0.16))
    rail(m, G(-0.5, -1.02, z0), G(0.5, -1.02, z0), G(0, -0.02, -0.16))
    rail(m, G(1.02, -0.5, z0), G(1.02, 0.5, z0), G(0.02, 0, -0.16))
    # stripes, tanks and engine
    for z in (2.0, 5.4):
        m.ring(G(0, 0, z), R + 0.005, 0.06, 'MARK', G(0, 0, 1), None, 40, 6)
    for k in range(6):
        a = k * TAU / 6 + 0.5
        p0, p1 = G(math.cos(a) * 1.62, math.sin(a) * 1.62, 4.0), G(math.cos(a) * 1.62, math.sin(a) * 1.62, 5.0)
        m.loft([lerp(p0, p1, t) for t in (0, 0.1, 0.25, 0.75, 0.9, 1)], lambda t, a: [0.06, 0.2, 0.26, 0.26, 0.2, 0.06][round(t * 5)], 'GOLD', 14, up=(0, 0, 1))
    m.loft([G(0, 0, z) for z in (6.9, 7.1, 7.5, 7.9)], lambda t, a: [0.3, 0.42, 0.68, 0.82][round(t * 3)], 'DARK', 26, up=(0, 0, 1), caps=(True, False))
    m.loft([G(0, 0, z) for z in (7.9, 7.5, 7.1)], lambda t, a: [0.8, 0.64, 0.36][round(t * 2)], 'METAL', 26, up=(0, 0, 1), caps=(False, True))
    m.object('Eva_ship', None, 0.5, 0.5)


def tools():
    """Held like the hands: origin at the wrist, forward is -Y in Blender."""
    m = Mesh(101)
    for s in (-1, 1):
        m.loft(curve([(0.035 * s, 0.06, 0.03), (0.06 * s, -0.12, 0.03), (0.022 * s, -0.36, 0.03), (0.012 * s, -0.46, 0.03)], 12), 0.0135, 'METAL', 8, up=(0, 0, 1))
        m.loft([(0.036 * s, 0.075, 0.03), (0.06 * s, -0.09, 0.03)], 0.02, 'MARK', 10, up=(0, 0, 1))
        m.prism([(0.004 * s, -0.46), (0.045 * s, -0.47), (0.05 * s, -0.54), (0.016 * s, -0.63), (0.002 * s, -0.6)][::s], 0.012, 0.048, 'DARK')
    m.rod((0, -0.455, 0.0), (0, -0.455, 0.062), 0.022, 'GOLD', None, 12)
    m.object('Eva_cutter', None, 0.3, 0.06)
    for s, name in ((-1, 'Eva_arm_R'), (1, 'Eva_arm_L')):
        # armrest of the jet pack: origin where the wrist rests
        a = Mesh(103 + s)
        a.box((0, 0.2, -0.11), (0.12, 0.62, 0.06), 'PALE', 0.02)
        a.box((0, -0.11, -0.1), (0.15, 0.14, 0.1), 'DARK', 0.02)
        a.box((0, 0.1, -0.075), (0.1, 0.34, 0.03), 'MARK', 0.012)
        a.rod((0, -0.11, -0.06), (0, -0.115, 0.05), 0.016, 'METAL', None, 8)
        a.ball((0, -0.115, 0.062), 0.03, 'RED', None, 12, 8)
        a.rod((0.045 * s, -0.17, -0.09), (0.045 * s, -0.19, -0.09), 0.012, 'LIGHT', None, 8)
        a.object(name, None, 0.4, 0.12)


def build():
    body()
    panel()
    strap()
    latch()
    memory()
    ship()
    tools()
