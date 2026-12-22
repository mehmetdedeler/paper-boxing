import * as T from "three";
import type { Side } from "@shared/protocol";
import { DEFAULT_LOOK, type Look } from "@shared/look";
import { sizeOf, type Boxer, type Face, type JointName } from "../contract";
import { FACE_VERTEX } from "./align";
import { facePicture, loadBody, loadModel, loadPicture, type BodyData } from "./data";
import { fitFace } from "./face";

const NAMES: JointName[] = ["hips", "spine", "chest", "neck", "head", "shoulderL", "elbowL", "wristL", "shoulderR", "elbowR", "wristR", "hipL", "kneeL", "ankleL", "hipR", "kneeR", "ankleR"];
const PARENT: Partial<Record<JointName, JointName>> = { spine: "hips", chest: "spine", neck: "chest", head: "neck", shoulderL: "chest", elbowL: "shoulderL", wristL: "elbowL", shoulderR: "chest", elbowR: "shoulderR", wristR: "elbowR", hipL: "hips", kneeL: "hipL", ankleL: "kneeL", hipR: "hips", kneeR: "hipR", ankleR: "kneeR" };
/** How strong each face shape is for each mood. */
const MOOD: Record<Face, Partial<Record<"blink" | "pain" | "effort" | "smile", number>>> = { normal: {}, blink: { blink: 1 }, effort: { effort: 1 }, hit: { pain: 1 }, tired: { blink: 0.35, effort: 0.3 }, out: { blink: 1 }, happy: { smile: 1 } };
const SHAPES = ["blink", "pain", "effort", "smile"] as const;
export const COLORS: Record<Side, { main: number }> = { red: { main: 0xc01822 }, teal: { main: 0x0d5fc4 } };

interface Kit { look: Look; body: BodyData; skin: T.Texture; normal: T.Texture; rough: T.Texture; eyes: T.Texture; brows: T.Texture; lashes: T.Texture; hair: T.Texture | null; photo: T.Texture | null; glove: T.Group; gear: T.Group }
const pictureOf = (b: BodyData, part: string) => b.parts[part].picture!;
/** Loads all files for one look. After that, createBoxer works at once. */
export async function loadKit(look: Look): Promise<Kit> {
  const body = await loadBody(look.body), hair = body.hair.includes(look.hair) ? look.hair : null, sex = look.body === "man" ? "male" : "female";
  const [skin, normal, rough, eyes, brows, lashes, hairPic, photo, glove, gear] = await Promise.all([
    loadPicture(`skin_young_${look.skin}_${sex}`), loadPicture(`skin-normal-${look.body}`, false), loadPicture("skin-rough", false), loadPicture(`eyes_${look.eyes}`), loadPicture(pictureOf(body, "brows")), loadPicture(pictureOf(body, "lashes")),
    hair ? loadPicture(`${pictureOf(body, `hair.${hair}`)}_dye`) : null, look.face ? facePicture(look.face.picture) : null, loadModel("glove"), loadModel(`gear-${look.body}`),
  ]);
  return { look, body, skin, normal, rough, eyes, brows, lashes, hair: hairPic, photo, glove, gear };
}

/** The place and the turn of each joint in the standing body of the file. Arms and legs point along -y of their joint. */
function bindFrames(j: BodyData["joints"]): Record<JointName, T.Matrix4> {
  const v = (n: JointName) => new T.Vector3(...j[n]), out = {} as Record<JointName, T.Matrix4>;
  const frame = (x: T.Vector3, down: T.Vector3, at: T.Vector3) => { const Y = down.clone().negate().normalize(), X = x.clone().addScaledVector(Y, -x.dot(Y)).normalize(); return new T.Matrix4().makeBasis(X, Y, new T.Vector3().crossVectors(X, Y)).setPosition(at); };
  for (const n of ["hips", "spine", "chest", "neck", "head", "ankleL", "ankleR"] as const) out[n] = new T.Matrix4().setPosition(v(n));
  for (const h of ["L", "R"] as const) {
    const S = v(`shoulder${h}`), E = v(`elbow${h}`), W = v(`wrist${h}`), up = E.clone().sub(S), fo = W.clone().sub(E), hinge = new T.Vector3().crossVectors(fo, up);
    out[`shoulder${h}`] = frame(hinge, up, S); out[`elbow${h}`] = frame(hinge, fo, E); out[`wrist${h}`] = frame(hinge, fo, W);
    const right = new T.Vector3(1, 0, 0), H = v(`hip${h}`), K = v(`knee${h}`), A = v(`ankle${h}`); out[`hip${h}`] = frame(right, K.clone().sub(H), H); out[`knee${h}`] = frame(right, A.clone().sub(K), K);
  }
  return out;
}
/** Smooth normals over the seams of the picture map. */
function normals(points: Float32Array, vert: Uint16Array, index: ArrayLike<number>, sum: Float32Array, out: Float32Array, list?: Uint32Array) {
  sum.fill(0); const n = list ? list.length : index.length / 3;
  for (let k = 0; k < n; k++) {
    const t = (list ? list[k] : k) * 3, a = vert[index[t]] * 3, b = vert[index[t + 1]] * 3, c = vert[index[t + 2]] * 3;
    const ux = points[b] - points[a], uy = points[b + 1] - points[a + 1], uz = points[b + 2] - points[a + 2], vx = points[c] - points[a], vy = points[c + 1] - points[a + 1], vz = points[c + 2] - points[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const p of [a, b, c]) { sum[p] += x; sum[p + 1] += y; sum[p + 2] += z; }
  }
  for (let i = 0; i < vert.length; i++) { const v = vert[i] * 3, l = Math.hypot(sum[v], sum[v + 1], sum[v + 2]); if (l > 0) { out[i * 3] = sum[v] / l; out[i * 3 + 1] = sum[v + 1] / l; out[i * 3 + 2] = sum[v + 2] / l; } }
}
/** Clothes move with the body: each cloth point takes the soft middle of the body weights around it. */
const gearCache = new WeakMap<T.BufferGeometry, T.BufferGeometry>();
function dress(g: T.BufferGeometry, b: BodyData, soft: number): T.BufferGeometry {
  const old = gearCache.get(g); if (old) return old;
  const base = b.f("base"), si = b.b("skinIndex"), sw = b.b("skinWeight"), pos = g.getAttribute("position"), n = pos.count, cell = 0.04, grid = new Map<number, number[]>();
  const key = (x: number, y: number, z: number) => (Math.floor(x / cell) + 64) * 65536 + (Math.floor(y / cell) + 64) * 256 + Math.floor(z / cell) + 64;
  for (const v of new Set(b.i("body.vert"))) { const k = key(base[v * 3], base[v * 3 + 1], base[v * 3 + 2]), l = grid.get(k); if (l) l.push(v); else grid.set(k, [v]); }
  const I = new Uint8Array(n * 4), W = new Float32Array(n * 4), sum = new Float32Array(17);
  for (let i = 0; i < n; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i); sum.fill(0); let all = 0;
    for (let ring = 1; ring <= 4 && !all; ring++) for (let a = -ring; a <= ring; a++) for (let c = -ring; c <= ring; c++) for (let d = -ring; d <= ring; d++) for (const v of grid.get(key(x + a * cell, y + c * cell, z + d * cell)) ?? []) {
      const q = (base[v * 3] - x) ** 2 + (base[v * 3 + 1] - y) ** 2 + (base[v * 3 + 2] - z) ** 2, w = Math.exp(-q / (2 * soft * soft)) + 1e-12; all += w;
      for (let k = 0; k < 4; k++) sum[si[v * 4 + k]] += w * sw[v * 4 + k];
    }
    const top = [...sum.keys()].sort((p, q) => sum[q] - sum[p]).slice(0, 4), s = top.reduce((t, k) => t + sum[k], 0) || 1; top.forEach((k, m) => { I[i * 4 + m] = k; W[i * 4 + m] = sum[k] / s; });
  }
  const out = g.clone(); out.setAttribute("skinIndex", new T.BufferAttribute(I, 4)); out.setAttribute("skinWeight", new T.BufferAttribute(W, 4)); gearCache.set(g, out); return out;
}

export function createBoxer(side: Side, kit: Kit): Boxer {
  const { look, body: B } = kit, base = B.f("base"), frames = bindFrames(B.joints), root = new T.Group(), joints = {} as Record<JointName, T.Bone>, own: { dispose(): void }[] = [];
  const keep = <X extends { dispose(): void }>(x: X) => { own.push(x); return x; };
  const size = sizeOf(B.joints);
  for (const n of NAMES) { const b = (joints[n] = new T.Bone()); b.name = n; b.position.set(...size.rest[n]); (PARENT[n] ? joints[PARENT[n]!] : root).add(b); }
  const skeleton = new T.Skeleton(NAMES.map((n) => joints[n]), NAMES.map((n) => frames[n].clone().invert()));

  // ---- the player's own face shape ----
  const fit = look.face ? fitFace(base, look.face, B.joints.neck[1]) : null, shape = fit?.points ?? base, points = shape.slice();
  const deltas = SHAPES.map((s) => ({ i: B.i(`face.${s}.i`), d: B.f(`face.${s}.d`) })), weights = [0, 0, 0, 0], goal = [0, 0, 0, 0]; let swell = 0, swellGoal = 0;

  // ---- skin ----
  const vert = B.i("body.vert"), full = B.i("body.index"), n = vert.length, si = B.b("skinIndex"), sw = B.b("skinWeight");
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), sum = new Float32Array(base.length), photo = new Float32Array(n * 3), fade = new Float32Array(n).fill(1), I = new Uint8Array(n * 4), W = new Uint8Array(n * 4);
  const share = (v: number, ...names: string[]) => { let s = 0; for (let k = 0; k < 4; k++) if (names.includes(NAMES[si[v * 4 + k]])) s += sw[v * 4 + k]; return s / 255; };
  const arm = { L: ["shoulderL", "elbowL", "wristL"], R: ["shoulderR", "elbowR", "wristR"] } as const, joint = (n: JointName) => new T.Vector3(...B.joints[n]), p = new T.Vector3(), along = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const v = vert[i]; for (let k = 0; k < 4; k++) { I[i * 4 + k] = si[v * 4 + k]; W[i * 4 + k] = sw[v * 4 + k]; }
    if (fit) { photo[i * 3] = fit.photo[v * 3]; photo[i * 3 + 1] = 1 - fit.photo[v * 3 + 1]; photo[i * 3 + 2] = fit.photo[v * 3 + 2]; }
    const h = base[v * 3] > 0 ? "L" : "R", [S, E, H] = arm[h].map(joint), d = E.clone().sub(S), fo = H.clone().sub(E); p.set(base[v * 3], base[v * 3 + 1], base[v * 3 + 2]).sub(S);
    along[i] = share(v, `shoulder${h}`, `elbow${h}`, `wrist${h}`) > 0.6 ? p.dot(d) / d.lengthSq() : -1; // 0 is the shoulder, 1 is the elbow
    // In my own view the arm fades out in the forearm, so no open end is near my eyes.
    fade[i] = share(v, `elbow${h}`, `wrist${h}`) > 0.5 ? T.MathUtils.smoothstep(p.set(base[v * 3], base[v * 3 + 1], base[v * 3 + 2]).sub(E).dot(fo) / fo.lengthSq(), 0.12, 0.6) : 0;
  }
  const g = keep(new T.BufferGeometry()), put = () => { for (let i = 0; i < n; i++) { const v = vert[i] * 3; pos[i * 3] = points[v]; pos[i * 3 + 1] = points[v + 1]; pos[i * 3 + 2] = points[v + 2]; } };
  put(); normals(points, vert, full, sum, nor);
  g.setAttribute("position", new T.BufferAttribute(pos, 3)); g.setAttribute("normal", new T.BufferAttribute(nor, 3)); g.setAttribute("uv", new T.BufferAttribute(B.f("body.uv"), 2)); g.setAttribute("photo", new T.BufferAttribute(photo, 3)); g.setAttribute("fade", new T.BufferAttribute(fade, 1));
  g.setAttribute("skinIndex", new T.BufferAttribute(I, 4)); g.setAttribute("skinWeight", new T.BufferAttribute(W, 4, true));
  // Skin that is always under the shorts and the boots is not drawn, so it can never come through the cloth.
  const hem = B.joints.kneeL[1] + 0.13, waist = B.joints.spine[1] - 0.06, sock = 0.2, seen: number[] = [], arms: number[] = [], headTris: number[] = [];
  for (let t = 0; t < full.length; t += 3) {
    const c = [full[t], full[t + 1], full[t + 2]], y = c.map((i) => base[vert[i] * 3 + 1]), leg = c.every((i) => along[i] < -0.5);
    if (!(leg && (y.every((q) => q > hem && q < waist) || y.every((q) => q < sock)))) seen.push(...c);
    if (c.some((i) => fade[i] > 0)) arms.push(...c);
    if (y.every((q) => q > B.joints.neck[1] - 0.02)) headTris.push(t / 3);
  }
  const clear = (t: number) => fade[arms[t]] + fade[arms[t + 1]] + fade[arms[t + 2]], order = Array.from({ length: arms.length / 3 }, (_, t) => t * 3).sort((x, y) => clear(y) - clear(x)).flatMap((t) => [arms[t], arms[t + 1], arms[t + 2]]);
  const indexFull = new T.BufferAttribute(new Uint16Array(seen), 1), indexArms = new T.BufferAttribute(new Uint16Array(order), 1), headList = Uint32Array.from(headTris); g.setIndex(indexFull);

  const at = (mp: number) => { const v = FACE_VERTEX[mp] * 3; return [shape[v], shape[v + 1], shape[v + 2]] as const; };
  // Marks of the fight: under the left eye, the right cheek, the left side of the mouth, over the right eye.
  const spots = [[374, 0.03], [50, 0.034], [291, 0.02], [105, 0.024]].map(([i, r]) => new T.Vector4(...at(i), r)), hurt = new T.Vector4(0, 0, 0, 0);
  const U = { tint: { value: new T.Color(...look.tint) }, photoMap: { value: kit.photo }, photoOn: { value: kit.photo ? 1 : 0 }, spots: { value: spots }, hurt: { value: hurt }, sweat: { value: 0.1 }, arms: { value: 0 } };
  const skin = keep(new T.MeshStandardMaterial({ map: kit.skin, normalMap: kit.normal, normalScale: new T.Vector2(0.8, 0.8), roughnessMap: kit.rough, roughness: 1, envMapIntensity: 0.9 }));
  skin.customProgramCacheKey = () => "skin";
  skin.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = `attribute vec3 photo; attribute float fade; varying vec3 vPhoto, vRest; varying float vFade;\n${s.vertexShader}`.replace("#include <begin_vertex>", "#include <begin_vertex>\nvPhoto = photo; vRest = position; vFade = fade;");
    s.fragmentShader = `uniform vec3 tint; uniform sampler2D photoMap; uniform float photoOn, sweat, arms; uniform vec4 spots[4], hurt; varying vec3 vPhoto, vRest; varying float vFade; float marks;\n${s.fragmentShader}`
      .replace("#include <map_fragment>", `#include <map_fragment>
        diffuseColor.rgb = min(diffuseColor.rgb * tint, vec3(0.95));
        if (photoOn > 0.5) diffuseColor.rgb = mix(diffuseColor.rgb, texture2D(photoMap, vPhoto.xy).rgb, vPhoto.z);
        marks = 0.0; for (int i = 0; i < 4; i++) marks = max(marks, hurt[i] * smoothstep(spots[i].w, spots[i].w * 0.15, distance(vRest, spots[i].xyz)));
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.72, 0.3, 0.33), marks);
        diffuseColor.a = mix(1.0, vFade, arms);`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor * (1.0 - 0.5 * sweat), 0.22, 1.0);")
      // Light goes a little into real skin, so the edge of a shadow is warm.
      .replace("#include <opaque_fragment>", "outgoingLight += diffuseColor.rgb * vec3(0.10, 0.03, 0.02) * (1.0 - abs(dot(normal, normalize(vViewPosition))));\n#include <opaque_fragment>");
  };
  const mesh = (geo: T.BufferGeometry, m: T.Material | T.Material[], shadow = true) => { const s = new T.SkinnedMesh(geo, m); s.bind(skeleton, new T.Matrix4()); s.frustumCulled = false; s.castShadow = shadow; s.receiveShadow = true; root.add(s); return s; };
  const flesh = mesh(g, skin), rest: T.Object3D[] = [];

  // ---- eyes, brows, lashes and hair sit on the face, also after the face got a new shape ----
  const riders: (() => void)[] = [];
  function rider(name: string, m: T.Material, moves: boolean, shadow = false) {
    const refs = B.i(`${name}.refs`), w = B.f(`${name}.weights`), o = B.f(`${name}.offsets`), c = refs.length / 3, geo = keep(new T.BufferGeometry()), P = new Float32Array(c * 3), J = new Uint8Array(c * 4), Q = new Uint8Array(c * 4);
    const place = () => { for (let i = 0; i < c; i++) for (let k = 0; k < 3; k++) P[i * 3 + k] = points[refs[i * 3] * 3 + k] * w[i * 3] + points[refs[i * 3 + 1] * 3 + k] * w[i * 3 + 1] + points[refs[i * 3 + 2] * 3 + k] * w[i * 3 + 2] + o[i * 3 + k]; };
    for (let i = 0; i < c; i++) { const best = w[i * 3] > 0.3 ? 0 : 1, v = refs[i * 3 + best]; for (let k = 0; k < 4; k++) { J[i * 4 + k] = si[v * 4 + k]; Q[i * 4 + k] = sw[v * 4 + k]; } }
    place(); geo.setAttribute("position", new T.BufferAttribute(P, 3)); geo.setAttribute("uv", new T.BufferAttribute(B.f(`${name}.uv`), 2)); geo.setAttribute("skinIndex", new T.BufferAttribute(J, 4)); geo.setAttribute("skinWeight", new T.BufferAttribute(Q, 4, true)); geo.setIndex(new T.BufferAttribute(B.i(`${name}.index`), 1)); geo.computeVertexNormals();
    if (moves) riders.push(() => { place(); geo.getAttribute("position").needsUpdate = true; });
    rest.push(mesh(geo, m, shadow));
  }
  const hairColor = new T.Color(look.hairColor);
  rider("eyes", keep(new T.MeshStandardMaterial({ map: kit.eyes, roughness: 0.16, alphaTest: 0.5 })), false);
  rider("brows", keep(new T.MeshStandardMaterial({ map: kit.brows, color: hairColor.clone().multiplyScalar(1.4), roughness: 0.8, transparent: true, depthWrite: false, opacity: kit.photo ? 0.35 : 1, polygonOffset: true, polygonOffsetFactor: -2 })), true);
  rider("lashes", keep(new T.MeshStandardMaterial({ map: kit.lashes, color: 0x111111, roughness: 0.8, transparent: true, opacity: 0.55, depthWrite: false, side: T.DoubleSide })), true);
  if (kit.hair) rider(`hair.${look.hair}`, keep(new T.MeshStandardMaterial({ map: kit.hair, color: hairColor.clone().multiplyScalar(1.7), roughness: 0.55, alphaTest: 0.4, alphaToCoverage: true, side: T.DoubleSide })), false, true);

  // ---- clothes and gloves ----
  const { main } = COLORS[side], mats = new Map<T.Material, T.Material>();
  const paint = (m: T.Material, leather: number) => {
    let c = mats.get(m) as T.MeshStandardMaterial | undefined; if (c) return c; c = keep((m as T.MeshStandardMaterial).clone()); mats.set(m, c);
    if (m.name === "fabric" || m.name === "leather") c.color.setHex(leather); if (m.name === "fabric") c.side = T.DoubleSide; return c;
  };
  kit.gear.updateMatrixWorld(true);
  kit.gear.traverse((o) => {
    if (!(o instanceof T.Mesh)) return; const boot = [o.material].flat()[0].name === "boot";
    let geo = o.geometry as T.BufferGeometry; if (!gearCache.has(geo)) geo.applyMatrix4(o.matrixWorld); geo = dress(geo, B, boot ? 0.012 : 0.03);
    rest.push(mesh(geo, Array.isArray(o.material) ? o.material.map((m) => paint(m, main)) : paint(o.material, main)));
  });
  for (const h of ["L", "R"] as const) {
    const copy = kit.glove.clone(true); copy.traverse((o) => { if (o instanceof T.Mesh) { o.material = Array.isArray(o.material) ? o.material.map((m) => paint(m, main)) : paint(o.material, main); o.castShadow = true; o.receiveShadow = true; } });
    if (h === "R") copy.scale.x *= -1; joints[`wrist${h}`].add(copy);
  }
  root.updateMatrixWorld(true);

  // ---- face changes ----
  const faceParts = () => {
    for (const { i } of deltas) for (const v of i) { points[v * 3] = shape[v * 3]; points[v * 3 + 1] = shape[v * 3 + 1]; points[v * 3 + 2] = shape[v * 3 + 2]; }
    deltas.forEach(({ i, d }, k) => {
      for (let m = 0; m < i.length; m++) {
        const v = i[m] * 3, w = Math.max(weights[k], k === 0 && base[v] > 0 ? swell * 0.75 : 0); if (!w) continue; // the swollen eye is the left one
        points[v] += d[m * 3] * w; points[v + 1] += d[m * 3 + 1] * w; points[v + 2] += d[m * 3 + 2] * w;
      }
    });
    put(); normals(points, vert, full, sum, nor, headList); g.getAttribute("position").needsUpdate = true; g.getAttribute("normal").needsUpdate = true; for (const r of riders) r();
  };
  return {
    root, joints, size,
    setFace(f) { SHAPES.forEach((s, k) => { goal[k] = MOOD[f][s] ?? 0; }); },
    setDamage(l) { hurt.set(l > 0 ? 0.55 + l * 0.12 : 0, l > 1 ? 0.75 : 0, l > 1 ? 0.8 : 0, l > 2 ? 0.95 : 0); swellGoal = l === 3 ? 1 : l === 2 ? 0.5 : 0; U.sweat.value = 0.1 + l * 0.28; },
    setView(v) { const all = v === "full"; g.setIndex(all ? indexFull : indexArms); U.arms.value = all ? 0 : 1; if (skin.transparent === all) { skin.transparent = !all; skin.needsUpdate = true; } flesh.castShadow = all; for (const o of rest) o.visible = all; },
    update(dt) {
      const k = 1 - Math.exp(-dt / 45); let moved = 0;
      for (let i = 0; i < 4; i++) { const d = goal[i] - weights[i]; if (d) { moved = Math.max(moved, Math.abs(d)); weights[i] = Math.abs(d) < 0.01 ? goal[i] : weights[i] + d * k; } }
      if (swell !== swellGoal) { moved = 1; swell = Math.abs(swellGoal - swell) < 0.01 ? swellGoal : swell + (swellGoal - swell) * k * 0.2; }
      if (moved) faceParts();
    },
    dispose() { root.removeFromParent(); skeleton.dispose(); kit.photo?.dispose(); for (const o of own) o.dispose(); root.clear(); },
  };
}
export type { Kit };
export { DEFAULT_LOOK };
