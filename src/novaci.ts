// Новаци: hand-built models after OSM, no photos measured:
// - ТЕЦ Битола's two chimneys (OSM: `man_made=chimney` outlines of about 19 m, `height` 250): tapered concrete shafts
//   with a darker band at the top and two galleries. The taper and the bands are guesses.
import * as THREE from 'three';
import { frame, parts, modelKit } from './models.ts';
import type { Terrain } from './terrain.ts';
import type { CityData, Flat } from './types.ts';

const CHIMNEY = 250;

/** Walking collision: the models' outlines and heights. */
export function novaciFootprints(data: CityData): [Flat, number][] {
  const M = data.landmarks?.models;
  if (!M) return [];
  const out: [Flat, number][] = [];
  for (const k of ['nvchimney1', 'nvchimney2']) if (M[k]) out.push([M[k], CHIMNEY]);
  return out;
}

export function createNovaci(data: CityData, terrain: Terrain, clippingPlanes: THREE.Plane[]) {
  const M = data.landmarks?.models ?? {};
  const group = new THREE.Group();
  const { glass, place } = modelKit(group, clippingPlanes);

  // ---------------- ТЕЦ Битола: the two chimneys
  for (const k of ['nvchimney1', 'nvchimney2']) {
    const cf = M[k] ? frame(M[k], terrain) : null;
    if (!cf) continue;
    const p = parts(), u = cf.under, H = CHIMNEY, r0 = (cf.L + cf.W) / 4, r1 = r0 * 0.55;
    const rad = (y: number) => r0 + (r1 - r0) * (y / H);
    const top = H - 14;
    p.cyl('concrete', 0, 0, u, top, r0, rad(top), 24);
    p.cyl('concreteDark', 0, 0, top, H, rad(top), r1, 24); // the sooty top
    for (const y of [H * 0.45, H - 18]) p.cyl('iron', 0, 0, y, y + 0.6, rad(y) + 1.1, rad(y) + 1.1, 24); // galleries
    p.cyl('dark', 0, 0, H, H + 0.05, r1 - 0.4, r1 - 0.4, 24); // the open top
    place(p, cf);
  }

  return { group, nightLit: [glass] };
}
