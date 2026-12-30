"""Building blocks for models made in Blender, and the way out to the game.

Everything is in the units and axes of the game: y is up, a tile is about 1.5 wide. A part is an object with a surface (see surfaces.ts), a colour,
and what it does with light. `save` lays the parts together, works out soft shadow and worn edges, and writes them for pack.ts.
"""
import bpy, bmesh, json, math, random
from mathutils import Matrix, Vector, noise
from mathutils.bvhtree import BVHTree

PARTS = []
def start():
    bpy.ops.wm.read_factory_settings(use_empty=True); PARTS.clear()

def rgb(c): return tuple(int(c[k:k + 2], 16) / 255 for k in (1, 3, 5))
def part(bm, surface='plaster', color='#d9dbd6', bevel=0.0, seg=1, lamp=0.0, glow=0.0, slot=0, wear=0.3, smooth=35, vary=0.05, at=None):
    """A finished piece. bevel: width of the rounded edge. wear: how much lighter the edges are. smooth: edges flatter than this many degrees look round."""
    me = bpy.data.meshes.new('part'); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for f in bm.faces: f.smooth = True
    for e in bm.edges: e.smooth = len(e.link_faces) == 2 and e.calc_face_angle(3.2) < math.radians(smooth)
    if at: bmesh.ops.transform(bm, matrix=at, verts=bm.verts)
    bm.to_mesh(me); bm.free(); o = bpy.data.objects.new('part', me); bpy.context.scene.collection.objects.link(o)
    me.materials.append(bpy.data.materials.new('face')); me.materials.append(bpy.data.materials.new('edge'))
    if bevel:
        m = o.modifiers.new('bevel', 'BEVEL'); m.width = bevel; m.segments = seg; m.limit_method = 'ANGLE'; m.angle_limit = math.radians(smooth); m.material = 1; m.harden_normals = False; m.use_clamp_overlap = True
        w = o.modifiers.new('normals', 'WEIGHTED_NORMAL'); w.keep_sharp = False; w.weight = 100
    PARTS.append((o, dict(surface=surface, color=rgb(color), lamp=lamp, glow=glow, slot=slot, wear=wear, vary=vary))); return o

# ---- where things go
def move(x=0, y=0, z=0): return Matrix.Translation((x, y, z))
def turn(y=0, x=0, z=0): return Matrix.Rotation(math.radians(y), 4, 'Y') @ Matrix.Rotation(math.radians(x), 4, 'X') @ Matrix.Rotation(math.radians(z), 4, 'Z')

# ---- shapes: each gives a bmesh
def box(w, h, d, x=0, y=0, z=0):
    """Full width, height and depth, round its middle."""
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.transform(bm, matrix=move(x, y, z) @ Matrix.Diagonal((w, h, d, 1)), verts=bm.verts); return bm
def tube(a, b, r, n=6, r2=None):
    """A bar from a to b."""
    a, b = Vector(a), Vector(b); bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=n, radius1=r, radius2=r if r2 is None else r2, depth=(b - a).length)
    bmesh.ops.transform(bm, matrix=Matrix.Translation((a + b) / 2) @ (b - a).to_track_quat('Z', 'Y').to_matrix().to_4x4(), verts=bm.verts); return bm
def prism(outline, depth, axis='z'):
    """An outline in x and y, pushed out along z, round its middle. axis 'x': the outline is in z and y, pushed out along x."""
    bm = bmesh.new(); f = bm.faces.new([bm.verts.new((x, y, -depth / 2)) for x, y in outline]); r = bmesh.ops.extrude_face_region(bm, geom=[f]); bmesh.ops.translate(bm, vec=(0, 0, depth), verts=[v for v in r['geom'] if isinstance(v, bmesh.types.BMVert)])
    if axis == 'x': bmesh.ops.transform(bm, matrix=Matrix.Rotation(math.radians(90), 4, 'Y'), verts=bm.verts)
    return bm
def round_box(w, h, r, n=3):
    """The outline of a box with round corners."""
    out = []
    for cx, cy, a in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        out += [(cx + r * math.cos(math.radians(a + 90 * k / n)), cy + r * math.sin(math.radians(a + 90 * k / n))) for k in range(n + 1)]
    return out
def ring(outer, inner, depth):
    """Between two outlines with the same number of points: a frame."""
    bm = bmesh.new(); n = len(outer); v = [[bm.verts.new((x, y, z)) for x, y in o] for o in (outer, inner) for z in (-depth / 2, depth / 2)]; ob, of, ib, inn = v
    for i in range(n):
        j = (i + 1) % n; bm.faces.new((ob[i], ob[j], of[j], of[i])); bm.faces.new((ib[j], ib[i], inn[i], inn[j])); bm.faces.new((of[i], of[j], inn[j], inn[i])); bm.faces.new((ob[j], ob[i], ib[i], ib[j]))
    return bm
def disc(rx, rz, height, rings=7, n=30, deep=0.034):
    """A patch of ground: height(x, z), and a ragged edge that goes under."""
    bm = bmesh.new(); mid = bm.verts.new((0, height(0, 0), 0)); last = None
    for k in range(1, rings + 1):
        now = []
        for i in range(n):
            a = 2 * math.pi * (i + 0.5 * (k % 2)) / n; e = 1 + 0.07 * noise.noise((math.cos(a) * 1.7, math.sin(a) * 1.7, 4.2)); t = k / rings; x, z = math.cos(a) * rx * t * e, math.sin(a) * rz * t * e
            now.append(bm.verts.new((x, height(x, z) if k < rings else -deep, z)))
        for i in range(n):
            j = (i + 1) % n
            if last is None: bm.faces.new((mid, now[j], now[i]))
            elif k % 2: bm.faces.new((last[i], now[i], now[i - 1])); bm.faces.new((last[i], last[j], now[i]))
            else: bm.faces.new((last[i], now[j], now[i])); bm.faces.new((last[i], last[j], now[j]))
        last = now
    return bm

# ---- the way out
def save(path, name, reach=0.07, rays=40):
    dg = bpy.context.evaluated_depsgraph_get(); tris = []; V, T = [], []
    for o, p in PARTS:
        me = o.evaluated_get(dg).to_mesh(); me.calc_loop_triangles(); cn = me.corner_normals; base = len(V); V += [v.co.copy() for v in me.vertices]
        for t in me.loop_triangles:
            f = me.polygons[t.polygon_index]
            T.append([base + v for v in t.vertices]); tris.append((p, me.polygons[t.polygon_index].material_index, [(me.vertices[v].co.copy(), Vector(cn[l].vector), f.center.copy() if f.area > 0.0006 else None) for v, l in zip(t.vertices, t.loops)]))
    tree = BVHTree.FromPolygons(V, T); random.seed(3); dirs = []
    for i in range(rays): y = 1 - (i + 0.5) / rays; a = i * 2.399963; r = math.sqrt(1 - y * y); dirs.append((math.cos(a) * r, y, math.sin(a) * r))
    weight = sum(d[1] for d in dirs); known = {}
    def open_(p, n):
        key = (round(p.x, 4), round(p.y, 4), round(p.z, 4), round(n.x, 1), round(n.y, 1), round(n.z, 1))
        if key in known: return known[key]
        t = n.orthogonal().normalized(); b = n.cross(t); o = p + n * 0.0016; occ = 0.0
        for d in dirs:
            v = t * d[0] + n * d[1] + b * d[2]; far = tree.ray_cast(o, v, reach * 3)[3]
            if far is not None: occ += d[1] * (0.62 * max(0, 1 - far / reach) + 0.38 * (1 - far / (reach * 3)))
            elif o.y + v.y * reach < -0.004: occ += d[1] * 0.25
        known[key] = max(0.05, 1 - 1.25 * occ / weight); return known[key]
    verts, index, seen = [], [], {}
    for p, edge, corners in tris:
        for co, n, mid in corners:
            k = 1 + p['vary'] * noise.noise(co * 14) * 2 + (p['wear'] * (0.7 + 0.6 * noise.noise(co * 45)) if edge else 0); dirt = 1 - 0.22 * max(0, 1 - max(0, co.y) / 0.05) if p['surface'] in ('plaster', 'hull') else 1
            # shadow on a large flat face is measured a little inside its corner, which often sits right under an edge
            shade = open_(co if mid is None else co.lerp(mid, 0.35), n)
            c = [round(min(1, q * k * dirt), 3) for q in p['color']]; row = [*(round(q, 5) for q in co), *(round(q, 3) for q in n), round(shade, 3), *c, p['glow'], p['lamp'], p['slot'], p['surface']]; key = json.dumps(row)
            if key not in seen: seen[key] = len(verts); verts.append(row)
            index.append(seen[key])
    json.dump(dict(name=name, verts=verts, index=index), open(path, 'w')); print(f'{name}: {len(index) // 3} triangles, {len(verts)} vertices, {len(PARTS)} parts')
