"""The capsule of "Flight 4", seen from the left seat. The player's eyes are at the origin looking at +Y (forward in the
game). Controls that move or blink are separate objects, named Cap_*, so the game can find them."""
import math

import bpy
from mathutils import Matrix, Vector as V

from kit import Mesh, bake_shade, lerp, material, smooth, TAU
from props import cube, text

C = V((0.48, 0.1, 0))
RX, RY = 1.55, 1.15
PANEL = Matrix.Translation(V((0.48, 0.8, -0.5))) @ Matrix.Rotation(0.62, 4, 'X')


def wall_y(x):
    return C.y + RY * math.sqrt(max(0.0, 1 - ((x - C.x) / RX) ** 2))


PROF = [(-1.32, 0.94), (-1.2, 1.0), (0.3, 1.0), (0.72, 0.9), (1.02, 0.68), (1.12, 0.5)]


def hull_k(z):
    """how wide the cabin is at height z (1 = full)"""
    for (a, ka), (b, kb) in zip(PROF, PROF[1:]):
        if a <= z <= b:
            return lerp(ka, kb, (z - a) / (b - a))
    return PROF[-1][1]


def shell(k):
    m = Mesh(70)
    prof = PROF
    m.loft([(C.x, C.y, z) for z, _ in prof], lambda t, a: (RX * prof[round(t * 5)][1] + k, RY * prof[round(t * 5)][1] + k), 'PALE', 40, up=(0, 1, 0))
    return m.object('tmp', None, 0)


def cutter(m):
    o = m.object('cut', None, 0)
    o.hide_render = True
    return o


PANE = [(-0.6, -0.2), (0.39, -0.22), (0.41, 0.43), (0.33, 0.52), (-0.3, 0.52), (-0.52, 0.34)]


def pane(s):
    """window outline; s = -1 mirrors it for the right seat"""
    p = PANE if s > 0 else [(2 * C.x - x, z) for x, z in PANE][::-1]
    return p


def build():
    # ---- hull with real openings
    hull = shell(0.07)
    cuts = [shell(0.0)]
    for s in (1, -1):
        m = Mesh(71)
        fr = Matrix.Translation(V((0, 2.4, 0))) @ Matrix.Rotation(math.pi / 2, 4, 'X')
        m.prism(pane(s), 0, 1.75, 'DARK', fr)
        cuts.append(cutter(m))
    for x0, x1 in ((-1.6, -0.7), (1.7, 2.6)):
        m = Mesh(72)
        m.rod((x0, 0.2, 0.12), (x1, 0.2, 0.12), 0.3, 'DARK', None, 28)
        cuts.append(cutter(m))
    for c in cuts:
        b = hull.modifiers.new('b', 'BOOLEAN')
        b.operation = 'DIFFERENCE'
        b.solver = 'EXACT'
        b.object = c
    dg = bpy.context.evaluated_depsgraph_get()
    dg.update()
    me = bpy.data.meshes.new_from_object(hull.evaluated_get(dg))
    for o in (hull, *cuts):
        bpy.data.objects.remove(o)
    me.materials.clear()
    me.materials.append(material('PALE'))
    for p in me.polygons:
        p.material_index = 0
        p.use_smooth = False
    hull = bpy.data.objects.new('Cap_hull', me)
    bpy.context.scene.collection.objects.link(hull)

    m = Mesh(73)
    rnd = m.rnd
    # ---- frames, ribs and padding
    for s in (1, -1):
        out = pane(s)
        path = []
        for a, b in zip(out, out[1:] + out[:1]):
            for k in range(5):
                x, z = lerp(a[0], b[0], k / 5), lerp(a[1], b[1], k / 5)
                path.append((x, wall_y(x) - 0.012, z))
        m.loft(path, 0.034, 'DARK', 8, up=(0, 1, 0), closed=True)
        for q in path[::3]:
            m.rod(V(q) - V((0, 0.03, 0)), V(q) - V((0, 0.044, 0)), 0.011, 'METAL', None, 8)
    for x, ax in ((-1.045, 1), (2.005, -1)):
        m.ring((x, 0.2, 0.12), 0.31, 0.034, 'DARK', (1, 0, 0), None, 30, 8)
        for k in range(10):
            a = TAU * k / 10
            q = V((x + 0.03 * ax, 0.2 + math.cos(a) * 0.31, 0.12 + math.sin(a) * 0.31))
            m.rod(q, q + V((0.014 * ax, 0, 0)), 0.012, 'METAL', None, 8)
    # pillar between the two windows, ceiling beam with switches and light strips
    m.box((0.48, wall_y(0.48) - 0.03, 0.14), (0.1, 0.09, 0.9), 'DARK', 0.02)
    for z, x0, x1 in ((0.61, -0.42, 1.38),):
        m.loft([(lerp(x0, x1, k / 14), wall_y(lerp(x0, x1, k / 14)) * 0.93, z + 0.03) for k in range(15)], lambda t, a: (0.06, 0.075), 'METAL', 8, up=(0, 0, 1), flat=True)
    fr = Matrix.Translation(V((0.48, 0.62, 0.86))) @ Matrix.Rotation(-1.15, 4, 'X')
    cube(m, fr, V((0, 0, 0)), (1.7, 0.07, 0.4), 'DARK', 0.02)
    for j in range(3):
        for i in range(15):
            c = V((-0.77 + i * 0.11, -0.04, -0.12 + j * 0.12))
            k = rnd.random()
            if k < 0.6:
                cube(m, fr, c, (0.045, 0.012, 0.05), 'PALE', 0.004)
                m.rod(fr @ (c + V((0, -0.004, 0))), fr @ (c + V((0, -0.04, rnd.choice((-0.016, 0.016))))), 0.0055, 'METAL', None, 6, 0.0075)
            else:
                cube(m, fr, c, (0.055, 0.014, 0.035), rnd.choice(('LIGHT', 'SCREEN', 'RED', 'METAL')), 0.004)
    for s in (-1, 1):
        cube(m, fr, V((0.0 + 0.45 * s, -0.035, 0.26)), (0.62, 0.03, 0.05), 'LIGHT', 0.01)
    # ---- padded wall lockers behind and beside
    for a in [math.radians(d) for d in (-150, -118, 118, 150, 180, -96, 96)]:
        x, y = C.x + math.sin(a) * RX * 0.93, C.y + math.cos(a) * RY * 0.93
        for z, h in ((-0.75, 0.62), (-0.12, 0.5)) if abs(math.degrees(a)) > 100 else ((-0.75, 0.62),):
            m.box((x, y, z), (0.52, 0.12, h), 'SUIT', 0.045, (0, 0, -a), segs=2)
            m.box((x * 0.97 + 0.0144, y * 0.95, z + h * 0.28), (0.2, 0.03, 0.03), 'MARK', 0.006, (0, 0, -a))
    # ---- the wall in front of you: padded doors, cables that feed the breaker, a gold handrail
    def on_wall(deg, z, k=1.0):
        a = math.radians(deg)
        return V((C.x + math.sin(a) * RX * k, C.y + math.cos(a) * RY * k, z)), -a

    for deg, z, w, h in ((-50, -0.12, 0.36, 0.38), (-50, 0.68, 0.3, 0.2), (-66, -0.42, 0.3, 0.2)):
        q, rz = on_wall(deg, z, 0.965)
        m.box(q, (w, 0.06, h), 'SUIT', 0.03, (0, 0, rz), segs=2)
        q2, _ = on_wall(deg, z + h * 0.3, 0.925)
        m.box(q2, (w * 0.5, 0.02, 0.028), 'MARK', 0.005, (0, 0, rz))
        q3, _ = on_wall(deg, z - h * 0.32, 0.925)
        m.box(q3, (0.05, 0.03, 0.03), 'METAL', 0.006, (0, 0, rz))
    for k, (r, mat) in enumerate(((0.016, 'RED'), (0.012, 'DARK'), (0.014, 'METAL'), (0.01, 'GOLD'))):
        zs = [lerp(0.3, 1.1, i / 12) for i in range(13)]
        m.loft([on_wall(-53 - k * 1.9, z, hull_k(z) - 0.022)[0] for z in zs], r, mat, 8, up=(0, 1, 0))
        zs = [lerp(0.3, -0.7, i / 10) for i in range(11)]
        m.loft([on_wall(-53 - k * 1.9, z, 0.975)[0] for z in zs], r, mat, 8, up=(0, 1, 0))
    m.loft([on_wall(-71, z, 0.9 if 0 < i < 4 else 0.97)[0] for i, z in enumerate((-0.2, -0.18, 0.12, 0.42, 0.44))], 0.016, 'GOLD', 10, up=(0, 1, 0))
    # seams and rivets under the glass
    for z in (-0.262, -0.45):
        m.loft([(x, wall_y(x) - 0.004, z) for x in [-0.86 + 2.68 * i / 26 for i in range(27)]], 0.007, 'DARK', 6, up=(0, 1, 0))
    for i in range(30):
        x = -0.84 + 2.64 * i / 29
        q = V((x, wall_y(x) + 0.002, -0.29))
        m.rod(q, q - V((0, 0.012, 0)), 0.007, 'METAL', None, 6)
    # floor
    m.loft([(C.x, C.y, -1.3), (C.x, C.y, -1.26)], lambda t, a: (RX * 0.98, RY * 0.98), 'DARK', 32, up=(0, 1, 0))

    # ---- console
    cube(m, PANEL, V((0, 0.02, -0.03)), (2.3, 0.52, 0.09), 'DARK', 0.025)
    m.loft([PANEL @ V((x, -0.25, 0.01)) for x in (-1.12, 1.12)], 0.028, 'PALE', 10, up=(0, 0, 1))
    for x, w in ((-0.79, 0.24), (-0.48, 0.3), (-0.13, 0.28), (0.2, 0.28), (0.5, 0.3), (0.82, 0.24)):
        cube(m, PANEL, V((x, 0.13, 0.02)), (w + 0.03, 0.2, 0.02), 'METAL', 0.006)
        cube(m, PANEL, V((x, 0.13, 0.031)), (w, 0.17, 0.004), 'SCREEN', 0)
        for k in range(6):  # drawn traces
            u = -w / 2 + w * (k + 0.7) / 6.6
            h = 0.03 + 0.1 * rnd.random()
            cube(m, PANEL, V((x + u, 0.055 + h / 2, 0.034)), (w * 0.09, h, 0.002), 'DARK', 0)
    for i in range(24):
        x = -1.06 + i * 0.092
        if -0.92 < x < -0.02:
            continue
        cube(m, PANEL, V((x, -0.1, 0.022)), (0.055, 0.045, 0.016), rnd.choice(('LIGHT', 'SCREEN', 'PALE', 'METAL', 'RED')), 0.004)
        m.rod(PANEL @ V((x, -0.18, 0.015)), PANEL @ V((x, -0.175, 0.055)), 0.006, 'METAL', None, 6, 0.008)
    # ---- the companion's seat
    sx = 0.96
    m.box((sx, -0.37, -0.36), (0.62, 0.12, 1.25), 'DARK', 0.05)
    m.box((sx, -0.3, -0.36), (0.5, 0.05, 1.05), 'MARK', 0.02)
    m.box((sx, -0.04, -1.0), (0.6, 0.62, 0.1), 'DARK', 0.04)
    m.box((sx, -0.33, 0.16), (0.44, 0.1, 0.28), 'PALE', 0.04)
    for s in (-1, 1):
        m.rod((sx + 0.27 * s, -0.36, 0.3), (sx + 0.27 * s, -0.42, -1.25), 0.025, 'METAL')
        m.box((sx + 0.34 * s, 0.0, -0.66), (0.09, 0.5, 0.05), 'DARK', 0.018)
    # my own armrests
    for x in (-0.36, 0.36):
        m.box((x, 0.3, -0.62), (0.13, 0.62, 0.06), 'DARK', 0.02)
        m.rod((x, 0.36, -0.64), (x, 0.36, -1.28), 0.03, 'METAL')
    rest = m.object('Cap_inside', None, 0.6, 0.35, (hull,))
    bake_shade(hull, 0.6, 0.4, (rest,))
    # her name, painted by hand under the window
    sign = text('PAULET 4', 0.088, 'RED')
    sign.name = 'Cap_name'
    u = (0.06 - C.x) / RX
    slope = math.atan(-RY * u / (RX * math.sqrt(1 - u * u)))
    sign.matrix_world = Matrix.Translation(V((0.06, wall_y(0.06) - 0.035, -0.352))) @ Matrix.Rotation(slope, 4, 'Z') @ Matrix.Rotation(math.pi / 2, 4, 'X')
    bake_shade(sign, 0.05, 0.05)

    # ---- moving parts, each with its own origin
    parts = {}

    def part(name, origin, make, rot=None):
        p = Mesh(80)
        make(p)
        o = p.object(name, None, 0.35, 0.08)
        o.matrix_world = Matrix.Translation(V(origin)) @ (rot or Matrix())
        parts[name] = o

    tilt = Matrix.Rotation(0.62, 4, 'X')
    at = lambda x, y: PANEL @ V((x - C.x, y, 0.02))

    def engine(p):
        cube(p, Matrix(), V((0, 0, 0)), (0.1, 0.12, 0.022), 'PALE', 0.006)
        cube(p, Matrix(), V((0, -0.012, 0.018)), (0.07, 0.07, 0.022), 'RED', 0.008)
        p.rod((0.0, 0.042, 0.01), (0, 0.042, 0.016), 0.012, 'LIGHT', None, 12)

    for i in range(3):
        part(f'Cap_engine{i}', at(0.13 + i * 0.125, -0.13), engine, tilt)

    def stage(p):
        for k in range(8):
            a = TAU * k / 8
            cube(p, Matrix.Rotation(a, 4, 'Z'), V((0.062, 0, 0)), (0.03, 0.045, 0.02), 'DARK' if k % 2 else 'GOLD', 0.003)
        p.rod((0, 0, -0.01), (0, 0, 0.03), 0.046, 'GOLD', None, 24, 0.042)

    part('Cap_stage', at(-0.02, -0.13), stage, tilt)

    def escape(p):
        p.rod((0, 0, -0.02), (0, 0, 0.09), 0.014, 'METAL', None, 10)
        for k in range(7):
            p.rod((-0.07 + k * 0.02, 0, 0.1), (-0.05 + k * 0.02, 0, 0.1), 0.019, 'GOLD' if k % 2 else 'DARK', None, 12)
        cube(p, Matrix(), V((0, 0, -0.01)), (0.17, 0.09, 0.02), 'RED', 0.006)

    part('Cap_escape', at(-0.24, -0.13), escape, tilt)

    def breaker(p):
        cube(p, Matrix(), V((0, 0, 0)), (0.2, 0.05, 0.26), 'DARK', 0.012)
        cube(p, Matrix(), V((0, -0.03, 0.0)), (0.05, 0.012, 0.16), 'METAL', 0.003)
        for z, mat in ((0.098, 'LIGHT'), (-0.098, 'RED')):
            p.rod((0.055, -0.026, z), (0.055, -0.034, z), 0.014, mat, None, 12)
        for x in (-0.075, 0.09):
            for k in range(4):
                cube(p, Matrix(), V((x, -0.027, 0.09 - k * 0.06)), (0.022, 0.006, 0.03), 'GOLD', 0)

    w = Matrix.Rotation(0.86, 4, 'Z')
    part('Cap_breaker', (-0.74, 0.72, 0.3), breaker, w)

    def lever(p):
        p.rod((0, 0, 0), (0, -0.075, 0), 0.011, 'METAL', None, 10)
        p.rod((-0.028, -0.078, 0), (0.028, -0.078, 0), 0.016, 'RED', None, 14)

    part('Cap_lever', V((-0.74, 0.72, 0.3)) + w @ V((0, -0.032, 0)), lever, w)

    def throttle(p):
        p.loft([(0, 0, 0), (0, 0.01, 0.07), (0, 0.02, 0.13)], 0.013, 'METAL', 10, up=(0, 1, 0))
        p.rod((-0.05, 0.02, 0.14), (0.05, 0.02, 0.14), 0.022, 'DARK', None, 14)

    part('Cap_throttle', (-0.36, 0.52, -0.59), throttle)

    def stick(p):
        p.loft([(0, 0, z) for z in (-0.02, 0.0, 0.02)], lambda t, a: (0.05, 0.05), 'DARK', 14)
        p.loft([(0, 0, 0.0), (0, 0.004, 0.08), (0, -0.004, 0.16)], lambda t, a: 0.02 + 0.007 * t, 'DARK', 12, up=(0, 1, 0))
        p.rod((0, -0.006, 0.16), (0, -0.007, 0.172), 0.013, 'RED', None, 10)

    part('Cap_stick', (0.36, 0.52, -0.59), stick)
    root = bpy.data.objects.new('Capsule', None)
    bpy.context.scene.collection.objects.link(root)
    for o in (hull, rest, sign, *parts.values()):
        o.parent = root
    return root
