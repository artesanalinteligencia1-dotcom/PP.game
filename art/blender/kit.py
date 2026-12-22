"""Small modelling kit on top of Blender's Python: lofted tubes, bevelled boxes, skin weights and baked shading.
Everything in the game's 3D models is written in code, so it can be changed and rebuilt without opening Blender.
Blender axes: +Z up, characters and ships look at -Y (the exporter turns that into the game's axes)."""
import math
import random

import bmesh
import bpy
from mathutils import Matrix, Vector, noise
from mathutils.bvhtree import BVHTree

V = Vector
TAU = math.tau
# name -> preview colour, metallic, roughness. The game replaces these by name with its own drawn (toon) materials.
PALETTE = {
    'SUIT': (0.88, 0.85, 0.78, 0, 0.9),
    'MARK': (0.8, 0.3, 0.1, 0, 0.8),
    'METAL': (0.55, 0.56, 0.6, 0.6, 0.4),
    'GOLD': (0.85, 0.55, 0.14, 0.7, 0.35),
    'CELL': (0.05, 0.1, 0.42, 0.3, 0.4),
    'DARK': (0.09, 0.085, 0.11, 0, 0.8),
    'PALE': (0.8, 0.77, 0.68, 0, 0.8),
    'VISOR': (0.95, 0.6, 0.15, 0.9, 0.12),
    'LIGHT': (1.0, 0.86, 0.55, 0, 0.5),
    'SCREEN': (0.35, 0.95, 0.7, 0, 0.5),
    'RED': (0.75, 0.1, 0.07, 0, 0.6),
    'LEATHER': (0.32, 0.15, 0.07, 0, 0.8),
    'SCARF': (0.85, 0.33, 0.08, 0, 0.9),
    'ROCK': (0.5, 0.49, 0.52, 0, 1),
    'ICE': (0.6, 0.85, 1.0, 0, 0.2),
    'FROST': (0.86, 0.94, 1.0, 0, 0.5),
}


def material(name):
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    r, g, b, metal, rough = PALETTE[name]
    m.diffuse_color = (r, g, b, 1)
    m.metallic = metal
    m.roughness = rough
    m.use_nodes = True
    p = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    p.inputs['Base Color'].default_value = (r, g, b, 1)
    p.inputs['Metallic'].default_value = metal
    p.inputs['Roughness'].default_value = rough
    return m


def smooth(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def lerp(a, b, t):
    return a + (b - a) * t


def curve(points, n):
    """n points along a Catmull-Rom curve through `points`."""
    p = [V(q) for q in points]
    p = [p[0] * 2 - p[1]] + p + [p[-1] * 2 - p[-2]]
    out = []
    segs = len(p) - 3
    for i in range(n):
        u = i / (n - 1) * segs
        k = min(int(u), segs - 1)
        t = u - k
        a, b, c, d = p[k:k + 4]
        out.append(0.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return out


class Mesh:
    """Collects geometry with a material and bone weights per part, then becomes one Blender object."""

    def __init__(self, seed=1):
        self.v, self.f, self.m, self.s, self.w = [], [], [], [], []
        self.mats = []
        self.rnd = random.Random(seed)

    def _mat(self, name):
        if name not in self.mats:
            self.mats.append(name)
        return self.mats.index(name)

    def _weights(self, weight, t, co):
        w = weight(t, co) if callable(weight) else weight
        return {w: 1.0} if isinstance(w, str) else (w or {})

    def loft(self, path, radius, mat, seg=16, weight=None, up=(0, -1, 0), caps=(True, True), flat=False, closed=False, inward=False):
        """A tube along `path`. radius(t, angle) -> number, or (rx, ry): rx across, ry along `up`."""
        path = [V(p) for p in path]
        n = len(path)
        base = len(self.v)
        side0 = None
        for i, c in enumerate(path):
            a = path[(i - 1) % n if closed else max(0, i - 1)]
            b = path[(i + 1) % n if closed else min(n - 1, i + 1)]
            tan = (b - a).normalized()
            ref = V(up)
            y = (ref - tan * ref.dot(tan))
            y = y.normalized() if y.length > 1e-4 else (side0 or V((1, 0, 0)))
            side0 = y
            x = y.cross(tan).normalized()
            t = i / (n - 1) if n > 1 else 0
            for k in range(seg):
                ang = TAU * k / seg
                r = radius(t, ang) if callable(radius) else radius
                rx, ry = r if isinstance(r, tuple) else (r, r)
                co = c + x * math.cos(ang) * rx + y * math.sin(ang) * ry
                self.v.append(co)
                self.w.append(self._weights(weight, t, co))
        mi = self._mat(mat)
        rows = n if closed else n - 1
        for i in range(rows):
            for k in range(seg):
                a0 = base + i * seg
                b0 = base + ((i + 1) % n) * seg
                q = [a0 + k, a0 + (k + 1) % seg, b0 + (k + 1) % seg, b0 + k]
                self._face(q[::-1] if inward else q, mi, not flat)
        if not closed:
            if caps[0]:
                self._face([base + k for k in range(seg)][::-1], mi, False)
            if caps[1]:
                self._face([base + (n - 1) * seg + k for k in range(seg)], mi, False)
        return self

    def _face(self, idx, mi, sm):
        self.f.append(idx)
        self.m.append(mi)
        self.s.append(sm)

    def bm(self, b, mat, matrix=None, weight=None, flat=True):
        """Adds a bmesh (and frees it)."""
        base = len(self.v)
        mi = self._mat(mat)
        b.verts.ensure_lookup_table()
        for i, v in enumerate(b.verts):
            v.index = i
            co = (matrix @ v.co) if matrix else v.co.copy()
            self.v.append(co)
            self.w.append(self._weights(weight, 0, co))
        for f in b.faces:
            self._face([base + v.index for v in f.verts], mi, not flat)
        b.free()
        return self

    def box(self, center, size, mat, bevel=0.0, rot=(0, 0, 0), weight=None, segs=2, taper=None):
        b = bmesh.new()
        bmesh.ops.create_cube(b, size=1)
        for v in b.verts:
            k = 1.0
            if taper and v.co.z > 0:
                k = taper
            v.co = V((v.co.x * size[0] * k, v.co.y * size[1] * k, v.co.z * size[2]))
        if bevel:
            bmesh.ops.bevel(b, geom=b.edges[:] + b.verts[:], offset=bevel, segments=segs, profile=0.5, affect='EDGES')
        m = Matrix.Translation(V(center)) @ euler(rot)
        return self.bm(b, mat, m, weight, flat=not bevel)

    def ball(self, center, r, mat, weight=None, seg=20, rings=14, keep=None, scale=(1, 1, 1)):
        b = bmesh.new()
        bmesh.ops.create_uvsphere(b, u_segments=seg, v_segments=rings, radius=1)
        if keep:
            bmesh.ops.delete(b, geom=[f for f in b.faces if not keep(f.calc_center_median().normalized())], context='FACES')
        for v in b.verts:
            v.co = V((v.co.x * r * scale[0], v.co.y * r * scale[1], v.co.z * r * scale[2]))
        return self.bm(b, mat, Matrix.Translation(V(center)), weight, flat=False)

    def rod(self, a, b, r, mat, weight=None, seg=10, r2=None, flat=False):
        a, b = V(a), V(b)
        up = (0, 0, 1) if abs((b - a).normalized().z) < 0.9 else (0, -1, 0)
        return self.loft([a, b], lambda t, _: lerp(r, r if r2 is None else r2, t), mat, seg, weight, up, flat=flat)

    def ring(self, center, R, r, mat, axis=(0, 0, 1), weight=None, seg=28, sub=8, scale=(1, 1)):
        axis = V(axis).normalized()
        x = axis.orthogonal().normalized()
        y = axis.cross(x)
        c = V(center)
        pts = [c + x * math.cos(TAU * i / seg) * R * scale[0] + y * math.sin(TAU * i / seg) * R * scale[1] for i in range(seg)]
        return self.loft(pts, r, mat, sub, weight, up=axis, closed=True)

    def prism(self, outline, z0, z1, mat, matrix=None, weight=None, bevel=0.0):
        """Extrudes a 2D outline (list of (x, y)) from z0 to z1."""
        b = bmesh.new()
        lo = [b.verts.new((x, y, z0)) for x, y in outline]
        f = b.faces.new(lo)
        up = bmesh.ops.extrude_face_region(b, geom=[f])
        for e in up['geom']:
            if isinstance(e, bmesh.types.BMVert):
                e.co.z = z1
        bmesh.ops.recalc_face_normals(b, faces=b.faces)
        if bevel:
            bmesh.ops.bevel(b, geom=b.edges[:], offset=bevel, segments=2, profile=0.5, affect='EDGES')
        return self.bm(b, mat, matrix, weight, flat=not bevel)

    def shake(self, amount, scale, start=0):
        """Fabric and foil: moves the vertices added since `start` with smooth noise."""
        for i in range(start, len(self.v)):
            c = self.v[i]
            self.v[i] = c + noise.noise_vector(c * scale) * amount

    def object(self, name, rig=None, ao=0.45, reach=0.35, others=()):
        me = bpy.data.meshes.new(name)
        me.from_pydata([tuple(v) for v in self.v], [], self.f)
        for n in self.mats:
            me.materials.append(material(n))
        for p, mi, sm in zip(me.polygons, self.m, self.s):
            p.material_index = mi
            p.use_smooth = sm
        me.validate()
        me.update()
        ob = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(ob)
        # every builder above winds its faces outwards; recalculating here would flip the open sheets (panels, foil)
        if ao:
            bake_shade(ob, ao, reach, others)
        if rig:
            for b in {k for w in self.w for k in w}:
                ob.vertex_groups.new(name=b)
            for i, w in enumerate(self.w):
                tot = sum(w.values()) or 1
                for k, x in w.items():
                    if x > 0.001:
                        ob.vertex_groups[k].add([i], x / tot, 'REPLACE')
            ob.parent = rig
            mod = ob.modifiers.new('rig', 'ARMATURE')
            mod.object = rig
        return ob


def euler(rot):
    return Matrix.Rotation(rot[2], 4, 'Z') @ Matrix.Rotation(rot[1], 4, 'Y') @ Matrix.Rotation(rot[0], 4, 'X')


def bake_shade(ob, strength, reach, others=()):
    """Corners and joints get darker: soft shadows painted once into the vertices, free at run time."""
    me = ob.data
    dg = bpy.context.evaluated_depsgraph_get()
    dg.update()
    trees = [BVHTree.FromObject(o, dg) for o in (ob, *others)]
    rnd = random.Random(7)
    dirs = []
    for _ in range(36):
        a, z = rnd.random() * TAU, rnd.random() ** 0.5
        r = math.sqrt(1 - z * z)
        dirs.append(V((r * math.cos(a), r * math.sin(a), z)))
    layer = me.color_attributes.new(name='Shade', type='BYTE_COLOR', domain='POINT')
    for v in me.vertices:
        n = v.normal
        x = n.orthogonal().normalized()
        y = n.cross(x)
        o = v.co + n * 0.006
        hit = 0.0
        for d in dirs:
            w = x * d.x + y * d.y + n * d.z
            for t in trees:
                h = t.ray_cast(o, w, reach)
                if h[0] is not None:
                    hit += 1 - h[3] / reach * 0.6
                    break
        k = 1 - strength * hit / len(dirs) * 1.5
        k = max(0.25, min(1.0, k))
        layer.data[v.index].color = (k, k, k, 1)
    me.color_attributes.active_color = layer


def fresh():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def group(name, *objs):
    e = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(e)
    for o in objs:
        o.parent = e
    return e
