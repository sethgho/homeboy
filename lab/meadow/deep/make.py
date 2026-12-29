"""The pack of the test meadow: python3 make.py RAW OUT ASTCENC RAYS, by bin/deep meadow pack. It draws all that it needs, so RAW is not used."""
import pathlib, sys
import numpy as np
HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1] / "pack"))
import pack

OUT, ASTCENC = pathlib.Path(sys.argv[2]).resolve(), sys.argv[3]
OUT.mkdir(parents=True, exist_ok=True)
THING, SHINE = 3, 16
row_kind = np.dtype([("p", "<f4", 3), ("n", "i1", 4), ("t", "i1", 4), ("uv", "<f4", 2)])
dice = np.random.default_rng(5)


def noise(n, cells, layers=5):
    """Soft spots that go round, from 0 to 1."""
    out = np.zeros((n, n))
    for k in range(layers):
        c = cells << k; g = dice.random((c, c)); x = np.arange(n) * c / n; i = x.astype(int); f = x - i; f = f * f * (3 - 2 * f); j = (i + 1) % c
        out += ((g[i][:, i] * (1 - f) + g[i][:, j] * f) * (1 - f)[:, None] + (g[j][:, i] * (1 - f) + g[j][:, j] * f) * f[:, None]) * 0.5 ** (k + 1)
    return out / out.max()


def surface(color, bump, rough, metal=0.0):
    n = len(bump); d = lambda axis: (np.roll(bump, -1, axis) - np.roll(bump, 1, axis)) * n * 0.012
    a = np.dstack([color, np.full((n, n), metal)]); b = np.dstack([0.5 - d(1) * 0.5, 0.5 + d(0) * 0.5, np.broadcast_to(rough, (n, n)), np.ones((n, n))])
    return {"a": (a.clip(0, 1) * 255).round().astype(np.uint8), "b": (b.clip(0, 1) * 255).round().astype(np.uint8)}


N = 256
spots, fine = noise(N, 4), noise(N, 16, 4)
tone = lambda c, m: np.asarray(c)[None, None] * m[..., None]
concrete = surface(tone((0.66, 0.63, 0.57), 0.62 + 0.5 * spots * fine + 0.1 * fine), spots * 0.4 + fine * 0.6, 0.85)
rust = surface(tone((0.55, 0.27, 0.12), 0.5 + 0.8 * spots) + tone((0.1, 0.12, 0.12), fine), fine, 0.7, 0.3)
grid = np.minimum(np.arange(N) % 32, np.arange(N)[:, None] % 32) < 2
cells = surface(np.where(grid[..., None], 0.62, tone((0.05, 0.09, 0.2), 0.8 + 0.4 * spots)), grid * 1.0, 0.18, 0.2)
paint = surface(tone((0.86, 0.42, 0.08), 0.85 + 0.2 * spots), spots * 0.2, 0.35)
MATERIALS = [concrete, rust, cells, paint]


def box(size, at=(0, 0, 0), turn=np.eye(3), worn=0.0):
    p, n, uv, tri = [], [], [], []
    for axis in range(3):
        for sign in (-1, 1):
            u, w = (axis + 1) % 3, (axis + 2) % 3; k = 7
            s, t = (x.ravel() for x in np.meshgrid(np.linspace(-1, 1, k), np.linspace(-1, 1, k)))
            q = np.zeros((k * k, 3)); q[:, axis] = sign; q[:, u] = s; q[:, w] = t * sign; m = np.zeros((k * k, 3)); m[:, axis] = sign
            base = sum(len(x) for x in p); p.append(q * np.asarray(size) / 2); n.append(m); uv.append(np.stack([q[:, u] * size[u], q[:, w] * size[w]], 1) * 0.35)
            for i in range(k - 1):
                for j in range(k - 1): a = base + i * k + j; tri += [(a, a + 1, a + k + 1), (a, a + k + 1, a + k)]
    p, n, uv, tri = np.concatenate(p), np.concatenate(n), np.concatenate(uv), np.array(tri)
    if worn: q = np.round(p * 50); p = p + np.sin(q @ np.array([[12.9, 3.1, 7.7], [78.2, 45.1, 9.2], [37.7, 94.6, 5.3]])) * worn
    return p @ turn.T + np.asarray(at), n @ turn.T, uv, tri


def tube(r, long, at=(0, 0, 0), turn=np.eye(3), sides=14):
    a = np.linspace(0, 2 * np.pi, sides + 1); c, s = np.cos(a), np.sin(a); o = np.zeros_like(a)
    p = np.concatenate([np.stack([c * r, o + y, s * r], 1) for y in (0, long)] + [np.stack([c * r, o + long, s * r], 1), [[0, long, 0]]]); n = np.concatenate([np.stack([c, o, s], 1)] * 2 + [np.tile([[0, 1, 0]], (sides + 2, 1))])
    uv = np.concatenate([np.stack([a / 6.28 * 2, o + y], 1) for y in (0, long)] + [np.stack([c * r, s * r], 1), [[0, 0]]]); m = sides + 1
    tri = [t for i in range(sides) for t in ((i, m + i, m + i + 1), (i, m + i + 1, i + 1), (2 * m + i, 2 * m + i + 1, 3 * m))]
    return p @ turn.T + np.asarray(at), n @ turn.T, uv, np.array(tri)[:, ::-1]


def nod(a): c, s = np.cos(a), np.sin(a); return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])
def roll(a): c, s = np.cos(a), np.sin(a); return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])


SETS = {
    "wall": [(0, box((6, 3.4, 0.4), (0, 1.7, 0), worn=0.05))],
    "pillar": [(0, box((0.7, 5.2, 0.7), (0, 2.6, 0), worn=0.04)), (1, tube(0.03, 1.2, (0.2, 5, 0.1), roll(-0.2))), (1, tube(0.03, 0.9, (-0.2, 5, -0.1), roll(0.3)))],
    "slab": [(0, box((5, 0.35, 3), (0, 0.8, 0), roll(0.22) @ nod(0.1), 0.05))],
    "panel": [(1, tube(0.09, 2.2)), (2, box((3.4, 0.08, 1.9), (0, 2.3, 0), nod(0.6)))],
    "mower": [(3, box((1.0, 0.35, 1.3), (0, 0.42, 0))), (2, box((0.8, 0.04, 0.8), (0, 0.75, 0.1), nod(0.25))), *((1, tube(0.24, 0.16, (x, 0.24, z), roll(np.pi / 2 * (1 if x < 0 else -1)))) for x in (-0.44, 0.44) for z in (-0.45, 0.45))],
}
parts, sets, draws = {}, [], []
for name, pieces in SETS.items():
    v, tri, first, many, start = [], [], 0, 0, len(draws)
    for material in sorted({m for m, _ in pieces}):
        begin = first
        for m, (p, n, uv, face) in pieces:
            if m != material: continue
            t, w = pack.tangents(p, n, uv, face); row = np.zeros(len(p), row_kind); row["p"], row["uv"] = p, uv; row["n"][:, :3] = np.round(n * 127); row["t"][:, :3] = np.round(t * 127); row["t"][:, 3] = w * 127
            v.append(row); tri.append(face + many); many += len(p); first += face.size
        draws.append((begin, first - begin, material, 0))
    parts[f"{name}.v"] = (np.concatenate(v).tobytes(), (many, row_kind.itemsize, 0, 0)); parts[f"{name}.i"] = (np.concatenate(tri).astype("<u2").tobytes(), (0, 0, 0, 0)); sets.append((name, start, len(draws) - start))
parts["sets"] = (b"".join(n.encode().ljust(16, b"\0") + np.array((THING, a, b, 0), "<u4").tobytes() for n, a, b in sets), (len(sets), 0, 0, 0))
parts["draws"] = (np.array(draws, "<u4").tobytes(), (len(draws), 0, 0, 0)); parts["surfs"] = (np.array([SHINE] * len(MATERIALS), "<u4").tobytes(), (len(MATERIALS), 0, 0, 0))
pack.pack_surfaces(parts, MATERIALS, OUT, ASTCENC); pack.write(parts, OUT / "room.pack")
(HERE.parent / "pack.blood").write_text("\n".join(["/// From deep/make.py. Do not change it here.", "namespace meadow", ""] + [f"const {n.upper()}: u32 = {i}" for i, (n, *_) in enumerate(sets)]) + "\n")
