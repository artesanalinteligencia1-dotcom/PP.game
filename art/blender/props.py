"""The lander, its cockpit, the boulders and the ice of "The Shadow"."""
import math

import bmesh
import bpy
from mathutils import Matrix, Vector as V

from kit import Mesh, curve, lerp, noise, smooth, TAU


def polar(a, r, z):
    return V((math.sin(a) * r, -math.cos(a) * r, z))


def quad_panel(m, p00, p10, p11, p01, mat, n=5, crinkle=0.0, seed=0, out=0.0):
    """A sheet of foil or metal between four corners, wrinkled when `crinkle` > 0."""
    b = bmesh.new()
    nrm = (p10 - p00).cross(p01 - p00).normalized()
    g = []
    for j in range(n + 1):
        row = []
        for i in range(n + 1):
            u, v = i / n, j / n
            p = lerp(lerp(p00, p10, u), lerp(p01, p11, u), v) + nrm * out
            edge = min(u, 1 - u, v, 1 - v)
            if crinkle and edge > 0:
                p = p + nrm * crinkle * (0.35 + noise.noise(p * 3.1 + V((seed, 0, 0)))) + noise.noise_vector(p * 5) * crinkle * 0.6
            row.append(b.verts.new(p))
        g.append(row)
    for j in range(n):
        for i in range(n):
            q = (g[j][i], g[j][i + 1], g[j + 1][i + 1], g[j + 1][i])
            if crinkle:
                b.faces.new(q[:3])
                b.faces.new((q[0], q[2], q[3]))
            else:
                b.faces.new(q)
    m.bm(b, mat)


def lander():
    m = Mesh(20)
    R, z0, z1 = 2.12, 1.38, 2.86
    corner = [math.pi / 8 + i * math.pi / 4 for i in range(8)]
    for i in range(8):
        a, b = corner[i - 1], corner[i]
        wide = i % 2 == 0  # four sides carry the legs
        lo0, lo1, hi0, hi1 = polar(a, R, z0), polar(b, R, z0), polar(a, R, z1), polar(b, R, z1)
        quad_panel(m, lo0, lo1, hi1, hi0, 'GOLD', 6, 0.085, i * 3)
        if not wide:
            mid = lambda u, v: lerp(lerp(lo0, lo1, u), lerp(hi0, hi1, u), v)
            quad_panel(m, mid(0.14, 0.2), mid(0.86, 0.2), mid(0.86, 0.84), mid(0.14, 0.84), 'DARK' if i in (3, 5) else 'PALE', 1, 0, 0, 0.13)
        m.rod(polar(b, R + 0.01, z0), polar(b, R + 0.01, z1), 0.045, 'METAL', None, 6)
        m.rod(lo0, lo1, 0.05, 'METAL', None, 6)
        m.rod(hi0, hi1, 0.055, 'PALE', None, 6)
    oct_ = [(math.sin(a) * R, -math.cos(a) * R) for a in corner]
    m.prism([(x * 0.99, y * 0.99) for x, y in oct_], z1 - 0.02, z1 + 0.07, 'PALE')
    m.prism([(x * 0.97, y * 0.97) for x, y in oct_], z0 - 0.05, z0 + 0.02, 'DARK')
    # stepped Andean frieze on the four leg sides
    for i in range(4):
        a = i * math.pi / 2
        t = Matrix.Rotation(a, 4, 'Z')
        for k in range(-3, 4):
            h = (0.11, 0.2, 0.29, 0.38)[3 - abs(k)]
            m.box(t @ V((k * 0.15, -R * 0.985 - 0.02, z1 - 0.06 - h / 2)), (0.15, 0.07, h), 'MARK', rot=(0, 0, a))
    # engine
    m.loft([(0, 0, z) for z in (1.5, 1.3, 1.12, 0.92, 0.72, 0.56)], lambda t, a: [0.3, 0.3, 0.44, 0.6, 0.74, 0.83][round(t * 5)], 'DARK', 28, caps=(True, False))
    m.loft([(0, 0, z) for z in (0.57, 0.75, 0.95, 1.12)], lambda t, a: [0.8, 0.7, 0.55, 0.38][round(t * 3)], 'METAL', 28, caps=(False, False), inward=True)
    m.ring((0, 0, 0.56), 0.83, 0.03, 'METAL', (0, 0, 1), None, 32, 6)
    # legs
    for i in range(4):
        a = i * math.pi / 2
        top, foot = polar(a, 2.05, 2.66), polar(a, 3.72, 0.3)
        m.rod(top, foot, 0.075, 'METAL', None, 12)
        st = len(m.v)
        m.loft([lerp(top, foot, k / 8 * 0.6) for k in range(9)], 0.15, 'GOLD', 10, flat=True)
        m.shake(0.03, 6, st)
        for s in (-1, 1):
            m.rod(polar(a + s * 0.36, 2.1, 1.45), lerp(top, foot, 0.72), 0.05, 'METAL', None, 8)
            m.rod(polar(a + s * 0.36, 2.1, 2.7), lerp(top, foot, 0.3), 0.035, 'METAL', None, 8)
        m.loft([foot + V((0, 0, z)) for z in (0.02, -0.06, -0.16, -0.24, -0.29)], lambda t, a: [0.12, 0.2, 0.42, 0.52, 0.5][round(t * 4)], 'GOLD', 22)
        m.ring(foot + V((0, 0, -0.22)), 0.52, 0.025, 'METAL', (0, 0, 1), None, 24, 6)
    # porch and ladder on the front leg
    top, foot = polar(0, 2.05, 2.66), polar(0, 3.72, 0.3)
    m.box((0, -2.55, 2.96), (0.95, 0.95, 0.05), 'METAL', 0.012)
    for x in (-0.44, 0.44):
        m.loft(curve([(x, -2.1, 3.0), (x, -2.12, 3.62), (x, -2.5, 3.68), (x, -2.96, 3.6), (x, -3.0, 2.98)], 14), 0.024, 'RED', 8)
    d = V((0, 0, -1)) * 0 + (foot - top).normalized()
    for x in (-0.23, 0.23):
        m.rod(top + V((x, -0.42, 0.18)), top + d * 2.55 + V((x, -0.42, 0.18)), 0.026, 'PALE', None, 8)
    for k in range(9):
        q = top + d * (0.12 + k * 0.29) + V((0, -0.42, 0.18))
        m.rod(q - V((0.23, 0, 0)), q + V((0.23, 0, 0)), 0.02, 'PALE', None, 8)

    # ---- cabin: a faceted drum looking forward
    cz = 4.08
    st = len(m.v)
    prof = [(-1.52, 0.5), (-1.34, 0.9), (-0.95, 1.2), (0.2, 1.26), (0.85, 1.2), (1.05, 1.02)]
    m.loft([(0, y, cz) for y, _ in prof], lambda t, a: (prof[round(t * 5)][1] * 1.02, prof[round(t * 5)][1] * 0.94), 'PALE', 12, up=(0, 0, 1), flat=True)
    for y, r, mat, w in ((-0.94, 1.23, 'MARK', 0.05), (-0.36, 1.27, 'METAL', 0.02), (0.22, 1.3, 'METAL', 0.02)):
        m.loft([(0, y - w, cz), (0, y - w * 0.8, cz), (0, y + w * 0.8, cz), (0, y + w, cz)], lambda t, a, r=r: (r * 1.02, r * 0.94) if 0.2 < t < 0.8 else (r * 0.98, r * 0.9), mat, 12, up=(0, 0, 1), flat=True)
    for x, y, a in ((0.62, -0.62, 0.52), (-0.62, -0.05, -0.52)):  # hatches and vents on the roof
        m.box((x, y, cz + 1.07), (0.5, 0.36, 0.05), 'DARK' if x > 0 else 'METAL', 0.015, (0, a, 0))
    m.box((0, 1.35, cz - 0.05), (1.9, 0.75, 1.75), 'DARK', 0.05)
    m.box((0, 1.74, cz - 0.05), (1.6, 0.06, 1.4), 'GOLD', 0.02)
    m.prism([(-1.35, -0.9), (1.35, -0.9), (1.5, 0.7), (0.9, 1.5), (-0.9, 1.5), (-1.5, 0.7)], z1 + 0.05, z1 + 0.34, 'GOLD')
    for s in (1, -1):
        m.ball((1.38 * s, 0.2, 3.86), 0.62, 'GOLD', None, 16, 10)
        m.ring((1.38 * s, 0.2, 3.86), 0.63, 0.03, 'METAL', (0.2 * s, 1, 0), None, 24, 6)
        m.ball((0.85 * s, 1.1, 4.95), 0.34, 'METAL', None, 14, 9)
        # triangular windows, tilted down so the crew sees where the legs go
        fr = Matrix.Translation(V((0.5 * s, -1.45, cz + 0.46))) @ Matrix.Rotation(0.4 * s, 4, 'Z') @ Matrix.Rotation(math.pi / 2 - 0.42, 4, 'X')
        tri = [(-0.36 * s, 0.24), (0.33 * s, 0.24), (0.26 * s, -0.12), (-0.02 * s, -0.33)]
        if s < 0:
            tri = tri[::-1]
        m.prism([(x * 1.2, y * 1.22) for x, y in tri], -0.05, 0.05, 'METAL', fr, None, 0.012)
        m.prism(tri, 0.03, 0.062, 'LIGHT', fr)
        m.rod(fr @ V((0, 0.235, 0.07)), fr @ V((0.04 * s, -0.24, 0.07)), 0.012, 'DARK', None, 6)
        # thruster quads
        for y in (-0.75, 1.25):
            q = V((1.62 * s, y, 4.55))
            m.rod(V((1.05 * s, y, 4.4)), q, 0.045, 'METAL', None, 8)
            m.box(q, (0.2, 0.2, 0.24), 'PALE', 0.03)
            for e in (V((0, 0, 1)), V((0, 0, -1)), V((0, -1, 0)), V((0, 1, 0))):
                m.rod(q + e * 0.1, q + e * 0.31, 0.03, 'DARK', None, 12, 0.095)
    # hatch
    m.box((0, -1.5, 3.42), (0.84, 0.12, 0.84), 'METAL', 0.05)
    m.box((0, -1.565, 3.42), (0.68, 0.05, 0.68), 'PALE', 0.03)
    m.rod((0.2, -1.6, 3.42), (0.2, -1.65, 3.42), 0.05, 'RED', None, 12)
    m.box((0.12, -1.645, 3.42), (0.2, 0.025, 0.04), 'RED')
    # docking ring, antennas
    m.rod((0, 0.1, 5.2), (0, 0.1, 5.46), 0.5, 'METAL', None, 24)
    m.ring((0, 0.1, 5.46), 0.44, 0.05, 'PALE', (0, 0, 1), None, 28, 8)
    m.rod((0.95, -0.6, 4.9), (1.3, -0.75, 5.75), 0.03, 'METAL', None, 8)
    dish = Matrix.Translation(V((1.32, -0.78, 5.85))) @ Matrix.Rotation(0.9, 4, 'X') @ Matrix.Rotation(0.5, 4, 'Y')
    m.loft([dish @ V((0, 0, z)) for z in (0.0, 0.05, 0.14, 0.26)], lambda t, a: [0.06, 0.24, 0.42, 0.55][round(t * 3)], 'PALE', 22, up=(1, 0, 0), caps=(True, False))
    m.loft([dish @ V((0, 0, z)) for z in (0.25, 0.13, 0.04)], lambda t, a: [0.53, 0.39, 0.1][round(t * 2)], 'METAL', 22, up=(1, 0, 0), caps=(False, False), inward=True)
    m.rod(dish @ V((0, 0, 0.04)), dish @ V((0, 0, 0.4)), 0.018, 'RED', None, 8)
    m.rod((-0.9, 0.5, 5.0), (-1.05, 0.55, 6.5), 0.014, 'METAL', None, 6)
    m.ball((-1.05, 0.55, 6.5), 0.045, 'RED', None, 8, 6)
    ob = m.object('Lander', None, 0.55, 1.1)
    name = text('PAULET', 0.46, 'DARK')
    name.matrix_world = Matrix.Translation(V((0, -1.575, 3.98))) @ Matrix.Rotation(math.pi / 2, 4, 'X')
    for s in (1, -1):  # and on the two sides you walk past
        side = text('PAULET', 0.42, 'DARK')
        a = s * math.pi / 4
        side.matrix_world = Matrix.Rotation(a, 4, 'Z') @ Matrix.Translation(V((0, -R * 0.925 - 0.145, 2.06))) @ Matrix.Rotation(math.pi / 2, 4, 'X')
        side.parent = ob
    name.scale = (0.5, 0.5, 0.5)
    name.parent = ob
    return ob


def text(body, size, mat):
    from kit import material
    c = bpy.data.curves.new('t', 'FONT')
    c.body = body
    c.size = size
    c.extrude = 0.006
    c.resolution_u = 3
    c.align_x, c.align_y = 'CENTER', 'CENTER'
    o = bpy.data.objects.new('t', c)
    bpy.context.scene.collection.objects.link(o)
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(o)
    me.materials.clear()
    me.materials.append(material(mat))
    r = bpy.data.objects.new('name', me)
    bpy.context.scene.collection.objects.link(r)
    return r


def cockpit():
    """Seen from inside while landing. The pilot's eyes are at the origin, looking at +Y (forward in the game)."""
    m = Mesh(30)
    rnd = m.rnd
    y = 0.78
    # window frame: two leaning posts, a brow and the sill
    for s in (1, -1):
        m.loft([(1.0 * s, y, -0.62), (0.93 * s, y, -0.3), (0.83 * s, y, 0.2), (0.74 * s, y, 0.66)], lambda t, a: (0.075, 0.05), 'PALE', 8, up=(0, 1, 0), flat=True)
        m.loft([(0.955 * s, y - 0.05, -0.5), (0.845 * s, y - 0.05, 0.1), (0.72 * s, y - 0.05, 0.62)], 0.014, 'DARK', 6, up=(0, 1, 0))
        for k in range(7):
            q = lerp(V((0.93 * s, y - 0.055, -0.36)), V((0.75 * s, y - 0.055, 0.5)), k / 6)
            m.rod(q, q - V((0, 0.012, 0)), 0.011, 'METAL', None, 8)
        # side walls full of switches
        w = Matrix.Translation(V((1.2 * s, 0.5, -0.05))) @ Matrix.Rotation(-0.95 * s, 4, 'Z')
        b = bmesh.new()
        bmesh.ops.create_cube(b, size=1)
        for v in b.verts:
            v.co = V((v.co.x * 0.72, v.co.y * 0.05, v.co.z * 1.4))
        m.bm(b, 'DARK', w)
        for j in range(8):
            for i in range(5):
                c = V((-0.28 + i * 0.135, -0.03, -0.42 + j * 0.115))
                kind = rnd.random()
                if kind < 0.55:
                    cube(m, w, c, (0.05, 0.012, 0.05), 'PALE', 0.004)
                    a, e = w @ (c + V((0, -0.006, 0))), w @ (c + V((0, -0.045, rnd.choice((-0.018, 0.018)))))
                    m.rod(a, e, 0.006, 'METAL', None, 6, 0.008)
                elif kind < 0.8:
                    cube(m, w, c, (0.055, 0.016, 0.034), rnd.choice(('SCREEN', 'LIGHT', 'RED', 'METAL')), 0.004)
                else:
                    m.rod(w @ c, w @ (c + V((0, -0.028, 0))), 0.024, 'METAL', None, 14, 0.019)
    m.loft([(-0.86, y, 0.62), (0, y, 0.6), (0.86, y, 0.62)], lambda t, a: (0.06, 0.05), 'PALE', 8, up=(0, 1, 0), flat=True)
    # panel under the window
    p = Matrix.Translation(V((0, 0.7, -0.58))) @ Matrix.Rotation(-0.5, 4, 'X')
    cube(m, p, V((0, 0, 0)), (1.96, 0.34, 0.1), 'DARK', 0.02)
    m.loft([(-0.98, 0.76, -0.452), (0.98, 0.76, -0.452)], lambda t, a: (0.024, 0.03), 'PALE', 10, up=(0, 0, 1))
    for k in range(-9, 10):
        if abs(k) > 4:
            c = V((k * 0.098, -0.02, 0.055))
            cube(m, p, c, (0.066, 0.05, 0.012), ('SCREEN', 'LIGHT', 'PALE', 'RED', 'METAL')[abs(k * 7) % 5], 0.004)
            cube(m, p, c + V((0, -0.085, 0)), (0.05, 0.05, 0.012), 'PALE', 0.004)
            m.rod(p @ (c + V((0, -0.085, 0.006))), p @ (c + V((0, -0.075, 0.05))), 0.0065, 'METAL', None, 6, 0.009)
    # the two hand controllers
    for s in (1, -1):
        base = V((0.63 * s, 0.6, -0.5))
        m.loft([base + V((0, 0, z)) for z in (-0.06, -0.02, 0.0, 0.01)], lambda t, a: [0.07, 0.066, 0.05, 0.03][round(t * 3)], 'DARK', 14)
        m.loft([base, base + V((0, 0.004, 0.06)), base + V((0, 0.01, 0.13))], lambda t, a: 0.021 + 0.007 * smooth(0.4, 1, t), 'DARK', 12)
        m.rod(base + V((0, 0.01, 0.13)), base + V((0, 0.011, 0.142)), 0.014, 'RED', None, 10)
    return m.object('Cockpit', None, 0.6, 0.3)


def charm():
    """A small golden condor hanging from the brow: it swings with the ship."""
    m = Mesh(33)
    m.rod((0, 0, 0), (0, 0, -0.1), 0.0022, 'PALE', None, 5)
    fr = Matrix.Translation(V((0, 0, -0.165))) @ Matrix.Rotation(math.pi / 2, 4, 'X')
    bird = [(0, -0.05), (0.014, -0.02), (0.03, -0.02), (0.03, -0.006), (0.05, -0.006), (0.05, 0.008), (0.074, 0.008), (0.074, 0.03), (0.046, 0.03), (0.046, 0.044), (0.016, 0.044), (0.016, 0.062), (0.026, 0.062), (0.026, 0.072), (0.0, 0.08)]
    bird = bird + [(-x, y) for x, y in bird[-2:0:-1]]
    m.prism(bird, -0.004, 0.004, 'GOLD', fr, None, 0.0012)
    m.rod(fr @ V((0, 0.064, 0.003)), fr @ V((0, 0.064, 0.007)), 0.005, 'RED', None, 8)
    return m.object('Charm', None, 0.2, 0.05)  # every model needs the baked shade: without it the game paints it black


def cube(m, frame, center, size, mat, bevel):
    b = bmesh.new()
    bmesh.ops.create_cube(b, size=1)
    for v in b.verts:
        v.co = V((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2])) + center
    if bevel:
        bmesh.ops.bevel(b, geom=b.edges[:], offset=bevel, segments=1, profile=0.5, affect='EDGES')
    m.bm(b, mat, frame)


def boulders():
    """Five boulders of radius ~1: big broken planes, chipped edges, half buried."""
    out = []
    for i in range(5):
        m = Mesh(40 + i)
        rnd = m.rnd
        b = bmesh.new()
        bmesh.ops.create_icosphere(b, subdivisions=4, radius=1)
        cuts = []
        for _ in range(13):
            n = V((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-0.35, 1))).normalized()
            cuts.append((n, rnd.uniform(0.62, 0.92)))
        sc = V((rnd.uniform(0.95, 1.25), rnd.uniform(0.8, 1.0), rnd.uniform(0.66, 0.92)))
        off = V((i * 13.1, 4, 2))
        for v in b.verts:
            p = v.co.copy()
            for n, d in cuts:
                e = p.dot(n) - d
                if e > 0:
                    p = p - n * e * 0.97
            p = p * (1 + 0.05 * noise.noise(p * 2.3 + off) + 0.022 * noise.noise(p * 7 + off))
            v.co = V((p.x * sc.x, p.y * sc.y, p.z * sc.z))
        me = bpy.data.meshes.new('tmp')
        b.to_mesh(me)
        b.free()
        o = bpy.data.objects.new('tmp', me)
        bpy.context.scene.collection.objects.link(o)
        dec = o.modifiers.new('d', 'DECIMATE')
        dec.ratio = 0.17
        bpy.context.view_layer.update()
        flat = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        b = bmesh.new()
        b.from_mesh(flat)
        bpy.data.objects.remove(o)
        m.bm(b, 'ROCK')
        out.append(m.object(f'Rock{i}', None, 0.5, 0.6))
    return out


def ice():
    """Three finds, from frost to the blue heart of the crater. Hexagonal crystals with sharp tips."""
    out = []
    spec = {'frost': (9, 0.42, 0.05, 0.42), 'ice': (13, 0.95, 0.085, 0.55), 'blue': (21, 1.75, 0.13, 0.85)}
    for name, (n, h, r, spread) in spec.items():
        m = Mesh(60 + n)
        rnd = m.rnd
        for k in range(n):
            a = k * 2.399 + rnd.uniform(-0.3, 0.3)
            d = spread * math.sqrt(k / n)
            tall = h * (1 - 0.62 * d / spread) * rnd.uniform(0.75, 1.1)
            rad = r * rnd.uniform(0.75, 1.25) * (1.25 - 0.4 * d / spread)
            lean = V((math.sin(a) * d * 0.75, -math.cos(a) * d * 0.75, 1)).normalized()
            b = polar(a, d, -0.08)
            m.loft([b, b + lean * tall * 0.72, b + lean * tall], lambda t, _, rad=rad: rad * (1, 0.92, 0.03)[round(t * 2)], 'ICE', 6, None, up=(1, 0, 0), flat=True)
        for k in range(n):  # rubble around the foot
            a, d = rnd.random() * TAU, spread * rnd.uniform(0.9, 1.7)
            s = r * rnd.uniform(0.4, 1.0)
            m.box(polar(a, d, s * 0.2), (s * 1.6, s, s), 'ICE', 0, (rnd.random() * 3, rnd.random() * 3, rnd.random() * 3))
        out.append(m.object(f'Ice_{name}', None, 0.35, 0.3))
    return out
