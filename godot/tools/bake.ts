// Bakes a map for the Godot port: runs the web map's own builder (src/city.ts, src/landmarks.ts …) in Node and writes
// its geometry as raw arrays, so the port has the same buildings, roads, trees and monuments as the site.
//   node godot/tools/bake.ts skopje kavadarci …   → godot/bake/<id>/{index.json,raw.bin}   (all: every map)
//   node godot/tools/bake.ts --shared             → godot/bake/shared/… + godot/data/app.json (models, texts, zones)
// Then `import.gd -- tex:<id>` and `node godot/tools/pack.ts <id>` make godot/maps/<id>.map of it (build-maps.sh does all three).
import './dom-stub.ts';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url)), GODOT = join(HERE, '..'), ROOT = join(GODOT, '..');
const THREE = await import('three');
const { mergeGeometries } = await import('three/addons/utils/BufferGeometryUtils.js');
const { computeCity, carGeometry, CAR_COLORS, roadLift, areaLift, isPaintedArea, PAL, CASING_LIFT, CASING_EXTRA } = await import('../../src/city.ts');
const { Terrain } = await import('../../src/terrain.ts');
const { CITIES, CITY_IDS, MENU_ORDER } = await import('../../src/cities.ts');
const { createLandmarks, landmarkFootprints, landmarkGround } = await import('../../src/landmarks.ts');
const { mulberry32, toPts, ringArea, rowCrossings } = await import('../../src/geo.ts');
const { busGeometry } = await import('../../src/traffic.ts');

type Obj = InstanceType<typeof THREE.Object3D>;
type Geo = InstanceType<typeof THREE.BufferGeometry>;
type Col = InstanceType<typeof THREE.Color>;
type Terr = InstanceType<typeof Terrain>;
type AnyMesh = InstanceType<typeof THREE.Mesh> & { isInstancedMesh?: boolean; isLineSegments?: boolean; count?: number };

// ---------------------------------------------------------------- raw file
/** a raw.bin being filled; every array is 4-byte aligned and referred to as [offset, length in bytes] */
class Raw {
  parts: Buffer[] = [];
  n = 0;
  put(a: ArrayBufferView): [number, number] {
    const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), off = this.n;
    this.parts.push(b); this.n += b.length;
    const pad = (4 - (b.length % 4)) % 4;
    if (pad) { this.parts.push(Buffer.alloc(pad)); this.n += pad; }
    return [off, b.length];
  }
  save(file: string): void { writeFileSync(file, Buffer.concat(this.parts)); }
}

const s8 = (v: number) => { const c = v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(Math.max(v, 0), 1 / 2.4) - 0.055; return Math.min(255, Math.max(0, Math.round(c * 255))); };
const lin = Float32Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });

/** one surface: vertices merged where every attribute is the same, triangles as three.js winds them (counter-clockwise) */
interface MeshRef { v: number; i: number; p: [number, number]; n: [number, number]; c?: [number, number]; f?: [number, number]; u?: [number, number]; x: [number, number] }
interface Src { p: ArrayLike<number>; n: ArrayLike<number>; c?: ArrayLike<number>; /** 0…1 per vertex, the colour's alpha */ a?: ArrayLike<number>; f?: ArrayLike<number>; u?: ArrayLike<number>; idx?: ArrayLike<number> | null }
function pack(raw: Raw, s: Src, normalAt?: (x: number, z: number, out: number[]) => void): MeshRef {
  const nv = s.p.length / 3, words = 3 + (normalAt ? 0 : 1) + (s.c ? 1 : 0) + (s.f ? 4 : 0) + (s.u ? 2 : 0);
  const key = new Uint32Array(nv * words), kf = new Float32Array(key.buffer);
  for (let i = 0; i < nv; i++) {
    let o = i * words;
    kf[o++] = s.p[i * 3]; kf[o++] = s.p[i * 3 + 1]; kf[o++] = s.p[i * 3 + 2];
    if (!normalAt) key[o++] = ((Math.round(s.n[i * 3] * 511) + 512) << 20 | (Math.round(s.n[i * 3 + 1] * 511) + 512) << 10 | (Math.round(s.n[i * 3 + 2] * 511) + 512)) >>> 0;
    if (s.c) key[o++] = (s8(s.c[i * 3]) | s8(s.c[i * 3 + 1]) << 8 | s8(s.c[i * 3 + 2]) << 16 | (s.a ? Math.round(s.a[i] * 255) : 255) << 24) >>> 0;
    if (s.f) for (let k = 0; k < 4; k++) kf[o++] = s.f[i * 4 + k];
    if (s.u) for (let k = 0; k < 2; k++) kf[o++] = s.u[i * 2 + k];
  }
  let cap = 16; while (cap < nv * 2) cap *= 2;
  const table = new Int32Array(cap).fill(-1), remap = new Uint32Array(nv), keep = new Uint32Array(nv);
  let n = 0;
  for (let i = 0; i < nv; i++) {
    let h = 2166136261;
    for (let k = 0; k < words; k++) { h = Math.imul(h ^ key[i * words + k], 16777619); h ^= h >>> 13; }
    h = (h ^ (h >>> 16)) & (cap - 1);
    for (;;) {
      const j = table[h];
      if (j < 0) { table[h] = n; keep[n] = i; remap[i] = n++; break; }
      let same = true;
      for (let k = 0, a = i * words, b = keep[j] * words; k < words; k++) if (key[a + k] !== key[b + k]) { same = false; break; }
      if (same) { remap[i] = j; break; }
      h = (h + 1) & (cap - 1);
    }
  }
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = s.c ? new Uint8Array(n * 4) : null, F = s.f ? new Float32Array(n * 4) : null, U = s.u ? new Float32Array(n * 2) : null;
  const t: number[] = [0, 1, 0];
  for (let j = 0; j < n; j++) {
    const i = keep[j];
    for (let k = 0; k < 3; k++) P[j * 3 + k] = s.p[i * 3 + k];
    if (normalAt) { normalAt(P[j * 3], P[j * 3 + 2], t); N.set(t, j * 3); } else for (let k = 0; k < 3; k++) N[j * 3 + k] = s.n[i * 3 + k];
    if (C && s.c) { for (let k = 0; k < 3; k++) C[j * 4 + k] = s8(s.c[i * 3 + k]); C[j * 4 + 3] = s.a ? Math.round(s.a[i] * 255) : 255; }
    if (F && s.f) for (let k = 0; k < 4; k++) F[j * 4 + k] = s.f[i * 4 + k];
    if (U && s.u) for (let k = 0; k < 2; k++) U[j * 2 + k] = s.u[i * 2 + k];
  }
  const m = s.idx ? s.idx.length : nv, X: number[] = [];
  for (let t3 = 0; t3 + 2 < m; t3 += 3) {
    const a = remap[s.idx ? s.idx[t3] : t3], b = remap[s.idx ? s.idx[t3 + 1] : t3 + 1], c = remap[s.idx ? s.idx[t3 + 2] : t3 + 2];
    if (a !== b && b !== c && a !== c) X.push(a, c, b); // Godot's front faces are clockwise
  }
  return { v: n, i: X.length, p: raw.put(P), n: raw.put(N), ...(C ? { c: raw.put(C) } : {}), ...(F ? { f: raw.put(F) } : {}), ...(U ? { u: raw.put(U) } : {}), x: raw.put(Int32Array.from(X)) };
}
/** a three.js geometry's arrays, colours filled with `col` where it has none (× `col` where it has) */
function srcOf(g: Geo, col: Col | null, alpha = 1, m?: InstanceType<typeof THREE.Matrix4>): Src {
  let q = g;
  if (m) q = g.clone().applyMatrix4(m);
  if (!q.attributes.normal) { q = q === g ? g.clone() : q; q.computeVertexNormals(); }
  const p = q.attributes.position, n = p.count, vc = q.attributes.color, c = new Float32Array(n * 3);
  const w = col ?? new THREE.Color(1, 1, 1);
  for (let i = 0; i < n; i++) { c[i * 3] = w.r * (vc ? vc.getX(i) : 1); c[i * 3 + 1] = w.g * (vc ? vc.getY(i) : 1); c[i * 3 + 2] = w.b * (vc ? vc.getZ(i) : 1); }
  let idx: ArrayLike<number> | null = q.index ? q.index.array : null;
  if (m && m.determinant() < 0) { const s = idx ? Array.from(idx) : Array.from({ length: n }, (_, i) => i); for (let i = 0; i + 2 < s.length; i += 3) [s[i + 1], s[i + 2]] = [s[i + 2], s[i + 1]]; idx = s; }
  return { p: p.array as ArrayLike<number>, n: q.attributes.normal.array as ArrayLike<number>, c, a: new Float32Array(n).fill(alpha), idx };
}
function join2(list: Src[]): Src {
  const cat = (f: (s: Src) => ArrayLike<number>) => { const n = list.reduce((k, s) => k + f(s).length, 0), a = new Float32Array(n); let o = 0; for (const s of list) { a.set(f(s) as Float32Array, o); o += f(s).length; } return a; };
  const idx: number[] = []; let base = 0;
  for (const s of list) { const n = s.p.length / 3, m = s.idx ? s.idx.length : n; for (let i = 0; i < m; i++) idx.push(base + (s.idx ? s.idx[i] : i)); base += n; }
  return { p: cat((s) => s.p), n: cat((s) => s.n), c: cat((s) => s.c!), a: cat((s) => s.a!), idx };
}

// ---------------------------------------------------------------- far-ground textures
const RES = 512, SS = 2, BIG = RES * SS;
const zbuf = new Float32Array(BIG * BIG), cbuf = new Uint8Array(BIG * BIG * 3);
function rasterInit(): void { zbuf.fill(-1e9); const g = new THREE.Color(PAL.ground), c = [s8(g.r), s8(g.g), s8(g.b)]; for (let i = 0; i < cbuf.length; i++) cbuf[i] = c[i % 3]; }
/** draws a geometry from above into the chunk's picture (highest surface wins), as bakeGround in src/city.ts */
function rasterTris(rect: number[], p: ArrayLike<number>, c: ArrayLike<number>, idx?: ArrayLike<number> | null): void {
  const sx = BIG / (rect[2] - rect[0]), sz = BIG / (rect[3] - rect[1]), m = idx ? idx.length : p.length / 3;
  for (let t = 0; t + 2 < m; t += 3) {
    const a = idx ? idx[t] : t, b = idx ? idx[t + 1] : t + 1, d = idx ? idx[t + 2] : t + 2;
    const ax = (p[a * 3] - rect[0]) * sx, az = (p[a * 3 + 2] - rect[1]) * sz, bx = (p[b * 3] - rect[0]) * sx, bz = (p[b * 3 + 2] - rect[1]) * sz, dx = (p[d * 3] - rect[0]) * sx, dz = (p[d * 3 + 2] - rect[1]) * sz;
    const area = (bx - ax) * (dz - az) - (bz - az) * (dx - ax);
    if (Math.abs(area) < 1e-9) continue;
    const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, dx) - 0.5)), x1 = Math.min(BIG - 1, Math.floor(Math.max(ax, bx, dx) - 0.5));
    const z0 = Math.max(0, Math.ceil(Math.min(az, bz, dz) - 0.5)), z1 = Math.min(BIG - 1, Math.floor(Math.max(az, bz, dz) - 0.5));
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
      const px = x + 0.5, pz = z + 0.5;
      const w0 = ((bx - px) * (dz - pz) - (bz - pz) * (dx - px)) / area, w1 = ((dx - px) * (az - pz) - (dz - pz) * (ax - px)) / area, w2 = 1 - w0 - w1;
      if (w0 < -1e-6 || w1 < -1e-6 || w2 < -1e-6) continue;
      const y = p[a * 3 + 1] * w0 + p[b * 3 + 1] * w1 + p[d * 3 + 1] * w2, k = z * BIG + x;
      if (y <= zbuf[k]) continue;
      zbuf[k] = y;
      for (let q = 0; q < 3; q++) cbuf[k * 3 + q] = s8(c[a * 3 + q] * w0 + c[b * 3 + q] * w1 + c[d * 3 + q] * w2);
    }
  }
}
function rasterOut(res: number): Uint8Array {
  const f = BIG / res, out = new Uint8Array(res * res * 3);
  for (let z = 0; z < res; z++) for (let x = 0; x < res; x++) for (let q = 0; q < 3; q++) {
    let s = 0;
    for (let j = 0; j < f; j++) for (let i = 0; i < f; i++) s += lin[cbuf[((z * f + j) * BIG + x * f + i) * 3 + q]];
    out[(z * res + x) * 3 + q] = s8(s / (f * f));
  }
  return out;
}

// ---------------------------------------------------------------- one map
const num = (v: number, d = 2) => Math.round(v * 10 ** d) / 10 ** d;
const MC = /Millennium|Милениум/;

function bakeCity(id: (typeof CITY_IDS)[number]): void {
  const t0 = Date.now(), spec = CITIES[id], dir = join(GODOT, 'bake', id), pub = (f: string) => join(ROOT, 'public', f);
  mkdirSync(dir, { recursive: true });
  const data = JSON.parse(readFileSync(pub(spec.files.scene), 'utf8'));
  const tm = JSON.parse(readFileSync(pub(spec.files.terrainJson), 'utf8'));
  const tb = readFileSync(pub(spec.files.terrainBin)), u16 = new Uint16Array(tb.buffer.slice(tb.byteOffset, tb.byteOffset + tb.byteLength));
  const terrain: Terr = new Terrain(tm, u16, spec.terrainExag);
  const desc = computeCity(data, terrain, { density: 1, stream: true, treeThin: spec.treeThin, treeLine: spec.treeLine, vineyards: spec.vineyards, vineShare: spec.vineShare, rice: spec.rice });
  const raw = new Raw(), meta = data.meta, hw = meta.w / 2, hh = meta.h / 2, T = (x: number, z: number) => terrain.at(x, z);
  const nrmAt = (x: number, z: number, out: number[]) => {
    const c = terrain.cell, a = T(x - c, z) - T(x + c, z), b = T(x, z - c) - T(x, z + c), l = Math.hypot(a, 2 * c, b);
    out[0] = a / l; out[1] = (2 * c) / l; out[2] = b / l;
  };

  // ---- chunks
  const chunks: unknown[] = [];
  for (const d of desc.chunks) {
    const th = desc.lazy.terrainHi(d.k), gr = desc.lazy.ground(d.k);
    rasterInit();
    rasterTris(d.rect, th.a.position, th.a.color, th.index);
    if (gr) rasterTris(d.rect, gr.a.position, gr.a.color);
    const res = !gr || gr.a.position.length / 3 < 3000 ? RES / 2 : RES;
    const o: Record<string, unknown> = { k: d.k, rect: d.rect.map((v) => num(v, 3)), y: num(d.y) };
    o.tex = { res, d: raw.put(rasterOut(res)) };
    o.lo = pack(raw, { p: d.terrainLo.a.position, n: d.terrainLo.a.normal, u: d.terrainLo.a.uv, idx: d.terrainLo.index });
    o.hi = pack(raw, { p: th.a.position, n: th.a.normal, c: th.a.color, idx: th.index });
    if (gr) o.gr = pack(raw, { p: gr.a.position, n: gr.a.normal, c: gr.a.color }, nrmAt);
    if (d.build) o.build = pack(raw, { p: d.build.a.position, n: d.build.a.normal, c: d.build.a.color, f: d.build.a.aFacade });
    // instances: the share that stands for all of them from afar first (Godot draws just those then)
    const inst = (pk: { m: Float32Array; c: Float32Array; n: number } | null, far: { m: Float32Array; n: number } | null) => {
      if (!pk || !pk.n) return undefined;
      const isFar = new Set<string>();
      if (far) for (let i = 0; i < far.n; i++) isFar.add(`${far.m[i * 16 + 12]},${far.m[i * 16 + 14]}`);
      const order: number[] = [], rest: number[] = [];
      for (let i = 0; i < pk.n; i++) (isFar.has(`${pk.m[i * 16 + 12]},${pk.m[i * 16 + 14]}`) ? order : rest).push(i);
      const nf = order.length, b = new Float32Array(pk.n * 16);
      [...order, ...rest].forEach((i, j) => {
        const m = pk.m, q = i * 16, w = j * 16;
        b.set([m[q], m[q + 4], m[q + 8], m[q + 12], m[q + 1], m[q + 5], m[q + 9], m[q + 13], m[q + 2], m[q + 6], m[q + 10], m[q + 14], pk.c[i * 3], pk.c[i * 3 + 1], pk.c[i * 3 + 2], 1], w);
      });
      return { n: pk.n, far: nf, b: raw.put(b) };
    };
    o.trees = inst(d.trees?.hi ?? null, d.trees?.far ?? null);
    o.forest = inst(d.forest?.hi ?? null, d.forest?.far ?? null);
    o.cyp = inst(d.cyp?.hi ?? null, d.cyp?.far ?? null);
    o.cars = inst(d.cars, null);
    chunks.push(o);
  }
  const skirt = pack(raw, { p: desc.skirt.a.position, n: desc.skirt.a.normal, c: desc.skirt.a.color });

  // ---- landmarks: one mesh of plain colours (alpha: how much it glows at night), one see-through, textured ones apart
  const lm = createLandmarks({ data, terrain, clippingPlanes: [] });
  lm.group.updateMatrixWorld(true);
  const all: AnyMesh[] = [];
  lm.group.traverse((x: Obj) => { if ((x as AnyMesh).isMesh || (x as AnyMesh).isLineSegments) all.push(x as AnyMesh); });
  const before = all.map((m) => m.matrixWorld.toArray().join());
  lm.update(3); lm.group.updateMatrixWorld(true);
  const moved = all.filter((m, i) => m.matrixWorld.toArray().join() !== before[i]);
  const noInk = new Set<Obj>(); for (const o of lm.noInk) o.traverse((x: Obj) => noInk.add(x));
  const solid: Src[] = [], glass: Src[] = [], tex: { key: string; two: boolean; m: MeshRef }[] = [];
  let ti = 0;
  for (const m of all) {
    if (moved.includes(m) && lm.gondola && !noInk.has(m)) continue; // the gondola's cabins: animated by the port
    if (!m.isMesh) continue;
    const mt = m.material as InstanceType<typeof THREE.MeshLambertMaterial>;
    const night = mt.emissive && mt.emissive.getHex() && mt.emissiveIntensity === 0;
    const col = mt.color.clone();
    if (mt.emissive && !night) col.add(mt.emissive.clone().multiplyScalar(mt.emissiveIntensity * 0.5));
    const mats = m.isInstancedMesh ? Array.from({ length: m.count! }, (_, i) => { const a = new THREE.Matrix4(); (m as unknown as InstanceType<typeof THREE.InstancedMesh>).getMatrixAt(i, a); return a.premultiply(m.matrixWorld); }) : [m.matrixWorld];
    for (const w of mats) {
      if (mt.map) {
        const s = srcOf(m.geometry, col, 0, w);
        const uv = m.geometry.attributes.uv;
        tex.push({ key: `${id}_${ti}`, two: mt.side === THREE.DoubleSide, m: pack(raw, { ...s, u: uv.array as ArrayLike<number> }) });
      } else {
        const s = srcOf(m.geometry, mt.vertexColors || !m.geometry.attributes.color ? col : col, mt.transparent ? mt.opacity : night ? 0.65 : 0, w);
        if (mt.side === THREE.DoubleSide) { // the port culls back faces: both sides as triangles
          const idx = Array.from(s.idx ?? Array.from({ length: s.p.length / 3 }, (_, i) => i)), n = Array.from(s.n, (v) => -v), back: number[] = [];
          for (let i = 0; i + 2 < idx.length; i += 3) back.push(idx[i], idx[i + 2], idx[i + 1]);
          (mt.transparent ? glass : solid).push(s, { ...s, n, idx: back });
        } else (mt.transparent ? glass : solid).push(s);
      }
    }
    if (mt.map) ti++;
  }
  const gondola = lm.gondola ? Array.from({ length: 241 }, (_, i) => lm.gondola!.getPointAt(i / 240).toArray().map((v: number) => num(v))) : null;

  // ---- places: labels, views, the race, info spots
  const P = (lat: number, lon: number): [number, number] => [(lon - meta.lon0) * meta.kx, -(lat - meta.lat0) * meta.ky];
  const places = data.places ?? {}, at = (key: string | undefined, lat: number | null, lon: number | null): [number, number] => (key && places[key]) || P(lat!, lon!);
  const mc = (data.crosses ?? []).find((c: { name: string }) => MC.test(c.name));
  const labels: unknown[] = [];
  const lab = (name: string, x: number, z: number, lift: number, kind: string) => labels.push({ name, kind, p: [num(x), num(T(x, z) + lift), num(z)] });
  for (const [n, lat, lon, lift = 60] of spec.districts) lab(n, ...P(lat, lon), lift, 'district');
  for (const [n, lat, lon, lift, key, kind = 'landmark'] of spec.labels) lab(n, ...at(key, lat, lon), lift, kind);
  if (mc) lab('Милениумски крст', mc.x, mc.z, mc.h + 12, 'landmark');
  const views = Object.fromEntries(Object.entries(spec.views).map(([k, v]) => {
    const q = v.xyz ?? (() => { const [x, z] = at(v.place, v.ll?.[0] ?? null, v.ll?.[1] ?? null); return [x, T(x, z), z]; })();
    return [k, { t: q.map((n) => num(n)), d: v.d, polar: v.polar, az: v.az }];
  }));
  const route = spec.route.map(([name, lat, lon, agl, key], i) => {
    let x: number, z: number;
    if (!(key && places[key]) && (lat == null || lon == null)) { const c = mc ?? data.crosses[0]; x = c.x + 60; z = c.z + 40; } else [x, z] = at(key, lat, lon);
    return { name, final: i === spec.route.length - 1, p: [num(x), num(T(x, z) + agl), num(z)] };
  });
  const spots = spec.spots.map(([key, name, lat, lon, r, place]) => { const [x, z] = at(place, lat, lon); return { key, name, x: num(x), z: num(z), r }; });
  if (mc) spots.push({ key: 'cross', name: 'Милениумски крст', x: mc.x, z: mc.z, r: 70 });
  const sq = places.square ?? meta.square;

  // ---- traffic: every way that carries someone as points a few metres apart; who drives and walks where. The port's
  // shaders move them along it (the same choice of ways, speeds and colours as src/traffic.ts)
  const rnd = mulberry32(2024), pathPts: number[] = [];
  const plat = landmarkGround(data, terrain), PL = roadLift('path', 0), TP = (x: number, z: number) => plat ? Math.max(T(x, z), plat(x, z) - PL) : T(x, z); // people climb the modelled terraces
  type Way = { foot: boolean; pts: [number, number][]; len: number; weight: number; hw: number; side: number; at: number; n: number };
  const ways = (foot: boolean, f: (r: (typeof desc.roadList)[number]) => { weight: number; side?: number } | null): Way[] => {
    const out: Way[] = [];
    for (const r of desc.roadList) {
      const q = f(r); if (!q) continue;
      let len = 0; for (let i = 1; i < r.pts.length; i++) len += Math.hypot(r.pts[i][0] - r.pts[i - 1][0], r.pts[i][1] - r.pts[i - 1][1]);
      if (len >= 10) out.push({ foot, pts: r.pts, len, weight: q.weight, side: q.side ?? 0, hw: r.w / 2, at: -1, n: 0 });
    }
    return out;
  };
  const sampled = (w: Way): Way => {
    if (w.at >= 0) return w;
    w.at = pathPts.length / 4; w.n = Math.max(2, Math.ceil(w.len / 4) + 1);
    let seg = 0, acc = 0;
    for (let i = 0; i < w.n; i++) {
      const s = (i / (w.n - 1)) * w.len;
      let l = Math.hypot(w.pts[seg + 1][0] - w.pts[seg][0], w.pts[seg + 1][1] - w.pts[seg][1]);
      while (acc + l < s - 1e-6 && seg < w.pts.length - 2) { acc += l; seg++; l = Math.hypot(w.pts[seg + 1][0] - w.pts[seg][0], w.pts[seg + 1][1] - w.pts[seg][1]); }
      const t = Math.min(1, Math.max(0, (s - acc) / (l || 1))), x = w.pts[seg][0] + (w.pts[seg + 1][0] - w.pts[seg][0]) * t, z = w.pts[seg][1] + (w.pts[seg + 1][1] - w.pts[seg][1]) * t;
      pathPts.push(x, w.foot ? TP(x, z) : T(x, z), z, 0);
    }
    return w;
  };
  type Ag = { w: Way; s: number; dir: number; v: number; lane: number; phase: number };
  const agents = (list: Way[], count: number, sp: [number, number], lane: (w: Way) => number): Ag[] => {
    const total = list.reduce((s, p) => s + p.len * p.weight, 0), out: Ag[] = [];
    if (!list.length) return out;
    const cum: number[] = []; let c = 0; for (const w of list) cum.push((c += w.len * w.weight));
    for (let k = 0; k < count; k++) {
      const t = rnd() * total; let a = 0, b = list.length - 1; while (a < b) { const m = (a + b) >> 1; if (cum[m] < t) a = m + 1; else b = m; }
      const w = list[a], s = rnd() * w.len, dir = rnd() < 0.5 ? 1 : -1, v = sp[0] + rnd() * sp[1];
      out.push({ w, s, dir, v, lane: lane(w), phase: rnd() * 10 });
    }
    return out;
  };
  const cars = agents(ways(false, (r) => (r.kind === 'major' ? { weight: 1 } : r.kind === 'minor' ? { weight: 0.35 } : r.kind === 'service' ? { weight: 0.06 } : null)), 6500, [6, 6], (w) => Math.max(1.2, w.hw * 0.45));
  const buses = spec.buses ? cars.filter((c) => c.w.weight === 1 && rnd() < 0.12) : [], busSet = new Set(buses), autos = cars.filter((c) => !busSet.has(c));
  for (const b of buses) b.v = 5;
  const carCols = autos.map(() => CAR_COLORS[Math.floor(rnd() * CAR_COLORS.length)]);
  const people = agents(ways(true, (r) => (r.kind === 'ped' ? { weight: 2.5 } : r.kind === 'path' ? { weight: 0.5 } : r.kind === 'major' || r.kind === 'minor' ? { weight: r.kind === 'major' ? 0.5 : 0.25, side: 1 } : null)),
    15000, [1.0, 0.6], (w) => (w.side ? (w.hw + 0.9) * (rnd() < 0.5 ? 1 : -1) : (rnd() - 0.5) * w.hw * 1.4));
  for (const a of people) if (rnd() < 0.18) a.v = 0;
  const clothes = ['#e05a47', '#3f6fb3', '#f2c14e', '#2f3540', '#f6f3ee', '#6aa85b', '#c45b8c', '#4aa7b5', '#8a5a3c', '#e98a3a'], skins = ['#f2c9a5', '#e0ad84', '#c68b62', '#8d5b3d'];
  const cloth = people.map(() => [clothes[Math.floor(rnd() * clothes.length)], rnd() < 0.3 ? '#3b2a22' : skins[Math.floor(rnd() * skins.length)]]);
  const ru = mulberry32(77), umb = ['#1f2430', '#c8322b', '#24407a', '#f2c14e', '#3e7d4f', '#7a2f6b', '#e9e4da'];
  const umbs = people.map(() => [umb[Math.floor(ru() * umb.length)], ru() < 0.85 ? 1 : 0] as const);
  // a MultiMesh instance whose transform carries the way instead of a pose: columns (first point, points, length),
  // (start 0…2·len, speed, sideways), (1 = no umbrella, 0, 0); see shaders/traffic.gdshaderinc
  const cc = new THREE.Color();
  const agentBuf = (list: Ag[], col: (i: number) => string, off?: (i: number) => number) => {
    const b = new Float32Array(list.length * 16);
    list.forEach((a, i) => {
      const w = sampled(a.w); cc.set(col(i)).convertLinearToSRGB();
      b.set([w.at, a.dir > 0 ? a.s : 2 * w.len - a.s, off ? off(i) : 0, 0, w.n, a.v, 0, 0, w.len, a.lane, 0, 0, cc.r, cc.g, cc.b, 1], i * 16);
    });
    return { n: list.length, b: raw.put(b) };
  };
  const traffic = {
    cars: agentBuf(autos, (i) => carCols[i]), single: agentBuf(buses.filter((_, i) => i % 2 === 1), () => '#ffffff'), double: agentBuf(buses.filter((_, i) => i % 2 === 0), () => '#ffffff'),
    torso: agentBuf(people, (i) => cloth[i][0]), head: agentBuf(people, (i) => cloth[i][1]), umbrella: agentBuf(people, (i) => umbs[i][0], (i) => 1 - umbs[i][1]),
  };
  const path = { n: pathPts.length / 4, d: raw.put(Float32Array.from(pathPts)) };

  // ---- street lamps (src/sky.ts)
  const rl = mulberry32(555), lamps: number[] = [];
  for (const r of desc.roadList) {
    if (r.kind !== 'major' && r.kind !== 'minor' && r.kind !== 'ped') continue;
    const step = r.kind === 'major' ? 30 : 38, off = r.w / 2 + (r.kind === 'ped' ? 0.5 : 1.4);
    let carry = rl() * step, side = 1;
    for (let i = 0; i < r.pts.length - 1; i++) {
      const [ax, az] = r.pts[i], [bx, bz] = r.pts[i + 1], dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
      if (len < 1) continue;
      const tx = dx / len, tz = dz / len;
      for (let t = carry; t < len; t += step) { const x = ax + tx * t - tz * off * side, z = az + tz * t + tx * off * side; if (Math.abs(x) < hw - 5 && Math.abs(z) < hh - 5) lamps.push(x, T(x, z), z); if (r.kind === 'major') side = -side; }
      carry = (carry - len) % step; if (carry < 0) carry += step;
    }
  }

  // ---- walking and driving: outlines you cannot walk through, ways and areas with their height above the bare ground,
  // each in a uniform grid (cell → first entry, entries)
  const CELL = 32, GX = Math.ceil(meta.w / CELL), GZ = Math.ceil(meta.h / CELL);
  const gridOf = (boxes: number[][]) => {
    const lists: number[][] = Array.from({ length: GX * GZ }, () => []);
    boxes.forEach(([x0, z0, x1, z1], id2) => {
      for (let j = Math.max(0, Math.floor((z0 + hh) / CELL)); j <= Math.min(GZ - 1, Math.floor((z1 + hh) / CELL)); j++)
        for (let i = Math.max(0, Math.floor((x0 + hw) / CELL)); i <= Math.min(GX - 1, Math.floor((x1 + hw) / CELL)); i++) lists[j * GX + i].push(id2);
    });
    const start = new Int32Array(GX * GZ + 1), ids: number[] = [];
    lists.forEach((l, k) => { start[k] = ids.length; for (const v of l) ids.push(v); }); start[GX * GZ] = ids.length;
    return { s: raw.put(start), i: raw.put(Int32Array.from(ids)) };
  };
  const box = (r: number[]) => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (let i = 0; i < r.length; i += 2) { a = Math.min(a, r[i]); c = Math.max(c, r[i]); b = Math.min(b, r[i + 1]); d = Math.max(d, r[i + 1]); } return [a, b, c, d]; };
  const rings = (list: number[][]) => { const start = new Int32Array(list.length + 1), pts: number[] = []; list.forEach((r, i) => { start[i] = pts.length / 2; for (const v of r) pts.push(v); }); start[list.length] = pts.length / 2; return { s: raw.put(start), p: raw.put(Float32Array.from(pts)) }; };
  const walls = [...data.buildings, ...landmarkFootprints(data, terrain)].filter((b) => !(b.t === 'roof' || b.t === 'carport' || b.h < 2)).map((b) => b.r[0] as number[]);
  const segs: number[] = [], segBox: number[][] = [];
  for (const r of desc.roadList) {
    const lift = roadLift(r.kind, r.b), cas = r.kind === 'major' || r.kind === 'minor' ? r.w / 2 + CASING_EXTRA : 0, reach = Math.max(r.w / 2, cas);
    const kind = r.kind === 'major' || r.kind === 'minor' ? 2 : r.kind === 'service' || r.kind === 'ped' ? 1 : 0;
    for (let k = 0; k < r.pts.length - 1; k++) { const [ax, az] = r.pts[k], [bx, bz] = r.pts[k + 1]; segs.push(ax, az, bx, bz, r.w / 2, lift, cas, kind); segBox.push([Math.min(ax, bx) - reach, Math.min(az, bz) - reach, Math.max(ax, bx) + reach, Math.max(az, bz) + reach]); }
  }
  const draped = data.areas.filter((a: { k: string; a: number }) => !isPaintedArea(a.k, a.a));
  const patches: unknown[] = [];
  if (plat) { // raised terraces: heights every metre where there are any
    const S = 8, seen: [number, number][] = [];
    for (let z = -hh; z < hh; z += S) for (let x = -hw; x < hw; x += S) {
      let any = false; for (const [a, b] of [[0, 0], [4, 0], [0, 4], [4, 4]]) if (plat(x + a, z + b) > T(x + a, z + b) - 2) { any = true; break; }
      if (any) seen.push([x, z]);
    }
    if (seen.length) {
      const h = new Float32Array(seen.length * 81), xy: number[] = [];
      seen.forEach(([x, z], k) => { xy.push(x, z); for (let j = 0; j < 9; j++) for (let i = 0; i < 9; i++) h[k * 81 + j * 9 + i] = Math.max(-9999, plat(x + i, z + j)); });
      patches.push({ n: seen.length, size: S, xy: raw.put(Float32Array.from(xy)), h: raw.put(h) });
    }
  }
  const walk = {
    cell: CELL, gx: GX, gz: GZ, walls: { ...rings(walls), grid: gridOf(walls.map(box)) },
    segs: { d: raw.put(Float32Array.from(segs)), grid: gridOf(segBox) },
    areas: { ...rings(draped.map((a: { r: number[][] }) => a.r[0])), lift: raw.put(Float32Array.from(draped.map((a: { z: number }) => areaLift(a.z)))), grid: gridOf(draped.map((a: { r: number[][] }) => box(a.r[0]))) },
    patches,
  };

  // ---- firefighting: land cover every 16 m, forest cells and roofs where a fire can start (src/fire.ts)
  const FC = 16, nx = Math.ceil(meta.w / FC), nz = Math.ceil(meta.h / FC), cls = new Uint8Array(nx * nz), xs: number[] = [];
  for (const a of [...data.areas].sort((p, q) => p.z - q.z)) {
    const c = a.k === 'wood' || a.k === 'scrub' ? 1 : a.k === 'water' ? 2 : 3, poly = a.r.map(toPts), [, z0, , z1] = box(a.r[0]);
    for (let j = Math.max(0, Math.ceil((z0 + hh) / FC - 0.5)); j <= Math.min(nz - 1, Math.floor((z1 + hh) / FC - 0.5)); j++) {
      rowCrossings(poly, -hh + (j + 0.5) * FC, xs);
      for (let k = 0; k + 1 < xs.length; k += 2) for (let i = Math.max(0, Math.ceil((xs[k] + hw) / FC - 0.5)); i <= Math.min(nx - 1, Math.floor((xs[k + 1] + hw) / FC - 0.5)); i++) cls[j * nx + i] = c;
    }
  }
  const far = (x: number, z: number) => Math.abs(x) < hw - 750 && Math.abs(z) < hh - 750, woods: number[] = [], roofs: number[] = [];
  for (let j = 2; j < nz - 2; j++) for (let i = 2; i < nx - 2; i++) { const k = j * nx + i; if (cls[k] === 1 && cls[k - 2] === 1 && cls[k + 2] === 1 && cls[k - 2 * nx] === 1 && cls[k + 2 * nx] === 1 && far(-hw + (i + 0.5) * FC, -hh + (j + 0.5) * FC)) woods.push(k); }
  for (const b of data.buildings) {
    if (b.h < 9 || b.h > 70 || b.w || b.old || b.t === 'fortress') continue;
    const ring = toPts(b.r[0]), area = Math.abs(ringArea(ring)); if (area < 220) continue;
    let x = 0, z = 0, g = 0; for (const [px, pz] of ring) { x += px; z += pz; g += T(px, pz); }
    x /= ring.length; z /= ring.length; g /= ring.length;
    if (far(x, z)) roofs.push(x, z, g + b.h, Math.min(16, Math.max(6, Math.sqrt(area / Math.PI) * 0.8)));
  }

  const index = {
    id, name: spec.name, code: spec.code, meta, terrain: { ...tm, exag: spec.terrainExag, d: raw.put(u16) }, vine: desc.vine, vineShare: desc.vineShare, rice: desc.rice, stats: desc.stats,
    chunks, skirt, landmarks: { solid: solid.length ? pack(raw, join2(solid)) : null, glass: glass.length ? pack(raw, join2(glass)) : null, tex }, gondola,
    labels, views, route, spots, cross: mc ? [mc.x, mc.z] : null, planeSpot: [sq[0] + 40, sq[1] + 22], traffic, path, lamps: { n: lamps.length / 3, d: raw.put(Float32Array.from(lamps)) }, walk,
    fire: { cell: FC, nx, nz, cls: raw.put(cls), woods: raw.put(Int32Array.from(woods)), roofs: raw.put(Float32Array.from(roofs)) },
  };
  raw.save(join(dir, 'raw.bin'));
  writeFileSync(join(dir, 'index.json'), JSON.stringify(index));
  console.log(`${id}: ${desc.stats.buildings} buildings, ${desc.stats.trees} trees, ${chunks.length} chunks, ${(raw.n / 1e6).toFixed(0)} MB, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
}

// ---------------------------------------------------------------- shared: models, texts, zones
async function bakeShared(): Promise<void> {
  const dir = join(GODOT, 'bake', 'shared'); mkdirSync(dir, { recursive: true }); mkdirSync(join(GODOT, 'data'), { recursive: true });
  const raw = new Raw(), geos: Record<string, MeshRef> = {}, models: Record<string, unknown> = {};
  const W = new THREE.Color(1, 1, 1);
  const geo = (name: string, g: Geo) => { geos[name] = pack(raw, srcOf(g, W, 0)); };
  // trees (assembleCity in src/city.ts); alpha 1 = evergreen (no autumn, not bare in winter)
  const lobes = [[0, 0, 0, 1], [0.55, -0.1, 0.25, 0.68], [-0.5, -0.05, -0.3, 0.7], [0.05, 0.45, -0.15, 0.66], [-0.2, -0.15, 0.55, 0.6]];
  const ico = (r: number, d: number) => new THREE.IcosahedronGeometry(r, d);
  geo('blob_hi', mergeGeometries(lobes.map(([x, y, z, s]) => ico(s, 1).translate(x, y, z))));
  geo('blob_mid', mergeGeometries(lobes.slice(0, 3).map(([x, y, z, s]) => ico(s * 1.08, 1).translate(x, y, z))));
  geo('blob_lo', mergeGeometries([ico(1.12, 0), ico(0.7, 0).translate(0.1, 0.5, 0)]));
  geo('blob_far', ico(1.15 * 1.55, 0).translate(0, 0.45, 0));
  const ever = (name: string, g: Geo) => { geos[name] = pack(raw, srcOf(g, W, 1)); };
  ever('cyp_hi', mergeGeometries([ico(1, 1).scale(1, 2.6, 1), ico(0.7, 1).scale(1, 2.0, 1).translate(0, 1.9, 0)]));
  ever('cyp_lo', ico(1, 0).scale(1, 3.0, 1));
  ever('cyp_far', ico(1.55, 0).scale(1, 3.0, 1).translate(0, 1.3, 0));
  geo('car', carGeometry());
  geo('bus', busGeometry(false)); geo('bus2', busGeometry(true));
  geo('torso', new THREE.CylinderGeometry(0.28, 0.32, 1.25, 6).translate(0, 0.65, 0)); geo('head', ico(0.24, 0).translate(0, 1.5, 0));
  geo('umbrella', mergeGeometries([new THREE.ConeGeometry(0.85, 0.32, 8).translate(0, 2.2, 0), new THREE.CylinderGeometry(0.03, 0.03, 0.9, 4).translate(0, 1.75, 0)]));
  geo('lamp_post', new THREE.CylinderGeometry(0.12, 0.16, 6, 5).translate(0, 3, 0)); geo('lamp_head', ico(0.55, 0));
  geo('cabin', mergeGeometries([new THREE.BoxGeometry(2.4, 2.2, 2.4).translate(0, -3.4, 0), new THREE.BoxGeometry(0.2, 2.4, 0.2).translate(0, -1.2, 0)]));

  // models as node trees: {name, parent, m (column-major 4 × 4), geo?, look?}
  const names = new Map<Obj, string>();
  const model = (name: string, root: Obj) => {
    const nodes: unknown[] = [], ids = new Map<Obj, number>();
    const walk = (o: Obj, parent: number) => {
      o.updateMatrix();
      const n: Record<string, unknown> = { name: names.get(o) ?? '', parent, m: o.matrix.toArray().map((v: number) => num(v, 6)) };
      const m = o as AnyMesh;
      if (m.isMesh) {
        const mt = m.material as InstanceType<typeof THREE.MeshLambertMaterial>, key = `${name}_${nodes.length}`;
        const uv = m.geometry.attributes.uv, im = mt.map?.image as { width: number; height: number } | undefined;
        const s = srcOf(m.geometry, mt.color, 0);
        geos[key] = pack(raw, im && uv ? { ...s, u: uv.array as ArrayLike<number> } : s);
        n.geo = key;
        n.look = im ? (im.width === im.height ? 'roundel' : im.width === 512 && im.height === 256 ? 'flag' : 'sign') : (mt as { isMeshBasicMaterial?: boolean }).isMeshBasicMaterial ? (mt.blending === THREE.AdditiveBlending ? 'glow' : 'vapour') : mt.transparent ? 'glass' : mt.side === THREE.DoubleSide ? 'two' : 'solid';
      }
      const id2 = nodes.push(n) - 1; ids.set(o, id2);
      for (const c of o.children) walk(c, id2);
    };
    walk(root, -1);
    models[name] = nodes;
  };
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(28, 1.6, 1, 1e4);
  const flat = new Terrain({ nx: 201, nz: 201, cell: 10, x0: -1000, z0: -1000, min: 0, max: 0 }, new Uint16Array(201 * 201), 1);
  const bounds = { hw: 1000, hh: 1000 };
  const { createFlight } = await import('../../src/flight.ts');
  const fl = createFlight({ scene, camera, terrain: flat, bounds, banner: { ...CITIES.skopje.banners, code: '091' } });
  const [cessna, tractor, eagle] = fl.plane.children;
  for (const g of [cessna, tractor]) names.set(g.children[g.children.length - 1], 'prop');
  fl.flames.forEach((f, i) => { names.set(f, i < 4 ? `flame${i}` : 'cone'); f.visible = true; });
  model('plane', cessna); model('tractor', tractor); model('jet', eagle);
  const { createDrive } = await import('../../src/drive.ts');
  model('busbig', createDrive({ scene, camera, terrain: flat, bounds, roads: [] }).bus);
  const { createEject } = await import('../../src/eject.ts');
  const ej = createEject({ scene, camera, ground: () => 0 }).group;
  names.set(ej.children[0], 'pilot'); names.set(ej.children[1], 'seat'); names.set(ej.children[2], 'chute');
  ej.children[2].visible = true; names.set(ej.children[1].children[2], 'burner');
  model('eject', ej);
  { // the parachute's lines
    const ln = ej.children[2].children[1] as unknown as { geometry: Geo };
    models.chute_lines = Array.from(ln.geometry.attributes.position.array as ArrayLike<number>, (v) => num(v, 3));
  }
  const { createWalk } = await import('../../src/walk.ts');
  const hooks = { nearestBus: () => null, startOro: () => 0, stopOro() {}, scatter() {}, startle() {} };
  const people: Record<string, (typeof CITY_IDS)[number]> = {};
  for (const id of CITY_IDS) people[CITIES[id].walker] ??= id;
  const dogs: Record<string, (typeof CITY_IDS)[number]> = { dog: 'skopje', dog_dark: 'bitola' };
  const rigsOf = (id: (typeof CITY_IDS)[number]) => createWalk({ city: CITIES[id], scene, camera, terrain: flat, bounds, meta: { w: 2000, h: 2000, lat0: 0, lon0: 0, kx: 1, ky: 1, square: [0, 0], attribution: '' }, places: {}, buildings: [], areas: [], roads: [], crosses: [], gondola: null, planeSpot: { x: 0, z: 0, yaw: 0 }, hooks }).rigs;
  const rig = (name: string, r: ReturnType<typeof rigsOf>['pejo']) => {
    r.legs.forEach((l, i) => names.set(l, `leg${i}`)); r.arms.forEach((l, i) => names.set(l, `arm${i}`)); names.set(r.head, 'righead'); if (r.tail) names.set(r.tail, 'tail');
    const mk = r as unknown as { camera?: Obj; crank?: Obj }; if (mk.camera) { names.set(mk.camera, 'filmcam'); names.set(mk.crank!, 'crank'); mk.camera.position.set(0.62, 1.32, 0.05); }
    r.group.visible = true; model(name, r.group);
  };
  for (const [w, id] of Object.entries(people)) rig(`walker_${w}`, rigsOf(id).pejo);
  for (const [n, id] of Object.entries(dogs)) rig(n, rigsOf(id).dog);

  // clouds, birds, paragliders: the instances' start values too
  const { createClouds, createBirds, createParagliders } = await import('../../src/atmos.ts');
  const cl = createClouds({ hw: 1, hh: 1 }, 0), seen = new Map<Geo, string>();
  const clouds = cl.group.children.map((m, i) => {
    const g = (m as AnyMesh).geometry; if (!seen.has(g)) { seen.set(g, `cloud${seen.size}`); geo(seen.get(g)!, g); }
    return { geo: seen.get(g), p: m.position.toArray().map((v: number) => num(v, 4)), s: m.scale.toArray().map((v: number) => num(v, 3)), ry: num(m.rotation.y, 3), i };
  });
  geo('bird', (createBirds(flat, bounds, []).group as unknown as AnyMesh).geometry);
  const pg = createParagliders(flat, { x: 0, z: 0 }, [], 8).group.children as AnyMesh[];
  geo('canopy', pg[0].geometry); geo('rig', pg[1].geometry);
  geo('rocket', new THREE.CylinderGeometry(0.16, 0.16, 2.4, 8).rotateX(Math.PI / 2)); geo('rocket_nose', new THREE.ConeGeometry(0.16, 0.6, 8).rotateX(-Math.PI / 2).translate(0, 0, -1.5));
  geo('ring', new THREE.TorusGeometry(26, 2.4, 10, 40));
  { const g = new THREE.SphereGeometry(6, 20, 14).scale(1, 1.18, 1); geos.balloon = pack(raw, { ...srcOf(g, W, 0), u: g.attributes.uv.array as ArrayLike<number> }); }
  geo('balloon_knot', new THREE.ConeGeometry(1.2, 2, 8).rotateX(Math.PI).translate(0, -7.6, 0)); geo('balloon_string', new THREE.CylinderGeometry(0.12, 0.12, 9, 4).translate(0, -11.5, 0));
  raw.save(join(dir, 'raw.bin'));
  writeFileSync(join(dir, 'index.json'), JSON.stringify({ geos, models, clouds }));

  // texts, cities, zones
  const { STR, LANGS } = await import('../../src/i18n.ts');
  const Z = await import('../../src/zones.ts');
  const { TIMES, WEATHER } = await import('../../src/sky.ts');
  const strip = (s: string) => s.replace(/<kbd>(.*?)<\/kbd>/g, '[$1]').replace(/<br\s*\/?>/g, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
  const str = Object.fromEntries(Object.entries(STR).map(([l, o]) => [l, Object.fromEntries(Object.entries(o as Record<string, string>).map(([k, v]) => [k, strip(v)]))]));
  // the Macedonian texts that live only in index.html
  const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
  for (const m of html.matchAll(/data-i18n="([^"]+)"[^>]*>([\s\S]*?)<\/(?:p|td|h2|h3|button|span|a|div|li|strong|b|label)>/g)) str.mk[m[1]] ??= strip(m[2]).trim();
  for (const m of html.matchAll(/data-i18n-title="([^"]+)"[^>]*?title="([^"]*)"|title="([^"]*)"[^>]*?data-i18n-title="([^"]+)"/g)) { const k = m[1] ?? m[4]; if (k) str.mk[k] ??= m[2] ?? m[3]; }
  const cities = Object.fromEntries(CITY_IDS.map((id) => { const c = CITIES[id], f = JSON.parse(readFileSync(join(ROOT, 'public', c.files.scene), 'utf8')).meta; const t = JSON.parse(readFileSync(join(ROOT, 'public', c.files.terrainJson), 'utf8')); return [id, { name: c.name, code: c.code, buses: c.buses, gliders: c.gliders, exag: c.terrainExag, walker: c.walker, dark: !!c.darkDog, snow: c.snowLabel, refill: c.refillLabel, banners: c.banners, views: Object.keys(c.views), meta: f, base: t.min }]; }));
  writeFileSync(join(GODOT, 'data', 'app.json'), JSON.stringify({ cities, order: MENU_ORDER, zones: Z.ZONES, times: TIMES, weather: WEATHER, langs: LANGS, str }));
  console.log(`shared: ${Object.keys(geos).length} meshes, ${Object.keys(models).length} models, ${Object.keys(str.en).length} texts (mk ${Object.keys(str.mk).length})`);
}

const args = process.argv.slice(2);
if (args.includes('--shared')) await bakeShared();
const ids = args.includes('all') ? [...CITY_IDS] : args.filter((a) => !a.startsWith('--'));
for (const id of ids) {
  if (!(id in CITIES) || !existsSync(join(ROOT, 'public', CITIES[id as 'skopje'].files.scene))) { console.error(`no such map: ${id}`); process.exitCode = 1; continue; }
  bakeCity(id as 'skopje');
}
