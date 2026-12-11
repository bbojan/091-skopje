import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32, toPts, ringArea, obb, pipPoly, PolyGrid, SegGrid, PointHash, rowCrossings, bbox, type Box, type OBB } from './geo.ts';
import type { Terrain, TerrainColorFn } from './terrain.ts';
import { canalLayout, canalChunks, canalGround, canalPieces, canalTrees } from './river.ts';
import type { CityData, Poly, Pt, Ring, Vec3 } from './types.ts';

const C = (h: THREE.ColorRepresentation) => new THREE.Color(h);
const pick = <T,>(arr: readonly T[], r: number): T => arr[Math.floor(r * arr.length) % arr.length];

// ---------------------------------------------------------------- palette
export const PAL = {
  paper: '#f2e8d8',
  ground: '#eadbc4',
  hill: '#d3d49c',
  slabSide: '#c7a983',
  slabDark: '#a98d6c',
  area: {
    campus: '#ecdcc2', fortress: '#e6d3a0', dirt: '#e3cb9f', cemetery: '#b8d08a',
    grass: '#a8d26a', scrub: '#b4cf72', park: '#a5d167', wood: '#8fc35a', play: '#ead0a4',
    parking: '#dcd2d0', plaza: '#f3e6d6', pitch: '#7fc35a', clay: '#d5764d', court: '#5ea7c9',
    water: '#86c4d4', pool: '#71d3e6',
  } as Record<string, string>,
  road: { casing: '#f5eee7', major: '#c9c0cd', minor: '#d3cbd4', service: '#ddd6da', ped: '#f2e3d2', path: '#eedcb8', rail: '#b6aab0' } as Record<RoadKind | 'casing' | 'rail', string>,
  facade: ['#f4e9d8', '#f6f1e9', '#efdcc0', '#f1d6b9', '#f0e3b5', '#eed2c8', '#e7e1da', '#ead8c4', '#f3e2cc', '#f7efe2', '#e2dde6'],
  facadeOld: ['#f1e3cb', '#f4ead9', '#ead5b6', '#efdcc2', '#f5eee3', '#ecd7bd'],
  facadeTall: ['#e6e3e6', '#dfe6ea', '#ece7e0', '#f0ebe3', '#d8dde6'],
  tile: ['#d8643c', '#cf5a35', '#e0754a', '#c8532f', '#d96a45', '#e27f55'],
  tileOld: ['#c95a36', '#d4693f', '#bf5232', '#d8714a', '#c4603c'],
  flatRoof: ['#ebe4da', '#e0d8cf', '#e7ddd0', '#dbd5cf', '#efe8de', '#e3dbd2'],
  roofBits: ['#f6f3ee', '#d4cfca', '#e5ded4', '#c9c6c6', '#ece6dc'],
  roofGreen: ['#8cc65a', '#7dbb50', '#9ccf66'],
  industrial: ['#ddd8d2', '#d6d2cf', '#e4ded5', '#cfd3d6'],
  industrialRoof: ['#cdc9c6', '#c4c2c2', '#d3cec8'],
  shed: ['#cf6a45', '#bfb7ad', '#d8774f', '#a9a39b'],
  dome: '#a8a6b6', minaret: '#f5f0e8', lead: '#8f8ea3', stone: '#e8d3aa',
  trees: ['#5fae3d', '#6dbb45', '#4f9d38', '#7cc24e', '#589f3c', '#68b443', '#83c656'],
  forest: ['#4f9a39', '#5aa53e', '#468f35', '#62ab42', '#3f8733'],
  cypress: ['#3f8239', '#376f34', '#468a3c'],
};

// ---------------------------------------------------------------- mesh builder
// growable Float32 buffer (4 bytes/value instead of 8+ for JS arrays)
class FBuf {
  a = new Float32Array(1024);
  n = 0;
  reserve(k: number): void {
    if (this.n + k <= this.a.length) return;
    let L = this.a.length * 2;
    while (L < this.n + k) L *= 2;
    const b = new Float32Array(L);
    b.set(this.a.subarray(0, this.n));
    this.a = b;
  }
  take(): Float32Array { const r = this.a.slice(0, this.n); this.a = new Float32Array(0); return r; }
}
const ITEM: Record<string, number> = { position: 3, normal: 3, color: 3, aFacade: 4, uv: 2 };
/** Geometry as plain typed arrays (attribute name → array, optional index). */
export interface GeoData { a: Record<string, THREE.TypedArray>; index?: THREE.TypedArray | null }
// geometry <-> plain data (typed arrays only)
function dataFromGeo(g: THREE.BufferGeometry): GeoData {
  const a: Record<string, THREE.TypedArray> = {};
  for (const k in g.attributes) a[k] = g.attributes[k].array;
  return { a, index: g.index ? g.index.array : null };
}
function geoFromData(d: GeoData): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  for (const k in d.a) g.setAttribute(k, new THREE.BufferAttribute(d.a[k], ITEM[k]));
  if (d.index) g.setIndex(new THREE.BufferAttribute(d.index, 1));
  g.computeBoundingSphere();
  return freeOnUpload(g);
}
// all ArrayBuffers inside a city description (for zero-copy postMessage)
export function transferables(obj: unknown, out = new Set<ArrayBufferLike>()): Set<ArrayBufferLike> {
  if (!obj || typeof obj !== 'object') return out;
  if (ArrayBuffer.isView(obj)) { out.add(obj.buffer); return out; }
  for (const v of Object.values(obj)) transferables(v, out);
  return out;
}

// drop the CPU copy once the GPU has the data
// (three.js types the array as always present; after upload it is deliberately null)
function dropArray(this: { array: unknown }): void { this.array = null; }
function freeOnUpload(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  for (const attr of Object.values(geo.attributes)) if (attr instanceof THREE.BufferAttribute) attr.onUpload(dropArray);
  if (geo.index) geo.index.onUpload(dropArray);
  return geo;
}

/** Per-vertex facade attribute: [u along wall, v up, wall top, style] (style < 0: none, −2: roof tiles). */
type Fac = readonly [number, number, number, number];

class Builder {
  p = new FBuf(); n = new FBuf(); c = new FBuf();
  f: FBuf | null;
  /** added to every y (buildings sit on the terrain) */
  yOff = 0;
  constructor(facade = false) {
    this.f = facade ? new FBuf() : null;
  }
  // triangle with normal hint; flips winding to face `hint`
  tri(a: Vec3, b: Vec3, c: Vec3, col: THREE.Color, hint: Vec3, fa?: Fac | null, fb?: Fac | null, fc?: Fac | null, normals?: Vec3[] | null): void {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz);
    if (len < 1e-9) return;
    nx /= len; ny /= len; nz /= len;
    if (nx * hint[0] + ny * hint[1] + nz * hint[2] < 0) {
      [b, c] = [c, b]; [fb, fc] = [fc, fb];
      if (normals) normals = [normals[0], normals[2], normals[1]];
      nx = -nx; ny = -ny; nz = -nz;
    }
    const o = this.yOff;
    const P = this.p, N = this.n, Cb = this.c;
    P.reserve(9); N.reserve(9); Cb.reserve(9);
    let i = P.n;
    const pa = P.a;
    pa[i] = a[0]; pa[i + 1] = a[1] + o; pa[i + 2] = a[2];
    pa[i + 3] = b[0]; pa[i + 4] = b[1] + o; pa[i + 5] = b[2];
    pa[i + 6] = c[0]; pa[i + 7] = c[1] + o; pa[i + 8] = c[2];
    P.n += 9;
    const na = N.a;
    i = N.n;
    if (normals) for (let k = 0; k < 3; k++) { na[i + k * 3] = normals[k][0]; na[i + k * 3 + 1] = normals[k][1]; na[i + k * 3 + 2] = normals[k][2]; }
    else for (let k = 0; k < 3; k++) { na[i + k * 3] = nx; na[i + k * 3 + 1] = ny; na[i + k * 3 + 2] = nz; }
    N.n += 9;
    const ca = Cb.a;
    i = Cb.n;
    for (let k = 0; k < 3; k++) { ca[i + k * 3] = col.r; ca[i + k * 3 + 1] = col.g; ca[i + k * 3 + 2] = col.b; }
    Cb.n += 9;
    if (this.f) {
      const F = this.f;
      F.reserve(12);
      const fa2 = F.a;
      i = F.n;
      const A = fa || NO, B = fb || NO, Cc = fc || NO;
      for (let k = 0; k < 4; k++) { fa2[i + k] = A[k]; fa2[i + 4 + k] = B[k]; fa2[i + 8 + k] = Cc[k]; }
      F.n += 12;
    }
  }
  quad(a: Vec3, b: Vec3, c: Vec3, d: Vec3, col: THREE.Color, hint: Vec3, fa?: Fac | null, fb?: Fac | null, fc?: Fac | null, fd?: Fac | null): void {
    this.tri(a, b, c, col, hint, fa, fb, fc);
    this.tri(a, c, d, col, hint, fa, fc, fd);
  }
  polygon(poly: Poly, y: number, col: THREE.Color, fac: Fac | null = null): void {
    const contour = poly[0].map(([x, z]) => new THREE.Vector2(x, z));
    const holes = poly.slice(1).map((r) => r.map(([x, z]) => new THREE.Vector2(x, z)));
    let faces: number[][];
    try { faces = THREE.ShapeUtils.triangulateShape(contour, holes); } catch { return; }
    const all = [contour, ...holes].flat();
    for (const [i, j, k] of faces) {
      const A = all[i], B = all[j], Cc = all[k];
      this.tri([A.x, y, A.y], [B.x, y, B.y], [Cc.x, y, Cc.y], col, UP, fac, fac, fac);
    }
  }
  box(cx: number, cz: number, y0: number, sx: number, sz: number, sy: number, ang: number, col: THREE.Color, fac: Fac | null = null, topCol: THREE.Color | null = null): void {
    const ca = Math.cos(ang), sa = Math.sin(ang);
    const P = (u: number, v: number, y: number): Vec3 => [cx + u * ca - v * sa, y, cz + u * sa + v * ca];
    const hx = sx / 2, hz = sz / 2, y1 = y0 + sy;
    const c: Pt[] = [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]];
    for (let i = 0; i < 4; i++) {
      const [u0, v0] = c[i], [u1, v1] = c[(i + 1) % 4];
      const mu = (u0 + u1) / 2, mv = (v0 + v1) / 2;
      const hint: Vec3 = [mu * ca - mv * sa, 0, mu * sa + mv * ca];
      this.quad(P(u0, v0, y0), P(u1, v1, y0), P(u1, v1, y1), P(u0, v0, y1), col, hint, fac, fac, fac, fac);
    }
    this.quad(P(-hx, -hz, y1), P(hx, -hz, y1), P(hx, hz, y1), P(-hx, hz, y1), topCol || col, UP, fac, fac, fac, fac);
  }
  geometry(geo: THREE.BufferGeometry, matrix: THREE.Matrix4, col: THREE.Color): void {
    const g = (geo.index ? geo.toNonIndexed() : geo.clone()).applyMatrix4(matrix);
    const p = g.attributes.position.array, n = g.attributes.normal.array;
    for (let i = 0; i < p.length; i += 9) {
      const a: Vec3 = [p[i], p[i + 1], p[i + 2]], b: Vec3 = [p[i + 3], p[i + 4], p[i + 5]], c: Vec3 = [p[i + 6], p[i + 7], p[i + 8]];
      const na: Vec3 = [n[i], n[i + 1], n[i + 2]], nb: Vec3 = [n[i + 3], n[i + 4], n[i + 5]], nc: Vec3 = [n[i + 6], n[i + 7], n[i + 8]];
      const hint: Vec3 = [na[0] + nb[0] + nc[0], na[1] + nb[1] + nc[1], na[2] + nb[2] + nc[2]];
      this.tri(a, b, c, col, hint, null, null, null, [na, nb, nc]);
    }
  }
  get empty(): boolean { return this.p.n === 0; }
  // plain typed arrays, so the build can run in a worker and transfer them
  build(): GeoData {
    const a: Record<string, Float32Array> = { position: this.p.take(), normal: this.n.take(), color: this.c.take() };
    if (this.f) a.aFacade = this.f.take();
    return { a };
  }
}
const NO: Fac = [0, 0, 0, -1];
const UP: Vec3 = [0, 1, 0];

// Inward offset of a ring by d (miter joins); null if it degenerates
function insetRing(ring: Ring, d: number): Ring | null {
  const n = ring.length, sgn = Math.sign(ringArea(ring));
  const out: Ring = [];
  for (let i = 0; i < n; i++) {
    const p0 = ring[(i - 1 + n) % n], p1 = ring[i], p2 = ring[(i + 1) % n];
    const d1x = p1[0] - p0[0], d1z = p1[1] - p0[1], l1 = Math.hypot(d1x, d1z);
    const d2x = p2[0] - p1[0], d2z = p2[1] - p1[1], l2 = Math.hypot(d2x, d2z);
    if (l1 < 0.05 || l2 < 0.05) return null;
    const n1x = (-d1z / l1) * sgn, n1z = (d1x / l1) * sgn, n2x = (-d2z / l2) * sgn, n2z = (d2x / l2) * sgn;
    const den = 1 + n1x * n2x + n1z * n2z;
    if (den < 0.35) return null;
    const q: Pt = [p1[0] + ((n1x + n2x) * d) / den, p1[1] + ((n1z + n2z) * d) / den];
    out.push(q);
  }
  if (!out.every(([x, z]) => pipPoly(x, z, [ring]))) return null;
  return out;
}

// ---------------------------------------------------------------- draped layer heights
// Ground layers are draped this far above the bare terrain (shared with walk.ts, so people
// stand on the surface that is drawn there).
/** Large natural areas are painted into the terrain colours instead of draped. */
export const PAINTED_KINDS = new Set(['wood', 'scrub', 'grass', 'park', 'cemetery', 'fortress', 'dirt', 'campus', 'play']);
export const isPaintedArea = (k: string, area: number) => PAINTED_KINDS.has(k) && area >= 20000;
/** draped area height by draw order (AreaData.z) */
export const areaLift = (z: number) => 0.12 + z * 0.07;
/** draped road height (bridges a little higher); casings of major/minor roads sit at CASING_LIFT */
export const roadLift = (kind: RoadKind, bridge: number) =>
  (kind === 'path' ? 1.14 : kind === 'ped' ? 1.06 : kind === 'service' ? 0.99 : kind === 'minor' ? 1.01 : 1.03) + (bridge ? 0.04 : 0);
export const CASING_LIFT = 0.9, CASING_EXTRA = 1.6, RAIL_LIFT = 1.08, RAIL_HALF_WIDTH = 2.6;

/** OSM buildings drawn by hand-built models in landmarks.ts instead (the model uses the footprint). */
/** Kavadarci, the Kiro Krstev and Dimče Mirčev memorial: the relief faces down the OSM steps
 *  (way 1275768508, ~17° west of north); the model's local +z points that way. */
export const HEROES_TURN = Math.atan2(-6.2, -20.5);
export const MODELLED_BUILDINGS = new Set<number>([
  144759771, // Железничка станица Скопје (Kenzo Tange)
]);

export function carGeometry(): THREE.BufferGeometry {
  const body = new THREE.BoxGeometry(4.2, 1.15, 1.85).translate(0, 0.95, 0);
  const cabin = new THREE.BoxGeometry(2.3, 0.75, 1.65).translate(-0.25, 1.9, 0);
  return mergeGeometries([body, cabin]);
}
export const CAR_COLORS = ['#f6f3ee', '#f6f3ee', '#d9d4cf', '#e04b3c', '#3a6fb5', '#2f3540', '#f2c84b', '#8fb8cf', '#b8bcc4', '#5aa36a'];

// ---------------------------------------------------------------- materials
// shared, animated uniforms (time of day, clock) used by several materials
export const SHARED = {
  uNight: { value: 0 },
  uTime: { value: 0 },
  // weather (all zero in clear weather: the weather code paths are skipped)
  uWet: { value: 0 },
  uSnow: { value: 0 },
  uSnowLine: { value: -1000 },
  uPuddle: { value: new THREE.Vector3(0.6, 0.65, 0.72) },
  // seasons (both zero in summer: the season code paths are skipped)
  uAutumn: { value: 0 },
  uWinter: { value: 0 },
  uSpring: { value: 0 },
  // burnt patches left by fires (fire.ts): x, z, radius, amount 0…1; uBurnOn 0 = none, code path skipped
  uBurn: { value: Array.from({ length: 6 }, () => new THREE.Vector4()) },
  uBurnOn: { value: 0 },
};
/** How strongly a point on the map plane is burnt, 0…1 (expects uBurn; `edge` = where the fade starts, share of the radius). */
const BURN_AT = (xz: string, edge: number) => /* glsl */ `
    float burn = 0.0;
    for (int i = 0; i < 6; i++) burn = max(burn, uBurn[i].w * (1.0 - smoothstep(uBurn[i].z * ${edge.toFixed(2)}, uBurn[i].z, distance(${xz}, uBurn[i].xy))));`;

// ---------------------------------------------------------------- weather in the ground shader
// Road colours (linear), to keep roads as dark slush instead of white under snow.
// Draped roads carry their exact palette colour, so a tight match is reliable.
const ROAD_LIN = Object.values(PAL.road).map((h) => { const c = C(h); return new THREE.Vector3(c.r, c.g, c.b); });
const WX_NOISE = /* glsl */ `
  float wxHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float wxNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(wxHash(i), wxHash(i + vec2(1.0, 0.0)), f.x), mix(wxHash(i + vec2(0.0, 1.0)), wxHash(i + vec2(1.0, 1.0)), f.x), f.y);
  }`;
// grass and park greens: fresher in spring, olive in autumn, straw in winter
const SEASON_GROUND = /* glsl */ `
  if (uAutumn > 0.0 || uWinter > 0.0 || uSpring > 0.0) {
    float green = smoothstep(0.02, 0.10, raw.g - max(raw.r, raw.b)) * (1.0 - wm);
    float gl = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(gl * 1.3, gl * 1.08, gl * 0.42), green * uAutumn * 0.6);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(gl * 1.2, gl * 1.02, gl * 0.72), green * uWinter * 0.85);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.92, 1.12, 0.8) + vec3(0.0, 0.03, 0.0), green * uSpring * 0.7);
  }`;
// expects: raw (colour before weather), wm (water mask), vWPos, vNy
const WX_GROUND = /* glsl */ `
  if (uWet > 0.0 || uSnow > 0.0) {
    float road = 0.0;
    for (int i = 0; i < ${ROAD_LIN.length}; i++) road = max(road, 1.0 - smoothstep(0.004, 0.02, distance(raw, uRoad[i])));
    float dry = 1.0 - wm;
    vec2 q = vWPos.xz;
    float n1 = wxNoise(q * 0.045), n2 = wxNoise(q * 0.21 + 17.0);
    if (uWet > 0.0) {
      float wet = uWet * dry;
      diffuseColor.rgb *= 1.0 - wet * mix(0.16, 0.3, road);
      // puddles mirror the grey sky (mostly on roads and flat ground), with rain rings
      float pud = smoothstep(0.62, 0.78, n1 * 0.7 + n2 * 0.3) * smoothstep(0.9, 0.98, vNy) * mix(0.35, 1.0, road);
      float ring = 0.5 + 0.5 * sin(length(fract(q * 0.35) - 0.5) * 38.0 - uTime * 7.0);
      diffuseColor.rgb = mix(diffuseColor.rgb, uPuddle, pud * wet * (0.55 + 0.15 * ring));
    }
    if (uSnow > 0.0) {
      float alt = smoothstep(uSnowLine - 30.0, uSnowLine + 30.0, vWPos.y + (n1 - 0.5) * 60.0);
      float flatness = smoothstep(0.35, 0.8, vNy);
      float sn = uSnow * dry * alt * mix(0.55, 1.0, flatness) * mix(1.0, 0.3, road);
      vec3 snowCol = mix(vec3(0.80, 0.85, 0.95), vec3(0.97, 0.97, 0.99), flatness);
      diffuseColor.rgb = mix(diffuseColor.rgb, snowCol, sn);
    }
  }`;
// gentle moving glints on water (detected by its palette colour)
const WATER_GLINT = /* glsl */ `
  if (wm > 0.0) {
    vec2 p = vWPos.xz;
    float fw = clamp(length(fwidth(p)) * 0.08, 0.0, 1.0);
    // long streaks along the river's length (the Vardar runs west → east),
    // sliding downstream; narrow across the current
    float along = sin(p.x * 0.034 - uTime * 0.9 + sin(p.y * 0.045) * 1.6);
    float across = sin(p.y * 0.45 + sin(p.x * 0.012) * 2.2);
    float w1 = along * across;
    float w2 = sin(p.x * 0.012 - uTime * 0.25 + p.y * 0.01);
    float glint = smoothstep(0.5, 0.92, w1) * (1.0 - fw);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.95, 1.0), glint * 0.42 * wm);
    diffuseColor.rgb *= 1.0 - wm * 0.06 * w2;
  }`;

// ---------------------------------------------------------------- vineyards and fields (Kavadarci)
// The terrain under farmland carries one marker colour (FARM_MARK: a little yellower than the bare hills,
// so the 10 m blend at its edge barely shows, and ≥ 0.075 (linear RGB) from every other ground colour);
// the ground shader paints the plots there from the world position, so the near ground and the baked
// far ground (which keeps the marker) agree. Plots: blocks of ~240 m (Voronoi cells, edges wobbled, each
// with its own direction and a dirt track round it) cut into strips 16–50 m wide and 45–165 m long, with
// a grass verge round each; about half are vineyards (rows every 2.5 m along the strip, fading to their
// average colour when a row is smaller than a pixel), the rest stubble, ploughed earth, green crops or
// fallow. The vines change with the seasons: yellow or red in autumn (red: Vranec), bare in winter.
/** the terrain colour that marks farmland (linear: three.js colours) */
export const FARM_MARK = '#dbd291';
const glc = (h: string) => { const c = C(h); return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`; };
const vineGround = (rice: boolean) => /* glsl */ `
  // a crisp edge where the terrain colour turns from the marker to its neighbour (no tan halo)
  float fd = distance(raw, uFarm), farm = 1.0 - smoothstep(0.045, 0.045 + max(fwidth(fd), 0.004), fd);
  if (farm > 0.0) {
    vec2 wp = vWPos.xz + (vec2(wxNoise(vWPos.xz * 0.004), wxNoise(vWPos.xz * 0.004 + 7.3)) - 0.5) * 90.0;
    vec2 g = floor(wp / 240.0);
    float d1 = 1e9, d2 = 1e9;
    vec2 s1 = vec2(0.0), s2 = vec2(0.0), c1 = vec2(0.0);
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      vec2 c = g + vec2(float(i), float(j));
      vec2 s = (c + 0.15 + 0.7 * fHash2(c)) * 240.0;
      float d = distance(wp, s);
      if (d < d1) { d2 = d1; s2 = s1; d1 = d; s1 = s; c1 = c; } else if (d < d2) { d2 = d; s2 = s; }
    }
    float edgeB = dot(wp - (s1 + s2) * 0.5, normalize(s1 - s2)); // to the block's border
    vec4 h = fHash4(c1);
    float ang = h.x * 3.14159;
    vec2 dir = vec2(cos(ang), sin(ang));
    vec2 q = vec2(dot(wp - s1, dir), dot(wp - s1, vec2(-dir.y, dir.x)));
    float sw = 16.0 + 34.0 * h.y;
    float si = floor(q.y / sw);
    float sl = 45.0 + 120.0 * fHash1(c1 + si * 0.37);
    float off = fHash1(c1 * 1.7 + si) * sl;
    float tu = (q.x + off) / sl;
    vec2 plot = vec2(si, floor(tu));
    float r = fHash1(c1 * 13.1 + plot * 0.71), r2 = fHash1(c1 * 5.3 + plot * 1.93);
    float fy = fract(q.y / sw), fx = fract(tu);
    float edge = min(min(fy, 1.0 - fy) * sw, min(fx, 1.0 - fx) * sl);
    vec3 col;
    if (r < uVineShare) {
      // vines in rows along the strip
      float rc = q.y / 2.5, fw = fwidth(rc);
      float cover = mix(mix(0.44, 0.3, uSpring), 0.16, uWinter);
      float v = 1.0 - smoothstep(cover - fw, cover + fw, abs(fract(rc) - 0.5) * 2.0);
      v = mix(v, cover, smoothstep(0.3, 0.8, fw));
      vec3 leaf = mix(${glc('#79a548')}, ${glc('#88ad4c')}, r2);
      leaf = mix(leaf, mix(${glc('#d9b447')}, ${glc('#b4503a')}, step(0.62, r2)), uAutumn);
      leaf = mix(leaf, ${glc('#a9cd5e')}, uSpring);
      leaf = mix(leaf, ${glc('#866550')}, uWinter);
      vec3 soil = mix(${glc('#dcc39a')}, ${glc('#cfb38a')}, wxNoise(vWPos.xz * 0.3));
      col = mix(soil, leaf, v);
    } else if (r < 0.70) {
      col = mix(${glc('#ead596')}, ${glc('#d2b68d')}, max(uWinter, uAutumn * 0.5));
      col = mix(col, ${glc('#bcd27c')}, uSpring);
    } else if (r < 0.84) {
      float fr = q.y / 1.1, fw = fwidth(fr);
      float furrow = mix(abs(fract(fr) - 0.5) * 2.0, 0.5, smoothstep(0.3, 0.8, fw));
      col = mix(${glc('#c7a27c')}, ${glc('#d5b48d')}, furrow);
    } else if (r < 0.94) {
      col = mix(${glc('#b7cf78')}, ${glc('#cbc58c')}, uAutumn);
      col = mix(col, ${glc('#a9cc6c')}, uSpring);
    } else {
      col = mix(${glc('#d2d29a')}, ${glc('#bfc98a')}, wxNoise(vWPos.xz * 0.08));
    }
    col *= 0.94 + 0.12 * r2;${rice ? RICE_GROUND : ''}
    // grass verges round the plots and dirt tracks round the blocks; far away (a pixel wider than they
    // are) they fade to their share of the pixel instead of widening
    float ew = fwidth(edge) + 0.001, bw = fwidth(edgeB) + 0.001;
    col = mix(col, ${glc('#c6cf8e')}, (1.0 - smoothstep(0.8 - ew * 0.5, 0.8 + ew * 0.5, edge)) * min(1.0, 1.2 / ew));
    col = mix(col, ${glc('#e5d4ae')}, (1.0 - smoothstep(2.2 - bw * 0.5, 2.2 + bw * 0.5, edgeB)) * min(1.0, 3.0 / bw));
    diffuseColor.rgb = mix(diffuseColor.rgb, col, farm);
  }`;
// Rice paddies (Кочани): on the low plain (world height under uRice.y, the limit wobbled by noise) a share uRice.x of the
// plots are paddies instead: basins 20–40 m long behind thin earth bunds, green in summer, flooded with seedlings
// in spring, golden in autumn, muddy stubble in winter. Only compiled into a city's shader when it has rice.
const RICE_GROUND = /* glsl */ `
    float riceZ = 1.0 - smoothstep(uRice.y - 4.0, uRice.y + 4.0, vWPos.y + (wxNoise(vWPos.xz * 0.0015) - 0.5) * 24.0);
    if (fHash1(c1 * 3.7 + plot * 2.31) < uRice.x * riceZ) {
      float bl = 20.0 + 20.0 * fHash1(c1 * 2.9 + plot * 0.53), fb = fract(q.x / bl), bund = min(fb, 1.0 - fb) * bl;
      vec3 rc = mix(${glc('#6da943')}, ${glc('#82b84f')}, r2 * 0.7 + 0.3 * wxNoise(vWPos.xz * 0.05));
      rc = mix(rc, mix(${glc('#d8b850')}, ${glc('#c9a446')}, r2), uAutumn);
      rc = mix(rc, mix(${glc('#93b6b4')}, ${glc('#a9c58c')}, 0.25 + 0.3 * r2), uSpring);
      rc = mix(rc, mix(${glc('#a3907a')}, ${glc('#b29d7f')}, r2), uWinter);
      float bw2 = fwidth(bund) + 0.001;
      col = mix(rc, ${glc('#bccb86')}, (1.0 - smoothstep(0.5 - bw2 * 0.5, 0.5 + bw2 * 0.5, bund)) * min(1.0, 0.8 / bw2));
    }`;
const FARM_HASH = /* glsl */ `
  float fHash1(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
  vec2 fHash2(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
  vec4 fHash4(vec2 p) { vec4 p4 = fract(vec4(p.xyxy) * vec4(0.1031, 0.1030, 0.0973, 0.1099)); p4 += dot(p4, p4.wzxy + 33.33); return fract((p4.xxyz + p4.yzzw) * p4.zywx); }`;

/** Ground materials: weather (wet, puddles, snow) and, for the near ground, water glints; `vine`: vineyards and fields on the farmland marker. */
function groundShader(sh: THREE.WebGLProgramParametersWithUniforms, water: boolean, vine = false, vineShare = 0.52, rice: [share: number, top: number] | null = null): void {
  sh.uniforms.uTime = SHARED.uTime;
  sh.uniforms.uWet = SHARED.uWet;
  sh.uniforms.uSnow = SHARED.uSnow;
  sh.uniforms.uSnowLine = SHARED.uSnowLine;
  sh.uniforms.uPuddle = SHARED.uPuddle;
  sh.uniforms.uAutumn = SHARED.uAutumn;
  sh.uniforms.uWinter = SHARED.uWinter;
  sh.uniforms.uSpring = SHARED.uSpring;
  sh.uniforms.uRoad = { value: ROAD_LIN };
  sh.uniforms.uBurn = SHARED.uBurn;
  sh.uniforms.uBurnOn = SHARED.uBurnOn;
  const waterLin = C(PAL.area.water), poolLin = C(PAL.area.pool);
  sh.uniforms.uWater = { value: new THREE.Vector3(waterLin.r, waterLin.g, waterLin.b) };
  sh.uniforms.uPool = { value: new THREE.Vector3(poolLin.r, poolLin.g, poolLin.b) };
  if (vine) { const f = C(FARM_MARK); sh.uniforms.uFarm = { value: new THREE.Vector3(f.r, f.g, f.b) }; sh.uniforms.uVineShare = { value: vineShare }; }
  const paddies = vine && !!rice;
  if (paddies) sh.uniforms.uRice = { value: new THREE.Vector2(rice![0], rice![1]) };
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\nvarying float vNy;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWPos = position;\nvNy = normal.y;');
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', `#include <common>
      varying vec3 vWPos;
      varying float vNy;
      uniform float uTime, uWet, uSnow, uSnowLine, uAutumn, uWinter, uSpring;
      uniform vec3 uWater, uPool, uPuddle;
      uniform vec3 uRoad[${ROAD_LIN.length}];
      uniform vec4 uBurn[6];
      uniform float uBurnOn;
      ${WX_NOISE}${vine ? `\n      uniform vec3 uFarm;\n      uniform float uVineShare;${paddies ? '\n      uniform vec2 uRice;' : ''}${FARM_HASH}` : ''}`)
    .replace('#include <color_fragment>', `#include <color_fragment>
      vec3 raw = diffuseColor.rgb;
      float wm = ${water ? '1.0 - smoothstep(0.012, 0.045, min(distance(raw, uWater), distance(raw, uPool)))' : '0.0'};
      ${vine ? vineGround(paddies) : ''}
      ${SEASON_GROUND}
      if (uBurnOn > 0.0) {
        // ash and soot where a fire burned, with a ragged edge
        vec2 bq = vWPos.xz + (vec2(wxNoise(vWPos.xz * 0.11), wxNoise(vWPos.xz * 0.11 + 31.0)) - 0.5) * 14.0;
        ${BURN_AT('bq', 0.7)}
        vec3 ash = mix(vec3(0.045, 0.04, 0.036), vec3(0.17, 0.155, 0.14), wxNoise(vWPos.xz * 0.55));
        diffuseColor.rgb = mix(diffuseColor.rgb, ash, burn * 0.85 * (1.0 - wm));
      }
      ${WX_GROUND}
      ${water ? WATER_GLINT : ''}`);
}

function facadeMaterial(clippingPlanes?: THREE.Plane[]): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, clippingPlanes, shadowSide: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uNight = SHARED.uNight;
    sh.uniforms.uWet = SHARED.uWet;
    sh.uniforms.uSnow = SHARED.uSnow;
    sh.uniforms.uSnowLine = SHARED.uSnowLine;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aFacade;\nvarying vec4 vFacade;\nvarying float vSnowY;\nvarying float vSnowN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFacade = aFacade;\nvSnowY = position.y;\nvSnowN = normal.y;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vFacade;\nvarying float vSnowY;\nvarying float vSnowN;\nuniform float uWet, uSnow, uSnowLine;\nuniform float uNight;\nfloat gWin = 0.0;\nvec3 gWinCol = vec3(0.0);\nfloat h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }')
      .replace('#include <opaque_fragment>', 'outgoingLight += gWinCol * gWin * uNight;\n#include <opaque_fragment>')
      .replace(
        '#include <color_fragment>',
        /* glsl */ `#include <color_fragment>
        if (vFacade.w >= 1.0) {
          float levels = floor(vFacade.w);
          float rs = fract(vFacade.w);
          float u = vFacade.x, v = vFacade.y, top = vFacade.z;
          float fh = max(top / levels, 2.6);
          float bay = mix(2.7, 4.0, rs);
          float fu = u / bay;
          float fl = v / fh;
          float fi = floor(fl);
          float fv = fract(fl);
          vec2 aa = max(fwidth(vec2(fu, fl)), vec2(1e-4));
          float cu = fract(fu);
          float ww = mix(0.24, 0.36, fract(rs * 7.31));
          bool shop = levels >= 3.0 && fi < 1.0;
          if (shop) ww = 0.44;
          float wx = smoothstep(0.5 - ww - aa.x, 0.5 - ww + aa.x, cu) * (1.0 - smoothstep(0.5 + ww - aa.x, 0.5 + ww + aa.x, cu));
          float y0 = shop ? 0.08 : 0.30, y1 = shop ? 0.78 : 0.82;
          float wy = smoothstep(y0 - aa.y, y0 + aa.y, fv) * (1.0 - smoothstep(y1 - aa.y, y1 + aa.y, fv));
          float inside = step(v, top - 0.45) * step(0.6, v);
          float win = wx * wy * inside;
          float detail = 1.0 - smoothstep(0.25, 0.6, max(aa.x, aa.y));
          // night: a random share of windows glow warm; far away it averages out
          float cellH = h21(vec2(floor(fu) + rs * 91.0, fi + rs * 37.0));
          float lit = step(cellH, shop ? 0.8 : 0.45);
          gWin = mix(0.12 * inside, win * lit, detail) * (shop ? 1.5 : 1.0);
          gWinCol = mix(vec3(1.0, 0.62, 0.26), vec3(1.0, 0.82, 0.5), h21(vec2(cellH, rs))) * 1.15;
          vec3 glass = shop ? vec3(0.22, 0.27, 0.36) : mix(vec3(0.26, 0.32, 0.44), vec3(0.40, 0.36, 0.33), step(0.6, fract(rs * 3.7)));
          diffuseColor.rgb = mix(diffuseColor.rgb, glass, win * 0.78 * detail);
          diffuseColor.rgb *= 1.0 - win * 0.12 * (1.0 - detail);
          // shutters on older low buildings
          float shut = step(0.5, fract(rs * 5.3)) * step(levels, 4.0) * (1.0 - float(shop));
          float sx = smoothstep(0.5 - ww - 0.13 - aa.x, 0.5 - ww - 0.13 + aa.x, cu) * (1.0 - smoothstep(0.5 - ww - aa.x, 0.5 - ww + aa.x, cu))
                   + smoothstep(0.5 + ww - aa.x, 0.5 + ww + aa.x, cu) * (1.0 - smoothstep(0.5 + ww + 0.13 - aa.x, 0.5 + ww + 0.13 + aa.x, cu));
          vec3 shutCol = mix(vec3(0.20, 0.38, 0.30), vec3(0.45, 0.22, 0.14), step(0.5, fract(rs * 11.0)));
          diffuseColor.rgb = mix(diffuseColor.rgb, shutCol, shut * sx * wy * inside * 0.75 * detail);
          // balcony slab lines on some buildings
          float hasBalc = step(0.55, fract(rs * 13.17)) * step(1.0, fi) * inside;
          float bl = smoothstep(0.02 - aa.y, 0.02, fv) * (1.0 - smoothstep(0.09, 0.09 + aa.y, fv));
          diffuseColor.rgb *= 1.0 - hasBalc * bl * 0.22 * detail;
          // cornice band under the roofline
          float cb = smoothstep(top - 0.42 - aa.y * fh, top - 0.42, v) * (1.0 - smoothstep(top - 0.02, top, v));
          float cl = smoothstep(top - 0.50 - aa.y * fh, top - 0.50, v) * (1.0 - smoothstep(top - 0.42, top - 0.42 + aa.y * fh, v));
          diffuseColor.rgb = mix(diffuseColor.rgb, min(diffuseColor.rgb * 1.08 + 0.03, vec3(1.0)), cb * detail);
          diffuseColor.rgb *= 1.0 - cl * 0.18 * detail;
          // striped shop awnings above ground-floor windows
          float hasAwn = step(0.45, fract(rs * 17.3)) * float(shop);
          float aw = smoothstep(0.80 - aa.y, 0.80, fv) * (1.0 - smoothstep(0.97, 0.97 + aa.y, fv)) * step(fi, 0.5);
          float awx = smoothstep(0.5 - ww - 0.06 - aa.x, 0.5 - ww - 0.06, cu) * (1.0 - smoothstep(0.5 + ww + 0.06, 0.5 + ww + 0.06 + aa.x, cu));
          vec3 awCol = fract(rs * 23.0) < 0.33 ? vec3(0.62, 0.10, 0.07) : fract(rs * 23.0) < 0.66 ? vec3(0.08, 0.33, 0.18) : vec3(0.10, 0.18, 0.42);
          float stripe = step(0.5, fract(u * 1.6));
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(awCol, vec3(0.92, 0.88, 0.80), stripe * 0.85), hasAwn * aw * awx * detail);
          // fake ambient occlusion near the ground
          diffuseColor.rgb *= mix(0.80, 1.0, smoothstep(0.0, 3.5, v));
        } else if (vFacade.w < -1.5 && vFacade.w > -2.5) {
          // terracotta roof tiles: courses along the slope + barrel ripples
          vec2 tc = vec2(vFacade.x / 0.26, vFacade.y / 0.40);
          vec2 ta = max(fwidth(tc), vec2(1e-4));
          float tdet = 1.0 - smoothstep(0.3, 0.7, max(ta.x, ta.y));
          float course = fract(tc.y);
          float line = 1.0 - smoothstep(0.0, 0.16 + ta.y, course);
          float barrel = 0.5 + 0.5 * cos(6.2831 * (tc.x + 0.5 * floor(tc.y)));
          diffuseColor.rgb *= 1.0 - tdet * (line * 0.22 + barrel * 0.07);
          diffuseColor.rgb *= 1.0 + tdet * 0.04 * (1.0 - course);
        }
        // weather: snow on roofs and other upward faces, darker wet roofs
        if (uSnow > 0.0) {
          float sAlt = smoothstep(uSnowLine - 30.0, uSnowLine + 30.0, vSnowY);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.95, 0.96, 0.99), uSnow * sAlt * smoothstep(0.45, 0.8, vSnowN) * 0.92);
        }
        if (uWet > 0.0) diffuseColor.rgb *= 1.0 - uWet * 0.12 * step(0.5, vSnowN);`
      );
  };
  m.customProgramCacheKey = () => 'facade-v5';
  return m;
}

// Lambert with a two-tone cartoon ramp: warm lit side, cool shade side
// One material for all trees (a second one would change the draw order, and with it
// pixels). Cypress geometry carries aEvergreen = 1: no autumn colours, not bare in winter.
function toonFoliage(clippingPlanes?: THREE.Plane[]): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ clippingPlanes });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uSnow = SHARED.uSnow;
    sh.uniforms.uAutumn = SHARED.uAutumn;
    sh.uniforms.uWinter = SHARED.uWinter;
    sh.uniforms.uSpring = SHARED.uSpring;
    sh.uniforms.uSnowLine = SHARED.uSnowLine;
    sh.uniforms.uBurn = SHARED.uBurn;
    sh.uniforms.uBurnOn = SHARED.uBurnOn;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aEvergreen;\nvarying float vEvergreen;\nvarying float vSnowY;\nvarying float vSnowN;\nvarying vec2 vBurnXZ;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vEvergreen = aEvergreen;
        vec4 sWp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          sWp = instanceMatrix * sWp;
        #endif
        vSnowY = (modelMatrix * sWp).y;
        vBurnXZ = (modelMatrix * sWp).xz;
        vSnowN = normal.y;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vEvergreen;\nvarying float vSnowY;\nvarying float vSnowN;\nvarying vec2 vBurnXZ;\nuniform float uSnow, uSnowLine, uAutumn, uWinter, uSpring, uBurnOn;\nuniform vec4 uBurn[6];')
      .replace('#include <color_fragment>', `#include <color_fragment>
        if ((uAutumn > 0.0 || uWinter > 0.0 || uSpring > 0.0) && vEvergreen < 0.5) {
          // each tree picks its own shade from its (random) instance colour
          vec3 leaf = diffuseColor.rgb;
          float h = fract(sin(dot(leaf, vec3(12.9898, 78.233, 37.719)) * 97.0) * 43758.5453);
          vec3 autumn = h < 0.3 ? vec3(0.78, 0.50, 0.08) : h < 0.55 ? vec3(0.74, 0.27, 0.05) : h < 0.72 ? vec3(0.52, 0.09, 0.04) : vec3(0.40, 0.23, 0.09);
          vec3 bare = mix(vec3(0.24, 0.20, 0.17), vec3(0.36, 0.31, 0.27), fract(h * 7.3));
          diffuseColor.rgb = mix(leaf, autumn, uAutumn * (1.0 - step(0.86, h)));   // a few stay green
          diffuseColor.rgb = mix(diffuseColor.rgb, bare, uWinter * (1.0 - step(0.8, h))); // pines and other evergreens
          // spring: about a third of the trees in blossom (pink or white), the rest fresh light green
          vec3 blossom = fract(h * 3.7) < 0.5 ? vec3(0.92, 0.52, 0.62) : vec3(0.95, 0.90, 0.92);
          vec3 fresh = leaf * vec3(1.12, 1.25, 0.72) + vec3(0.03, 0.05, 0.0);
          diffuseColor.rgb = mix(diffuseColor.rgb, h < 0.3 ? blossom : fresh, uSpring);
        }
        if (uBurnOn > 0.0) {
          // charred trees where a fire burned: black to scorched brown, tree by tree
          ${BURN_AT('vBurnXZ', 0.8)}
          float hb = fract(sin(dot(diffuseColor.rgb, vec3(12.9898, 78.233, 37.719)) * 97.0) * 43758.5453);
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.05, 0.043, 0.04), vec3(0.2, 0.125, 0.075), hb * hb), burn * 0.94);
        }
        if (uSnow > 0.0) {
          float sAlt = smoothstep(uSnowLine - 30.0, uSnowLine + 30.0, vSnowY);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.95, 0.99), uSnow * sAlt * smoothstep(0.2, 0.75, vSnowN) * 0.85);
        }`);
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <opaque_fragment>',
      /* glsl */ `
      #if NUM_DIR_LIGHTS > 0
        float ndl = dot(normalize(normal), directionalLights[0].direction);
        float ramp = smoothstep(-0.2, 0.55, ndl);
        outgoingLight *= mix(vec3(0.80, 0.92, 1.08), vec3(1.10, 1.08, 0.84), ramp);
      #endif
      #include <opaque_fragment>`
    );
  };
  m.customProgramCacheKey = () => 'toon-foliage-v4';
  return m;
}

// ---------------------------------------------------------------- main
// Convenience: compute + assemble on the main thread (fallback without workers)
export interface CityOptions {
  /** chunk edge, m */
  chunkSize?: number;
  /** < 1 thins out trees and parked cars (phones) */
  density?: number;
  clippingPlanes?: THREE.Plane[];
  /** memory saver: draped ground and detailed terrain are built per chunk on demand */
  stream?: boolean;
  /** fewer, larger trees in green areas far from the town (CitySpec.treeThin) */
  treeThin?: TreeThin;
  /** no trees in green areas above this height (m above the map's lowest point), thinning out over the 150 m below it
   *  (CitySpec.treeLine; unset: trees at any height) */
  treeLine?: number;
  /** vineyards and fields on open, gentle land up to this height (m, CitySpec.vineyards) */
  vineyards?: number;
  /** the share of those plots that are vineyards, the rest fields (CitySpec.vineShare; default 0.52) */
  vineShare?: number;
  /** rice paddies among those plots on the low plain: the share of plots, up to this height (m above the map's lowest
   *  point; CitySpec.rice) */
  rice?: [share: number, top: number];
  /** the F-15 flying in: the long stages (trees, pack) yield whenever this many ms have passed, so frames go on
   *  between slices; the result is the same (unset: one yield per stage) */
  sliceMs?: number;
  /** F-15 streaming (docs/IDEAS.md, "F-15 streaming"): buildings and trees are not built at load but per chunk on
   *  demand near the plane (`lazy.detail`), each chunk seeded by its own index; no sheds, parked cars, roof clutter or
   *  courtyard trees; the far-ground textures are baked on demand too. Off: everything exactly as before. */
  lite?: boolean;
}
/** one chunk's buildings and trees, built on demand (CityOptions.lite) */
export interface ChunkDetail { build: GeoData | null; trees: Packed | null; forest: Packed | null; cyp: Packed | null }
/** Trees in green areas (forest above all) at full density within `near` m of `ll`, thinning out
 *  smoothly to the share `min` at `far` m and beyond, drawn up to `grow` times larger there. */
export interface TreeThin { ll: [lat: number, lon: number]; near: number; far: number; min: number; grow: number }
export type RoadKind = 'major' | 'minor' | 'service' | 'ped' | 'path';
export interface RoadInfo { k: string; w: number; b: number; kind: RoadKind; pts: Ring }
/** Build stage names yielded by computeCitySteps (progress labels: i18n `stage.<name>`). */
export type CityStage = 'terrain' | 'ground' | 'buildings' | 'cars' | 'trees' | 'pack';

/** [x, z, radius, variant (negative = forest)] */
type TreeRec = [number, number, number, number];
/** [x, z, angle, colour pick] */
type CarRec = [number, number, number, number];
/** instance matrices, colours, count */
export interface Packed { m: Float32Array; c: Float32Array; n: number }
interface PackedSet { hi: Packed; far: Packed }
interface ChunkDesc {
  /** chunk index (j * CX + i) */
  k: number;
  rect: Box; y: number;
  /** null when built on demand (streaming) */
  terrainHi: GeoData | null; terrainLo: GeoData;
  ground: GeoData | null; build: GeoData | null;
  trees: PackedSet | null; forest: PackedSet | null; cyp: PackedSet | null; cars: Packed | null;
}
export interface CityDesc {
  chunks: ChunkDesc[];
  skirt: GeoData;
  roadList: RoadInfo[];
  stats: { buildings: number; trees: number; parked: number; roads: number; chunks: number };
  meta?: CityData['meta'];
  /** the terrain marks farmland (vineyards and fields are painted by the ground shader) */
  vine: boolean;
  /** the share of farm plots that are vineyards */
  vineShare: number;
  /** rice paddies on the low farmland: [share, top] (CityOptions.rice) */
  rice: [number, number] | null;
  /** build one chunk's detailed terrain / draped ground (streaming builds them on demand) */
  lazy: { terrainHi: (k: number) => GeoData; ground: (k: number) => GeoData | null; detail?: (k: number) => ChunkDetail };
  /** built with CityOptions.lite */
  lite: boolean;
}
interface Chunk { i: number; j: number; cx: number; cz: number; build: Builder; trees: TreeRec[]; cyp: TreeRec[]; cars: CarRec[] }

export function buildCity(data: CityData, terrain: Terrain, opts: CityOptions = {}) {
  return assembleCity(computeCity(data, terrain, opts), opts);
}

// Phase 1: OSM data + terrain → typed-array chunk descriptions.
// A generator that yields each finished stage name, so the caller can update a
// progress bar between stages; computeCity() just runs it to the end.
export function computeCity(data: CityData, terrain: Terrain, opts: CityOptions = {}): CityDesc {
  const it = computeCitySteps(data, terrain, opts);
  for (;;) { const r = it.next(); if (r.done) return r.value; }
}
export function* computeCitySteps(data: CityData, terrain: Terrain, opts: CityOptions = {}): Generator<CityStage, CityDesc, void> {
  // density < 1 thins out trees and parked cars (lighter memory profile for phones)
  const { chunkSize = 1000, density = 1 } = opts;
  const { w: W, h: H } = data.meta;
  const halfW = W / 2, halfH = H / 2;
  const inside = (x: number, z: number, m = 0) => Math.abs(x) < halfW - m && Math.abs(z) < halfH - m;
  const T = (x: number, z: number) => terrain.at(x, z);
  // Kavadarci: the Луда Мара's channel is cut out of the terrain and the draped ground (river.ts)
  const canal = canalLayout(data, terrain), cut = canal?.cut;
  // time slices for the F-15 flying in (opts.sliceMs): checked every 256 steps of the long loops below
  const sliceMs = opts.sliceMs ?? 0;
  let sliceT = performance.now(), sliceN = 0;
  const due = () => sliceMs > 0 && (++sliceN & 255) === 0 && performance.now() - sliceT > sliceMs;

  // chunks
  const CX = Math.ceil(W / chunkSize), CZ = Math.ceil(H / chunkSize);
  const chunks = new Map<number, Chunk>();
  const chunkKey = (x: number, z: number) => {
    const i = Math.min(CX - 1, Math.max(0, Math.floor((x + halfW) / chunkSize)));
    const j = Math.min(CZ - 1, Math.max(0, Math.floor((z + halfH) / chunkSize)));
    return j * CX + i;
  };
  const chunk = (x: number, z: number): Chunk => {
    const k = chunkKey(x, z);
    let c = chunks.get(k);
    if (!c) {
      const i = k % CX, j = Math.floor(k / CX);
      c = {
        i, j, cx: -halfW + (i + 0.5) * chunkSize, cz: -halfH + (j + 0.5) * chunkSize,
        build: new Builder(true), trees: [], cyp: [], cars: [],
      };
      chunks.set(k, c);
    }
    return c;
  };

  // spatial indices
  const bGrid = new PolyGrid(25);
  const blockGrid = new PolyGrid(30);
  const roadGrid = new SegGrid(20);
  const buildings = data.buildings.filter((b) => !MODELLED_BUILDINGS.has(b.id)).map((b) => ({ ...b, poly: b.r.map(toPts) }));
  if (sliceMs > 0) { yield 'terrain'; sliceT = performance.now(); }
  for (const b of buildings) { bGrid.add(b.poly, b); if (due()) { yield 'terrain'; sliceT = performance.now(); } }
  const areas = data.areas.map((a) => ({ ...a, poly: a.r.map(toPts), painted: false }));
  for (const a of areas) if (['water', 'pool', 'pitch', 'clay', 'court', 'parking', 'plaza'].includes(a.k)) blockGrid.add(a.poly, a);
  if (canal) for (const r of canalPieces(canal)) blockGrid.add([r], null);
  // clearings for the hand-modelled monuments (landmarks.ts; Kavadarci): no trees, sheds or cars on them
  const LM = data.landmarks || {};
  const around = (c: Pt, ax: Pt, hl: number, hw: number): Poly => {
    const px = -ax[1], pz = ax[0];
    return [[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]): Pt => [c[0] + ax[0] * hl * u + px * hw * v, c[1] + ax[1] * hl * u + pz * hw * v])];
  };
  if (LM.heroes) { // the raised terrace, its steps (local +z) and the ramp behind (landmarks.ts)
    const c = Math.cos(HEROES_TURN), s = Math.sin(HEROES_TURN), [hx, hz] = LM.heroes;
    blockGrid.add(around([hx + c - 2 * s, hz - s - 2 * c], [c, -s], 10, 12), null);
  }
  if (LM.vatasa) {
    // the two walls and the path between them (−13…17 m east), the lawn north of them, the arc of the
    // 12 busts ~20 m north and the thujas behind (landmarks.ts)
    blockGrid.add(around([LM.vatasa[0] + 2, LM.vatasa[1]], [1, 0], 16, 6), null);
    blockGrid.add(around([LM.vatasa[0] + 2, LM.vatasa[1] - 12], [1, 0], 18, 17), null);
  }
  if (LM.revolution) blockGrid.add(around(LM.revolution, [1, 0], 5, 5), null);
  if (LM.models) for (const r of Object.values(LM.models)) blockGrid.add([toPts(r)], null); // Bitola's monuments (bitola.ts)
  const ossOb = LM.ossuary ? obb(toPts(LM.ossuary)) : null;
  if (ossOb) blockGrid.add(around(ossOb.c, ossOb.a, 17, 17), null); // the courtyard is ~21 m square
  const stadOb = LM.stadium ? obb(toPts(LM.stadium)) : null; // the stands and the clubhouse round the pitch (landmarks.ts)
  if (stadOb) blockGrid.add(around([stadOb.c[0] - stadOb.a[0] * 4 * Math.sign(stadOb.a[0]), stadOb.c[1] - stadOb.a[1] * 4 * Math.sign(stadOb.a[0])], stadOb.a, stadOb.L + 24, stadOb.W + 14), null);
  for (const r of [LM.petka, LM.dimitrij]) { // the churches (churches.ts)
    const o = r ? obb(toPts(r)) : null;
    if (o) blockGrid.add(around(o.c, o.a, o.L + 1.5, o.W + 1.5), null);
  }
  if (LM.petkaTower) blockGrid.add(around(LM.petkaTower, [1, 0], 4, 4), null);
  const hallOb = LM.townhall ? obb(toPts(LM.townhall)) : null;
  if (hallOb) blockGrid.add(around(hallOb.c, hallOb.a, hallOb.L + 2, hallOb.W + 2), null);
  // Брана Тиквеш: its rock face, the crest (the OSM line ±10 m), the power house and the switchyard
  if (LM.dam) blockGrid.add([toPts(LM.dam)], null);
  if (LM.damCrest) {
    const cr = toPts(LM.damCrest);
    for (let i = 0; i + 1 < cr.length; i++) {
      const [a, b] = [cr[i], cr[i + 1]], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len > 0.5) blockGrid.add(around([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], [(b[0] - a[0]) / len, (b[1] - a[1]) / len], len / 2 + 2, 10), null);
    }
  }
  for (const r of [LM.hpp, LM.switchyard]) {
    const o = r ? obb(toPts(r)) : null;
    if (o) blockGrid.add(around(o.c, o.a, o.L + 4, o.W + 4), null);
  }
  if (LM.culture) { // Дом на културата: 41.4 m along its heading, wings to the east, vestibule to the west
    const [cx, cz, h] = LM.culture;
    const ax: Pt = [Math.sin(h), Math.cos(h)], ex = Math.cos(h), ez = -Math.sin(h);
    blockGrid.add(around([cx + ex * 2.4, cz + ez * 2.4], ax, 23, 15), null);
  }
  if (LM.market) { // the market's deck (market.ts): the main part and the west wing, in its frame
    const [cx, cz, h] = LM.market;
    const ax: Pt = [Math.sin(h), Math.cos(h)], ex = Math.cos(h), ez = -Math.sin(h);
    const at = (u: number, v: number): Pt => [cx + ex * u + ax[0] * v, cz + ez * u + ax[1] * v];
    blockGrid.add(around(at(0, -2.95), ax, 28.6, 16.4), null);
    blockGrid.add(around(at(-19.45, -17.5), ax, 14, 5), null);
  }

  if (sliceMs > 0) { yield 'terrain'; sliceT = performance.now(); } // the spatial indices done: a frame
  // ---------------- terrain chunks + skirt
  const cellsPer = Math.round(chunkSize / terrain.cell);
  const cG = C(PAL.ground), cH = C(PAL.hill);
  // Large natural areas are painted into the terrain's vertex colours (scanline
  // raster at the terrain resolution) instead of being clipped into geometry.
  const kindList = Object.keys(PAL.area);
  const kindCol = kindList.map((k) => C(PAL.area[k]));
  const paint = new Uint8Array(terrain.nx * terrain.nz); // 0 = bare ground, else kind index + 1
  const xs: number[] = [];
  for (const a of areas) {
    if (!isPaintedArea(a.k, a.a)) continue;
    a.painted = true;
    const [, bz0, , bz1] = bbox(a.poly[0]);
    const ki = kindList.indexOf(a.k) + 1;
    const j0 = Math.max(0, Math.ceil((bz0 - terrain.z0) / terrain.cell)), j1 = Math.min(terrain.nz - 1, Math.floor((bz1 - terrain.z0) / terrain.cell));
    if (sliceMs > 0 && performance.now() - sliceT > sliceMs) { yield 'terrain'; sliceT = performance.now(); }
    for (let j = j0; j <= j1; j++) {
      rowCrossings(a.poly, terrain.z0 + j * terrain.cell, xs);
      for (let s2 = 0; s2 + 1 < xs.length; s2 += 2) {
        const i0 = Math.max(0, Math.ceil((xs[s2] - terrain.x0) / terrain.cell)), i1 = Math.min(terrain.nx - 1, Math.floor((xs[s2 + 1] - terrain.x0) / terrain.cell));
        for (let i = i0; i <= i1; i++) paint[j * terrain.nx + i] = ki;
      }
    }
  }
  // Kavadarci: farmland (vineyards and fields) on open, gentle land below `vineyards` m: not in the
  // painted land cover, away from built-up ground (more than ~600 m² of buildings within ~55 m) and
  // ~15 m from any building; patches of land are left wild (noise)
  const farm = opts.vineyards != null ? farmMask(terrain, paint, buildings, opts.vineyards) : null;
  const cFarm = C(FARM_MARK);
  // per chunk: terrain vertex range, rectangle and coarse mesh; the detailed mesh is built by terrainHi(k)
  const terrainChunks = new Map<number, { verts: [number, number, number, number]; lo: GeoData; rect: Box }>(); // by chunk index
  for (let j = 0; j < CZ; j++)
    for (let i = 0; i < CX; i++) {
      const i0 = i * cellsPer, j0 = j * cellsPer;
      const i1 = Math.min(terrain.nx - 1, i0 + cellsPer), j1 = Math.min(terrain.nz - 1, j0 + cellsPer);
      if (i1 <= i0 || j1 <= j0) continue;
      if (due()) { yield 'terrain'; sliceT = performance.now(); }
      const lo = dataFromGeo(terrain.lowGeometry(i0, j0, i1, j1, 3));
      const rect: Box = [terrain.x0 + i0 * terrain.cell, terrain.z0 + j0 * terrain.cell, terrain.x0 + i1 * terrain.cell, terrain.z0 + j1 * terrain.cell];
      terrainChunks.set(j * CX + i, { verts: [i0, j0, i1, j1], lo, rect });
    }
  const terrainColor: TerrainColorFn = (c, y, ny, gi, gj) => {
    const k = paint[gj * terrain.nx + gi];
    if (farm && farm[gj * terrain.nx + gi]) { c.copy(cFarm); return; } // exact: the shader looks for it
    if (k) c.copy(kindCol[k - 1]);
    else c.copy(cG).lerp(cH, THREE.MathUtils.smoothstep(y, 70, 220) * 0.85);
    c.multiplyScalar(0.94 + 0.06 * ny);
  };
  const terrainHi = (k: number): GeoData => {
    const [i0, j0, i1, j1] = terrainChunks.get(k)!.verts;
    return dataFromGeo(terrain.chunkGeometry(i0, j0, i1, j1, terrainColor, canal ? { cells: canal.cells(terrain), cut: canal.cut } : undefined));
  };
  // terrain cells whose centre falls in chunk k (where its draped pieces go)
  const chunkCells = (k: number): [number, number, number, number] => {
    const i = k % CX, j = Math.floor(k / CX);
    return [i * cellsPer, j * cellsPer, i === CX - 1 ? terrain.nx - 2 : (i + 1) * cellsPer - 1, j === CZ - 1 ? terrain.nz - 2 : (j + 1) * cellsPer - 1];
  };
  const cellChunkI = (ci: number) => Math.min(CX - 1, Math.max(0, Math.floor((terrain.x0 + (ci + 0.5) * terrain.cell + halfW) / chunkSize)));
  const cellChunkJ = (cj: number) => Math.min(CZ - 1, Math.max(0, Math.floor((terrain.z0 + (cj + 0.5) * terrain.cell + halfH) / chunkSize)));
  // diorama skirt: cut-away sides following the terrain profile
  const skirt = new Builder();
  const base = -90;
  const side = (pts: Pt[], out: Vec3) => {
    for (let k = 0; k < pts.length - 1; k++) {
      const [x0, z0] = pts[k], [x1, z1] = pts[k + 1];
      skirt.quad([x0, base, z0], [x1, base, z1], [x1, T(x1, z1), z1], [x0, T(x0, z0), z0], C(PAL.slabSide), out);
    }
  };
  const edge = (fx: (t: number) => Pt, n: number): Pt[] => Array.from({ length: n + 1 }, (_, k) => fx(k / n));
  const nX = terrain.nx - 1, nZ = terrain.nz - 1;
  side(edge((t) => [-halfW + t * W, halfH], nX), [0, 0, 1]);
  side(edge((t) => [-halfW + t * W, -halfH], nX), [0, 0, -1]);
  side(edge((t) => [-halfW, -halfH + t * H], nZ), [-1, 0, 0]);
  side(edge((t) => [halfW, -halfH + t * H], nZ), [1, 0, 0]);
  // darker stratum band
  const bands: [Pt, Pt, Vec3][] = [[[-halfW, halfH], [halfW, halfH], [0, 0, 1]], [[-halfW, -halfH], [halfW, -halfH], [0, 0, -1]], [[-halfW, -halfH], [-halfW, halfH], [-1, 0, 0]], [[halfW, -halfH], [halfW, halfH], [1, 0, 0]]];
  for (const [a, b, out] of bands) {
    const e = 0.6 * Math.sign(out[0] + out[2]);
    const ox = out[0] ? e : 0, oz = out[2] ? e : 0;
    skirt.quad([a[0] + ox, base, a[1] + oz], [b[0] + ox, base, b[1] + oz], [b[0] + ox, base + 22, b[1] + oz], [a[0] + ox, base + 22, a[1] + oz], C(PAL.slabDark), out);
  }

  yield 'terrain';
  // ---------------- draped areas: triangulated once; each chunk's ground is built from
  // the triangles that reach it (buildGround), in the same order as one global pass
  const areaTris: { col: THREE.Color; yo: number; tris: Float64Array }[] = [];
  const chunkAreas = new Map<number, [number, number[]][]>(); // chunk → [area, triangle indices]
  const refFor = <T,>(map: Map<number, [number, ...T[]][]>, k: number, id: number, make: () => [number, ...T[]]) => {
    let list = map.get(k);
    if (!list) map.set(k, (list = []));
    let last = list[list.length - 1];
    if (!last || last[0] !== id) list.push((last = make()));
    return last;
  };
  for (const a of areas) {
    if (a.painted) continue;
    const contour = a.poly[0].map(([x, z]) => new THREE.Vector2(x, z));
    const holes = a.poly.slice(1).map((r) => r.map(([x, z]) => new THREE.Vector2(x, z)));
    let faces: number[][];
    try { faces = THREE.ShapeUtils.triangulateShape(contour, holes); } catch { continue; }
    const all = [contour, ...holes].flat();
    const tris = new Float64Array(faces.length * 6);
    faces.forEach(([i, j, k], t) => tris.set([all[i].x, all[i].y, all[j].x, all[j].y, all[k].x, all[k].y], t * 6));
    const ai = areaTris.push({ col: C(a.c || PAL.area[a.k] || PAL.ground), yo: areaLift(a.z), tris }) - 1;
    for (let t = 0; t < faces.length; t++) {
      const o = t * 6, xs = [tris[o], tris[o + 2], tris[o + 4]], zs = [tris[o + 1], tris[o + 3], tris[o + 5]];
      const ci0 = Math.max(0, Math.floor((Math.min(...xs) - terrain.x0) / terrain.cell)), ci1 = Math.min(terrain.nx - 2, Math.floor((Math.max(...xs) - terrain.x0) / terrain.cell));
      const cj0 = Math.max(0, Math.floor((Math.min(...zs) - terrain.z0) / terrain.cell)), cj1 = Math.min(terrain.nz - 2, Math.floor((Math.max(...zs) - terrain.z0) / terrain.cell));
      if (ci1 < ci0 || cj1 < cj0) continue;
      for (let kj = cellChunkJ(cj0); kj <= cellChunkJ(cj1); kj++)
        for (let ki = cellChunkI(ci0); ki <= cellChunkI(ci1); ki++)
          (refFor(chunkAreas, kj * CX + ki, ai, () => [ai, []])[1] as number[]).push(t);
    }
  }

  // ---------------- roads (draped strips)
  const roadKind = (k: string): RoadKind => {
    if (['motorway', 'trunk', 'primary', 'secondary', 'primary_link', 'secondary_link'].includes(k)) return 'major';
    if (['tertiary', 'tertiary_link', 'residential', 'unclassified', 'living_street'].includes(k)) return 'minor';
    if (k === 'service') return 'service';
    if (k === 'pedestrian') return 'ped';
    return 'path';
  };
  // draped strips (road casings, roads, rails): segments go to the chunk of their midpoint,
  // round caps to the chunk of their point; built per chunk by buildGround
  const STEP = terrain.cell * 0.5;
  const strips: { pts: Ring; hw: number; yo: number; col: THREE.Color; keep: boolean }[] = [];
  const chunkStrips = new Map<number, [number, number[], number[]][]>(); // chunk → [strip, segments, caps]
  // keep: not cut by the Луда Мара's channel (streets crossing it: the draped strip is the bridge's deck)
  const strip = (pts: Ring, hw: number, yo: number, col: THREE.Color, keep = false) => {
    const si = strips.push({ pts, hw, yo, col, keep }) - 1;
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
      if (Math.hypot(bx - ax, bz - az) < 0.01) continue;
      (refFor(chunkStrips, chunkKey((ax + bx) / 2, (az + bz) / 2), si, () => [si, [], []])[1] as number[]).push(i);
    }
    pts.forEach(([x, z], i) => (refFor(chunkStrips, chunkKey(x, z), si, () => [si, [], []])[2] as number[]).push(i));
  };
  const buildGround = (k: number): GeoData | null => {
    const B = new Builder();
    const cells = chunkCells(k);
    for (const [ai, ts] of chunkAreas.get(k) ?? []) {
      const { col, yo, tris } = areaTris[ai];
      for (const t of ts) {
        const o = t * 6;
        const fan = (piece: Pt[]) => {
          const P = piece.map(([x, z]): Vec3 => [x, T(x, z) + yo, z]);
          for (let q = 1; q < P.length - 1; q++) B.tri(P[0], P[q], P[q + 1], col, UP);
        };
        terrain.clipTriangle([[tris[o], tris[o + 1]], [tris[o + 2], tris[o + 3]], [tris[o + 4], tris[o + 5]]], (piece) => {
          if (!cut) return fan(piece);
          const r = cut(piece);
          if (r) r.forEach(fan);
          else fan(piece);
        }, cells);
      }
    }
    for (const [si, segs, caps] of chunkStrips.get(k) ?? []) {
      const { pts, hw, yo, col, keep } = strips[si];
      const cutS = keep ? undefined : cut;
      const fan = (piece: Pt[]) => {
        const P = piece.map(([x, z]): Vec3 => [x, T(x, z) + yo, z]);
        for (let q = 1; q < P.length - 1; q++) B.tri(P[0], P[q], P[q + 1], col, UP);
      };
      for (const i of segs) {
        const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
        const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
        const nx = (-dz / len) * hw, nz = (dx / len) * hw;
        const n = Math.max(1, Math.ceil(len / STEP));
        for (let s = 0; s < n; s++) {
          const t0 = s / n, t1 = (s + 1) / n;
          const x0 = ax + dx * t0, z0 = az + dz * t0, x1 = ax + dx * t1, z1 = az + dz * t1;
          const p = (x: number, z: number): Vec3 => [x, T(x, z) + yo, z];
          if (cutS) {
            const r = cutS([[x0 + nx, z0 + nz], [x1 + nx, z1 + nz], [x1 - nx, z1 - nz], [x0 - nx, z0 - nz]]);
            if (r) { r.forEach(fan); continue; }
          }
          B.quad(p(x0 + nx, z0 + nz), p(x1 + nx, z1 + nz), p(x1 - nx, z1 - nz), p(x0 - nx, z0 - nz), col, UP);
        }
      }
      const seg = hw > 3 ? 12 : 8;
      for (const i of caps) {
        const [x, z] = pts[i];
        const yc = T(x, z) + yo;
        for (let s = 0; s < seg; s++) {
          const a0 = (s / seg) * Math.PI * 2, a1 = ((s + 1) / seg) * Math.PI * 2;
          const x0 = x + Math.cos(a0) * hw, z0 = z + Math.sin(a0) * hw, x1 = x + Math.cos(a1) * hw, z1 = z + Math.sin(a1) * hw;
          if (cutS) {
            const r = cutS([[x, z], [x0, z0], [x1, z1]]);
            if (r) { r.forEach(fan); continue; }
          }
          B.tri([x, yc, z], [x0, T(x0, z0) + yo, z0], [x1, T(x1, z1) + yo, z1], col, UP);
        }
      }
    }
    if (canal) { const ks = canalByChunk!.get(k); if (ks) canalGround(canal, terrain, ks, B, C(PAL.area.water)); }
    return B.empty ? null : B.build();
  };
  const canalByChunk = canal ? canalChunks(canal, chunkKey) : null;
  const roadList = data.roads.map((r) => ({ ...r, pts: toPts(r.p), kind: roadKind(r.k) }));
  type Building = (typeof buildings)[number];
  for (const r of roadList) if (r.kind === 'major' || r.kind === 'minor') strip(r.pts, r.w / 2 + CASING_EXTRA, CASING_LIFT, C(PAL.road.casing), true);
  for (const r of roadList) {
    const hw = r.w / 2;
    strip(r.pts, hw, roadLift(r.kind, r.b), C(PAL.road[r.kind]), r.kind === 'major' || r.kind === 'minor' || r.kind === 'service');
    for (let i = 0; i < r.pts.length - 1; i++) roadGrid.add(r.pts[i][0], r.pts[i][1], r.pts[i + 1][0], r.pts[i + 1][1], hw + (r.kind === 'major' || r.kind === 'minor' ? 1.0 : 0.3));
  }
  // Kavadarci: the Луда Мара outside the town, a narrow stream in the channel cut into the terrain
  for (const f of data.landmarks?.streams ?? []) strip(toPts(f), 2.0, areaLift(7), C(PAL.area.water), true);
  for (const rl of data.rails) {
    const pts = toPts(rl.p);
    strip(pts, RAIL_HALF_WIDTH, RAIL_LIFT, C(PAL.road.rail));
    for (let i = 0; i < pts.length - 1; i++) roadGrid.add(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], 3);
  }

  yield 'ground';
  const lite = !!opts.lite;
  /** lite: the chunk being built on demand (every piece goes into it, wherever it stands) */
  let liteB: Builder | null = null;
  const target = (x: number, z: number): Builder => liteB ?? chunk(x, z).build;
  // ---------------- buildings
  const towers = data.towers.slice();
  const domes: { b: Building; ob: OBB; h: number; baseY: number }[] = [];
  const emitBuilding = (b: Building): void => {
    const rnd = mulberry32(b.id);
    const outer = b.poly[0];
    const fpArea = Math.abs(ringArea(outer));
    const ob = obb(outer);
    if (!ob) return;
    const B = target(ob.c[0], ob.c[1]);
    // sit on the terrain: base at the lowest corner, height from the average
    let gMin = Infinity, gSum = 0;
    for (const [x, z] of outer) { const g = T(x, z); gMin = Math.min(gMin, g); gSum += g; }
    const gAvg = gSum / outer.length;
    const baseY = gMin - 0.4;
    B.yOff = baseY;
    const lift = gAvg - baseY;

    const rect = fpArea / Math.max(ob.area, 1e-6);
    const tall = b.lv >= 8;
    const facade = b.old ? pick(PAL.facadeOld, rnd()) : tall ? pick(PAL.facadeTall, rnd()) : pick(PAL.facade, rnd());
    let fcol = C(facade);
    if (b.c) { try { fcol = C(facade).lerp(C(b.c), 0.35); } catch { /* bad colour tag */ } }
    const h = b.h + lift, y0 = b.mh > 0 ? b.mh + lift : 0;

    let roof = 'flat';
    const r = rnd();
    const rs = b.rs;
    if (b.w) roof = 'dome';
    else if (rs) roof = /hip|pyramid/.test(rs) ? 'hip' : /gable|saltbox|gambrel|mansard/.test(rs) ? (rs === 'mansard' ? 'hip' : 'gable') : /dome|onion/.test(rs) ? 'dome' : 'flat';
    else if (b.t === 'roof' || b.t === 'carport' || b.t === 'industrial') roof = 'flat';
    else if (b.old) roof = rect > 0.6 ? (r < 0.7 ? 'hip' : 'gable') : 'tileflat';
    else if (b.lv <= 3 && rect > 0.78 && fpArea < 900) roof = r < 0.72 ? (r < 0.5 ? 'hip' : 'gable') : 'flat';
    else if (b.lv <= 6 && rect > 0.82 && fpArea < 1600) roof = r < 0.35 ? 'hip' : 'flat';
    if ((roof === 'hip' || roof === 'gable') && ob.W < 1.5) roof = 'tileflat';

    const tileCol = C(b.old ? pick(PAL.tileOld, rnd()) : pick(PAL.tile, rnd()));
    const style = Math.max(1, b.lv) + Math.min(rnd(), 0.999);
    const ind = b.t === 'industrial';
    const fort = b.t === 'fortress';
    if (ind) fcol = C(pick(PAL.industrial, rnd()));
    if (fort) { fcol = C(PAL.stone); roof = 'flat'; }
    const hasWin = b.h >= 2.4 && !ind && !fort && b.t !== 'roof' && b.t !== 'garage' && b.t !== 'carport';
    // parapet on flat roofs: walls rise above the roof, with an inner lip and cap
    let pp = !lite && roof === 'flat' && b.t !== 'roof' && (b.lv >= 2 || ind) && fpArea > 60 && outer.length <= 80 ? 0.7 + rnd() * 0.35 : 0;
    const inner = pp ? insetRing(outer, 0.32) : null;
    if (!inner) pp = 0;

    if (b.t !== 'roof' || h - y0 > 0.5) {
      for (let ri = 0; ri < b.poly.length; ri++) {
        const ring = b.poly[ri];
        const s = Math.sign(ringArea(ring)) * (ri > 0 ? -1 : 1);
        let u = rnd() * 3;
        for (let i = 0; i < ring.length; i++) {
          const [ax, az] = ring[i], [bx, bz] = ring[(i + 1) % ring.length];
          const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
          if (len < 0.05) continue;
          const hint: Vec3 = [(dz / len) * s, 0, (-dx / len) * s];
          const st = hasWin && len > 2.2 ? style : -1;
          // window coords measured from local ground so buried storeys don't shift the pattern
          const va = lift, top = h - lift;
          B.quad(
            [ax, y0, az], [bx, y0, bz], [bx, h + (ri === 0 ? pp : 0), bz], [ax, h + (ri === 0 ? pp : 0), az], fcol, hint,
            [u, y0 - va, top, st], [u + len, y0 - va, top, st], [u + len, h + pp - va, top, st], [u, h + pp - va, top, st]
          );
          u += len;
        }
      }
    }

    const P = (sa: number, sb: number, L: number, Wd: number, y: number): Vec3 => [ob.c[0] + ob.a[0] * sa * L + ob.b[0] * sb * Wd, y, ob.c[1] + ob.a[1] * sa * L + ob.b[1] * sb * Wd];
    if (roof === 'hip' || roof === 'gable') {
      const ov = b.old ? 0.55 : 0.4;
      const L = ob.L + ov, Wd = ob.W + ov;
      const rh = Math.min(Wd * (b.old ? 0.5 : 0.58), 6);
      const c = [ob.c[0], h, ob.c[1]];
      const hintOf = (...pts: Vec3[]): Vec3 => {
        const m = pts.reduce<Vec3>((s, p) => [s[0] + p[0] / pts.length, s[1] + p[1] / pts.length, s[2] + p[2] / pts.length], [0, 0, 0]);
        return [m[0] - c[0], m[1] - c[1] + 0.01, m[2] - c[2]];
      };
      const p00 = P(-1, -1, L, Wd, h), p10 = P(1, -1, L, Wd, h), p11 = P(1, 1, L, Wd, h), p01 = P(-1, 1, L, Wd, h);
      const rl = roof === 'hip' ? Math.max(L - Wd, 0) : L;
      const r0 = P(-1, 0, rl, 0, h + rh), r1 = P(1, 0, rl, 0, h + rh);
      const slope = Math.hypot(Wd, rh) / rh;
      const tf = (p: Vec3, dir: Pt): Fac => [(p[0] - c[0]) * dir[0] + (p[2] - c[2]) * dir[1], (p[1] - h) * slope, 0, -2];
      const A = ob.a, Bv = ob.b;
      B.quad(p01, p11, r1, r0, tileCol, hintOf(p01, p11, r1, r0), tf(p01, A), tf(p11, A), tf(r1, A), tf(r0, A));
      B.quad(p00, p10, r1, r0, tileCol, hintOf(p00, p10, r1, r0), tf(p00, A), tf(p10, A), tf(r1, A), tf(r0, A));
      if (roof === 'hip') {
        B.tri(p10, p11, r1, tileCol, hintOf(p10, p11, r1), tf(p10, Bv), tf(p11, Bv), tf(r1, Bv));
        B.tri(p00, p01, r0, tileCol, hintOf(p00, p01, r0), tf(p00, Bv), tf(p01, Bv), tf(r0, Bv));
      } else {
        B.tri(p10, p11, r1, fcol, hintOf(p10, p11, r1));
        B.tri(p00, p01, r0, fcol, hintOf(p00, p01, r0));
      }
    } else {
      const roofCol = roof === 'tileflat' ? tileCol : ind ? C(pick(PAL.industrialRoof, rnd())) : C(pick(PAL.flatRoof, rnd()));
      B.polygon(b.poly, h, roofCol);
      if (pp && inner) {
        const lip = roofCol.clone().multiplyScalar(0.9), cap = fcol.clone().lerp(C('#ffffff'), 0.25);
        const n = outer.length, sg = Math.sign(ringArea(outer));
        for (let i = 0; i < n; i++) {
          const o0 = outer[i], o1 = outer[(i + 1) % n], q0 = inner[i], q1 = inner[(i + 1) % n];
          const dx = q1[0] - q0[0], dz = q1[1] - q0[1];
          const inward: Vec3 = [-dz * sg, 0, dx * sg];
          B.quad([q0[0], h, q0[1]], [q1[0], h, q1[1]], [q1[0], h + pp, q1[1]], [q0[0], h + pp, q0[1]], lip, inward);
          B.quad([o0[0], h + pp, o0[1]], [o1[0], h + pp, o1[1]], [q1[0], h + pp, q1[1]], [q0[0], h + pp, q0[1]], cap, UP);
        }
      }
      // fortress towers: stone battlements around the top
      if (fort) {
        const ring = outer, n = ring.length;
        for (let i = 0; i < n; i++) {
          const [ax, az] = ring[i], [bx, bz] = ring[(i + 1) % n];
          const len = Math.hypot(bx - ax, bz - az), m = Math.max(1, Math.floor(len / 2.4));
          for (let k = 0; k < m; k++) {
            const tt = (k + 0.5) / m;
            B.box(ax + (bx - ax) * tt, az + (bz - az) * tt, h, 1.2, 1.2, 1.3, Math.atan2(bz - az, bx - ax), fcol, NO);
          }
        }
      }
      if (!lite && ind && fpArea > 500) {
        const ang = Math.atan2(ob.a[1], ob.a[0]);
        for (let off = -ob.W + 4; off < ob.W - 3; off += 7.5) {
          const x = ob.c[0] + ob.b[0] * off, z = ob.c[1] + ob.b[1] * off;
          if (pipPoly(x, z, b.poly)) B.box(x, z, h, ob.L * 1.5, 1.8, 0.55, ang, C('#c3d0dc'), NO);
        }
      }
      if (!lite && roof === 'flat' && fpArea > 90 && b.t !== 'roof' && b.lv >= 2) {
        const n = Math.min(6, 1 + Math.floor((fpArea / 220) * rnd() + rnd() * 2));
        const ang = Math.atan2(ob.a[1], ob.a[0]);
        for (let k = 0; k < n; k++) {
          const sx = 1.4 + rnd() * 3, sz = 1.4 + rnd() * 2.6;
          const x = ob.c[0] + ob.a[0] * (rnd() * 2 - 1) * ob.L * 0.75 + ob.b[0] * (rnd() * 2 - 1) * ob.W * 0.7;
          const z = ob.c[1] + ob.a[1] * (rnd() * 2 - 1) * ob.L * 0.75 + ob.b[1] * (rnd() * 2 - 1) * ob.W * 0.7;
          const ok = [[-1, -1], [1, -1], [1, 1], [-1, 1]].every(([i, j]) =>
            pipPoly(x + (Math.cos(ang) * i * sx - Math.sin(ang) * j * sz) * 0.6, z + (Math.sin(ang) * i * sx + Math.cos(ang) * j * sz) * 0.6, b.poly));
          if (!ok) continue;
          if (rnd() < 0.12) B.box(x, z, h, sx * 1.5, sz * 1.5, 0.45, ang, C(pick(PAL.roofGreen, rnd())), NO);
          else B.box(x, z, h, sx, sz, 1.0 + rnd() * 1.8, ang, C(pick(PAL.roofBits, rnd())), NO);
        }
        if (b.lv >= 5 && rnd() < 0.7) {
          const sx = Math.min(5, ob.L * 0.5), sz = Math.min(4, ob.W * 0.6);
          if (pipPoly(ob.c[0], ob.c[1], b.poly)) B.box(ob.c[0], ob.c[1], h, sx, sz, 2.6, ang, C(pick(PAL.flatRoof, rnd())).multiplyScalar(0.97), NO);
        }
      }
      if (roof === 'dome') {
        if (lite) emitDome({ b, ob, h, baseY });
        else domes.push({ b, ob, h, baseY });
      }
    }
  };
  if (!lite) for (const b of buildings) emitBuilding(b);

  yield 'buildings';
  // ---------------- backyard sheds & parked cars (fuller blocks; not in lite)
  const occupied = new PointHash(2.5);
  if (!lite) {
  const rsh = mulberry32(99);
  for (const b of buildings) {
    if (b.old || b.lv > 2 || b.t === 'industrial' || b.r[0].length > 24) continue;
    const fp = Math.abs(ringArea(b.poly[0]));
    if (fp > 220 || fp < 40 || rsh() > 0.38) continue;
    const ob = obb(b.poly[0]);
    if (!ob) continue;
    const side = rsh() < 0.5 ? -1 : 1, dist = ob.W + 2.6 + rsh() * 4;
    const x = ob.c[0] + ob.b[0] * dist * side + ob.a[0] * (rsh() - 0.5) * ob.L;
    const z = ob.c[1] + ob.b[1] * dist * side + ob.a[1] * (rsh() - 0.5) * ob.L;
    const sx = 2.4 + rsh() * 2, sz = 2 + rsh() * 1.2;
    if (!inside(x, z, 5) || bGrid.hit(x, z, Math.max(sx, sz) * 0.6 + 0.5) || roadGrid.near(x, z, Math.max(sx, sz) * 0.6 + 0.8) || blockGrid.hit(x, z)) continue;
    if (!occupied.tryAdd(x, z, 3.5)) continue;
    const B = chunk(x, z).build;
    B.yOff = T(x, z) - 0.3;
    const top = C(pick(PAL.shed, rsh()));
    B.box(x, z, 0, sx, sz, 2.3 + rsh() * 0.6, Math.atan2(ob.a[1], ob.a[0]), C(pick(PAL.facade, rsh())), NO, top);
  }
  const rpk = mulberry32(31337);
  const parkAt = (x: number, z: number, ang: number) => { if (inside(x, z, 4)) chunk(x, z).cars.push([x, z, ang, rpk()]); };
  // kerbside parking on residential streets
  for (const r of roadList) {
    if (!['residential', 'living_street', 'unclassified', 'tertiary'].includes(r.k)) continue;
    const off = r.w / 2 - 1.15;
    for (let i = 0; i < r.pts.length - 1; i++) {
      const [ax, az] = r.pts[i], [bx, bz] = r.pts[i + 1];
      const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
      if (len < 20) continue;
      const tx = dx / len, tz = dz / len;
      for (let t = 10; t < len - 10; t += 5.6)
        for (const sd of [-1, 1]) {
          if (rpk() > 0.2 * density) continue;
          const x = ax + tx * t - tz * off * sd, z = az + tz * t + tx * off * sd;
          if (bGrid.hit(x, z, 1)) continue;
          parkAt(x, z, Math.atan2(tz, tx));
        }
    }
  }
  // parking lots: rows of cars along the lot's long axis
  for (const a of areas) {
    if (a.k !== 'parking' || a.a < 150 || a.a > 60000) continue;
    const ob = obb(a.poly[0]);
    if (!ob) continue;
    const ang = Math.atan2(ob.b[1], ob.b[0]);
    for (let v = -ob.W + 2.6; v < ob.W - 2.4; v += 16)
      for (const row of [0, 5.2])
        for (let u = -ob.L + 1.4; u < ob.L - 1.3; u += 2.7) {
          if (rpk() > 0.62 * density) continue;
          const vv = v + row;
          const x = ob.c[0] + ob.a[0] * u + ob.b[0] * vv, z = ob.c[1] + ob.a[1] * u + ob.b[1] * vv;
          if (!pipPoly(x + ob.b[0] * 2.2, z + ob.b[1] * 2.2, a.poly) || !pipPoly(x - ob.b[0] * 2.2, z - ob.b[1] * 2.2, a.poly)) continue;
          if (bGrid.hit(x, z, 1.5)) continue;
          parkAt(x, z, ang);
        }
  }
  } // !lite

  // domes, minarets, crosses
  const hemi = new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2);
  const cyl = new THREE.CylinderGeometry(1, 1, 1, 14, 1, true);
  const cone = new THREE.ConeGeometry(1, 1, 14, 1, true);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const addCyl = (B: Builder, x: number, z: number, y: number, r: number, hgt: number, col: THREE.Color) => B.geometry(cyl, M.compose(V(x, y + hgt / 2, z), Q, V(r, hgt, r)), col);
  type Tower = (typeof towers)[number];
  function emitTower(t: Tower): void {
    const B = target(t.x, t.z);
    B.yOff = T(t.x, t.z) - 0.5;
    const body = t.h - 5;
    addCyl(B, t.x, t.z, 0, t.r, body, C(PAL.minaret));
    addCyl(B, t.x, t.z, body * 0.78, t.r * 1.45, 0.7, C(PAL.minaret).multiplyScalar(0.95));
    B.geometry(cone, M.compose(V(t.x, body + 2.5, t.z), Q, V(t.r * 1.05, 5, t.r * 1.05)), C(PAL.lead));
  }
  function emitDome({ b, ob, h, baseY }: (typeof domes)[number]): void {
    const B = target(ob.c[0], ob.c[1]);
    B.yOff = baseY;
    const rd = Math.min(Math.max(Math.min(ob.L, ob.W) * 0.62, 2.5), 13);
    addCyl(B, ob.c[0], ob.c[1], h, rd * 0.92, rd * 0.35, C(b.w === 'mosque' ? PAL.minaret : PAL.stone));
    B.geometry(hemi, M.compose(V(ob.c[0], h + rd * 0.35, ob.c[1]), Q, V(rd, rd * 0.85, rd)), C(PAL.dome));
    if (b.w === 'mosque' && !towers.some((t) => Math.hypot(t.x - ob.c[0], t.z - ob.c[1]) < 35)) {
      const p = [ob.c[0] + ob.a[0] * (ob.L + 2) + ob.b[0] * (ob.W - 1), ob.c[1] + ob.a[1] * (ob.L + 2) + ob.b[1] * (ob.W - 1)];
      const t = { x: p[0], z: p[1], r: 1.5, h: b.h + 24, m: 1 };
      if (lite) emitTower(t); // into the same chunk, built again whenever the chunk is
      else towers.push(t);
    }
  }
  if (!lite) for (const d of domes) emitDome(d);
  if (!lite) for (const t of towers) emitTower(t);
  type Cross = NonNullable<CityData['crosses']>[number];
  type Wall = CityData['walls'][number];
  function emitCross(cr: Cross): void {
    const B = target(cr.x, cr.z);
    B.yOff = T(cr.x, cr.z) - 0.5;
    const golden = /golden|злат/i.test(cr.name);
    const col = C(golden ? '#e8c35c' : '#f7f4ee');
    const h = cr.h, t = h * 0.09;
    B.box(cr.x, cr.z, 0, 14, 14, 3, 0, C(PAL.stone), NO);
    B.box(cr.x, cr.z, 3, t, t, h, 0, col, NO);
    B.box(cr.x, cr.z, 3 + h * 0.66, h * 0.46, t, t, 0, col, NO);
  }
  const crossesBuilt = (data.crosses || []).filter((cr) => !/Millennium|Милениум/.test(cr.name)); // lattice model in landmarks.ts
  if (!lite) for (const cr of crossesBuilt) emitCross(cr);

  // fortress walls (Kale)
  function emitWall(wl: Wall): void {
    const pts = toPts(wl.p);
    const col = C(PAL.stone);
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 0.1) continue;
      const ga = T(ax, az), gb = T(bx, bz);
      const B = target((ax + bx) / 2, (az + bz) / 2);
      B.yOff = Math.min(ga, gb) - 1;
      const wallH = wl.h + Math.abs(ga - gb) + 1, ang = Math.atan2(bz - az, bx - ax);
      B.box((ax + bx) / 2, (az + bz) / 2, 0, len + wl.w * 0.9, wl.w, wallH, ang, col, NO);
      // battlements: merlons along the wall top
      if (wl.w >= 2) {
        const n = Math.floor(len / 2.6);
        for (let k = 0; k < n; k++) {
          const t = (k + 0.5) / n;
          B.box(ax + (bx - ax) * t, az + (bz - az) * t, wallH, 1.3, wl.w + 0.1, 1.3, ang, col, NO);
        }
      }
    }
    for (const [x, z] of pts) {
      if (!inside(x, z)) continue;
      const B = target(x, z);
      B.yOff = T(x, z) - 1;
      B.box(x, z, 0, wl.w * 1.6, wl.w * 1.6, wl.h + 2.2, 0, col, NO);
    }
  }
  if (!lite) for (const wl of data.walls) emitWall(wl);

  yield 'cars';
  sliceT = performance.now();
  // ---------------- trees
  const addTree = (list: 'trees' | 'cyp', x: number, z: number, r: number, v: number) => chunk(x, z)[list].push([x, z, r, v]);
  const placeOk = (x: number, z: number, d: number) =>
    inside(x, z, 4) && !bGrid.hit(x, z, 1.2) && !blockGrid.hit(x, z) && !roadGrid.near(x, z, 0.4) && occupied.tryAdd(x, z, d);

  // fewer, larger trees in green areas far from the town (Kavadarci: the forests round the lake)
  const thin = opts.treeThin ? {
    ...opts.treeThin,
    cx: (opts.treeThin.ll[1] - data.meta.lon0) * data.meta.kx, cz: -(opts.treeThin.ll[0] - data.meta.lat0) * data.meta.ky,
  } : null;
  const thinKeep = (th: NonNullable<typeof thin>, x: number, z: number) => {
    const d = Math.hypot(x - th.cx, z - th.cz);
    if (d <= th.near) return 1;
    const t = Math.min(1, (d - th.near) / (th.far - th.near));
    return 1 + (th.min - 1) * t * t * (3 - 2 * t);
  };
  // a fixed number per position (leaves the random sequences, and so the trees near the town, as they were)
  const hash01 = (x: number, z: number) => {
    let h = Math.imul(Math.round(x * 8) | 0, 0x27d4eb2d) ^ Math.imul(Math.round(z * 8) | 0, 0x165667b1);
    h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h ^= h >>> 13;
    return (h >>> 0) / 4294967296;
  };
  if (!lite) {
  const rndT = mulberry32(12345);
  for (let i = 0; i < data.trees.length; i += 2) {
    const x = data.trees[i], z = data.trees[i + 1];
    if (inside(x, z, 3) && !bGrid.hit(x, z) && occupied.tryAdd(x, z, 3)) addTree('trees', x, z, 2.6 + rndT() * 1.6, rndT());
    if (due()) { yield 'trees'; sliceT = performance.now(); }
  }
  // Kavadarci: plane trees along the Луда Мара's promenades
  if (canal) for (const [x, z] of canalTrees(canal)) if (placeOk(x, z, 4)) addTree('trees', x, z, 2.6 + rndT() * 1.2, rndT());
  } // !lite
  // [spacing, probability, cypress share, radius min, radius span]
  const DENS: Record<string, [step: number, prob: number, cypress: number, rMin: number, rSpan: number]> = {
    park: [6.5, 0.86, 0.1, 2.8, 2.2], wood: [9.5, 0.92, 0.04, 4.2, 2.6], scrub: [12, 0.45, 0, 1.8, 1.6],
    grass: [10, 0.38, 0.05, 2.8, 2.0], cemetery: [7, 0.7, 0.5, 2.6, 1.5], fortress: [12, 0.28, 0.3, 2.8, 1.8],
    campus: [14, 0.22, 0.08, 2.8, 2.0], play: [12, 0.3, 0, 2.6, 1.6],
  };
  if (!lite) {
  for (const a of areas) {
    const d = DENS[a.k];
    if (!d) continue;
    if (a.k === 'grass' && a.a < 250) continue;
    const [step0, prob, cypressP, rMin, rSpan] = d;
    const step = step0 / Math.sqrt(density);
    const rr = mulberry32(Math.floor(a.a * 13) + a.poly[0].length);
    const xs = a.poly[0].map((p) => p[0]), zs = a.poly[0].map((p) => p[1]);
    const x0 = Math.max(Math.min(...xs), -halfW), x1 = Math.min(Math.max(...xs), halfW);
    const z0 = Math.max(Math.min(...zs), -halfH), z1 = Math.min(Math.max(...zs), halfH);
    const forest = a.k === 'wood';
    // walk scanline spans instead of testing every point against the polygon
    const cross: number[] = [];
    for (let z = z0 + rr() * step * 0.5; z < z1; z += step) {
      rowCrossings(a.poly, z, cross);
      for (let k = 0; k + 1 < cross.length; k += 2) {
        const sx0 = Math.max(cross[k], x0), sx1 = Math.min(cross[k + 1], x1);
        for (let x = sx0 + rr() * step * 0.5; x < sx1; x += step) {
          if (due()) { yield 'trees'; sliceT = performance.now(); }
          if (rr() > prob) continue;
          const px = Math.min(Math.max(x + (rr() - 0.5) * step * 0.9, cross[k] + 0.6), cross[k + 1] - 0.6);
          const pz = z + (rr() - 0.5) * step * 0.6;
          const isC = rr() < cypressP;
          let rad = isC ? 1.1 + rr() * 0.7 : rMin + rr() * rSpan;
          if (thin) { // far from the town: thinned out before the (costly) placement tests
            const keep = thinKeep(thin, px, pz);
            if (keep < 1) {
              if (hash01(px, pz) > keep) continue;
              rad *= Math.min(thin.grow, keep ** -0.25);
            }
          }
          if (opts.treeLine !== undefined) { // high mountains: bare pastures and rock above the tree line
            const over = T(px, pz) - opts.treeLine + 150;
            if (over > 0 && hash01(pz, px) * 150 < over) continue;
          }
          if (!placeOk(px, pz, isC ? 2.2 : rad * (forest ? 1.25 : 1.15))) continue;
          addTree(isC ? 'cyp' : 'trees', px, pz, rad, forest ? -rr() - 0.001 : rr());
        }
      }
    }
  }
  // street trees
  const rs = mulberry32(777);
  for (const r of roadList) {
    if (!(r.kind === 'minor' || r.kind === 'major' || r.kind === 'ped')) continue;
    const off = r.w / 2 + (r.kind === 'ped' ? 1.2 : 2.0);
    for (let i = 0; i < r.pts.length - 1; i++) {
      const [ax, az] = r.pts[i], [bx, bz] = r.pts[i + 1];
      const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
      if (len < 4) continue;
      const nx = -dz / len, nz = dx / len;
      for (let t = 4; t < len - 3; t += 8.5) {
        for (const sd of [-1, 1]) {
          if (rs() > (r.kind === 'major' ? 0.6 : 0.42) * density) continue;
          const px = ax + (dx / len) * t + nx * off * sd, pz = az + (dz / len) * t + nz * off * sd;
          const rad = 2.2 + rs() * 1.4;
          if (!inside(px, pz, 4) || bGrid.hit(px, pz, 1.6) || blockGrid.hit(px, pz) || roadGrid.near(px, pz, 0.2) || !occupied.tryAdd(px, pz, 5)) continue;
          addTree('trees', px, pz, rad, rs());
        }
      }
    }
  }
  // courtyard infill near buildings
  const greenGrid = new PolyGrid(40);
  for (const a of areas) if (!a.painted && ['wood', 'park', 'grass', 'scrub', 'cemetery', 'play', 'fortress'].includes(a.k)) greenGrid.add(a.poly, a);
  const paintedAt = (x: number, z: number) => paint[Math.round((z - terrain.z0) / terrain.cell) * terrain.nx + Math.round((x - terrain.x0) / terrain.cell)];
  const ri = mulberry32(4242);
  for (let x = -halfW + 6; x < halfW - 6; x += 7)
    for (let z = -halfH + 6; z < halfH - 6; z += 7) {
      if (due()) { yield 'trees'; sliceT = performance.now(); }
      if (ri() > 0.3 * density) continue;
      const px = x + (ri() - 0.5) * 6, pz = z + (ri() - 0.5) * 6;
      // only next to buildings: tested first, so open country (forest, the lake) skips the costly polygon tests
      if (paintedAt(px, pz) || !bGrid.hit(px, pz, 14)) continue;
      if (greenGrid.hit(px, pz) || bGrid.hit(px, pz, 2.2) || blockGrid.hit(px, pz) || roadGrid.near(px, pz, 2.2)) continue;
      const isC = ri() < 0.06;
      const rad = isC ? 1.1 + ri() * 0.5 : 2.3 + ri() * 1.8;
      if (occupied.tryAdd(px, pz, rad * 1.3)) addTree(isC ? 'cyp' : 'trees', px, pz, rad, ri());
    }
  } // !lite

  yield 'trees';
  // ---------------- pack per-chunk instance data
  const blobH = (r: number, sy: number) => sy * 0.95 + 1.6 + r * 0.3;
  const cypH = (_r: number, sy: number) => sy * 2.6 + 0.5;
  const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), sv = new THREE.Vector3(), pv = new THREE.Vector3(), ax = new THREE.Vector3(0, 1, 0);
  const col = new THREE.Color();
  const packTrees = (list: TreeRec[], cols: readonly string[], forestCols: readonly string[], hScale: (r: number, sy: number) => number): Packed => {
    const m = new Float32Array(list.length * 16), c = new Float32Array(list.length * 3);
    list.forEach(([x, z, r, v0], i) => {
      const forest = v0 < 0, v = Math.abs(v0);
      q.setFromAxisAngle(ax, v * 6.283);
      const sy = r * (0.85 + v * 0.2);
      mtx.compose(pv.set(x, T(x, z) + hScale(r, sy), z), q, sv.set(r, sy, r)).toArray(m, i * 16);
      const pal = forest ? forestCols : cols;
      col.set(pal[Math.floor(v * 97) % pal.length]).offsetHSL((v - 0.5) * 0.02, 0, (((v * 31) % 1) - 0.5) * 0.06).toArray(c, i * 3);
    });
    return { m, c, n: list.length };
  };
  // far trees: a ~30% subset drawn larger so canopies still read as continuous
  const farSubset = (list: TreeRec[]) => list.filter((t) => (Math.abs(t[3]) * 7.77) % 1 < 0.3).map(([x, z, r, v]): TreeRec => [x, z, r * 1.55, v]);
  const packSet = (list: TreeRec[], cols: readonly string[], fcols: readonly string[], hScale: (r: number, sy: number) => number): PackedSet | null => (list.length ? { hi: packTrees(list, cols, fcols, hScale), far: packTrees(farSubset(list), cols, fcols, hScale) } : null);
  const packCars = (list: CarRec[]): Packed | null => {
    if (!list.length) return null;
    const m = new Float32Array(list.length * 16), c = new Float32Array(list.length * 3);
    list.forEach(([x, z, ang, v], i) => {
      q.setFromAxisAngle(ax, -ang);
      mtx.compose(pv.set(x, T(x, z) + 1.0, z), q, sv.set(1, 1, 1)).toArray(m, i * 16);
      col.set(CAR_COLORS[Math.floor(v * CAR_COLORS.length)]).toArray(c, i * 3);
    });
    return { m, c, n: list.length };
  };
  const out: ChunkDesc[] = [];
  let treeCount = 0, carCount = 0;
  const stream = !!opts.stream;
  for (const [k, tm] of terrainChunks) {
    const c = chunks.get(k);
    const d: ChunkDesc = {
      k, rect: tm.rect, y: T((tm.rect[0] + tm.rect[2]) / 2, (tm.rect[1] + tm.rect[3]) / 2), terrainLo: tm.lo,
      // streaming: built on demand near the camera (and once for the far-ground bake)
      terrainHi: stream ? null : terrainHi(k), ground: stream ? null : buildGround(k),
      build: null, trees: null, forest: null, cyp: null, cars: null,
    };
    if (c) {
      if (!c.build.empty) d.build = c.build.build();
      d.trees = packSet(c.trees.filter((t) => t[3] >= 0), PAL.trees, PAL.forest, blobH);
      d.forest = packSet(c.trees.filter((t) => t[3] < 0), PAL.trees, PAL.forest, blobH);
      d.cyp = packSet(c.cyp, PAL.cypress, PAL.cypress, cypH);
      d.cars = packCars(c.cars);
      treeCount += c.trees.length + c.cyp.length;
      carCount += c.cars.length;
    }
    out.push(d);
    if (sliceMs > 0 && performance.now() - sliceT > sliceMs) { yield 'trees'; sliceT = performance.now(); } // still labelled trees: 'pack' ends it
  }
  // ---------------- lite (F-15 streaming): what each chunk holds, built on demand by detail(k)
  let detail: ((k: number) => ChunkDetail) | undefined;
  if (lite) {
    const push = <T,>(m: Map<number, T[]>, k: number, v: T) => { const l = m.get(k); if (l) l.push(v); else m.set(k, [v]); };
    const bBy = new Map<number, Building[]>(), tBy = new Map<number, Tower[]>(), cBy = new Map<number, Cross[]>(), wBy = new Map<number, Wall[]>();
    for (const b of buildings) { const p = b.poly[0][0]; if (p) push(bBy, chunkKey(p[0], p[1]), b); }
    for (const t of towers) push(tBy, chunkKey(t.x, t.z), t);
    for (const cr of crossesBuilt) push(cBy, chunkKey(cr.x, cr.z), cr);
    for (const wl of data.walls) if (wl.p.length >= 2) push(wBy, chunkKey(wl.p[0], wl.p[1]), wl);
    const oTrees = new Map<number, number[]>(); // OSM trees by chunk (index into data.trees)
    for (let i = 0; i < data.trees.length; i += 2) push(oTrees, chunkKey(data.trees[i], data.trees[i + 1]), i);
    const aBy = new Map<number, number[]>(); // green areas by the chunks their box reaches
    areas.forEach((a, ai) => {
      if (!DENS[a.k] || (a.k === 'grass' && a.a < 250)) return;
      const [x0, z0, x1, z1] = bbox(a.poly[0]);
      const k0 = chunkKey(x0, z0), k1 = chunkKey(x1, z1);
      for (let j = Math.floor(k0 / CX); j <= Math.floor(k1 / CX); j++) for (let i = k0 % CX; i <= k1 % CX; i++) push(aBy, j * CX + i, ai);
    });
    const sBy = new Map<number, [RoadInfo, number][]>(); // street-tree road segments by the chunk of their midpoint
    for (const r of roadList) {
      if (!(r.kind === 'minor' || r.kind === 'major' || r.kind === 'ped')) continue;
      for (let i = 0; i < r.pts.length - 1; i++) push(sBy, chunkKey((r.pts[i][0] + r.pts[i + 1][0]) / 2, (r.pts[i][1] + r.pts[i + 1][1]) / 2), [r, i]);
    }
    const treesOf = (k: number): { trees: TreeRec[]; cyp: TreeRec[] } => {
      const i = k % CX, j = Math.floor(k / CX);
      const rx0 = -halfW + i * chunkSize, rz0 = -halfH + j * chunkSize, rx1 = Math.min(rx0 + chunkSize, halfW), rz1 = Math.min(rz0 + chunkSize, halfH);
      const res = { trees: [] as TreeRec[], cyp: [] as TreeRec[] };
      const occ = new PointHash(2.5);
      const ok = (x: number, z: number, d: number) => inside(x, z, 4) && !bGrid.hit(x, z, 1.2) && !blockGrid.hit(x, z) && !roadGrid.near(x, z, 0.4) && occ.tryAdd(x, z, d);
      const rT = mulberry32(k * 2654435761 + 12345);
      for (const ti of oTrees.get(k) ?? []) {
        const x = data.trees[ti], z = data.trees[ti + 1];
        if (rT() > density + 0.25) continue;
        if (inside(x, z, 3) && !bGrid.hit(x, z) && occ.tryAdd(x, z, 3)) res.trees.push([x, z, 2.6 + rT() * 1.6, rT()]);
      }
      for (const ai of aBy.get(k) ?? []) {
        const a = areas[ai], [step0, prob, cypressP, rMin, rSpan] = DENS[a.k];
        const step = step0 / Math.sqrt(density);
        const rr = mulberry32(k * 92821 + ai * 7919 + 1);
        const forest = a.k === 'wood';
        const cross: number[] = [];
        for (let z = rz0 + rr() * step * 0.5; z < rz1; z += step) {
          rowCrossings(a.poly, z, cross);
          for (let s = 0; s + 1 < cross.length; s += 2) {
            const sx0 = Math.max(cross[s], rx0), sx1 = Math.min(cross[s + 1], rx1);
            if (sx1 <= sx0) continue;
            // on the chunk's own grid (the same spots whichever chunk is built first)
            for (let x = rx0 + Math.ceil((sx0 - rx0) / step) * step + rr() * step * 0.5; x < sx1; x += step) {
              if (rr() > prob) continue;
              const px = Math.min(Math.max(x + (rr() - 0.5) * step * 0.9, cross[s] + 0.6), cross[s + 1] - 0.6);
              const pz = z + (rr() - 0.5) * step * 0.6;
              const isC = rr() < cypressP;
              let rad = (isC ? 1.1 + rr() * 0.7 : rMin + rr() * rSpan) * 1.15; // fewer, a little larger
              if (thin) {
                const keep = thinKeep(thin, px, pz);
                if (keep < 1) {
                  if (hash01(px, pz) > keep) continue;
                  rad *= Math.min(thin.grow, keep ** -0.25);
                }
              }
              if (opts.treeLine !== undefined) {
                const over = T(px, pz) - opts.treeLine + 150;
                if (over > 0 && hash01(pz, px) * 150 < over) continue;
              }
              if (!ok(px, pz, isC ? 2.2 : rad * (forest ? 1.25 : 1.15))) continue;
              (isC ? res.cyp : res.trees).push([px, pz, rad, forest ? -rr() - 0.001 : rr()]);
            }
          }
        }
      }
      const rs2 = mulberry32(k * 40503 + 777);
      for (const [r, si] of sBy.get(k) ?? []) {
        const off = r.w / 2 + (r.kind === 'ped' ? 1.2 : 2.0);
        const [ax, az] = r.pts[si], [bx, bz] = r.pts[si + 1];
        const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
        if (len < 4) continue;
        const nx = -dz / len, nz = dx / len;
        for (let t = 4; t < len - 3; t += 8.5)
          for (const sd of [-1, 1]) {
            if (rs2() > (r.kind === 'major' ? 0.6 : 0.42) * density) continue;
            const px = ax + (dx / len) * t + nx * off * sd, pz = az + (dz / len) * t + nz * off * sd;
            const rad = 2.2 + rs2() * 1.4;
            if (!inside(px, pz, 4) || bGrid.hit(px, pz, 1.6) || blockGrid.hit(px, pz) || roadGrid.near(px, pz, 0.2) || !occ.tryAdd(px, pz, 5)) continue;
            res.trees.push([px, pz, rad, rs2()]);
          }
      }
      return res;
    };
    detail = (k: number): ChunkDetail => {
      const B = (liteB = new Builder(true));
      try {
        for (const b of bBy.get(k) ?? []) emitBuilding(b);
        for (const t of tBy.get(k) ?? []) emitTower(t);
        for (const cr of cBy.get(k) ?? []) emitCross(cr);
        for (const wl of wBy.get(k) ?? []) emitWall(wl);
      } finally { liteB = null; }
      const tr = treesOf(k);
      const one = (list: TreeRec[], cols: readonly string[], fcols: readonly string[], hs: (r: number, sy: number) => number) => (list.length ? packTrees(list, cols, fcols, hs) : null);
      return {
        build: B.empty ? null : B.build(),
        trees: one(tr.trees.filter((t) => t[3] >= 0), PAL.trees, PAL.forest, blobH),
        forest: one(tr.trees.filter((t) => t[3] < 0), PAL.trees, PAL.forest, blobH),
        cyp: one(tr.cyp, PAL.cypress, PAL.cypress, cypH),
      };
    };
  }
  yield 'pack';
  return {
    chunks: out,
    skirt: skirt.build(),
    roadList: roadList.map((r) => ({ k: r.k, w: r.w, b: r.b, kind: r.kind, pts: r.pts })),
    stats: { buildings: buildings.length, trees: treeCount, parked: carCount, roads: roadList.length, chunks: terrainChunks.size },
    lazy: { terrainHi, ground: buildGround, detail },
    lite,
    vine: !!farm,
    vineShare: opts.vineShare ?? 0.52,
    rice: opts.rice ?? null,
  };
}

/** Farmland raster (1 = farmland) on the terrain's vertices; see computeCitySteps. */
function farmMask(terrain: Terrain, paint: Uint8Array, buildings: { poly: Poly }[], top: number): Uint8Array {
  const { nx, nz, cell } = terrain;
  // buildings' bounding boxes on the grid, then a summed-area table for counts in a window
  const b = new Uint8Array(nx * nz);
  for (const bd of buildings) {
    const [x0, z0, x1, z1] = bbox(bd.poly[0]);
    const i0 = Math.max(0, Math.round((x0 - terrain.x0) / cell)), i1 = Math.min(nx - 1, Math.round((x1 - terrain.x0) / cell));
    const j0 = Math.max(0, Math.round((z0 - terrain.z0) / cell)), j1 = Math.min(nz - 1, Math.round((z1 - terrain.z0) / cell));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) b[j * nx + i] = 1;
  }
  const W = nx + 1, sat = new Int32Array(W * (nz + 1));
  for (let j = 0; j < nz; j++) {
    let row = 0;
    for (let i = 0; i < nx; i++) { row += b[j * nx + i]; sat[(j + 1) * W + i + 1] = sat[j * W + i + 1] + row; }
  }
  const count = (i: number, j: number, r: number) => {
    const a0 = Math.max(0, i - r), a1 = Math.min(nx, i + r + 1), b0 = Math.max(0, j - r), b1 = Math.min(nz, j + r + 1);
    return sat[b1 * W + a1] - sat[b0 * W + a1] - sat[b1 * W + a0] + sat[b0 * W + a0];
  };
  // smooth value noise (a cell of ~600 m) to leave some land wild and vary the upper limit
  const hash = (i: number, j: number) => {
    let h = Math.imul(i | 0, 0x27d4eb2d) ^ Math.imul(j | 0, 0x165667b1);
    h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h ^= h >>> 13;
    return (h >>> 0) / 4294967296;
  };
  const noise = (x: number, z: number) => {
    const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j, sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
    const a = hash(i, j), bb = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1);
    return a + (bb - a) * sx + (c - a) * sz + (a - bb - c + d) * sx * sz;
  };
  const out = new Uint8Array(nx * nz);
  for (let j = 1; j < nz - 1; j++)
    for (let i = 1; i < nx - 1; i++) {
      const k = j * nx + i;
      if (paint[k]) continue;
      const y = terrain.h[k];
      const n = noise(i * cell / 600, j * cell / 600);
      if (y > top + (n - 0.5) * 120) continue;
      const dx = terrain.h[k + 1] - terrain.h[k - 1], dz = terrain.h[k + nx] - terrain.h[k - nx];
      const ny = (2 * cell) / Math.hypot(dx, dz, 2 * cell);
      if (ny < 0.955) continue; // steeper than ~17°: ravines and scrub
      if (noise(i * cell / 350 + 50, j * cell / 350) < 0.2) continue; // wild patches
      if (count(i, j, 1) || count(i, j, 5) >= 6) continue; // next to a building, or in a village / the town
      out[k] = 1;
    }
  return out;
}

// Phase 2 (main thread): typed arrays → meshes, materials and LOD switching
export function assembleCity(desc: CityDesc, opts: CityOptions) {
  const { clippingPlanes } = opts;
  const group = new THREE.Group();
  const groundMat = new THREE.MeshLambertMaterial({ vertexColors: true, clippingPlanes });
  groundMat.onBeforeCompile = (sh) => groundShader(sh, true, desc.vine, desc.vineShare, desc.rice);
  groundMat.customProgramCacheKey = () => (desc.vine ? (desc.rice ? 'ground-water-vine-rice-v1' : 'ground-water-vine-v1') : 'ground-water-v5');

  const facadeMat = facadeMaterial(clippingPlanes);
  const treeMat = toonFoliage(clippingPlanes);
  const carMat = new THREE.MeshLambertMaterial({ clippingPlanes });
  // tree geometry per detail level
  const lobes = [[0, 0, 0, 1], [0.55, -0.1, 0.25, 0.68], [-0.5, -0.05, -0.3, 0.7], [0.05, 0.45, -0.15, 0.66], [-0.2, -0.15, 0.55, 0.6]];
  const blobHi = mergeGeometries(lobes.map(([x, y, z, s]) => new THREE.IcosahedronGeometry(s, 1).translate(x, y, z)));
  const blobMid = mergeGeometries(lobes.slice(0, 3).map(([x, y, z, s]) => new THREE.IcosahedronGeometry(s * 1.08, 1).translate(x, y, z)));
  const blobLo = mergeGeometries([new THREE.IcosahedronGeometry(1.12, 0), new THREE.IcosahedronGeometry(0.7, 0).translate(0.1, 0.5, 0)]);
  const blobFar = new THREE.IcosahedronGeometry(1.15, 0);
  const cypHi = mergeGeometries([new THREE.IcosahedronGeometry(1, 1).scale(1, 2.6, 1), new THREE.IcosahedronGeometry(0.7, 1).scale(1, 2.0, 1).translate(0, 1.9, 0)]);
  const cypLo = new THREE.IcosahedronGeometry(1, 0).scale(1, 3.0, 1);
  // cypresses stay green through the seasons (other trees have no aEvergreen: reads as 0)
  for (const g of [cypHi, cypLo]) g.setAttribute('aEvergreen', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(1), 1));
  const carGeo = carGeometry();

  const inst = (geo: THREE.BufferGeometry, mat: THREE.Material, pk: Packed) => {
    const mesh = new THREE.InstancedMesh(geo, mat, 0);
    mesh.count = pk.n;
    mesh.instanceMatrix = new THREE.InstancedBufferAttribute(pk.m, 16);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(pk.c, 3);
    mesh.computeBoundingSphere();
    mesh.instanceMatrix.onUpload(dropArray);
    mesh.instanceColor.onUpload(dropArray);
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  };
  // another detail level reusing the same per-instance GPU buffers
  const share = (src: THREE.InstancedMesh, geo: THREE.BufferGeometry, mat: THREE.Material) => {
    const m = new THREE.InstancedMesh(geo, mat, 0);
    m.count = src.count;
    m.instanceMatrix = src.instanceMatrix;
    m.instanceColor = src.instanceColor;
    m.boundingSphere = src.boundingSphere;
    m.castShadow = m.receiveShadow = true;
    return m;
  };

  const lodChunks: LodChunk[] = [];
  // lite (F-15 streaming): a chunk's buildings and trees made on demand; two tree levels sharing one instance buffer
  const plainLo = desc.lite ? new THREE.MeshLambertMaterial({ color: C(PAL.ground).lerp(C(PAL.hill), 0.5), clippingPlanes }) : null;
  const detailOps: DetailOps | null = desc.lite && desc.lazy.detail ? {
    plain: plainLo!,
    make(L: LodChunk): number {
      const d = desc.lazy.detail!(L.k);
      let bytes = 0;
      const objs: THREE.Object3D[] = [];
      if (d.build) {
        for (const a of Object.values(d.build.a)) bytes += a.byteLength;
        const m = new THREE.Mesh(geoFromData(d.build), facadeMat);
        m.castShadow = m.receiveShadow = true;
        objs.push(m);
      }
      const sets: [Packed | null, THREE.BufferGeometry, THREE.BufferGeometry][] = [[d.trees, blobMid, blobLo], [d.forest, blobMid, blobLo], [d.cyp, cypHi, cypLo]];
      for (const [pk, hiGeo, loGeo] of sets) {
        if (!pk) continue;
        bytes += pk.m.byteLength + pk.c.byteLength;
        const hi = inst(hiGeo, treeMat, pk);
        L.hi.push(hi);
        L.lo.push(share(hi, loGeo, treeMat));
      }
      for (const m of [...objs, ...L.hi, ...L.lo]) group.add(m);
      L.det = objs;
      return bytes;
    },
    drop(L: LodChunk): void {
      for (const m of L.det ?? []) { m.removeFromParent(); (m as THREE.Mesh).geometry.dispose(); }
      for (const m of L.hi) { m.removeFromParent(); m.dispose(); }
      for (const m of L.lo) m.removeFromParent(); // shares the buffers of its hi twin
      L.det = null; L.hi = []; L.lo = [];
    },
  } : null;
  for (const d of desc.chunks) {
    // (mesh creation order matters: three.js breaks depth ties by object id)
    const L: LodChunk = { k: d.k, rect: d.rect, y: d.y, terrainHi: d.terrainHi ? new THREE.Mesh(geoFromData(d.terrainHi), groundMat) : null, terrainLo: new THREE.Mesh(geoFromData(d.terrainLo), plainLo ?? groundMat), ground: null, tex: null, hi: [], lo: [], far: [], det: null, bytes: [0, 0, 0], texRes: 0 };
    if (L.terrainHi) { L.terrainHi.receiveShadow = true; group.add(L.terrainHi); }
    L.terrainLo.receiveShadow = true;
    L.terrainLo.visible = false;
    group.add(L.terrainLo);
    if (d.ground) {
      L.ground = new THREE.Mesh(geoFromData(d.ground), groundMat);
      L.ground.receiveShadow = true;
      group.add(L.ground);
    }
    if (d.build) {
      const m = new THREE.Mesh(geoFromData(d.build), facadeMat);
      m.castShadow = m.receiveShadow = true;
      group.add(m);
    }
    const sets: [PackedSet | null, THREE.BufferGeometry, THREE.BufferGeometry, THREE.BufferGeometry, THREE.Material][] = [
      [d.trees, blobHi, blobLo, blobFar, treeMat], [d.forest, blobMid, blobLo, blobFar, treeMat], [d.cyp, cypHi, cypLo, cypLo, treeMat],
    ];
    for (const [set, hiGeo, loGeo, farGeo, mat] of sets) {
      if (!set) continue;
      const hi = inst(hiGeo, mat, set.hi);
      L.hi.push(hi);
      L.lo.push(share(hi, loGeo, mat));
      if (set.far.n) L.far.push(inst(farGeo, mat, set.far));
    }
    if (d.cars) {
      const m = inst(carGeo, carMat, d.cars);
      m.castShadow = false;
      L.hi.push(m);
    }
    for (const m of [...L.hi, ...L.lo, ...L.far]) group.add(m);
    lodChunks.push(L);
  }
  const skirt = new THREE.Mesh(geoFromData(desc.skirt), new THREE.MeshLambertMaterial({ vertexColors: true }));
  group.add(skirt);

  // the clipping can change later (F-15 streaming: a neighbour map is clipped to outside the current one)
  const clip = { planes: clippingPlanes, inter: false };
  const mats: THREE.Material[] = [groundMat, facadeMat, treeMat, carMat, ...(plainLo ? [plainLo] : [])];
  const lod = makeLOD(lodChunks, group, clip, groundMat, desc.lazy, !!opts.stream || desc.lite, desc.vine, desc.vineShare, desc.rice, detailOps);
  // Object.assign keeps lod's getters live (a spread would copy their values once)
  return Object.assign(lod, {
    group, skirt, roadList: desc.roadList, stats: desc.stats,
    /** new clipping planes for all of the city's materials; `inter`: clipped only where inside all of them (to
     *  outside a rectangle) */
    setClip(planes: THREE.Plane[], inter: boolean): void {
      clip.planes = planes; clip.inter = inter;
      for (const m of [...mats, ...lod.farMaterials()]) { m.clippingPlanes = planes; m.clipIntersection = inter; m.needsUpdate = true; }
    },
  });
}

// LOD switching, far-ground baking and (memory saver) streaming of the detailed ground.
// Kept outside computeCitySteps so its closures only pin what streaming needs
// (desc.lazy: terrain, paint raster, area triangles, road strips), not the build-time data.
interface LodChunk {
  k: number;
  rect: Box;
  /** ground height at the chunk centre */
  y: number;
  /** detailed terrain + draped ground; null while not built (streaming) */
  terrainHi: THREE.Mesh | null;
  terrainLo: THREE.Mesh;
  ground: THREE.Mesh | null;
  /** baked far-ground texture */
  tex: THREE.WebGLRenderTarget | null;
  hi: THREE.InstancedMesh[];
  lo: THREE.InstancedMesh[];
  far: THREE.InstancedMesh[];
  /** lite: the chunk's buildings (made on demand; its trees are in hi / lo), null while not made */
  det: THREE.Object3D[] | null;
  /** lite: bytes held by [detailed ground, buildings and trees, far-ground texture] */
  bytes: [number, number, number];
  /** lite: the far-ground texture's size (small further out, baked again larger when the plane comes near) */
  texRes: number;
}
/** lite (F-15 streaming): makes / drops a chunk's buildings and trees; `plain`: the coarse terrain's material
 *  before its far-ground texture is baked */
interface DetailOps { make(L: LodChunk): number; drop(L: LodChunk): void; plain: THREE.Material }

export type City = ReturnType<typeof assembleCity>;

const geoBytes = (d: GeoData | null): number => (d ? Object.values(d.a).reduce((s, a) => s + a.byteLength, 0) + (d.index?.byteLength ?? 0) : 0);

function makeLOD(lodChunks: LodChunk[], group: THREE.Group, clip: { planes: THREE.Plane[] | undefined; inter: boolean }, groundMat: THREE.Material, lazy: CityDesc['lazy'], streamAtStart: boolean, vine: boolean, vineShare: number, rice: [number, number] | null, detailOps: DetailOps | null = null) {
  let stream = streamAtStart;
  // build / drop one chunk's detailed terrain and draped ground
  function buildHi(L: LodChunk): void {
    const th = lazy.terrainHi(L.k);
    L.terrainHi = new THREE.Mesh(geoFromData(th), groundMat);
    L.terrainHi.receiveShadow = true;
    group.add(L.terrainHi);
    const g = lazy.ground(L.k);
    if (g) {
      L.ground = new THREE.Mesh(geoFromData(g), groundMat);
      L.ground.receiveShadow = true;
      group.add(L.ground);
    }
    L.bytes[0] = geoBytes(th) + geoBytes(g);
  }
  function dropHi(L: LodChunk): void {
    for (const m of [L.terrainHi, L.ground]) if (m) { m.removeFromParent(); m.geometry.dispose(); }
    L.terrainHi = L.ground = null;
    L.bytes[0] = 0;
  }
  /** the draped ground covers the whole chunk in one colour (a chunk of open water) */
  function oneColour(g: THREE.BufferGeometry, rect: Box): boolean {
    const c = g.getAttribute('color') as THREE.BufferAttribute | undefined, p = g.getAttribute('position') as THREE.BufferAttribute;
    if (!c || !c.count) return false;
    const r = c.getX(0), gg = c.getY(0), b = c.getZ(0);
    for (let i = 1; i < c.count; i++) if (Math.abs(c.getX(i) - r) + Math.abs(c.getY(i) - gg) + Math.abs(c.getZ(i) - b) > 1e-4) return false;
    let a2 = 0; // its area (not indexed: one triangle per three vertices; layers never overlap in one colour)
    for (let i = 0; i + 2 < p.count; i += 3) a2 += Math.abs((p.getX(i + 1) - p.getX(i)) * (p.getZ(i + 2) - p.getZ(i)) - (p.getX(i + 2) - p.getX(i)) * (p.getZ(i + 1) - p.getZ(i)));
    return a2 / 2 >= (rect[2] - rect[0]) * (rect[3] - rect[1]) * 0.995;
  }
  interface BakeTools { renderer: THREE.WebGLRenderer; res: number; sparseVerts: number; bakeScene: THREE.Scene; cam: THREE.OrthographicCamera; bigs: Map<number, THREE.WebGLRenderTarget>; copyMat: THREE.ShaderMaterial; qScene: THREE.Scene; qCam: THREE.Camera }
  function bakeTools(renderer: THREE.WebGLRenderer, res: number, sparseVerts: number): BakeTools {
    const bakeScene = new THREE.Scene();
    bakeScene.overrideMaterial = new THREE.MeshBasicMaterial({ vertexColors: true });
    const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 6000);
    cam.up.set(0, 0, -1);
    const copyMat = new THREE.ShaderMaterial({
      uniforms: { t: { value: null as THREE.Texture | null } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: 'uniform sampler2D t; varying vec2 vUv; void main() { gl_FragColor = texture2D(t, vUv);\n#include <colorspace_fragment>\n}',
      depthTest: false, depthWrite: false,
    });
    const qScene = new THREE.Scene();
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), copyMat);
    quad.frustumCulled = false;
    qScene.add(quad);
    // one shared multisampled 2x target per size, box-downsampled into each chunk texture
    return { renderer, res, sparseVerts, bakeScene, cam, bigs: new Map(), copyMat, qScene, qCam: new THREE.Camera() };
  }
  function freeTools(t: BakeTools): void {
    for (const b of t.bigs.values()) b.dispose();
    t.bigs.clear();
    t.copyMat.dispose();
  }
  function bakeOne(t: BakeTools, L: LodChunk, res = t.res): void {
    const { renderer, sparseVerts, bakeScene, cam, bigs, copyMat, qScene, qCam } = t;
    const bigFor = (r: number) => {
      let b = bigs.get(r);
      if (!b) { b = new THREE.WebGLRenderTarget(r * 2, r * 2, { samples: 4 }); b.texture.colorSpace = THREE.SRGBColorSpace; bigs.set(r, b); }
      return b;
    };
    const [x0, z0, x1, z1] = L.rect;
    const temp = !L.terrainHi; // streaming: build it just for the bake
    if (temp) buildHi(L);
    const hiMesh = L.terrainHi!;
    const sparse = sparseVerts > 0 && (L.ground?.geometry.attributes.position?.count ?? 0) < sparseVerts;
    // one colour everywhere (open water: Ohrid's lake): a tiny texture holds it as well
    const r = sparseVerts > 0 && L.ground && oneColour(L.ground.geometry, L.rect) ? 16 : sparse ? res / 2 : res, big = bigFor(r);
    copyMat.uniforms.t.value = big.texture;
    const rt = new THREE.WebGLRenderTarget(r, r, { depthBuffer: false });
    rt.texture.colorSpace = THREE.SRGBColorSpace;
    rt.texture.generateMipmaps = true;
    rt.texture.minFilter = THREE.LinearMipmapLinearFilter;
    rt.texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    cam.left = -(x1 - x0) / 2; cam.right = (x1 - x0) / 2; cam.top = (z1 - z0) / 2; cam.bottom = -(z1 - z0) / 2;
    cam.position.set(cx, 3000, cz);
    cam.lookAt(cx, 0, cz);
    cam.updateProjectionMatrix();
    bakeScene.add(hiMesh);
    if (L.ground) bakeScene.add(L.ground);
    const hv = hiMesh.visible, gv = L.ground ? L.ground.visible : false;
    hiMesh.visible = true;
    if (L.ground) L.ground.visible = true;
    renderer.setRenderTarget(big);
    renderer.setClearColor(PAL.ground, 1);
    renderer.clear();
    renderer.render(bakeScene, cam);
    renderer.setRenderTarget(rt);
    renderer.render(qScene, qCam);
    hiMesh.visible = hv;
    if (L.ground) L.ground.visible = gv;
    group.add(hiMesh);
    if (L.ground) group.add(L.ground);
    if (temp) dropHi(L);
    L.tex = rt;
    L.texRes = res;
    L.bytes[2] = Math.round(r * r * 4 * 1.34);
    const far = new THREE.MeshLambertMaterial({ map: rt.texture, clippingPlanes: clip.planes });
    if (clip.inter) far.clipIntersection = true;
    far.onBeforeCompile = (sh) => groundShader(sh, false, vine, vineShare, rice);
    far.customProgramCacheKey = () => (vine ? (rice ? 'ground-far-vine-rice-v1' : 'ground-far-vine-v1') : 'ground-far-v2');
    L.terrainLo.material = far;
  }
  /** lite: frees a chunk's far-ground texture (the coarse terrain goes back to one plain colour) */
  function dropTex(L: LodChunk): void {
    if (!L.tex || !detailOps) return;
    (L.terrainLo.material as THREE.Material).dispose();
    L.terrainLo.material = detailOps.plain;
    L.tex.dispose();
    L.tex = null;
    L.bytes[2] = 0;
  }
  // Bake each chunk's draped ground (land use + roads) into a texture for the
  // coarse far-away terrain, so distant chunks cost a few thousand triangles.
  // `sparseVerts` > 0: chunks whose draped ground has fewer vertices than that (bare hills: land cover
  // only, no streets) get a texture of half the size, a quarter of the memory
  function bakeGround(renderer: THREE.WebGLRenderer, res = 512, sparseVerts = 0): void {
    const prevTarget = renderer.getRenderTarget();
    const t = bakeTools(renderer, res, sparseVerts);
    for (const L of lodChunks) bakeOne(t, L);
    freeTools(t);
    renderer.setRenderTarget(prevTarget);
    renderer.setClearColor(0x000000, 0);
  }

  const tmp = new THREE.Vector3();
  const LOD0 = { treesHi: 1250, treesLo: 3600, ground: 4300 };
  const LOD = { ...LOD0 };
  function setLODScale(k: number): void { for (const key of Object.keys(LOD0) as (keyof typeof LOD0)[]) LOD[key] = LOD0[key] * k; }
  // streaming queue: chunks that need their detailed ground, nearest first
  const want: { L: LodChunk; d: number }[] = [];
  let pending = false;

  // ---------------- lite (F-15 streaming): everything per chunk on demand, within a memory budget
  /** radii (m), work per frame (ms), budget (bytes of geometry and textures) */
  const LITE = { detail: 6000, tex: 20000, work: 6, budget: 900e6 };
  let liteScale = 1, liteTools: BakeTools | null = null, liteBytes = 0;
  const liteQ: { L: LodChunk; d: number; job: 0 | 1 | 2 }[] = [];
  /** the longest single job of each kind so far, ms: [detailed ground, buildings and trees, far-ground texture] */
  const jobMax = [0, 0, 0];
  const fwd = new THREE.Vector3();
  function liteUpdate(camera: THREE.Camera): void {
    const ops = detailOps!;
    const p = camera.position;
    camera.getWorldDirection(fwd);
    const fl = Math.hypot(fwd.x, fwd.z) || 1, fx = fwd.x / fl, fz = fwd.z / fl;
    const Rd = LITE.detail * liteScale, Rt = LITE.tex * liteScale, Rg = Math.min(LOD.ground * liteScale, Rd);
    liteQ.length = 0;
    let bytes = 0;
    for (const L of lodChunks) {
      const [x0, z0, x1, z1] = L.rect;
      tmp.set(Math.min(Math.max(p.x, x0), x1), L.y, Math.min(Math.max(p.z, z0), z1));
      const d = p.distanceTo(tmp);
      // ahead counts as nearer, behind as further (straight ahead ×0.6, straight behind ×1.4)
      const cx = (x0 + x1) / 2 - p.x, cz = (z0 + z1) / 2 - p.z, h = Math.hypot(cx, cz) || 1;
      const de = d * (1 - (0.4 * (cx * fx + cz * fz)) / h);
      if (!L.det && de < Rd) liteQ.push({ L, d: de, job: 1 });
      else if (L.det && de > Rd * 1.25) { ops.drop(L); L.bytes[1] = 0; }
      if (!L.terrainHi && de < Rg) liteQ.push({ L, d: de, job: 0 });
      else if (L.terrainHi && de > Rg * 1.25) dropHi(L);
      // far-ground textures: full size within ~1.5 × the buildings' radius, a sixteenth of the memory beyond
      // (baked again larger when the plane comes near: a texture shows where there is no detailed ground)
      const near = de < Rd * 1.5, res = liteTools ? (near ? liteTools.res : liteTools.res / 4) : 0;
      if (liteTools && de < Rt && (!L.tex || (near && L.texRes < res))) liteQ.push({ L, d: de * 0.7, job: 2 }); // the far view is what shows first
      else if (L.tex && (de > Rt * 1.25 || (L.texRes > res && de > Rd * 2.2))) dropTex(L);
      const lvl = d < LOD.treesHi ? 0 : 1;
      for (const m of L.hi) m.visible = lvl === 0;
      for (const m of L.lo) m.visible = lvl === 1;
      if (L.terrainHi) L.terrainHi.visible = true;
      if (L.ground) L.ground.visible = true;
      L.terrainLo.visible = !L.terrainHi;
      bytes += L.bytes[0] + L.bytes[1] + L.bytes[2];
    }
    liteQ.sort((a, b) => a.d - b.d);
    const t0 = performance.now();
    let done = 0;
    const prevTarget = liteTools ? liteTools.renderer.getRenderTarget() : null;
    for (const { L, d, job } of liteQ) {
      const tj = performance.now();
      if (done > 0 && tj - t0 > LITE.work) break;
      const before = L.bytes[job];
      if (job === 0) { if (!L.terrainHi) { buildHi(L); L.terrainLo.visible = false; } }
      else if (job === 1) L.bytes[1] = ops.make(L);
      else {
        const res = d / 0.7 < LITE.detail * liteScale * 1.5 ? liteTools!.res : liteTools!.res / 4;
        if (L.tex) dropTex(L);
        bakeOne(liteTools!, L, res);
      }
      bytes += L.bytes[job] - before;
      jobMax[job] = Math.max(jobMax[job], performance.now() - tj);
      done++;
    }
    if (liteTools && liteQ.some((q, i) => i < done && q.job === 2)) {
      liteTools.renderer.setRenderTarget(prevTarget);
      liteTools.renderer.setClearColor(0x000000, 0);
    }
    pending = done < liteQ.length;
    liteBytes = bytes;
    // over the budget: everything comes in closer; well under it: back out, slowly
    if (bytes > LITE.budget) liteScale = Math.max(0.3, liteScale * 0.97);
    else if (bytes < LITE.budget * 0.8 && liteScale < 1) liteScale = Math.min(1, liteScale * 1.004);
  }

  function updateLOD(camera: THREE.Camera): void {
    if (detailOps) { liteUpdate(camera); return; }
    const p = camera.position;
    want.length = 0;
    for (const L of lodChunks) {
      const [x0, z0, x1, z1] = L.rect;
      tmp.set(Math.min(Math.max(p.x, x0), x1), L.y, Math.min(Math.max(p.z, z0), z1));
      const d = p.distanceTo(tmp);
      const lvl = d < LOD.treesHi ? 0 : d < LOD.treesLo ? 1 : 2;
      for (const m of L.hi) m.visible = lvl === 0;
      for (const m of L.lo) m.visible = lvl === 1;
      for (const m of L.far) m.visible = lvl === 2;
      if (L.tex) {
        // memory saver: detail only near the camera (dropped a bit further out, so it doesn't flicker)
        if (!L.terrainHi && (!stream || d <= LOD.ground)) want.push({ L, d });
        else if (L.terrainHi && stream && d > LOD.ground * 1.25) dropHi(L);
      }
      const farGround = !L.terrainHi || (L.tex && d > LOD.ground);
      if (L.terrainHi) L.terrainHi.visible = !farGround;
      if (L.ground) L.ground.visible = !farGround;
      L.terrainLo.visible = !!farGround;
    }
    // build a few per call (about 6 ms), nearest first; the rest next frame
    want.sort((a, b) => a.d - b.d);
    const t0 = performance.now();
    let built = 0;
    for (const { L } of want) {
      if (built > 0 && performance.now() - t0 > 6) break;
      buildHi(L);
      L.terrainHi!.visible = true;
      if (L.ground) L.ground.visible = true;
      L.terrainLo.visible = false;
      built++;
    }
    pending = built < want.length;
  }
  return {
    updateLOD, bakeGround, setLODScale,
    /** the baked far-ground materials in use */
    farMaterials: (): THREE.Material[] => lodChunks.filter((L) => L.tex).map((L) => L.terrainLo.material as THREE.Material),
    /** detailed ground still waiting to be built: call updateLOD again next frame */
    get streamPending(): boolean { return pending; },
    /** memory saver on/off (off builds the missing chunks progressively) */
    setStreaming(on: boolean): void { stream = on; pending = true; },
    get streaming(): boolean { return stream; },
    /** how many chunks have their detailed ground built (for checks) */
    get hiChunks(): number { return lodChunks.filter((L) => L.terrainHi).length; },
    /** lite (F-15 streaming): radii (m), work per frame (ms), memory budget (bytes); the renderer and the
     *  far-ground texture size for baking on demand */
    setLite(o: { detail: number; tex: number; work: number; budget: number; renderer: THREE.WebGLRenderer; res: number; sparseVerts: number }): void {
      Object.assign(LITE, { detail: o.detail, tex: o.tex, work: o.work, budget: o.budget });
      if (!liteTools) liteTools = bakeTools(o.renderer, o.res, o.sparseVerts);
      pending = true;
    },
    get lite(): boolean { return !!detailOps; },
    /** lite: bytes of geometry and textures held now, the radius scale the budget allows, chunks with buildings */
    get liteStats(): { bytes: number; scale: number; detail: number; ground: number; tex: number; jobMax: number[] } {
      return { bytes: liteBytes, scale: liteScale, jobMax: jobMax.map(Math.round), detail: lodChunks.filter((L) => L.det).length, ground: lodChunks.filter((L) => L.terrainHi).length, tex: lodChunks.filter((L) => L.tex).length };
    },
    /** frees the baked far-ground targets (the meshes in `group` are disposed by whoever removes it) */
    dispose(): void {
      if (liteTools) { freeTools(liteTools); liteTools = null; }
      detailOps?.plain.dispose();
      for (const L of lodChunks) { L.tex?.dispose(); L.tex = null; }
      lodChunks.length = 0;
      want.length = 0;
      pending = false;
    },
  };
}
