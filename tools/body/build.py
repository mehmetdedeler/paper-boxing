"""Builds the realistic human bodies of the game from the free (CC0) MakeHuman data.
Usage: python tools/body/build.py <folder of the npm package ara3d-data>/assets
Output: public/models/v3/man.bin, woman.bin (gzip: JSON header + arrays) and skin, hair, eye pictures as WebP."""
import gzip, json, os, struct, sys
import numpy as np
from PIL import Image
A = sys.argv[1]; OUT = "public/models/v3"; BODY = 13380  # base vertices after this number are helper shapes
T = {"Uint32Array": "<u4", "Uint16Array": "<u2", "Uint8Array": "u1", "Float32Array": "<f4"}
def pack(f):
    b = gzip.open(f"{A}/{f}", "rb").read(); n = struct.unpack("<I", b[4:8])[0]; h = json.loads(b[8:8 + n]); p = 8 + n; p += -p % 4
    return h["meta"], {a["name"]: np.frombuffer(b, T[a["type"]], a["length"], p + a["offset"]) for a in h["arrays"]}
base, ba = pack("base.pack"); tm, ta = pack("targets.pack"); cat = json.load(open(f"{A}/catalog.json"))
P0 = ba["positions"].reshape(-1, 3).astype(float)
def delta(name):
    o, n, k = tm["targets"][name]; s = slice(o, o + n); d = np.stack([np.cumsum(ta[c + "lo"][s].astype(int) | ta[c + "hi"][s].astype(int) << 8).astype(np.uint16).astype(np.int16) for c in "xyz"], 1)
    return np.cumsum(ta["idx"][s].astype(int)) & 65535, d * k   # all numbers are stored as steps from the number before
def add(P, name, w): i, d = delta(name); P[i] += d * w
FACES = {"blink": [("eye-left-closure", 1), ("eye-right-closure", 1)],
  "pain": [("eye-left-closure", 0.75), ("eye-right-closure", 0.75), ("eyebrows-left-down", 1), ("eyebrows-right-down", 1), ("mouth-retraction", 0.7), ("mouth-parling", 0.6), ("nose-left-elevation", 0.6), ("nose-right-elevation", 0.6)],
  "effort": [("eye-left-slit", 0.5), ("eye-right-slit", 0.5), ("eyebrows-left-down", 0.8), ("eyebrows-right-down", 0.8), ("mouth-compression", 0.8), ("nose-left-dilatation", 0.6), ("nose-right-dilatation", 0.6)],
  "smile": [("mouth-corner-puller", 0.9), ("eye-left-slit", 0.3), ("eye-right-slit", 0.3)]}

GROUP = [("hips", ("root", "spine05", "pelvis")), ("spine", ("spine04", "spine03")), ("chest", ("spine02", "spine01", "breast", "clavicle")), ("neck", ("neck",)),
  ("shoulder", ("shoulder01", "upperarm")), ("elbow", ("lowerarm",)), ("wrist", ("wrist", "finger", "metacarpal")), ("hip", ("upperleg",)), ("knee", ("lowerleg",)), ("ankle", ("foot", "toe"))]
JOINTS = ["hips", "spine", "chest", "neck", "head", "shoulderL", "elbowL", "wristL", "shoulderR", "elbowR", "wristR", "hipL", "kneeL", "ankleL", "hipR", "kneeR", "ankleR"]
def joint_of(bone):
    for j, keys in GROUP:
        if bone.startswith(keys): return j + (bone[-1] if j in ("shoulder", "elbow", "wrist", "hip", "knee", "ankle") else "")
    return "head"
B = [b["name"] for b in base["bones"]]; J = [JOINTS.index(joint_of(b)) for b in B]
W = np.zeros((len(P0), 17))
for v in range(len(P0)):
    for i in range(ba["wOff"][v], ba["wOff"][v + 1]):
        b = ba["wBone"][i]; w = ba["wVal"][i]
        if B[b].startswith("shoulder01"): W[v, J[b]] += w * 0.5; W[v, 2] += w * 0.5   # the shoulder muscle follows both
        else: W[v, J[b]] += w

def proxy(kind, id_):
    m, a = pack(f"proxies/{kind}_{id_}.pack"); return m, a
def tri(sizes, *cols):
    out = [[] for _ in cols]; p = 0
    for n in sizes:
        for i in range(1, n - 1):
            for o, c in zip(out, cols): o += [c[p], c[p + i], c[p + i + 1]]
        p += n
    return [np.array(o) for o in out]
def unique(v, uv):
    key = v.astype(np.int64) * 200000 + uv; u, inv = np.unique(key, return_inverse=True); return (u // 200000).astype("<u2"), u % 200000, inv.astype("<u2")

def write(path, meta, arrays):
    head, blob = [], b""
    for k, a in arrays.items():
        blob += b"\0" * (-len(blob) % 4); head.append([k, a.dtype.str.replace("|", "").replace("<", ""), len(blob), a.size]); blob += a.tobytes()
    h = json.dumps({**meta, "arrays": head}, separators=(",", ":")).encode(); h += b" " * (-(len(h) + 4) % 4)
    with gzip.GzipFile(path, "wb", 9, mtime=0) as f: f.write(struct.pack("<I", len(h)) + h + blob)
    print(path, os.path.getsize(path))

HAIR = {"man": ["short01", "short02", "short03", "short04", "afro01"], "woman": ["ponytail01", "short03", "bob01", "braid01", "rehmanpolanski_hair_bun_brown", "afro01"]}
def body(name, sex, muscle, lean, tall, extra):
    P = P0.copy()
    for r in ("caucasian", "african", "asian"): add(P, f"macrodetails/{r}-{sex}-young", 1 / 3)
    for m, wm in (("maxmuscle", muscle), ("averagemuscle", 1 - muscle)):
        for g, wg in (("averageweight", 1 - lean), ("minweight", lean)):
            add(P, f"macrodetails/universal-{sex}-young-{m}-{g}", wm * wg); add(P, f"macrodetails/proportions/{sex}-young-{m}-{g}-idealproportions", 0.6 * wm * wg)
            if sex == "female": add(P, f"breast/female-young-{m}-{g}-mincup-maxfirmness", wm * wg * 0.6)
    for t, w in extra: add(P, t, w)
    P *= 0.1; P[:, 1] -= P[:BODY, 1].min(); P *= tall / P[:BODY, 1].max()
    jp = lambda k: P[base["joints"][k]].mean(0)
    at = {"hips": jp("spine05____head"), "spine": jp("spine04____head"), "chest": jp("spine02____head"), "neck": jp("neck01____head"), "head": jp("head____head")}
    for s in "LR":
        at |= {f"shoulder{s}": jp(f"upperarm01.{s}____head"), f"elbow{s}": jp(f"lowerarm01.{s}____head"), f"wrist{s}": jp(f"wrist.{s}____head"),
               f"hip{s}": jp(f"upperleg01.{s}____head"), f"knee{s}": jp(f"lowerleg01.{s}____head"), f"ankle{s}": jp(f"foot.{s}____head")}
    # The body without helper shapes. The hands go away, because the gloves hide them.
    fv = ba["faceVerts"].reshape(-1, 4); fu = ba["faceUVs"].reshape(-1, 4); hand = W[:, 7] + W[:, 10] > 0.75
    keep = (fv < BODY).all(1) & ~hand[fv].all(1); fv, fu = fv[keep], fu[keep]
    v, uv = tri([4] * len(fv), fv.ravel(), fu.ravel()); ok = (v.reshape(-1, 3)[:, 2] != v.reshape(-1, 3)[:, 0]) & (v.reshape(-1, 3)[:, 2] != v.reshape(-1, 3)[:, 1])
    v, uv = v.reshape(-1, 3)[ok].ravel(), uv.reshape(-1, 3)[ok].ravel(); vert, u, idx = unique(v, uv)
    top = np.argsort(-W, 1)[:, :4]; ws = np.take_along_axis(W, top, 1); ws /= ws.sum(1, keepdims=True) + 1e-9; w8 = np.round(ws * 255).astype(int); w8[:, 0] += 255 - w8.sum(1)
    arrays = {"base": P.astype("<f4").ravel(), "skinIndex": top.astype("u1").ravel(), "skinWeight": w8.astype("u1").ravel(),
              "body.vert": vert, "body.uv": ba["uvs"].reshape(-1, 2)[u].astype("<f4").ravel(), "body.index": idx}
    for f, units in FACES.items():
        D = np.zeros_like(P)
        for u, w in units: add(D, f"expression/units/caucasian/{u}", w * 0.1)
        i = np.nonzero(np.abs(D).max(1) > 1e-5)[0]; arrays[f"face.{f}.i"] = i.astype("<u2"); arrays[f"face.{f}.d"] = D[i].astype("<f4").ravel()
    parts = {}
    def part(key, m, a):
        sc = [abs(P[i, ax] - P[j, ax]) / s for ax, (i, j, s) in enumerate(m["scale"])] if m.get("scale") else [0.1] * 3
        order = [0, 1, 2]
        pv, pu = tri(a["faceSizes"], a["faceVerts"], a["faceUVs"]); vv, uu, ii = unique(pv, pu)
        arrays.update({f"{key}.refs": a["refs"].reshape(-1, 3)[vv].astype("<u2").ravel(), f"{key}.weights": a["weights"].reshape(-1, 3)[vv].astype("<f4").ravel(),
            f"{key}.offsets": (a["offsets"].reshape(-1, 3)[vv] * np.array(sc)[order]).astype("<f4").ravel(), f"{key}.uv": a["uvs"].reshape(-1, 2)[uu].astype("<f4").ravel(), f"{key}.index": ii})
        parts[key] = {"picture": m["material"]["diffuse"].rsplit(".", 1)[0] if m.get("material", {}).get("diffuse") else None}
    part("eyes", *pack(cat["eyeMesh"])); part("lashes", *proxy("eyelashes", "eyelashes02" if sex == "male" else "eyelashes01")); part("brows", *proxy("eyebrows", "eyebrow001" if sex == "male" else "eyebrow010"))
    for h in HAIR[name]: part(f"hair.{h}", *proxy("hair", h))
    write(f"{OUT}/{name}.bin", {"joints": {k: [round(float(c), 5) for c in at[k]] for k in JOINTS}, "parts": parts, "hair": HAIR[name], "count": len(P)}, arrays)
    print(name, "height", round(float(P[:BODY, 1].max()), 3), "triangles", len(idx) // 3, {k: np.round(v, 3).tolist() for k, v in at.items() if not k.endswith("R")})
    # The same body for Blender, so the clothes fit.
    with open(f"art-source/{name}.obj", "w") as f:
        f.writelines("v %.5f %.5f %.5f\n" % tuple(p) for p in P[:BODY]); f.writelines("vt %.6f %.6f\n" % tuple(q) for q in ba["uvs"].reshape(-1, 2))
        for q, t in zip(ba["faceVerts"].reshape(-1, 4), ba["faceUVs"].reshape(-1, 4)):
            if (q < BODY).all(): f.write("f " + " ".join(f"{i + 1}/{j + 1}" for n, (i, j) in enumerate(zip(q, t)) if i not in q[:n]) + "\n")
    return parts
os.makedirs("art-source", exist_ok=True)
pics = {}
for q in (body("man", "male", 0.92, 0.25, 1.80, []), body("woman", "female", 0.7, 0.3, 1.74, [])): pics |= {p["picture"]: 1 for p in q.values() if p["picture"]}
def pic(src, size, q=82):
    for e in (".png", ".jpg"):
        if os.path.exists(f"{A}/textures/{src}{e}"):
            im = Image.open(f"{A}/textures/{src}{e}"); im = im.convert("RGBA" if "A" in im.getbands() or im.mode == "P" else "RGB"); print(src, im.size, end=" ")
            im.thumbnail((size, size), Image.LANCZOS); im.save(f"{OUT}/{src}.webp", quality=q, method=6, exact=True); return
    print("missing", src)
for p in pics:
    grey = p + "_dye" if p.startswith("hair_") else p   # the grey hair pictures take any color
    pic(grey, 1024)
for r in ("caucasian", "african", "asian"):
    for s in ("male", "female"): pic(f"skin_young_{r}_{s}", 2048)
for e in ("brown", "darkbrown", "blue", "green", "grey", "brownlight"): pic(f"eyes_{e}", 512)
