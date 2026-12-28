"""What the workshop of each cart for the graphics chip needs: surfaces as ASTC, fewer faces, directions of the relief, and the pack itself. carts/cellar/art/make.py and carts/ashlane/deep/make.py use it."""
import concurrent.futures, hashlib, os, pathlib, struct, subprocess, threading
import numpy as np
from PIL import Image

SRGB_6x6, LINEAR_6x6 = 0x93D4, 0x93B4


def squeeze(job, build, astcenc):
    """One size of one picture, as ASTC."""
    data, srgb = job
    key = hashlib.sha256(data.tobytes() + str((data.shape, srgb)).encode()).hexdigest()[:20]
    out = build / "astc" / f"{key}.astc"
    if not out.exists():
        out.parent.mkdir(exist_ok=True)
        # Two pictures can be the same, so each worker has names of its own.
        png = out.with_name(f"{key}-{threading.get_ident()}.png"); new = png.with_suffix(".new.astc")
        Image.fromarray(data, "RGBA").save(png)
        subprocess.run([astcenc, "-cs" if srgb else "-cl", png, new, "6x6", "-medium", "-j", "1", "-silent"], check=True)
        png.unlink(); os.replace(new, out)
    return out.read_bytes()[16:]


def pack_surfaces(parts, materials, build, astcenc):
    """Each surface is a dict with its two pictures, `a` and `b`, and the size of `a`. `b` can be smaller."""
    jobs, where = [], []
    for i, m in enumerate(materials):
        for letter, srgb in (("a", True), ("b", False)):
            size, img = len(m[letter]), m[letter].astype(np.float32)
            levels = 0
            while size >= 4:
                jobs.append((img.round().clip(0, 255).astype(np.uint8), srgb)); levels += 1
                size //= 2
                img = img.reshape(size, 2, size, 2, 4).mean((1, 3))
            where.append((f"tex{i}{letter}", len(m[letter]), levels, SRGB_6x6 if srgb else LINEAR_6x6))
    with concurrent.futures.ThreadPoolExecutor(14) as pool: done = list(pool.map(lambda job: squeeze(job, build, astcenc), jobs))
    at = 0
    for name, size, levels, form in where:
        parts[name] = (b"".join(done[at:at + levels]), (size, size, levels, form)); at += levels


def tangents(p, n, uv, tri):
    """The direction of the picture on each point, and which way round it is. `v` goes down in a picture, and the relief has up as plus."""
    a, b, c = (p[tri[:, k]] for k in range(3)); ua, ub, uc = (uv[tri[:, k]] for k in range(3))
    e, f, d, g = b - a, c - a, ub - ua, uc - ua
    k = d[:, 0] * g[:, 1] - g[:, 0] * d[:, 1]
    k = np.where(np.abs(k) < 1e-12, 1e-12, k)[:, None]
    along, down = (e * g[:, 1:] - f * d[:, 1:]) / k, (f * d[:, :1] - e * g[:, :1]) / k
    t, u = np.zeros_like(p), np.zeros_like(p)
    for i in range(3): np.add.at(t, tri[:, i], along); np.add.at(u, tri[:, i], -down)
    t -= n * (t * n).sum(1, keepdims=True); t /= np.maximum(np.linalg.norm(t, axis=1, keepdims=True), 1e-9)
    return t, np.where((np.cross(n, t) * u).sum(1) < 0, -1.0, 1.0)


def lighter(p, n, uv, tri, error=0.02, more=()):
    """The same thing out of fewer faces. MESH is the folder of meshoptimizer; without it, each thing keeps all of its faces."""
    if "MESH" not in os.environ: return p, n, uv, tri, *more
    what = struct.pack("<2I", len(p), len(tri)) + p.astype("<f4").tobytes() + np.concatenate([n, uv], 1).astype("<f4").tobytes() + tri.astype("<u4").tobytes()
    out = np.frombuffer(subprocess.run(["node", pathlib.Path(__file__).resolve().parent / "lighter.mjs", os.environ["MESH"], str(error)], input=what, stdout=subprocess.PIPE, check=True).stdout, "<u4").astype(np.int64)
    kept, number = np.unique(out, return_inverse=True)
    return p[kept], n[kept], uv[kept], number.reshape(-1, 3), *(m[kept] for m in more)


def nine(rgb):
    """Three numbers with one exponent: RGB9_E5."""
    rgb = np.clip(rgb, 0, 65408).astype(np.float64); most = np.maximum(rgb.max(-1), 1e-9)
    e = np.clip(np.floor(np.log2(most)).astype(int) + 1, -15, 16); scale = 2.0 ** (e - 9)
    over = np.round(most / scale) >= 512; e = np.where(over, e + 1, e); scale = 2.0 ** (e - 9)
    q = np.clip(np.round(rgb / scale[..., None]), 0, 511).astype(np.uint32)
    return (q[..., 0] | q[..., 1] << 9 | q[..., 2] << 18 | (e + 15).astype(np.uint32) << 27).astype("<u4")


def write(parts, to):
    """ROOM, the number of parts, and for each part its name, where it begins, how long it is, and four numbers."""
    at = 8 + 40 * len(parts); heads, bodies = [], []
    for name, (data, four_) in parts.items():
        data += b"\0" * (-len(data) % 16); at += -at % 16 if not bodies else 0
        heads.append(name.encode().ljust(16, b"\0") + struct.pack("<6I", at, len(parts[name][0]), *four_)); bodies.append(data); at += len(data)
    top = struct.pack("<4sI", b"ROOM", len(parts)) + b"".join(heads); top += b"\0" * (-len(top) % 16)
    to.write_bytes(top + b"".join(bodies))


def qoa(samples, channels):
    """Sound packed at 3.2 bits for each sample by qoa.c beside this, which this builds the first time. `samples` are 16 bits, the channels one after the other."""
    here = pathlib.Path(__file__).resolve().parent
    tool = pathlib.Path(os.environ.get("XDG_CACHE_HOME", pathlib.Path.home() / ".cache")) / "homeboy-qoa" / hashlib.sha256((here / "qoa.c").read_bytes()).hexdigest()[:16]
    if not tool.exists():
        tool.parent.mkdir(parents=True, exist_ok=True)
        subprocess.run(["clang-19", "-O2", "-o", str(tool) + ".new", str(here / "qoa.c")], check=True); os.replace(str(tool) + ".new", tool)
    return subprocess.run([str(tool), str(channels)], input=np.asarray(samples, "<i2").tobytes(), stdout=subprocess.PIPE, check=True).stdout


def unqoa(data, channels, many):
    """What pkg/sound/mixer.blood makes of `qoa`: for tests and for a look."""
    scales = [1, 7, 21, 45, 84, 138, 211, 304, 421, 562, 731, 928, 1157, 1419, 1715, 2048]; bases = [3, -3, 10, -10, 18, -18, 28, -28]
    worth = [[(s * b + 2) // 4 if s * b >= 0 else -((-s * b + 2) // 4) for b in bases] for s in scales]
    out = np.zeros((many, channels), np.int16); slices = np.frombuffer(data, "<u8")
    for c in range(channels):
        h, w = [0, 0, 0, 0], [0, 0, -(1 << 13), 1 << 14]
        for k in range((many + 19) // 20):
            s = int(slices[k * channels + c]); scale = (s >> 60) & 15
            for j in range(min(20, many - k * 20)):
                r = worth[scale][(s >> (57 - 3 * j)) & 7]; p = (w[0] * h[0] + w[1] * h[1] + w[2] * h[2] + w[3] * h[3]) >> 13
                v = max(-32768, min(32767, p + r)); d = r >> 4
                w = [w[i] + (-d if h[i] < 0 else d) for i in range(4)]; h = h[1:] + [v]; out[k * 20 + j, c] = v
    return out


def sounds(entries):
    """The parts `sounds` and `sound` of a pack. `entries` are (samples as an array of (n, channels) in 16 bits, rate, goes round)."""
    table, data = [], b""
    for samples, rate, round_ in entries:
        samples = np.asarray(samples, np.int16).reshape(len(samples), -1); channels = samples.shape[1]
        made = qoa(samples.reshape(-1), channels)
        table.append(struct.pack("<4I", len(data), len(samples), rate, channels | (256 if round_ else 0))); data += made
    return {"sounds": (b"".join(table), (len(table), 0, 0, 0)), "sound": (data, (len(data), 0, 0, 0))}


def sound_constants(names):
    """Lines of Blood for the numbers of the sounds: `SOUND_NAME` from 1 on, in the order of `sounds`, and for each set of variants `x_1` to `x_n` a list `SOUNDS_X`."""
    lines = [f"const SOUND_{n.upper()}: u32 = {i + 1}" for i, n in enumerate(names)]
    groups = {}
    for i, n in enumerate(names):
        stem, _, tail = n.rpartition("_")
        if stem and tail.isdigit(): groups.setdefault(stem, []).append((int(tail), i + 1))
    for stem, members in groups.items():
        numbers = [k for _, k in sorted(members)]
        lines.append(f"const SOUNDS_{stem.upper()}: [u32; {len(numbers)}] = [{', '.join(map(str, numbers))}]")
    return lines
