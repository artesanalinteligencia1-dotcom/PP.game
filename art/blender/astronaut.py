"""The Moon suit: a rigged, animated astronaut in the project's drawn style. White fabric with folds, big gold visor,
life-support pack with an Andean stepped pattern, and one personal object per character (the one on their card)."""
import math

import bpy
from mathutils import Matrix, Quaternion, Vector as V

from kit import Mesh, curve, lerp, smooth, noise, TAU

# joints of the left side (+X); the right side is mirrored
HIP, KNEE, ANKLE, TOE = V((0.115, 0, 0.92)), V((0.142, -0.02, 0.52)), V((0.152, 0.005, 0.13)), V((0.158, -0.16, 0.04))
SHOULDER, ELBOW, WRIST, HAND = V((0.245, 0.005, 1.455)), V((0.395, 0.02, 1.2)), V((0.46, -0.07, 0.975)), V((0.487, -0.12, 0.85))
HEAD = V((0, -0.015, 1.735))


def mirror(p, s):
    return V((p.x * s, p.y, p.z))


def rig():
    arm = bpy.data.armatures.new('Suit')
    ob = bpy.data.objects.new('Astronaut', arm)
    bpy.context.scene.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode='EDIT')

    def bone(name, a, b, parent=None):
        e = arm.edit_bones.new(name)
        e.head, e.tail = V(a), V(b)
        if parent:
            e.parent = arm.edit_bones[parent]

    bone('hips', (0, 0, 0.95), (0, 0, 1.1))
    bone('spine', (0, 0, 1.1), (0, 0, 1.27), 'hips')
    bone('chest', (0, 0, 1.27), (0, 0, 1.55), 'spine')
    bone('head', (0, 0, 1.56), (0, 0, 1.9), 'chest')
    for n, s in (('L', 1), ('R', -1)):
        bone(f'arm.{n}', mirror(SHOULDER, s), mirror(ELBOW, s), 'chest')
        bone(f'fore.{n}', mirror(ELBOW, s), mirror(WRIST, s), f'arm.{n}')
        bone(f'hand.{n}', mirror(WRIST, s), mirror(HAND, s), f'fore.{n}')
        bone(f'thigh.{n}', mirror(HIP, s), mirror(KNEE, s), 'hips')
        bone(f'shin.{n}', mirror(KNEE, s), mirror(ANKLE, s), f'thigh.{n}')
        bone(f'foot.{n}', mirror(ANKLE, s), mirror(TOE, s), f'shin.{n}')
    bpy.ops.object.mode_set(mode='OBJECT')
    return ob


def folds(t, ang, amp, k, seed):
    """creases that wander around the limb instead of perfect rings"""
    return amp * math.sin(TAU * k * t + 1.6 * math.sin(ang + seed) + 0.8 * math.sin(2 * ang + seed * 2))


def bellows(t, a, b, amp, ribs):
    w = smooth(a, a + 0.05, t) * (1 - smooth(b - 0.05, b, t))
    return w * amp * (0.5 - 0.5 * math.cos(TAU * ribs * (t - a) / (b - a)))


def table(rows, t):
    for (t0, r0), (t1, r1) in zip(rows, rows[1:]):
        if t <= t1:
            return lerp(r0, r1, smooth(0, 1, (t - t0) / (t1 - t0)))
    return rows[-1][1]


def glove(m, wrist, along, palm, bone, s=1, curl=0.55, mat='SUIT', thumb=1):
    """A padded glove. along = where the fingers point, palm = where the palm looks."""
    a = V(along).normalized()
    p = (V(palm) - a * V(palm).dot(a)).normalized()
    across = a.cross(p).normalized() * s
    w = V(wrist)
    m.ring(w, 0.066, 0.013, 'METAL', a, bone, 22, 8)
    m.ring(w + a * 0.02, 0.063, 0.01, 'RED' if s > 0 else 'METAL', a, bone, 22, 6)
    m.loft([w + a * (0.01 + 0.13 * i / 7) for i in range(8)],
           lambda t, ang: (table([(0, 0.055), (0.35, 0.05), (0.75, 0.058), (1, 0.05)], t), table([(0, 0.052), (0.4, 0.038), (0.8, 0.034), (1, 0.026)], t)),
           mat, 14, bone, up=p)
    base = w + a * 0.135
    for i, (off, ln) in enumerate(((-0.036, 0.074), (-0.012, 0.086), (0.013, 0.082), (0.036, 0.066))):
        c = curl * (0.85 + 0.12 * i)
        q = base + across * off
        pts = [q]
        d = 0.0
        for j in range(1, 7):
            d += c / 3.2
            q = q + (a * math.cos(d) + p * math.sin(d)) * (ln / 6)
            pts.append(q)
        m.loft(pts, lambda t, _: 0.0155 * (1.08 - 0.12 * t) * (1 if t < 0.95 else 0.72), mat, 9, bone, up=p)
        m.loft(pts[-2:], 0.0165, 'DARK', 9, bone, up=p)
    q = w + a * 0.055 - across * 0.045 * thumb
    d = (a * 0.62 - across * 0.62 * thumb + p * 0.5).normalized()
    m.loft([q, q + d * 0.03, q + (d * 0.052 + a * 0.012), q + (d * 0.062 + a * 0.034)], lambda t, _: 0.0195 - 0.004 * t, mat, 9, bone, up=p)


def forearm(m, elbow, wrist, bone, seed, t0=0.0):
    pts = curve([elbow, lerp(V(elbow), V(wrist), 0.5) + V((0, 0.006, 0)), wrist], 18)
    m.loft(pts, lambda t, a: table([(0, 0.088), (0.3, 0.086), (0.75, 0.07), (1, 0.062)], t) + folds(t, a, 0.0035, 5, seed), 'SUIT', 18, bone, caps=(True, True))


def body():
    m = Mesh(3)
    # ---- torso
    zs = [0.835, 0.86, 0.9, 0.95, 1.0, 1.05, 1.085, 1.12, 1.17, 1.23, 1.29, 1.35, 1.41, 1.46, 1.5, 1.535, 1.56]
    rx = [0.07, 0.135, 0.178, 0.205, 0.208, 0.2, 0.194, 0.2, 0.212, 0.226, 0.24, 0.25, 0.25, 0.232, 0.196, 0.152, 0.13]
    ry = [0.06, 0.115, 0.148, 0.165, 0.166, 0.158, 0.152, 0.156, 0.164, 0.174, 0.182, 0.186, 0.182, 0.17, 0.152, 0.134, 0.125]

    def torso_w(t, co):
        z = co.z
        a = smooth(1.02, 1.16, z)
        b = smooth(1.18, 1.32, z)
        return {'hips': 1 - a, 'spine': a * (1 - b), 'chest': b}

    n = len(zs)
    m.loft([(0, 0, z) for z in zs], lambda t, a: tuple(r[min(n - 1, round(t * (n - 1)))] + folds(t, a, 0.004, 6, 1.3) for r in (rx, ry)), 'SUIT', 28, torso_w)
    m.loft([(0, 0, 1.066), (0, 0, 1.074), (0, 0, 1.1), (0, 0, 1.108)], lambda t, a: (0.206, 0.165), 'DARK', 28, {'hips': 0.6, 'spine': 0.4})
    m.box((0, -0.168, 1.087), (0.07, 0.02, 0.05), 'METAL', 0.006, weight={'hips': 0.6, 'spine': 0.4})
    # ---- limbs
    for name, s in (('L', 1), ('R', -1)):
        seed = 2.0 + s
        hip, knee, ankle = mirror(HIP, s), mirror(KNEE, s), mirror(ANKLE, s)
        leg = curve([hip + V((0, 0, 0.03)), lerp(hip, knee, 0.5), knee, lerp(knee, ankle, 0.5) + V((0, 0.012, 0)), ankle], 40)

        def leg_w(t, co, name=name):
            k = smooth(0.4, 0.58, t)
            h = 0.55 * (1 - smooth(0.0, 0.16, t))
            return {'hips': h, f'thigh.{name}': (1 - h) * (1 - k), f'shin.{name}': k}

        m.loft(leg, lambda t, a, sd=seed: table([(0, 0.128), (0.12, 0.134), (0.35, 0.118), (0.5, 0.104), (0.66, 0.11), (0.86, 0.1), (1, 0.092)], t) + folds(t, a, 0.0045, 9, sd) + bellows(t, 0.4, 0.6, 0.013, 4), 'SUIT', 20, leg_w)
        band = lambda pts, r, bone: m.loft(pts, r, 'MARK', 20, bone)
        band([lerp(hip, knee, k) for k in (0.42, 0.44, 0.52, 0.54)], lambda t, a: 0.1285 if 0.2 < t < 0.8 else 0.12, f'thigh.{name}')
        m.box(lerp(hip, knee, 0.62) + V((0.108 * s, -0.02, 0)), (0.05, 0.15, 0.16), 'SUIT', 0.012, weight=f'thigh.{name}')
        m.box(lerp(hip, knee, 0.62) + V((0.122 * s, -0.02, 0.055)), (0.032, 0.155, 0.045), 'PALE', 0.008, weight=f'thigh.{name}')
        # boot: shaft, foot, sole with ridges
        foot = f'foot.{name}'
        m.loft([ankle + V((0, 0.004, z)) for z in (0.1, 0.088, 0.05, 0.0, -0.05)], lambda t, a: table([(0, 0.1), (0.15, 0.112), (0.5, 0.108), (1, 0.1)], t), 'PALE', 20, {f'shin.{name}': 0.35, foot: 0.65})
        fx = ankle.x + 0.004 * s
        prof = [(0.105, 0.052, 0.05), (0.085, 0.078, 0.066), (0.02, 0.088, 0.07), (-0.06, 0.088, 0.058), (-0.13, 0.086, 0.046), (-0.185, 0.07, 0.036), (-0.205, 0.045, 0.026)]
        path = curve([(fx, y, 0.028 + h) for y, _, h in prof], 14)
        m.loft(path, lambda t, a: (table([(i / 6, q[1]) for i, q in enumerate(prof)], t), table([(i / 6, q[2]) for i, q in enumerate(prof)], t)), 'PALE', 16, foot, up=(0, 0, 1))
        sole = [(fx + 0.094 * math.copysign(abs(math.cos(a)) ** 0.7, math.cos(a)) * (0.86 if math.sin(a) > 0.3 else 1), -0.05 + 0.168 * math.sin(a) * (0.95 if math.sin(a) > 0 else 1.02)) for a in (TAU * i / 26 for i in range(26))]
        m.prism(sole, 0.012, 0.05, 'DARK', weight=foot, bevel=0.005)
        for i in range(6):
            m.box((fx, 0.075 - i * 0.05, 0.007), (0.15, 0.018, 0.018), 'DARK', 0.0, weight=foot)

        # arm
        sh, el, wr = mirror(SHOULDER, s), mirror(ELBOW, s), mirror(WRIST, s)
        path = curve([sh - V((0.03 * s, 0, -0.012)), lerp(sh, el, 0.5) + V((0.008 * s, 0, 0)), el, lerp(el, wr, 0.5), wr], 38)

        def arm_w(t, co, name=name):
            k = smooth(0.46, 0.62, t)
            c = 0.6 * (1 - smooth(0.0, 0.14, t))
            return {'chest': c, f'arm.{name}': (1 - c) * (1 - k), f'fore.{name}': k}

        m.loft(path, lambda t, a, sd=seed: table([(0, 0.112), (0.1, 0.116), (0.3, 0.1), (0.52, 0.088), (0.7, 0.086), (1, 0.062)], t) + folds(t, a, 0.004, 8, sd + 3) + bellows(t, 0.44, 0.63, 0.012, 4), 'SUIT', 18, arm_w)
        m.loft([lerp(sh, el, k) for k in (0.4, 0.42, 0.52, 0.54)], lambda t, a: 0.1085 if 0.2 < t < 0.8 else 0.1, 'MARK', 18, f'arm.{name}')
        m.ring(sh + V((0.012 * s, 0, -0.015)), 0.118, 0.012, 'METAL', (sh - el), {'chest': 0.5, f'arm.{name}': 0.5}, 24, 8)
        glove(m, wr, mirror(HAND, s) - wr, V((-0.75 * s, -0.35, 0)), f'hand.{name}', s)

    # ---- helmet
    c, fwd = HEAD, V((0, -1, -0.1)).normalized()
    m.ring((0, -0.005, 1.572), 0.132, 0.021, 'METAL', (0, 0, 1), {'chest': 0.5, 'head': 0.5}, 30, 10)
    m.ring((0, -0.005, 1.603), 0.125, 0.012, 'RED', (0, 0, 1), 'head', 30, 6)
    m.ball(c, 0.176, 'SUIT', 'head', 30, 22, keep=lambda d: d.dot(fwd) < 0.44, scale=(1, 1.03, 1.02))
    m.ball(c, 0.177, 'VISOR', 'head', 40, 30, keep=lambda d: d.dot(fwd) > 0.36, scale=(1, 1.03, 1.02))
    m.ring(c + fwd * 0.177 * 0.41, 0.177 * math.sin(math.acos(0.41)) + 0.006, 0.0145, 'PALE', fwd, 'head', 36, 8)
    arc = [c + V((0, math.sin(a) * 0.186, math.cos(a) * 0.184)) for a in [lerp(-0.72, 1.9, i / 16) for i in range(17)]]
    m.loft(arc, lambda t, a: (0.024, 0.007), 'MARK', 8, 'head', up=(0, 0, 1))
    for s in (1, -1):
        m.rod(c + V((0.158 * s, 0, 0)), c + V((0.196 * s, 0, 0)), 0.05, 'PALE', 'head', 18, 0.044)
        m.box(c + V((0.176 * s, -0.055, 0.105)), (0.056, 0.1, 0.05), 'PALE', 0.01, weight='head')
        m.rod(c + V((0.176 * s, -0.1, 0.105)), c + V((0.176 * s, -0.118, 0.105)), 0.021, 'METAL', 'head', 14)
        m.rod(c + V((0.176 * s, -0.117, 0.105)), c + V((0.176 * s, -0.121, 0.105)), 0.017, 'LIGHT', 'head', 14)

    suit = m
    m = Mesh(4)
    # ---- life-support pack
    m.box((0, 0.285, 1.25), (0.47, 0.215, 0.68), 'SUIT', 0.04, weight='chest', segs=3)
    m.box((0, 0.27, 1.645), (0.37, 0.17, 0.12), 'PALE', 0.022, weight='chest')
    m.box((0, 0.393, 1.25), (0.4, 0.012, 0.6), 'PALE', 0.005, weight='chest')
    # stepped Andean motif, block by block
    for r, row in enumerate(('0011100', '0110110', '1100011', '0110110', '0011100')):
        for k, ch in enumerate(row):
            if ch == '1':
                m.box(((k - 3) * 0.043, 0.402, 1.33 + (2 - r) * 0.043), (0.043, 0.012, 0.043), 'MARK', weight='chest')
    m.box((0, 0.402, 1.33), (0.04, 0.014, 0.04), 'GOLD', weight='chest')
    m.box((0, 0.402, 1.04), (0.3, 0.012, 0.018), 'DARK', weight='chest')
    for k in range(4):
        m.box((-0.12 + k * 0.08, 0.402, 1.1), (0.055, 0.012, 0.03), 'DARK', weight='chest')
    for s in (1, -1):
        m.loft([(0.262 * s, 0.29, z) for z in (0.985, 1.0, 1.03, 1.42, 1.45, 1.465)], lambda t, a: table([(0, 0.02), (0.2, 0.046), (0.8, 0.046), (1, 0.02)], t), 'METAL', 14, 'chest')
        m.ring((0.262 * s, 0.29, 1.12), 0.05, 0.008, 'DARK', (0, 0, 1), 'chest', 16, 6)
        m.ring((0.262 * s, 0.29, 1.34), 0.05, 0.008, 'DARK', (0, 0, 1), 'chest', 16, 6)
        # straps over the shoulders
        m.loft(curve([(0.105 * s, -0.176, 1.3), (0.115 * s, -0.178, 1.42), (0.128 * s, -0.09, 1.535), (0.13 * s, 0.06, 1.55), (0.125 * s, 0.17, 1.47)], 16), lambda t, a: (0.024, 0.008), 'PALE', 8, 'chest', up=(0, 0, 1))
        # hoses from the chest to the pack
        m.loft(curve([(0.075 * s, -0.235, 1.265), (0.15 * s, -0.27, 1.2), (0.262 * s, -0.17, 1.17), (0.285 * s, 0.03, 1.19), (0.235 * s, 0.2, 1.2)], 22), lambda t, a: 0.0145 + 0.002 * math.sin(TAU * 24 * t), 'RED' if s > 0 else 'METAL', 8, 'chest', up=(0, 0, 1))
    m.rod((0.15, 0.3, 1.69), (0.15, 0.31, 1.98), 0.006, 'METAL', 'chest', 6)
    m.ball((0.15, 0.31, 1.985), 0.014, 'RED', 'chest', 10, 8)
    pack, m = m, suit
    # ---- chest unit
    m.box((0, -0.212, 1.285), (0.25, 0.085, 0.15), 'PALE', 0.014, weight='chest')
    m.box((-0.045, -0.256, 1.31), (0.1, 0.006, 0.05), 'SCREEN', weight='chest')
    for k in range(3):
        m.rod((0.045 + k * 0.03, -0.25, 1.315), (0.045 + k * 0.03, -0.27, 1.315), 0.0105, 'DARK' if k else 'RED', 'chest', 10)
    m.box((0, -0.256, 1.245), (0.2, 0.008, 0.022), 'DARK', weight='chest')
    return m, pack


def keepsakes(rigged):
    """What each character carries. The game shows only the companion's own."""
    out = []
    m = Mesh(5)  # Pedro: the notebook, strapped to the thigh
    a = euler_at((0.15, -0.142, 0.735), (0.1, 0, 0.12))
    for size, mat, off in (((0.115, 0.034, 0.155), 'LEATHER', 0), ((0.105, 0.026, 0.158), 'PALE', 0.002)):
        box_in(m, a, (0.004 if mat == 'PALE' else 0, off, 0), size, mat, 0.004, 'thigh.L')
    for z in (-0.045, 0.045):
        box_in(m, a, (0, 0, z), (0.122, 0.04, 0.014), 'DARK', 0.002, 'thigh.L')
    out.append(m.object('keep_goicochea', rigged, 0.3))
    m = Mesh(6)  # Chicho: his father's wrench, hanging from the belt
    a = euler_at((-0.232, -0.06, 0.93), (0.05, -0.12, 0))
    jaw = [(-0.03, 0.0), (-0.052, 0.03), (-0.05, 0.075), (-0.026, 0.095), (-0.02, 0.05), (0.02, 0.05), (0.026, 0.095), (0.05, 0.075), (0.052, 0.03), (0.03, 0.0), (0.017, -0.03), (0.017, -0.19), (0.032, -0.21), (0.032, -0.245), (0.0, -0.262), (-0.032, -0.245), (-0.032, -0.21), (-0.017, -0.19), (-0.017, -0.03)]
    m.prism([(x * 1.05, y * 1.05) for x, y in jaw], -0.011, 0.011, 'METAL', a @ Matrix.Rotation(math.pi / 2, 4, 'X') @ Matrix.Rotation(math.pi / 2, 4, 'Y'), 'hips', 0.003)
    m.ring((-0.215, -0.06, 1.01), 0.026, 0.006, 'DARK', (1, 0, 0), 'hips', 14, 6)
    out.append(m.object('keep_chicho', rigged, 0.3))
    m = Mesh(7)  # Roberto: the tablet on the forearm
    el, wr = V(ELBOW), V(WRIST)
    d = (wr - el).normalized()
    out_dir = V((0.55, -0.8, 0.0))
    out_dir = (out_dir - d * out_dir.dot(d)).normalized()
    fr = Matrix((out_dir.cross(d), out_dir, d)).transposed().to_4x4()
    fr.translation = lerp(el, wr, 0.56) + out_dir * 0.09
    box_in(m, fr, (0, 0, 0), (0.115, 0.016, 0.165), 'DARK', 0.005, 'fore.L')
    box_in(m, fr, (0, 0.009, 0), (0.097, 0.003, 0.145), 'SCREEN', 0, 'fore.L')
    for i, h in enumerate((0.02, 0.045, 0.03, 0.07, 0.055, 0.09)):
        box_in(m, fr, (-0.035 + i * 0.014, 0.0115, -0.05 + h / 2), (0.008, 0.002, h), 'DARK', 0, 'fore.L')
    for z in (-0.055, 0.055):
        m.ring(lerp(el, wr, 0.56) + d * z, 0.084, 0.007, 'DARK', d, 'fore.L', 20, 6)
    out.append(m.object('keep_roberto', rigged, 0.3))
    m = Mesh(8)  # Franchesca: her grandmother's scarf
    m.loft([V((math.cos(a) * 0.158, -0.005 + math.sin(a) * 0.155, 1.545 + 0.014 * math.sin(a * 3))) for a in (TAU * i / 36 for i in range(36))], lambda t, a: (0.034 + 0.004 * math.sin(TAU * 9 * t), 0.038), 'SCARF', 10, 'chest', up=(0, 0, 1), closed=True)
    m.ring((0, -0.008, 1.552), 0.193, 0.006, 'PALE', (0, 0, 1), 'chest', 36, 6)
    for x, ln, tilt in ((0.085, 0.36, 0.1), (0.145, 0.27, 0.2)):
        tail = curve([(x, -0.165, 1.54), (x + 0.012, -0.24, 1.47), (x + 0.02 + tilt * 0.1, -0.262, 1.36), (x + 0.03 + tilt * 0.2, -0.24, 1.54 - ln)], 14)
        w = lambda t, co: {'chest': 1 - 0.5 * smooth(0.4, 1, t), 'spine': 0.5 * smooth(0.4, 1, t)}
        m.loft(tail, lambda t, a: (0.04, 0.007), 'SCARF', 8, w, up=(0, -1, 0))
        for k in range(3):
            i = 5 + k * 3
            zig = [tail[i] + V((dx, -0.009, dz)) for dx, dz in ((-0.034, 0), (-0.017, 0.018), (0, 0), (0.017, 0.018), (0.034, 0))]
            m.loft(zig, 0.0045, 'PALE' if k % 2 else 'GOLD', 5, w, up=(0, -1, 0), flat=True)
        for k in range(5):
            q = tail[-1] + V((-0.032 + k * 0.016, 0, 0))
            m.rod(q, q + V((0, 0.004, -0.035)), 0.004, 'SCARF', w, 5)
    out.append(m.object('keep_franchesca', rigged, 0.3))
    return out


def euler_at(p, r):
    from kit import euler
    return Matrix.Translation(V(p)) @ euler(r)


def box_in(m, frame, center, size, mat, bevel, weight):
    import bmesh
    b = bmesh.new()
    bmesh.ops.create_cube(b, size=1)
    for v in b.verts:
        v.co = V((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2])) + V(center)
    if bevel:
        bmesh.ops.bevel(b, geom=b.edges[:], offset=bevel, segments=2, profile=0.5, affect='EDGES')
    m.bm(b, mat, frame, weight)


# ---------------------------------------------------------------------------------------------- animation

def pose(ob, frame, p, drop=(0, 0, 0)):
    """p: bone -> (x, y, z) degrees around the character's own axes (x+ = lean forward / swing back, z = turn)."""
    for b in ob.pose.bones:
        x, y, z = (math.radians(q) for q in p.get(b.name, (0, 0, 0)))
        rot = Matrix.Rotation(z, 3, 'Z') @ Matrix.Rotation(y, 3, 'Y') @ Matrix.Rotation(x, 3, 'X')
        rest = b.bone.matrix_local.to_3x3()
        b.rotation_mode = 'QUATERNION'
        q = (rest.inverted() @ rot @ rest).to_quaternion()
        if b.name in LAST and LAST[b.name].dot(q) < 0:
            q = -q
        LAST[b.name] = q.copy()
        b.rotation_quaternion = q
        b.keyframe_insert('rotation_quaternion', frame=frame)
    h = ob.pose.bones['hips']
    h.location = h.bone.matrix_local.to_3x3().inverted() @ V(drop)
    h.keyframe_insert('location', frame=frame)


LAST = {}


def action(ob, name, keys):
    LAST.clear()
    act = bpy.data.actions.new(name)
    act.use_fake_user = True
    ob.animation_data_create()
    ob.animation_data.action = act
    for k in keys:
        pose(ob, *k)
    return act


def swap(p):
    """the same pose for the other side"""
    out = {}
    for k, (x, y, z) in p.items():
        n = k[:-1] + ('R' if k.endswith('L') else 'L') if k.endswith(('.L', '.R')) else k
        out[n] = (x, -y, -z)
    return out


def animate(ob):
    hang = {'arm.L': (0, 17, 0), 'arm.R': (0, -17, 0), 'fore.L': (-22, 0, 0), 'fore.R': (-22, 0, 0)}
    # the lunar lope: long, floating steps, leaning into it
    contact = {'spine': (5, 0, 4), 'chest': (7, 0, 7), 'head': (-9, 0, -9), 'thigh.L': (-38, 0, 0), 'shin.L': (14, 0, 0), 'foot.L': (10, 0, 0), 'thigh.R': (24, 0, 0), 'shin.R': (26, 0, 0), 'foot.R': (-22, 0, 0),
               'arm.L': (28, 12, 0), 'fore.L': (-34, 0, 0), 'arm.R': (-34, -12, 0), 'fore.R': (-46, 0, 0)}
    passing = {'spine': (6, 0, 0), 'chest': (9, 0, 0), 'head': (-10, 0, 0), 'thigh.L': (-4, 0, 0), 'shin.L': (16, 0, 0), 'foot.L': (4, 0, 0), 'thigh.R': (-18, 0, 0), 'shin.R': (66, 0, 0), 'foot.R': (-12, 0, 0),
               'arm.L': (-4, 10, 0), 'fore.L': (-40, 0, 0), 'arm.R': (-4, -10, 0), 'fore.R': (-40, 0, 0)}
    action(ob, 'Walk', [(0, contact, (0, 0, -0.055)), (8, passing, (0, 0, 0.045)), (16, swap(contact), (0, 0, -0.055)), (24, swap(passing), (0, 0, 0.045)), (32, contact, (0, 0, -0.055))])
    calm = {**hang, 'chest': (2, 0, 0), 'thigh.L': (-3, 0, 0), 'shin.L': (6, 0, 0), 'thigh.R': (-3, 0, 0), 'shin.R': (6, 0, 0)}
    action(ob, 'Idle', [(0, calm, (0, 0, -0.012)), (30, {**calm, 'chest': (4, 0, 0), 'head': (-4, 0, 16)}, (0, 0, -0.004)), (62, {**calm, 'chest': (2, 0, -5), 'head': (3, 0, -20), 'arm.R': (-8, -14, 0)}, (0, 0, -0.012)), (96, calm, (0, 0, -0.012))])
    # hurt: on the pack, one hand on the tear, the other asking for help
    lying = {'hips': (-58, 0, 0), 'spine': (10, 0, 0), 'chest': (12, 0, 4), 'head': (26, 0, 8), 'thigh.L': (-52, -6, 0), 'shin.L': (78, 0, 0), 'thigh.R': (-14, 10, 0), 'shin.R': (22, 0, 0), 'foot.R': (-20, 0, 0),
             'arm.R': (-46, -22, 30), 'fore.R': (-78, 0, 34), 'arm.L': (-104, -10, 0), 'fore.L': (-26, 0, 0), 'hand.L': (-14, 0, 0)}
    reach = {**lying, 'arm.L': (-128, -4, 10), 'fore.L': (-10, 0, 0), 'head': (32, 0, 14), 'chest': (17, 0, 7)}
    weak = {**lying, 'arm.L': (-82, -18, 0), 'fore.L': (-44, 0, 0), 'head': (16, 0, -4), 'chest': (9, 0, 2), 'shin.L': (70, 0, 0)}
    low = (0, 0.05, -0.6)
    action(ob, 'Hurt', [(0, lying, low), (18, reach, low), (34, lying, low), (52, weak, low), (70, lying, low)])
    still = {**lying, 'arm.L': (-20, -38, 0), 'fore.L': (-12, 0, 0), 'head': (4, 0, -24), 'thigh.L': (-22, -14, 0), 'shin.L': (30, 0, 0)}
    action(ob, 'Still', [(0, weak, low), (30, still, (0, 0.05, -0.64)), (40, still, (0, 0.05, -0.64))])
    kneel = {'spine': (16, 0, 0), 'chest': (16, 0, 0), 'head': (-18, 0, 0), 'thigh.L': (-84, 0, 0), 'shin.L': (88, 0, 0), 'thigh.R': (4, 0, 0), 'shin.R': (88, 0, 0), 'foot.R': (-40, 0, 0), 'arm.L': (-36, -8, 0), 'fore.L': (-52, 0, 0), 'arm.R': (-8, 14, 0), 'fore.R': (-30, 0, 0)}
    sit = {**lying, 'hips': (-18, 0, 0), 'spine': (18, 0, 0), 'chest': (20, 0, 0), 'thigh.L': (-70, 0, 0), 'thigh.R': (-60, 0, 0), 'shin.R': (60, 0, 0), 'arm.L': (30, -20, 0), 'arm.R': (30, 20, 0), 'fore.R': (-20, 0, 0)}
    action(ob, 'Rise', [(0, lying, low), (16, sit, (0, 0.02, -0.62)), (34, kneel, (0, 0, -0.42)), (52, calm, (0, 0, -0.012))])
    # ---- in the capsule: strapped in, shaken, and floating at last
    legs = {'thigh.L': (-88, 4, 0), 'shin.L': (84, 0, 0), 'thigh.R': (-88, -4, 0), 'shin.R': (84, 0, 0)}
    sit = {**legs, 'chest': (-2, 0, 0), 'head': (4, 0, 0), 'arm.L': (-26, 14, 0), 'fore.L': (-52, 0, 0), 'arm.R': (-26, -14, 0), 'fore.R': (-52, 0, 0)}
    look = {**sit, 'head': (0, 0, -34), 'chest': (0, 0, -6)}
    action(ob, 'Sit', [(0, sit, (0, 0, 0)), (24, {**sit, 'chest': (0, 0, 0)}, (0, 0, 0)), (48, look, (0, 0, 0)), (74, look, (0, 0, 0)), (96, sit, (0, 0, 0))])
    grip = {**legs, 'chest': (6, 0, 0), 'head': (-6, 0, 0), 'arm.L': (-14, 20, 0), 'fore.L': (-62, 0, 0), 'arm.R': (-14, -20, 0), 'fore.R': (-62, 0, 0)}
    jolt = [(0, 0, 0), (3, -2, 3), (-2, 3, -3), (4, 1, 2), (-3, -3, -2), (2, 2, 4), (0, 0, 0)]
    action(ob, 'Brace', [(i * 3, {**grip, 'chest': (6 + a, b, 0), 'head': (-6 - a, -b, c * 1.5), 'arm.L': (-14 + b, 20 + a, 0), 'arm.R': (-14 - b, -20 + a, 0)}, (0.004 * b, 0, 0.004 * a)) for i, (a, b, c) in enumerate(jolt)])
    drift = {**legs, 'thigh.L': (-72, 6, 0), 'thigh.R': (-66, -6, 0), 'shin.L': (62, 0, 0), 'shin.R': (52, 0, 0), 'chest': (-4, 0, -8), 'head': (-6, 0, -30), 'arm.L': (-64, -20, 0), 'fore.L': (-40, 0, 0), 'arm.R': (-78, 16, 0), 'fore.R': (-30, 0, 0)}
    action(ob, 'Float', [(0, drift, (0, 0, 0.02)), (50, {**drift, 'arm.L': (-80, -28, 0), 'arm.R': (-60, 24, 0), 'head': (-10, 0, 10), 'chest': (-6, 0, 4)}, (0, 0, 0.05)), (100, drift, (0, 0, 0.02))])
    # ---- outside: working on the wing, thrown into the dark, and holding on to you
    loose = {'thigh.L': (-26, 6, 0), 'shin.L': (44, 0, 0), 'thigh.R': (-12, -6, 0), 'shin.R': (30, 0, 0), 'foot.L': (24, 0, 0), 'foot.R': (24, 0, 0)}
    fix = {**loose, 'chest': (10, 0, 6), 'head': (-4, 0, 6), 'arm.L': (-78, 6, 0), 'fore.L': (-30, 0, 0), 'arm.R': (-70, -4, 0), 'fore.R': (-44, 0, 0)}
    action(ob, 'Fix', [(0, fix, (0, 0, 0)), (14, {**fix, 'arm.R': (-82, 4, 0), 'fore.R': (-20, 0, 0), 'chest': (12, 0, 12)}, (0, 0, 0.01)), (28, fix, (0, 0, 0.02)), (52, {**fix, 'head': (-14, 0, -26), 'thigh.L': (-34, 6, 0)}, (0, 0, 0.03)), (80, fix, (0, 0, 0))])
    fly = {'chest': (-12, 0, 0), 'head': (-14, 0, 0), 'thigh.L': (-40, 16, 0), 'shin.L': (34, 0, 0), 'thigh.R': (16, -14, 0), 'shin.R': (58, 0, 0), 'arm.L': (-120, 30, 0), 'fore.L': (-20, 0, 0), 'arm.R': (-60, -44, 0), 'fore.R': (-30, 0, 0)}
    action(ob, 'Tumble', [(0, fly, (0, 0, 0)), (13, {**swap(fly), 'head': (-8, 0, 24)}, (0, 0, 0.02)), (26, {**fly, 'arm.L': (-60, 50, 0), 'arm.R': (-130, -20, 0), 'head': (-14, 0, -20)}, (0, 0, 0)), (39, swap(fly), (0, 0, 0.02)), (52, fly, (0, 0, 0))])
    hug = {**loose, 'chest': (8, 0, 0), 'head': (-10, 0, 10), 'arm.L': (-84, -8, 0), 'fore.L': (-14, 0, 0), 'arm.R': (-84, 8, 0), 'fore.R': (-14, 0, 0)}
    action(ob, 'Hold', [(0, hug, (0, 0, 0)), (36, {**hug, 'head': (-4, 0, -8), 'chest': (10, 0, 2), 'thigh.R': (-20, -6, 0)}, (0, 0, 0.012)), (72, hug, (0, 0, 0))])
    ob.animation_data.action = bpy.data.actions['Idle']


def build():
    ob = rig()
    suit, pack = body()
    suit = suit.object('suit', ob, 0.5, 0.3)
    pack.object('pack', ob, 0.5, 0.3, (suit,))
    keepsakes(ob)
    animate(ob)
    return ob


def first_person_hands():
    """The player's own forearms: origin at the wrist, fingers forward (-Y), palm down."""
    out = []
    for name, s in (('hand_R', -1), ('hand_L', 1)):
        m = Mesh(11 + s)
        el = V((0.03 * s, 0.34, -0.05))
        forearm(m, el, V((0, 0, 0)), None, 1.5 + s)
        m.loft([lerp(el, V((0, 0, 0)), k) for k in (0.28, 0.3, 0.42, 0.44)], lambda t, a: 0.0935 if 0.2 < t < 0.8 else 0.086, 'MARK', 18, None)
        glove(m, V((0, 0, 0)), V((0, -1, 0.05)), V((0, -0.1, -1)), None, -s, 0.75)
        out.append(m.object(name, None, 0.45, 0.2))
    return out
