// Packs a baked map (bake/<id>/) into one small file, maps/<id>.map, which scripts/map_file.gd reads:
//   "091M", the length of the head, the head (JSON, compressed), then one compressed block for the base and two a chunk
//   (lo: seen from afar; hi: the detailed ground and parked cars).
// Places are rounded to 1/256 m and stored as differences, triangles as differences, normals rounded; the rest is exact.
// First `godot --headless --path godot --script res://tools/import.gd -- tex:<id>` (the ground pictures as BC1).
import { readFileSync, writeFileSync, mkdirSync, renameSync } from 'node:fs';
import { constants, zstdCompress } from 'node:zlib';
import { promisify } from 'node:util';

type Ref = [number, number];
type MeshRef = { v: number; i: number; p: Ref; n: Ref; x: Ref; c?: Ref; u?: Ref; f?: Ref };
type Inst = { n: number; far: number; b: Ref };
const zstd = promisify(zstdCompress);
const squeeze = (b: Buffer) => zstd(b, { params: { [constants.ZSTD_c_compressionLevel]: 22 } });
const Q = 256, QI = 1024; // steps in a metre; in an instance's turning, size and colour
const root = new URL('../', import.meta.url).pathname;

/** the arrays of one block, one after the other */
class Block {
  parts: Buffer[] = []; size = 0;
  put(a: Buffer | Int32Array | Uint16Array | Float32Array): Ref {
    const b = Buffer.isBuffer(a) ? a : Buffer.from(a.buffer, a.byteOffset, a.byteLength), at = this.size;
    const pad = -b.length & 3;
    this.parts.push(b, Buffer.alloc(pad)); this.size += b.length + pad;
    return [at, b.length];
  }
}

for (const id of process.argv.slice(2)) {
  const t0 = performance.now(), dir = `${root}bake/${id}/`;
  const raw = readFileSync(dir + 'raw.bin'), x = JSON.parse(readFileSync(dir + 'index.json', 'utf8'));
  const tex = readFileSync(dir + 'tex.bin'), texAt = JSON.parse(readFileSync(dir + 'tex.json', 'utf8')) as Ref[];
  const bytes = (r: Ref) => raw.subarray(r[0], r[0] + r[1]);
  const copy = (r: Ref) => raw.buffer.slice(raw.byteOffset + r[0], raw.byteOffset + r[0] + r[1]) as ArrayBuffer;
  const floats = (r: Ref) => new Float32Array(copy(r));

  /** K columns of rounded numbers, each as differences */
  const columns = (f: Float32Array, K: number, q: number): Int32Array => {
    const r = f.length / K, o = new Int32Array(f.length);
    for (let k = 0; k < K; k++) for (let i = 0, last = 0; i < r; i++) {
      const v = Math.round(f[i * K + k] * q);
      if (!Number.isFinite(v) || Math.abs(v) > 2 ** 30) throw new Error(`${id}: ${f[i * K + k]} does not fit`);
      o[k * r + i] = v - last; last = v;
    }
    return o;
  };
  /** whole numbers (differences) folded to positive ones, their low bytes first, then the middle, then the high */
  const planes = (v: Int32Array, r: number): Buffer => {
    const o = Buffer.alloc(v.length * 3);
    for (let i = 0; i < v.length; i++) {
      const z = (v[i] << 1) ^ (v[i] >> 31), at = Math.floor(i / r) * r * 3 + i % r;
      if (z < 0 || z >= 2 ** 24) throw new Error(`${id}: a step of ${v[i]} does not fit`);
      o[at] = z; o[at + r] = z >> 8; o[at + 2 * r] = z >> 16;
    }
    return o;
  };
  const fits = (v: Int32Array) => v.every((e) => Math.abs(e) < 2 ** 23);
  const mesh = (m: MeshRef | null | undefined, b: Block) => {
    if (!m || !m.v) return null;
    const p = floats(m.p), n = floats(m.n), lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < p.length; i++) { const v = Math.round(p[i] * Q) / Q, k = i % 3; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
    // normals on an octahedron as Godot keeps them, 1022 steps a side
    const o = new Uint16Array(m.v * 2);
    for (let i = 0; i < m.v; i++) {
      const s = Math.abs(n[i * 3]) + Math.abs(n[i * 3 + 1]) + Math.abs(n[i * 3 + 2]) || 1;
      let a = n[i * 3] / s, c = n[i * 3 + 1] / s;
      if (n[i * 3 + 2] < 0) { const a1 = (1 - Math.abs(c)) * (a >= 0 ? 1 : -1); c = (1 - Math.abs(a)) * (c >= 0 ? 1 : -1); a = a1; }
      o[i * 2] = Math.floor(Math.round((a * 0.5 + 0.5) * 1022) / 1022 * 65535); o[i * 2 + 1] = Math.floor(Math.round((c * 0.5 + 0.5) * 1022) / 1022 * 65535);
    }
    // colour, texture place and the facade's four numbers side by side, as Godot keeps them
    const at = [[m.c, 4], [m.u, 8], [m.f, 16]].filter((e) => e[0]) as [Ref, number][], w = at.reduce((s, e) => s + e[1], 0), a = Buffer.alloc(w * m.v);
    let off = 0;
    for (const [r, size] of at) { const from = bytes(r); for (let i = 0; i < m.v; i++) from.copy(a, i * w + off, i * size, (i + 1) * size); off += size; }
    const ix = new Int32Array(copy(m.x)), dx = new Int32Array(ix.length + ix.length % 2); // (read in pairs)
    for (let i = 0, last = 0; i < ix.length; i++) { dx[i] = ix[i] - last; last = ix[i]; }
    const place = columns(p, 3, Q); // (a step of over 32 km, along the edge of the largest maps, needs whole numbers)
    return { v: m.v, i: ix.length, box: [...lo, ...hi.map((v, k) => v - lo[k])], has: (m.c ? 1 : 0) | (m.u ? 2 : 0) | (m.f ? 4 : 0),
      ...(fits(place) ? { p: b.put(planes(place, m.v)) } : { p32: b.put(place) }), n: b.put(o), a: b.put(a), x: b.put(dx) };
  };
  /** 16 columns: a constant, the same as (or the opposite of) an earlier one, or its own numbers */
  const inst = (t: Inst, b: Block) => {
    const f = floats(t.b), cols: unknown[] = [], own: number[][] = [];
    for (let k = 0; k < 16; k++) {
      const place = k === 3 || k === 7 || k === 11, q = place ? Q : QI, c: number[] = [];
      for (let i = 0; i < t.n; i++) { const v = f[i * 16 + k] * q; c.push(v < 0 ? -Math.round(-v) : Math.round(v)); }
      if (c.every((v) => v === c[0])) { cols.push(['=', c[0] / q]); own.push([]); continue; }
      const twin = place ? -1 : own.findIndex((o) => o.length && o.every((v, i) => v === c[i])), anti = place ? -1 : own.findIndex((o) => o.length && o.every((v, i) => v === -c[i] || (!v && !c[i])));
      if (twin >= 0 || anti >= 0) { cols.push(['@', twin >= 0 ? twin : anti, twin >= 0 ? 1 : -1]); own.push([]); continue; }
      own.push(place ? [] : c);
      const d = Int32Array.from(c, (v, i) => (place && i ? v - c[i - 1] : v));
      cols.push(!place ? ['.', b.put(d)] : fits(d) ? ['+', b.put(planes(d, t.n))] : ['*', b.put(d)]);
    }
    return { n: t.n, far: t.far, cols };
  };

  const blocks: { put: (r: [number, number, number]) => void; b: Block }[] = [];
  const later = (o: Record<string, unknown>, key: string, b: Block) => blocks.push({ b, put: (r) => { o[key] = r; } });
  const chunks = x.chunks.map((c: Record<string, never>, i: number) => {
    const L = new Block(), H = new Block(), o: Record<string, unknown> = { k: c['k'], rect: c['rect'], y: c['y'] };
    const lo: Record<string, unknown> = { lo: mesh(c['lo'], L), build: mesh(c['build'], L), tex: L.put(tex.subarray(texAt[i][0], texAt[i][0] + texAt[i][1])), res: (c['tex'] as { res: number }).res };
    for (const kind of ['trees', 'forest', 'cyp']) if (c[kind]) lo[kind] = inst(c[kind], L);
    const hi: Record<string, unknown> = { hi: mesh(c['hi'], H), gr: mesh(c['gr'], H) };
    if (c['cars']) hi.cars = inst(c['cars'], H);
    later(o, 'lo_at', L); later(o, 'hi_at', H);
    return { ...o, lo, hi, _: o };
  });
  // the base: exact copies, but for the monuments, the paths and the lamps
  const B = new Block(), base: Record<string, unknown> = {};
  const isRef = (v: unknown): v is Ref => Array.isArray(v) && v.length === 2 && v.every(Number.isInteger);
  const move = (o: Record<string, unknown>, keys: string[]): Record<string, unknown> => Object.fromEntries(Object.entries(o).map(([k, v]) => [k,
    keys.includes(k) && isRef(v) ? B.put(bytes(v)) : v && typeof v === 'object' && !Array.isArray(v) ? move(v as Record<string, unknown>, keys) : v]));
  for (const k of ['id', 'name', 'code', 'meta', 'vine', 'vineShare', 'rice', 'stats', 'gondola', 'labels', 'views', 'route', 'spots', 'cross', 'planeSpot']) base[k] = x[k];
  base.skirt = mesh(x.skirt, B); base.solid = mesh(x.landmarks.solid, B); base.glass = mesh(x.landmarks.glass, B);
  base.tex = x.landmarks.tex.map((t: { key: string; two: boolean; m: MeshRef }) => ({ key: t.key, two: t.two, m: mesh(t.m, B) }));
  base.terrain = move(x.terrain, ['d']); base.traffic = move(x.traffic, ['b']); base.fire = move(x.fire, ['cls', 'woods', 'roofs']);
  base.walk = move(x.walk, ['s', 'p', 'i', 'd', 'lift']);
  (base.walk as Record<string, unknown>).patches = x.walk.patches.map((p: Record<string, unknown>) => move(p, ['xy', 'h']));
  base.path = { n: x.path.n, d: B.put(columns(floats(x.path.d), 4, Q)) };
  base.lamps = { n: x.lamps.d[1] / 12, d: B.put(columns(floats(x.lamps.d), 3, Q)) };
  const head: Record<string, unknown> = { chunks, base };
  later(head, 'at', B);

  const packed = await Promise.all(blocks.map(async ({ b }) => { const r = Buffer.concat(b.parts); return { r: r.length, z: await squeeze(r) }; }));
  let at = 0;
  packed.forEach((p, i) => { blocks[i].put([at, p.z.length, p.r]); at += p.z.length; });
  for (const c of chunks) { c.lo_at = c._.lo_at; c.hi_at = c._.hi_at; delete c._; }
  const h = Buffer.from(JSON.stringify(head)), hz = await squeeze(h), first = Buffer.alloc(12);
  first.write('091M'); first.writeUInt32LE(hz.length, 4); first.writeUInt32LE(h.length, 8);
  mkdirSync(root + 'maps', { recursive: true });
  const out = Buffer.concat([first, hz, ...packed.map((p) => p.z)]);
  writeFileSync(`${root}maps/${id}.part`, out); renameSync(`${root}maps/${id}.part`, `${root}maps/${id}.map`);
  console.log(`${id}: packed ${(out.length / 1e6).toFixed(1)} MB, ${((performance.now() - t0) / 1000).toFixed(1)} s`);
}
