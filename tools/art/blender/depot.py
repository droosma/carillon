"""The supply depot, made in Blender: a lander with its ramp down, a stack of containers, barrels and a work light.
   blender -b --factory-startup -P tools/art/blender/depot.py -- out.json"""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
WHITE, PALE, FRAME, DEEP, ORANGE, STEEL, COOL, BLUE, SOIL = '#d9dbd6', '#c3c8c6', '#474f57', '#333a41', '#e0762f', '#8b949a', '#dcebff', '#4d7d8c', '#a39a8c'
start()
def h(x, z): return 0.006 + 0.012 * noise.noise((x * 6, 1.3, z * 6)) + 0.008 * noise.noise((x * 15, 7.1, z * 15))
part(disc(0.4, 0.34, h, rings=6, n=22), 'soil', SOIL, smooth=60, vary=0.16)

# ---- the lander
Y, L = 0.132, move(-0.13, 0, -0.045) @ turn(-7)
W, H, D = 0.176, 0.13, 0.2
o = round_box(W, H, 0.036, 2); hull = lambda k, r: round_box(W * k, H * k, r, 3)
def put(bm, *a, **k): return part(bm, *a, at=L @ k.pop('m', move()), **k)
put(ring(o, round_box(0.116, 0.088, 0.012, 2), D), 'plaster', WHITE, 0, m=move(0, Y, 0))                                    # the shell, open in front
put(prism(round_box(0.122, 0.094, 0.012, 1), 0.004), 'plaster', '#b9c9d4', glow=0.36, wear=0, m=move(0, Y, -0.06))                # lit wall inside
put(prism(o, 0.004), 'plaster', PALE, 0, m=move(0, Y, -D / 2 - 0.001))                                                     # back
for z in (-0.088, -0.018, 0.052): put(ring(round_box(W + 0.017, H + 0.017, 0.043, 2), round_box(W - 0.004, H - 0.004, 0.034, 2), 0.013), 'hull', '#5d666e', 0, m=move(0, Y, z))
put(ring(round_box(W + 0.012, H + 0.012, 0.04, 2), round_box(0.108, 0.08, 0.012, 2), 0.014), 'plaster', FRAME, 0.0024, m=move(0, Y, D / 2 + 0.003))   # frame of the door
put(box(0.074, 0.008, 0.007, 0, Y + 0.0535, D / 2 + 0.012), 'plaster', COOL, glow=0.6, wear=0)
for s in (-1, 1):
    put(box(0.006, 0.026, 0.03, s * (W / 2 + 0.0015), Y + 0.004, 0.017), 'plaster', '#ffb566', 0.001, lamp=1, wear=0)                # windows
    put(box(0.012, 0.036, 0.04, s * (W / 2 - 0.002), Y + 0.004, 0.017), 'plaster', FRAME)
    put(box(0.014, 0.05, 0.046, s * (W / 2 + 0.003), Y - 0.012, -0.053), 'plaster', ORANGE, 0.0035)                                  # lockers
put(box(0.05, 0.034, 0.04, -0.026, Y - 0.026, 0.02), 'plaster', ORANGE, 0.003); put(box(0.036, 0.024, 0.04, 0.026, Y - 0.031, 0.0), 'plaster', PALE, 0.003)
ramp = move(0, 0.066, 0.168) @ turn(x=math.degrees(math.atan2(0.087, 0.12)))
put(box(0.1, 0.006, 0.148), 'hull', STEEL, 0.0016, m=ramp)
for s in (-1, 1): put(box(0.007, 0.013, 0.15, s * 0.0525, 0.003, 0), 'plaster', ORANGE, 0.0018, m=ramp)
for k in range(4): put(box(0.09, 0.0035, 0.006, 0, 0.0042, -0.05 + 0.033 * k), 'plaster', DEEP, m=ramp)
for sx in (-1, 1):
    for sz in (-1, 1):
        a, k, f = (0.074 * sx, Y - 0.024, 0.066 * sz), (0.123 * sx, 0.082, 0.098 * sz), (0.137 * sx, 0.018, 0.112 * sz)
        put(tube(a, k, 0.0115, 6, 0.0095), 'plaster', FRAME); put(tube(k, f, 0.0068, 6), 'hull', STEEL); put(tube((0.08 * sx, Y - 0.056, 0.05 * sz), k, 0.005, 5), 'hull', STEEL)
        put(tube((k[0], k[1] - 0.012, k[2]), (k[0], k[1] + 0.011, k[2]), 0.0145, 7), 'plaster', DEEP); put(tube((f[0], 0.005, f[2]), (f[0], 0.017, f[2]), 0.026, 8, 0.017), 'plaster', FRAME)
for s in (-1, 1): put(tube((0.045 * s, Y - 0.098, -0.05), (0.045 * s, Y - 0.066, -0.05), 0.0225, 9, 0.012), 'hull', DEEP)              # engines
put(tube((0, Y + 0.062, -0.052), (0, Y + 0.076, -0.052), 0.035, 12, 0.032), 'plaster', FRAME, 0.0025); put(tube((0, Y + 0.0765, -0.052), (0, Y + 0.0775, -0.052), 0.025, 12), 'hull', '#20262b')
put(box(0.05, 0.012, 0.046, 0.0, Y + 0.0695, 0.018), 'plaster', PALE, 0.003); put(box(0.03, 0.006, 0.026, 0.0, Y + 0.078, 0.018), 'plaster', ORANGE, 0.0018)
put(tube((0.058, Y + 0.05, -0.08), (0.063, Y + 0.15, -0.084), 0.004, 5), 'hull', STEEL); put(box(0.013, 0.013, 0.013, 0.063, Y + 0.153, -0.084), 'plaster', '#ff4a35', 0.003, glow=0.7, wear=0)

# ---- containers
def container(l, h_, d, color, m, ribs=4):
    def p(bm, *a, **k): return part(bm, *a, at=m, **k)
    n = ribs; w = (l - 0.026) / n; line = [(-(l - 0.02) / 2, 0)]
    for i in range(n): x = -(l - 0.026) / 2 + i * w; line += [(x + w * 0.12, 0), (x + w * 0.27, 1), (x + w * 0.73, 1), (x + w * 0.88, 0)]
    line += [((l - 0.02) / 2, 0)]; dip, half = 0.0052, d / 2 - 0.0035; bm = prism([(x, half - (1 - t) * dip) for x, t in line] + [(x, -half + (1 - t) * dip) for x, t in reversed(line)], h_ - 0.012)
    bmesh.ops.transform(bm, matrix=move(0, h_ / 2, 0) @ turn(x=-90), verts=bm.verts); p(bm, 'plaster', color, smooth=20)
    for s in (-1, 1):
        for q in (-1, 1): p(box(0.013, h_, 0.013, s * (l / 2 - 0.0065), h_ / 2, q * (d / 2 - 0.0065)), 'hull', '#5d666e')
        for y in (0.0055, h_ - 0.0055): p(box(l - 0.026, 0.009, 0.009, 0, y, s * (d / 2 - 0.0055)), 'hull', '#5d666e'); p(box(0.009, 0.009, d - 0.026, s * (l / 2 - 0.0055), y, 0), 'hull', '#5d666e')
    p(tube((l / 2 - 0.004, 0.012, 0), (l / 2 - 0.004, h_ - 0.012, 0), 0.0028, 4), 'hull', STEEL)
    p(box(0.004, h_ * 0.16, d * 0.24, l / 2 - 0.0065, h_ * 0.62, d * 0.22), 'plaster', WHITE)
T = move(0.175, 0.01, -0.12) @ turn(64)
container(0.19, 0.082, 0.078, PALE, T @ move(0, 0, -0.045)); container(0.19, 0.082, 0.078, BLUE, T @ move(0.012, 0, 0.046)); container(0.19, 0.082, 0.078, ORANGE, T @ move(-0.004, 0.0835, -0.012) @ turn(9))
container(0.12, 0.066, 0.07, PALE, move(0.3, 0.008, 0.075) @ turn(-16), 3)

# ---- small things
for x, z, c in ((-0.325, 0.1, ORANGE), (-0.35, 0.04, BLUE)):
    m = move(x, h(x, z) - 0.002, z); part(tube((0, 0, 0), (0, 0.062, 0), 0.0235, 9), 'plaster', c, 0.003, at=m)
    for y in (0.02, 0.042): part(tube((0, y - 0.003, 0), (0, y + 0.003, 0), 0.0252, 9), 'plaster', FRAME, at=m)
def crate(w, h_, d, m, c=PALE, lid=ORANGE): part(box(w, h_ * 0.68, d, 0, h_ * 0.34, 0), 'plaster', c, 0.003, at=m); part(box(w + 0.007, h_ * 0.3, d + 0.007, 0, h_ * 0.84, 0), 'plaster', lid, 0.0032, at=m)
crate(0.05, 0.04, 0.042, move(0.235, 0.008, 0.205) @ turn(20)); crate(0.04, 0.032, 0.036, move(0.175, 0.008, 0.225) @ turn(-24), BLUE, PALE)
M = move(-0.29, 0.01, 0.2) @ turn(55)
for a in (90, 210, 330): part(tube((0, 0.078, 0), (0.038 * math.sin(math.radians(a)), -0.008, 0.038 * math.cos(math.radians(a))), 0.0036, 4), 'hull', STEEL, at=M)
part(tube((0, 0.07, 0), (0, 0.15, 0), 0.0045, 5), 'hull', STEEL, at=M); N = M @ move(0, 0.157, 0) @ turn(x=18); part(box(0.036, 0.021, 0.013), 'plaster', DEEP, 0.0028, at=N); part(box(0.027, 0.0125, 0.003, 0, 0, 0.0075), 'plaster', COOL, glow=0.6, wear=0, at=N)
save(sys.argv[sys.argv.index('--') + 1], 'work_barn_new')
