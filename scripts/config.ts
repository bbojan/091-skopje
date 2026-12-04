// Map extents of the cities and the city the scripts work on (keep data/query.overpassql's
// layers in sync; the box itself is added per tile by download.ts).
// The city is the first argument that names one (`npm run data -- kavadarci`), else
// the CITY environment variable, else Skopje.
import type { Pt } from '../src/types.ts';

export interface Box { s: number; w: number; n: number; e: number }

export interface CityFiles {
  /** raw Overpass download (not in git) */
  raw: string;
  /** prepared scene description (public/, committed) */
  scene: string;
  /** heightfield: Uint16 decimetres above the minimum + its JSON header */
  terrainBin: string;
  terrainJson: string;
  /** building outlines OSM lacks, from Overture Maps (scripts/overture.ts; not in git) */
  overture?: string;
}

/** How scripts/terrain.ts shapes a city's heightfield. Everything except `smooth` reads the raw OSM download. */
export interface TerrainSpec {
  /** metres between samples (default 10); 20 for the largest, mostly mountain or lake maps (memory) */
  cell?: number;
  /** 3×3 box-blur passes after sampling (each pass softens features under ~10–15 m more) */
  smooth: number;
  /** lakes and reservoirs get one flat water level (their lowest part) */
  flatWater?: boolean;
  /** water levels given by hand (metres above sea) by OSM id, where the DEM holds an older, lower lake than OSM's
   *  shoreline (Дојранско Езеро: 139 m in the DEM, the ground at OSM's shore ≈ 145 m); the shore is lifted above it */
  waterLevels?: Record<number, number>;
  /** metres round each flat lake (not river surfaces) where higher ground is lowered to just above the water: a lake a few cells wide
   *  (Матка's, in its canyon) otherwise drapes its edge up the walls */
  waterPad?: number;
  /** squares (OSM `name`) made flat at their middle height, blended into the ground around them */
  flatSquares?: string[];
  /** OSM ways (pitches…) made flat the same way, at the given height (metres above sea) or their middle height,
   *  also `pad` metres round them (stands), then blended over 15 m */
  flatWays?: [id: number, level?: number, pad?: number][];
  /** river channels cut along waterways: tag → [half width, depth] in metres; not under roads (bridges, culverts) */
  rivers?: Record<string, [halfWidth: number, depth: number]>;
  /** stretches of a waterway left uncut, between two latitudes: a channel modelled by hand (src/river.ts)
   *  is set into the ground at street level there */
  riversKeep?: [id: number, south: number, north: number][];
  /** embankment dams: OSM crest line (way id), crest height (metres above sea), half the crest width (m),
   *  face slope (vertical / horizontal); the ground is raised to the dam body, water is left flat */
  dams?: [id: number, crest: number, halfWidth: number, slope: number][];
  /** known heights the ground is bent to: [lat, lon, metres above sea, radius m (default 150)] */
  points?: [lat: number, lon: number, metres: number, radius?: number][];
}

export const CITIES = {
  skopje: {
    bbox: { s: 41.955, w: 21.33, n: 42.055, e: 21.525 },
    tiles: [3, 2] as [number, number],
    files: { raw: 'data/skopje_raw.json', scene: 'public/skopje.json', terrainBin: 'public/terrain.bin', terrainJson: 'public/terrain.json' },
    terrain: { smooth: 3 } as TerrainSpec, // unchanged since v1 (the reference images depend on it)
  },
  // Кавадарци: the town, Ваташа and Глишиќ, the Луда Мара and Катунишко Езеро to the south-east, and to the
  // south-west the whole of Тиквешко Езеро (41.259–41.404 N, 21.860–21.990 E) with the Тиквеш dam and power
  // plant at its north end and the Црна Река below it
  kavadarci: {
    bbox: { s: 41.25, w: 21.85, n: 41.462, e: 22.062 },
    tiles: [4, 5] as [number, number],
    files: { raw: 'data/kavadarci_raw.json', scene: 'public/kavadarci.json', terrainBin: 'public/kavadarci-terrain.bin', terrainJson: 'public/kavadarci-terrain.json', overture: 'data/kavadarci_overture.json' },
    // EU-DEM 25 m underneath (checked: 0.6 m RMS at 100 points): little smoothing, flat water and
    // square, the Луда Мара's regulated channel cut in; add known heights to `points`
    terrain: {
      smooth: 1,
      flatWater: true,
      flatSquares: ['Плоштад Маршал Тито'],
      // the city stadium's pitch and its stands: dug into the slope north of it, level with the street
      // on the south side (photos); the 25 m data runs ~6 m up across it
      flatWays: [[1276210010, 282.3, 12]],
      rivers: { river: [6, 2.5], stream: [3, 1.5], canal: [2, 1] },
      // the Луда Мара's stone-lined channel through the town, between the bridges of Киро Крстев and
      // Северен (src/river.ts; the town lies at street level on both sides)
      riversKeep: [[33071714, 41.42747, 41.44336]],
      // Брана Тиквеш (1968): rockfill, 113.5 m from its foundation, crest 338 m long. The 25 m data
      // rounds the crest down to 252–262 m. The crest follows the road on it (OSM's dam line is the
      // upstream edge at the full lake, ~25 m out), 10 m above the flattened lake (250 m); both
      // faces at ~1 : 1.8, so the upstream one meets the water near that line
      dams: [[713475142, 260, 8, 0.55]],
      points: [],
    } as TerrainSpec,
  },
  // Битола: the town in the Pelagonia plain, Хераклеа Линкестис to the south, and to the west the slopes
  // of Баба with Пелистер (2601 m) and its glacial lakes, Големо and Мало Езеро (the firefighting water)
  bitola: {
    bbox: { s: 40.955, w: 21.165, n: 41.085, e: 21.40 },
    tiles: [6, 5] as [number, number],
    files: { raw: 'data/bitola_raw.json', scene: 'public/bitola.json', terrainBin: 'public/bitola-terrain.bin', terrainJson: 'public/bitola-terrain.json', overture: 'data/bitola_overture.json' },
    terrain: {
      smooth: 1,
      flatWater: true,
      flatSquares: [],
      // Хераклеа: the Great Basilica's excavated floor and the theatre's orchestra lie level on the sloping site
      flatWays: [[502848605, undefined, 3], [226160304, undefined, 2]],
      rivers: { river: [5, 2], stream: [2.5, 1.2], canal: [2, 1] },
      points: [],
    } as TerrainSpec,
  },
  // Охрид: the whole of Охридско Езеро (40.90–41.17 N, incl. the Albanian shore with Pogradec), Охрид on its
  // north-east shore, Струга where the Црн Дрим leaves the lake, Св. Наум at the south end, Галичица to the east
  ohrid: {
    bbox: { s: 40.885, w: 20.615, n: 41.205, e: 20.845 },
    tiles: [4, 7] as [number, number],
    files: { raw: 'data/ohrid_raw.json', scene: 'public/ohrid.json', terrainBin: 'public/ohrid-terrain.bin', terrainJson: 'public/ohrid-terrain.json', overture: 'data/ohrid_overture.json' },
    terrain: { cell: 20, smooth: 1, flatWater: true, rivers: { river: [8, 2], stream: [2.5, 1.2], canal: [3, 1.5] }, points: [] } as TerrainSpec,
  },
  // Ростуше: the village and Бигорски манастир in the Радика valley, Дебар and Дебарско Езеро to the south-west,
  // Мавровско Езеро and Маврово to the north-east, the Бистра and Кораб ranges between them
  rostuse: {
    bbox: { s: 41.39, w: 20.49, n: 41.725, e: 20.815 },
    tiles: [6, 6] as [number, number],
    files: { raw: 'data/rostuse_raw.json', scene: 'public/rostuse.json', terrainBin: 'public/rostuse-terrain.bin', terrainJson: 'public/rostuse-terrain.json', overture: 'data/rostuse_overture.json' },
    terrain: { cell: 20, smooth: 1, flatWater: true, rivers: { river: [6, 2], stream: [2.5, 1.2], canal: [2, 1] }, points: [] } as TerrainSpec,
  },
  // Прилеп: the town under Маркови Кули, Прилепско Езеро to the north-east, Трескавец on Златоврв
  prilep: {
    bbox: { s: 41.31, w: 21.49, n: 41.41, e: 21.63 },
    tiles: [3, 3] as [number, number],
    files: { raw: 'data/prilep_raw.json', scene: 'public/prilep.json', terrainBin: 'public/prilep-terrain.bin', terrainJson: 'public/prilep-terrain.json', overture: 'data/prilep_overture.json' },
    terrain: { smooth: 1, flatWater: true, rivers: { river: [4, 1.5], stream: [2, 1], canal: [2, 1] }, points: [] } as TerrainSpec,
  },
  // Крушево: the town on the slopes of Бушева Планина, Македониум and Мечкин Камен, Крушевско Езеро
  krusevo: {
    bbox: { s: 41.33, w: 21.19, n: 41.405, e: 21.31 },
    tiles: [2, 2] as [number, number],
    files: { raw: 'data/krusevo_raw.json', scene: 'public/krusevo.json', terrainBin: 'public/krusevo-terrain.bin', terrainJson: 'public/krusevo-terrain.json', overture: 'data/krusevo_overture.json' },
    terrain: { smooth: 1, flatWater: true, rivers: { river: [4, 1.5], stream: [2, 1], canal: [2, 1] }, points: [] } as TerrainSpec,
  },
  // Македонска Каменица: the town in the valley of the Каменичка Река under Осогово, Саса and its lead and zinc mine
  // up the valley to the north, and the whole of Езеро Калиманци on the Брегалница to the south-east (the firefighting
  // water): the dam and its power house at the west end, the tail up the Брегалница valley to ~22.68 E at full level
  kamenica: {
    bbox: { s: 41.945, w: 22.495, n: 42.125, e: 22.71 },
    tiles: [4, 4] as [number, number],
    files: { raw: 'data/kamenica_raw.json', scene: 'public/kamenica.json', terrainBin: 'public/kamenica-terrain.bin', terrainJson: 'public/kamenica-terrain.json', overture: 'data/kamenica_overture.json' },
    terrain: { smooth: 1, flatWater: true, rivers: { river: [4, 1.5], stream: [2, 1], canal: [2, 1] }, points: [] } as TerrainSpec,
  },
  // Дојран: the whole of Дојранско Езеро (41.173–41.250 N, 22.708–22.785 E), Стар Дојран and Нов Дојран on its
  // west shore, Кале Тепе and the Salonica Front memorial above them, the Greek shore with Δοϊράνη to the south-east
  dojran: {
    bbox: { s: 41.15, w: 22.66, n: 41.27, e: 22.82 },
    tiles: [3, 3] as [number, number],
    files: { raw: 'data/dojran_raw.json', scene: 'public/dojran.json', terrainBin: 'public/dojran-terrain.bin', terrainJson: 'public/dojran-terrain.json', overture: 'data/dojran_overture.json' },
    // the DEM (≈ 2000) holds the lake at its low level of the drought years, 139 m; OSM's shoreline is today's larger
    // lake, the ground just outside it 145.5 m (median of 294 points, 10 m out): the water at 144.5 m
    terrain: { smooth: 1, flatWater: true, waterLevels: { 4557289: 144.5 }, rivers: { river: [4, 1.5], stream: [2, 1], canal: [2, 1] }, points: [] } as TerrainSpec,
  },
  // Батинци and its surroundings south of Skopje's map (its south edge, 41.955 N, is this map's north edge: nothing
  // overlaps): Пинтија at the top, Драчево to the east, Марков манастир by Маркова Сушица to the west, Долно Количани
  // to the south, the Маркова Река valley between them
  batinci: {
    bbox: { s: 41.875, w: 21.385, n: 41.955, e: 21.545 },
    tiles: [3, 3] as [number, number],
    files: { raw: 'data/batinci_raw.json', scene: 'public/batinci.json', terrainBin: 'public/batinci-terrain.bin', terrainJson: 'public/batinci-terrain.json', overture: 'data/batinci_overture.json' },
    terrain: { smooth: 1, flatWater: true, rivers: { river: [4, 1.5], stream: [2, 1], canal: [2, 1] }, points: [] } as TerrainSpec,
  },
  // Берово in the Малешево basin: the town, Ратево and Смојмирово, Пехчево and Чифлик to the north, the whole of
  // Беровско Езеро (41.659–41.676 N, 22.893–22.917 E) and its dam south-east of the town, the Спиковски водопади
  berovo: {
    bbox: { s: 41.65, w: 22.82, n: 41.778, e: 22.94 },
    tiles: [3, 3] as [number, number],
    files: { raw: 'data/berovo_raw.json', scene: 'public/berovo.json', terrainBin: 'public/berovo-terrain.bin', terrainJson: 'public/berovo-terrain.json', overture: 'data/berovo_overture.json' },
    // the lake flat at 990 m (OSM's ele); the DEM has no gorge under the arch dam (≈ 990 m right below the crest, the
    // stream reaches 971 m only 100 m on): its foot bent down to ≈ 958 m, a wall of about 33 m as in the photos;
    // the crest is convex toward the lake (east), the gorge below it to the north-west
    terrain: {
      smooth: 1, flatWater: true, rivers: { river: [4, 1.5], stream: [2, 1], canal: [2, 1] },
      points: [ // 24 m off the crest on its concave (downstream) side, radius 22: the lake is untouched
        [41.67106, 22.89420, 958, 22], [41.67073, 22.89407, 958, 22], [41.67067, 22.89400, 958, 22], [41.67053, 22.89371, 958, 22],
        [41.67114, 22.89310, 962, 40],
      ],
    } as TerrainSpec,
  },
  // Тетово and the Полог valley: Тетово under Шар Планина with Тетовско Кале and Лешочки манастир to the north,
  // Попова Шапка and Титов Врв (2747 m) with the glacial lakes (Боговињско, Бело, Црно, Шутманско), Гостивар
  // to the south and the source of the Вардар at Вруток (41.764 N); the south edge is Ростуше's north edge
  tetovo: {
    bbox: { s: 41.725, w: 20.72, n: 42.075, e: 21.06 },
    tiles: [6, 7] as [number, number],
    files: { raw: 'data/tetovo_raw.json', scene: 'public/tetovo.json', terrainBin: 'public/tetovo-terrain.bin', terrainJson: 'public/tetovo-terrain.json', overture: 'data/tetovo_overture.json' },
    terrain: { cell: 20, smooth: 1, flatWater: true, rivers: { river: [6, 2], stream: [2.5, 1.2], canal: [2, 1] }, points: [] } as TerrainSpec,
  },
  // Македонски Брод and the Треска: Брод and Пешна on the river, Зрзе monastery on its cliff to the east, the whole of
  // Езеро Козјак (41.679–41.878 N) and Акумулација Света Петка (to 41.925 N) up to their dams, Солунска Глава
  // (Јакупица) to the east; the north edge stops short of Езеро Матка (from 41.926 N, on the Скопје map)
  brod: {
    bbox: { s: 41.45, w: 21.12, n: 41.926, e: 21.42 },
    tiles: [5, 8] as [number, number],
    files: { raw: 'data/brod_raw.json', scene: 'public/brod.json', terrainBin: 'public/brod-terrain.bin', terrainJson: 'public/brod-terrain.json', overture: 'data/brod_overture.json' },
    // the DEM has no gorge under Света Петка's arch dam (the lake flat at ≈ 364 m, the ground right below the crest
    // as high): its foot bent down to ≈ 320 m with points 25 m off the crest on the downstream (east) side, as at
    // Берово. Козјак's rockfill dam is already in the DEM (lake 468 m, the face down to ≈ 385 m)
    terrain: {
      cell: 20, smooth: 1, flatWater: true, rivers: { river: [6, 2], stream: [2.5, 1.2], canal: [2, 1] },
      points: [
        [41.92512, 21.26460, 315, 32], [41.92480, 21.26455, 315, 32], [41.92447, 21.26465, 315, 32],
        [41.92500, 21.26570, 320, 45],
      ],
    } as TerrainSpec,
  },
  // Ресен and Преспа: the town, the whole of Преспанско Езеро with its Albanian and Greek shores, Голем Град, and
  // Мала Преспа (40.691–40.811 N) to the south; edge to edge with Охрид (its e 20.845) and Битола (its w 21.165),
  // Галичица between the two lakes
  resen: {
    bbox: { s: 40.685, w: 20.845, n: 41.13, e: 21.165 },
    tiles: [5, 8] as [number, number],
    files: { raw: 'data/resen_raw.json', scene: 'public/resen.json', terrainBin: 'public/resen-terrain.bin', terrainJson: 'public/resen-terrain.json', overture: 'data/resen_overture.json' },
    // Преспанско Езеро flattened at its lowest DEM part (840.8 m) leaves the beach a few metres over the water; the ground
    // 20 m outside OSM's outline is 843.5 m (median of 452 points): the water at 842.5 m. Мала Преспа stays at 848 m
    terrain: { cell: 20, smooth: 1, flatWater: true, waterLevels: { 2905510: 842.5 }, rivers: { river: [6, 2], stream: [2.5, 1.2], canal: [2, 1] }, points: [] } as TerrainSpec,
  },
  // Матка: the land west of Скопје between Тетово's and Брод's maps (docs/TOWNS_TODO.md, 20): Матка's canyon, lake and
  // dam, Св. Андреј, Св. Никола Шишевски, Водно's west side, Сарај's villages. The first map that is not a rectangle:
  // its outline goes round Скопје (and the strip above it, Скопска Црна Гора's) and Брод, so those corners of the
  // bounding rectangle are `cut` (no OSM features there; the terrain stays the full rectangle)
  matka: {
    bbox: { s: 41.725, w: 21.06, n: 42.075, e: 21.385 },
    tiles: [6, 7] as [number, number],
    files: { raw: 'data/matka_raw.json', scene: 'public/matka.json', terrainBin: 'public/matka-terrain.bin', terrainJson: 'public/matka-terrain.json', overture: 'data/matka_overture.json' },
    cut: [
      { s: 41.955, w: 21.33, n: 42.075, e: 21.385 }, // Скопје (to 42.055) and Скопска Црна Гора's strip above it
      { s: 41.725, w: 21.12, n: 41.926, e: 21.385 }, // Македонски Брод
    ],
    terrain: { cell: 20, smooth: 1, flatWater: true, waterPad: 30, rivers: { river: [6, 2], stream: [2.5, 1.2], canal: [2, 1] }, points: [] } as TerrainSpec,
  },
  // Вевчани: the land north and west of Охрид's map (docs/TOWNS_TODO.md, 12): Вевчани with its springs, Лабуништа,
  // Подгорци, Требеништа, the Јабланица ridge. An L round Охрид's map, its west edge stepping ~2 km past the OSM border
  // with Albania: Охрид's map and the steps beyond the edge are `cut`
  vevcani: {
    bbox: { s: 41.035, w: 20.47, n: 41.39, e: 20.815 },
    tiles: [5, 5] as [number, number],
    files: { raw: 'data/vevcani_raw.json', scene: 'public/vevcani.json', terrainBin: 'public/vevcani-terrain.bin', terrainJson: 'public/vevcani-terrain.json', overture: 'data/vevcani_overture.json' },
    cut: [
      { s: 41.035, w: 20.615, n: 41.205, e: 20.815 }, // Охрид
      // the stepped west edge (towns plan): the parts of the rectangle beyond it, in Albania
      { s: 41.035, w: 20.47, n: 41.085, e: 20.57 },
      { s: 41.085, w: 20.47, n: 41.135, e: 20.56 },
      { s: 41.135, w: 20.47, n: 41.185, e: 20.51 },
      { s: 41.185, w: 20.47, n: 41.285, e: 20.49 },
      { s: 41.385, w: 20.47, n: 41.39, e: 20.52 },
    ],
    terrain: { cell: 20, smooth: 1, flatWater: true, waterPad: 30, rivers: { river: [6, 2], stream: [2.5, 1.2], canal: [2, 1] }, points: [] } as TerrainSpec,
  },
  // Кочани and its plain (docs/TOWNS_TODO.md, 23): the town under Осогово at the north edge, the rice fields of the
  // Кочанско Поле along the Брегалница, Облешево and Чешиново, Зрновци, Кочанско Езеро (Гратче) at the north edge.
  // Edge to edge with Штип (w), Виница (e), Радовиш (s) and Пробиштип (n)
  kocani: {
    bbox: { s: 41.80, w: 22.32, n: 41.945, e: 22.46 },
    tiles: [3, 4] as [number, number],
    files: { raw: 'data/kocani_raw.json', scene: 'public/kocani.json', terrainBin: 'public/kocani-terrain.bin', terrainJson: 'public/kocani-terrain.json' },
    terrain: { cell: 20, smooth: 1, flatWater: true, waterPad: 30, rivers: { river: [6, 2], stream: [2.5, 1.2], canal: [2, 1] }, points: [] } as TerrainSpec,
  },
  // Меџитлија: the strip of Пелагонија under Битола's map down past the Greek border (docs/TOWNS_TODO.md, 17): Меџитлија
  // and its crossing, Кременица, Лажец, Пелистер's eastern foot; south of the border (~40.92 N) the first villages of the
  // Florina plain (Νίκη, Μεσόκαμπος). Edge to edge with Битола (its n edge) and Ресен (w). The plan's e edge (21.40) left
  // Меџитлија itself (21.429), its crossing (21.417) and Кременица (21.458) outside: widened to 21.47, a corner of the
  // planned Новаци's box (cut there in src/zones.ts)
  medzitlija: {
    bbox: { s: 40.85, w: 21.165, n: 40.955, e: 21.47 },
    tiles: [6, 3] as [number, number],
    files: { raw: 'data/medzitlija_raw.json', scene: 'public/medzitlija.json', terrainBin: 'public/medzitlija-terrain.bin', terrainJson: 'public/medzitlija-terrain.json', overture: 'data/medzitlija_overture.json' },
    terrain: { cell: 20, smooth: 1, flatWater: true, waterPad: 30, rivers: { river: [6, 2], stream: [2.5, 1.2], canal: [2, 1] }, points: [] } as TerrainSpec,
  },
  // Кратово (docs/TOWNS_TODO.md, 2): the town in its volcanic crater, Кратовска Река, Злетовица with Кнежево's lake,
  // Ранковце and Петралица, up to the Serbian border (~42.30–42.36 N in OSM, the n edge 42.36). An L: the Крива Паланка
  // map's corner (42.125–42.36 N, 22.25–22.495 E) is cut. Edge to edge with Пробиштип (s), Куманово (w), Каменица (e).
  // The plan's w edge (22.062) left the Камени Кукли of Куклица (22.055) just outside: widened to 22.045 (a strip of the
  // planned Куманово's outline, moved there in src/zones.ts)
  kratovo: {
    bbox: { s: 42.04, w: 22.045, n: 42.36, e: 22.495 },
    tiles: [8, 7] as [number, number],
    files: { raw: 'data/kratovo_raw.json', scene: 'public/kratovo.json', terrainBin: 'public/kratovo-terrain.bin', terrainJson: 'public/kratovo-terrain.json' },
    cut: [
      { s: 42.125, w: 22.25, n: 42.36, e: 22.495 }, // Крива Паланка
    ],
    terrain: { cell: 20, smooth: 1, flatWater: true, waterPad: 30, rivers: { river: [6, 2], stream: [2.5, 1.2], canal: [2, 1] }, points: [] } as TerrainSpec,
  },
  // Крива Паланка (docs/TOWNS_TODO.md, 26): Крива Паланка and Осоговски манастир, Ранковце, the Крива Река up to the
  // Bulgarian border at Деве Баир, Осогово's northern slopes. Edge to edge with Кратово (w; its L's corner is this map)
  // and Каменица (s); the n edge steps down along the Serbian and Bulgarian border about 2 km past it (src/zones.ts)
  krivapalanka: {
    bbox: { s: 42.125, w: 22.25, n: 42.38, e: 22.60 },
    tiles: [7, 6] as [number, number],
    files: { raw: 'data/krivapalanka_raw.json', scene: 'public/krivapalanka.json', terrainBin: 'public/krivapalanka-terrain.bin', terrainJson: 'public/krivapalanka-terrain.json' },
    cut: [
      { s: 42.35, w: 22.35, n: 42.38, e: 22.60 }, // past the border (Serbia, Bulgaria): the stepped n edge
      { s: 42.33, w: 22.40, n: 42.35, e: 22.60 },
      { s: 42.28, w: 22.45, n: 42.33, e: 22.60 },
      { s: 42.22, w: 22.50, n: 42.28, e: 22.60 },
      { s: 42.16, w: 22.55, n: 42.22, e: 22.60 },
    ],
    terrain: { cell: 20, smooth: 1, flatWater: true, waterPad: 30, rivers: { river: [6, 2], stream: [2.5, 1.2], canal: [2, 1] }, points: [] } as TerrainSpec,
  },
  // Штип (docs/TOWNS_TODO.md, 3): the town on the Брегалница under Исар, Карбинци, the Брегалница from Штип toward
  // Кочани's plain, Лакавица. Edge to edge with Пробиштип (n), Кочани and Радовиш (e), Неготино and Струмица (s),
  // Велес (w)
  stip: {
    bbox: { s: 41.60, w: 22.062, n: 41.945, e: 22.32 },
    tiles: [4, 7] as [number, number],
    files: { raw: 'data/stip_raw.json', scene: 'public/stip.json', terrainBin: 'public/stip-terrain.bin', terrainJson: 'public/stip-terrain.json' },
    terrain: { cell: 20, smooth: 1, flatWater: true, waterPad: 30, rivers: { river: [6, 2], stream: [2.5, 1.2], canal: [2, 1] }, points: [] } as TerrainSpec,
  },
  // Струмица (docs/TOWNS_TODO.md, 4): the town under Царевите кули near the east edge, Водоча and Вељуса, Банско, the
  // Струмица plain west of Ново Село's map. Edge to edge with Штип and Радовиш (n), Неготино and Демир Капија (w),
  // Валандово (s), Ново Село (e)
  strumica: {
    bbox: { s: 41.38, w: 22.32, n: 41.60, e: 22.66 },
    tiles: [6, 4] as [number, number],
    files: { raw: 'data/strumica_raw.json', scene: 'public/strumica.json', terrainBin: 'public/strumica-terrain.bin', terrainJson: 'public/strumica-terrain.json', overture: 'data/strumica_overture.json' },
    terrain: { cell: 20, smooth: 1, flatWater: true, waterPad: 30, rivers: { river: [6, 2], stream: [2.5, 1.2], canal: [2, 1] }, points: [] } as TerrainSpec,
  },
  // Валандово (docs/TOWNS_TODO.md, 29): Валандово, Јосифово, Пиперево, the Анска Река, the Вардар at Удово, the
  // pomegranate and fig orchards. Edge to edge with Струмица (n), Демир Капија (w), Гевгелија (s), Ново Село (e)
  valandovo: {
    bbox: { s: 41.25, w: 22.32, n: 41.38, e: 22.66 },
    tiles: [6, 3] as [number, number],
    files: { raw: 'data/valandovo_raw.json', scene: 'public/valandovo.json', terrainBin: 'public/valandovo-terrain.bin', terrainJson: 'public/valandovo-terrain.json', overture: 'data/valandovo_overture.json' },
    terrain: { cell: 20, smooth: 1, flatWater: true, waterPad: 30, rivers: { river: [6, 2], stream: [2.5, 1.2], canal: [2, 1] }, points: [] } as TerrainSpec,
  },
  // Гевгелија (docs/TOWNS_TODO.md, 30): Гевгелија and Богданци, Негорци and Негорски Бањи, Смоквица, the Вардар to the
  // Greek border at Богородица, the Богданци wind farm. Edge to edge with Валандово (n), Демир Капија (w) and Дојран (the
  // cut corner in the south-east); the strip south of Дојран's map reaches e to 22.75
  gevgelija: {
    bbox: { s: 41.10, w: 22.32, n: 41.25, e: 22.75 },
    tiles: [6, 3] as [number, number],
    files: { raw: 'data/gevgelija_raw.json', scene: 'public/gevgelija.json', terrainBin: 'public/gevgelija-terrain.bin', terrainJson: 'public/gevgelija-terrain.json', overture: 'data/gevgelija_overture.json' },
    cut: [
      { s: 41.15, w: 22.66, n: 41.25, e: 22.75 }, // Дојран
    ],
    terrain: { cell: 20, smooth: 1, flatWater: true, waterPad: 30, rivers: { river: [6, 2], stream: [2.5, 1.2], canal: [2, 1] }, points: [] } as TerrainSpec,
  },
  // Виница (docs/TOWNS_TODO.md, 32): Виница and Виничко Кале, Блатец, Истибања, the Осоговски foothills to the north and
  // the hills toward Делчево. Edge to edge with Кочани (w), Каменица (n), Делчево (e) and Радовиш (s)
  vinica: {
    bbox: { s: 41.80, w: 22.46, n: 41.945, e: 22.71 },
    tiles: [5, 3] as [number, number],
    files: { raw: 'data/vinica_raw.json', scene: 'public/vinica.json', terrainBin: 'public/vinica-terrain.bin', terrainJson: 'public/vinica-terrain.json', overture: 'data/vinica_overture.json' },
    terrain: { cell: 20, smooth: 1, flatWater: true, waterPad: 30, rivers: { river: [6, 2], stream: [2.5, 1.2], canal: [2, 1] }, points: [] } as TerrainSpec,
  },
  // Пробиштип (docs/TOWNS_TODO.md, 28): Пробиштип and Злетово with its mines, Лесновски манастир, the Злетовска Река,
  // Кочанско Езеро (Брана Гратче). Edge to edge with Кратово (n), Каменица (e), Штип, Кочани and Виница (s), Свети Николе (w)
  probistip: {
    bbox: { s: 41.945, w: 22.062, n: 42.04, e: 22.495 },
    tiles: [6, 2] as [number, number],
    files: { raw: 'data/probistip_raw.json', scene: 'public/probistip.json', terrainBin: 'public/probistip-terrain.bin', terrainJson: 'public/probistip-terrain.json' },
    terrain: { cell: 20, smooth: 1, flatWater: true, waterPad: 30, rivers: { river: [6, 2], stream: [2.5, 1.2], canal: [2, 1] }, points: [] } as TerrainSpec,
  },
  // Неготино (docs/TOWNS_TODO.md, 5): the town on the Вардар's left bank, its vineyards and the Тиквешко Поле's east
  // end, Пепелиште, Дуброво and Тремник, the Вардар from Криволак down to Демир Капија's gorge. Edge to edge with
  // Кавадарци (w), Демир Капија (s) and Штип (n)
  negotino: {
    bbox: { s: 41.445, w: 22.062, n: 41.60, e: 22.32 },
    tiles: [6, 5] as [number, number],
    files: { raw: 'data/negotino_raw.json', scene: 'public/negotino.json', terrainBin: 'public/negotino-terrain.bin', terrainJson: 'public/negotino-terrain.json', overture: 'data/negotino_overture.json' },
    terrain: { cell: 20, smooth: 1, flatWater: true, waterPad: 30, rivers: { river: [6, 2], stream: [2.5, 1.2], canal: [2, 1] }, points: [] } as TerrainSpec,
  },
  // Демир Капија (docs/TOWNS_TODO.md, 31): the town at the mouth of the Демиркаписка Клисура (the Вардар between the
  // cliffs of the Железна Врата), its wineries (Кралска винарија Кралица Марија, Попова Кула, Грков in Крњево), Хотел
  // Вердисо, the Бошава valley, Корешница, Кожуф with its ski centre down to the Greek border (~41.13–41.17 N in OSM, the s
  // edge 41.10: Νότια and Περίκλεια). Edge to edge with Кавадарци (w), Неготино (n), Валандово and Гевгелија (e)
  demirkapija: {
    bbox: { s: 41.10, w: 22.062, n: 41.445, e: 22.32 },
    tiles: [5, 7] as [number, number],
    files: { raw: 'data/demirkapija_raw.json', scene: 'public/demirkapija.json', terrainBin: 'public/demirkapija-terrain.bin', terrainJson: 'public/demirkapija-terrain.json', overture: 'data/demirkapija_overture.json' },
    terrain: { cell: 20, smooth: 1, flatWater: true, waterPad: 30, rivers: { river: [6, 2], stream: [2.5, 1.2], canal: [2, 1] }, points: [] } as TerrainSpec,
  },
  // Голо Брдо (docs/TOWNS_TODO.md, 19): the strip west of Ростуше along the border, almost all of it Albania: the Црн Дрим
  // (Drini i Zi) below Дебарско Езеро, Маќеларе, Пешкопија under Кораб's south-western foot, the villages of Дибра and the
  // north of Голо Брдо (Golloborda). Edge to edge with Ростуше (e); its w edge as the planned zone (src/zones.ts)
  golobrdo: {
    bbox: { s: 41.39, w: 20.40, n: 41.725, e: 20.49 },
    tiles: [2, 6] as [number, number],
    files: { raw: 'data/golobrdo_raw.json', scene: 'public/golobrdo.json', terrainBin: 'public/golobrdo-terrain.bin', terrainJson: 'public/golobrdo-terrain.json', overture: 'data/golobrdo_overture.json' },
    terrain: { cell: 20, smooth: 1, flatWater: true, waterPad: 30, rivers: { river: [6, 2], stream: [2.5, 1.2], canal: [2, 1] }, points: [] } as TerrainSpec,
  },
  // Кораб (docs/TOWNS_TODO.md, 18; a working name): Кораб (2764 m) and its waterfall, the border ridge of Шар Планина west
  // of Тетово's map, the upper Радика and the high pastures; trimmed to the border: the w edge steps from 20.49
  // to 20.54 going north, about 2 km past the OSM border (Albania and Kosovo beyond). Edge to edge with Ростуше (s),
  // Тетово (e) and Голо Брдо (its ne corner)
  korab: {
    bbox: { s: 41.725, w: 20.49, n: 41.925, e: 20.72 },
    tiles: [4, 4] as [number, number],
    files: { raw: 'data/korab_raw.json', scene: 'public/korab.json', terrainBin: 'public/korab-terrain.bin', terrainJson: 'public/korab-terrain.json', overture: 'data/korab_overture.json' },
    cut: [
      { s: 41.775, w: 20.49, n: 41.925, e: 20.50 }, // Albania and Kosovo beyond the border (zones.ts: the steps of Кораб's outline)
      { s: 41.825, w: 20.50, n: 41.925, e: 20.54 },
    ],
    // Голем Кораб's summit (2764 m): the 20 m cells and the smoothing leave it ~50 m low
    terrain: { cell: 20, smooth: 1, flatWater: true, waterPad: 30, rivers: { river: [6, 2], stream: [2.5, 1.2], canal: [2, 1] }, points: [[41.79034, 20.54686, 2764, 300]] } as TerrainSpec,
  },
  // Свети Николе (docs/TOWNS_TODO.md, 22): the town in Овче Поле, Ерџелија, Амзабегово, Езеро Мавровица, the
  // Светиниколска Река. Edge to edge with Пробиштип and Штип (e), Куманово (n), Велес (w and s)
  svetinikole: {
    bbox: { s: 41.80, w: 21.75, n: 42.00, e: 22.062 },
    tiles: [5, 4] as [number, number],
    files: { raw: 'data/svetinikole_raw.json', scene: 'public/svetinikole.json', terrainBin: 'public/svetinikole-terrain.bin', terrainJson: 'public/svetinikole-terrain.json', overture: 'data/svetinikole_overture.json' },
    terrain: { cell: 20, smooth: 1, flatWater: true, waterPad: 30, rivers: { river: [6, 2], stream: [2.5, 1.2], canal: [2, 1] }, points: [] } as TerrainSpec,
  },
  // Славна Дебарца (docs/TOWNS_TODO.md, 27): Дебарца with Белчишта, Слатино, Издеглавје, Белчишко Блато, the road from
  // Пресека down toward Охрид, the mountains south-east to Ресен's map. Edge to edge with Вевчани (w), Ресен (s), the
  // planned Кичево (n) and Демир Хисар (e); Охрид's north-east corner is cut
  debarca: {
    bbox: { s: 41.13, w: 20.815, n: 41.36, e: 21.12 },
    tiles: [5, 5] as [number, number],
    files: { raw: 'data/debarca_raw.json', scene: 'public/debarca.json', terrainBin: 'public/debarca-terrain.bin', terrainJson: 'public/debarca-terrain.json', overture: 'data/debarca_overture.json' },
    cut: [
      { s: 41.13, w: 20.815, n: 41.205, e: 20.845 }, // Охрид's map
    ],
    terrain: { cell: 20, smooth: 1, flatWater: true, waterPad: 30, rivers: { river: [6, 2], stream: [2.5, 1.2], canal: [2, 1] }, points: [] } as TerrainSpec,
  },
  // Делчево (docs/TOWNS_TODO.md, 13): the town on the upper Брегалница, Голак, the hills between Каменица and Берово up
  // to the Bulgarian border, the Делчево border crossing. Edge to edge with Каменица and Крива Паланка (w), Берово and
  // Радовиш (the cut south-west corner: the map is an L), Ново Село (s); the e edge steps along the border about 2 km past it
  delcevo: {
    bbox: { s: 41.65, w: 22.71, n: 42.10, e: 23.045 },
    tiles: [5, 8] as [number, number],
    files: { raw: 'data/delcevo_raw.json', scene: 'public/delcevo.json', terrainBin: 'public/delcevo-terrain.bin', terrainJson: 'public/delcevo-terrain.json', overture: 'data/delcevo_overture.json' },
    cut: [
      { s: 41.65, w: 22.71, n: 41.778, e: 22.94 }, // Берово's and Радовиш's maps
      { s: 42.05, w: 22.84, n: 42.10, e: 23.045 }, // Bulgaria past the border: the stepped e edge (src/zones.ts)
      { s: 41.95, w: 22.90, n: 42.05, e: 23.045 },
      { s: 41.90, w: 22.92, n: 41.95, e: 23.045 },
      { s: 41.85, w: 22.96, n: 41.90, e: 23.045 },
      { s: 41.80, w: 22.99, n: 41.85, e: 23.045 },
    ],
    terrain: { cell: 20, smooth: 1, flatWater: true, waterPad: 30, rivers: { river: [6, 2], stream: [2.5, 1.2], canal: [2, 1] }, points: [] } as TerrainSpec,
  },
  // Демир Хисар (docs/TOWNS_TODO.md, 11): the town on the upper Црна, Слепче, the hills down to Битола's map, the east
  // edge of Пелагонија between Крушево and Прилеп (Кривогаштани, Житоше). An outline round its neighbours (src/zones.ts):
  // Ресен's corner, Крушево's map and Брод's south, the planned Стоби and Новаци are cut
  demirhisar: {
    bbox: { s: 41.085, w: 21.12, n: 41.45, e: 21.49 },
    tiles: [6, 6] as [number, number],
    files: { raw: 'data/demirhisar_raw.json', scene: 'public/demirhisar.json', terrainBin: 'public/demirhisar-terrain.bin', terrainJson: 'public/demirhisar-terrain.json', overture: 'data/demirhisar_overture.json' },
    cut: [
      { s: 41.085, w: 21.12, n: 41.13, e: 21.165 }, // Ресен's map
      { s: 41.33, w: 21.12, n: 41.45, e: 21.31 }, // Крушево's map and, round it, Брод's and Дебарца's neighbours
      { s: 41.41, w: 21.42, n: 41.45, e: 21.49 }, // the planned Стоби
      { s: 41.085, w: 21.40, n: 41.31, e: 21.49 }, // the planned Новаци and Битола's corner
    ],
    terrain: { cell: 20, smooth: 1, flatWater: true, waterPad: 30, rivers: { river: [6, 2], stream: [2.5, 1.2], canal: [2, 1] }, points: [] } as TerrainSpec,
  },
  // Радовиш (docs/TOWNS_TODO.md, 24): the town under Плачковица, Конче, the hills east to Берово's map. Edge to edge with
  // Штип (w), Струмица (s), Кочани and Виница (n), Берово (e); Делчево's corner cut
  radovis: {
    bbox: { s: 41.60, w: 22.32, n: 41.80, e: 22.82 },
    tiles: [8, 4] as [number, number],
    files: { raw: 'data/radovis_raw.json', scene: 'public/radovis.json', terrainBin: 'public/radovis-terrain.bin', terrainJson: 'public/radovis-terrain.json', overture: 'data/radovis_overture.json' },
    cut: [
      { s: 41.778, w: 22.71, n: 41.80, e: 22.82 }, // Делчево's map
    ],
    terrain: { cell: 20, smooth: 1, flatWater: true, waterPad: 30, rivers: { river: [6, 2], stream: [2.5, 1.2], canal: [2, 1] }, points: [] } as TerrainSpec,
  },
  // Новаци (docs/TOWNS_TODO.md, 34; a working name): the Pelagonian plain south-east of Битола with Новаци, Бач, Добромири,
  // Паралово, the Црна's lower plain before the gorge, Нице's north slopes past the Greek border. Edge to edge with Битола
  // and Демир Хисар (w), Прилеп (n), the planned Мариово (e); Меџитлија's south-east strip cut
  novaci: {
    bbox: { s: 40.85, w: 21.40, n: 41.31, e: 21.63 },
    tiles: [4, 8] as [number, number],
    files: { raw: 'data/novaci_raw.json', scene: 'public/novaci.json', terrainBin: 'public/novaci-terrain.bin', terrainJson: 'public/novaci-terrain.json', overture: 'data/novaci_overture.json' },
    cut: [
      { s: 40.85, w: 21.40, n: 40.955, e: 21.47 }, // Меџитлија's map
    ],
    terrain: { cell: 20, smooth: 1, flatWater: true, waterPad: 30, rivers: { river: [6, 2], stream: [2.5, 1.2], canal: [2, 1] }, points: [] } as TerrainSpec,
  },
  // Скопска Црна Гора (docs/TOWNS_TODO.md, 33; a working name): the villages of Скопска Црна Гора (Чучер, Бањане,
  // Кучевиште), Блаце and the Лепенец at the Kosovo border, the strip above Тетово's map to the border. Edge to edge with
  // Кораб (w), Тетово, Матка and Скопје (s), the planned Куманово (e); the n edge steps along the border about 2 km past it
  crnagora: {
    bbox: { s: 42.055, w: 20.72, n: 42.30, e: 21.525 },
    tiles: [12, 4] as [number, number],
    files: { raw: 'data/crnagora_raw.json', scene: 'public/crnagora.json', terrainBin: 'public/crnagora-terrain.bin', terrainJson: 'public/crnagora-terrain.json', overture: 'data/crnagora_overture.json' },
    cut: [
      { s: 42.055, w: 20.72, n: 42.075, e: 21.33 }, // Тетово's and Матка's maps
      { s: 42.10, w: 20.72, n: 42.30, e: 20.77 }, // past the border (Kosovo, Serbia): the stepped n edge (src/zones.ts)
      { s: 42.11, w: 20.77, n: 42.30, e: 20.82 },
      { s: 42.12, w: 20.82, n: 42.30, e: 20.87 },
      { s: 42.16, w: 20.87, n: 42.30, e: 20.97 },
      { s: 42.18, w: 20.97, n: 42.30, e: 21.02 },
      { s: 42.22, w: 21.02, n: 42.30, e: 21.07 },
      { s: 42.23, w: 21.07, n: 42.30, e: 21.17 },
      { s: 42.22, w: 21.17, n: 42.30, e: 21.22 },
      { s: 42.17, w: 21.22, n: 42.30, e: 21.27 },
      { s: 42.23, w: 21.27, n: 42.30, e: 21.32 },
      { s: 42.27, w: 21.32, n: 42.30, e: 21.37 },
      { s: 42.28, w: 21.37, n: 42.30, e: 21.42 },
      { s: 42.29, w: 21.52, n: 42.30, e: 21.525 },
    ],
    terrain: { cell: 20, smooth: 1, flatWater: true, waterPad: 30, rivers: { river: [6, 2], stream: [2.5, 1.2], canal: [2, 1] }, points: [] } as TerrainSpec,
  },
  novoselo: {
    bbox: { s: 41.27, w: 22.66, n: 41.65, e: 23.02 },
    tiles: [8, 6] as [number, number],
    files: { raw: 'data/novoselo_raw.json', scene: 'public/novoselo.json', terrainBin: 'public/novoselo-terrain.bin', terrainJson: 'public/novoselo-terrain.json', overture: 'data/novoselo_overture.json' },
    cut: [
      { s: 41.60, w: 22.66, n: 41.65, e: 22.82 }, // Радовиш's corner
      // the Bulgarian and Greek border
      { s: 41.62, w: 23.01, n: 41.65, e: 23.02 }, { s: 41.27, w: 23.00, n: 41.62, e: 23.02 },
      { s: 41.27, w: 22.99, n: 41.37, e: 23.00 }, { s: 41.27, w: 22.87, n: 41.32, e: 22.99 },
    ],
    terrain: { cell: 20, smooth: 1, flatWater: true, waterPad: 30, rivers: { river: [6, 2], stream: [2.5, 1.2], canal: [2, 1] }, points: [] } as TerrainSpec,
  },
  stobi: {
    bbox: { s: 41.41, w: 21.42, n: 41.62, e: 22.062 },
    tiles: [10, 4] as [number, number],
    files: { raw: 'data/stobi_raw.json', scene: 'public/stobi.json', terrainBin: 'public/stobi-terrain.bin', terrainJson: 'public/stobi-terrain.json', overture: 'data/stobi_overture.json' },
    cut: [{ s: 41.41, w: 21.85, n: 41.462, e: 22.062 }], // Кавадарци's map
    terrain: { cell: 20, smooth: 1, flatWater: true, waterPad: 30, rivers: { river: [6, 2], stream: [2.5, 1.2], canal: [2, 1] }, points: [] } as TerrainSpec,
  },
  kicevo: {
    bbox: { s: 41.33, w: 20.815, n: 41.725, e: 21.31 },
    tiles: [6, 6] as [number, number],
    files: { raw: 'data/kicevo_raw.json', scene: 'public/kicevo.json', terrainBin: 'public/kicevo-terrain.bin', terrainJson: 'public/kicevo-terrain.json', overture: 'data/kicevo_overture.json' },
    cut: [
      { s: 41.45, w: 21.12, n: 41.725, e: 21.31 }, // Брод's map
      { s: 41.33, w: 21.19, n: 41.405, e: 21.31 }, // Крушево's map
      { s: 41.33, w: 20.815, n: 41.36, e: 21.12 }, // Славна Дебарца's map
    ],
    terrain: { cell: 20, smooth: 1, flatWater: true, waterPad: 30, rivers: { river: [6, 2], stream: [2.5, 1.2], canal: [2, 1] }, points: [] } as TerrainSpec,
  },
  mariovo: {
    bbox: { s: 40.85, w: 21.63, n: 41.41, e: 22.062 },
    tiles: [6, 8] as [number, number],
    files: { raw: 'data/mariovo_raw.json', scene: 'public/mariovo.json', terrainBin: 'public/mariovo-terrain.bin', terrainJson: 'public/mariovo-terrain.json', overture: 'data/mariovo_overture.json' },
    cut: [
      { s: 41.25, w: 21.85, n: 41.41, e: 22.062 }, // Кавадарци's map
      { s: 41.11, w: 22.05, n: 41.25, e: 22.062 },
      // the Greek border
      { s: 40.85, w: 22.05, n: 41.11, e: 22.062 }, { s: 40.85, w: 22.0, n: 41.10, e: 22.05 }, { s: 40.85, w: 21.95, n: 41.08, e: 22.0 },
      { s: 40.85, w: 21.9, n: 41.01, e: 21.95 }, { s: 40.85, w: 21.85, n: 40.97, e: 21.9 }, { s: 40.85, w: 21.8, n: 40.91, e: 21.85 },
      { s: 40.85, w: 21.7, n: 40.90, e: 21.8 }, { s: 40.85, w: 21.65, n: 40.87, e: 21.7 },
    ],
    terrain: { cell: 20, smooth: 1, flatWater: true, waterPad: 30, rivers: { river: [6, 2], stream: [2.5, 1.2], canal: [2, 1] }, points: [] } as TerrainSpec,
  },
  veles: {
    bbox: { s: 41.62, w: 21.42, n: 42.00, e: 22.062 },
    tiles: [10, 6] as [number, number],
    files: { raw: 'data/veles_raw.json', scene: 'public/veles.json', terrainBin: 'public/veles-terrain.bin', terrainJson: 'public/veles-terrain.json', overture: 'data/veles_overture.json' },
    cut: [
      { s: 41.875, w: 21.42, n: 41.955, e: 21.545 }, // Батинци's map and the strip west of it
      { s: 41.955, w: 21.42, n: 42.00, e: 21.525 }, // Скопје's and Матка's maps
      { s: 41.80, w: 21.75, n: 42.00, e: 22.062 }, // Свети Николе's map
    ],
    terrain: { cell: 20, smooth: 1, flatWater: true, waterPad: 30, rivers: { river: [6, 2], stream: [2.5, 1.2], canal: [2, 1] }, points: [] } as TerrainSpec,
  },
  kumanovo: {
    bbox: { s: 42.00, w: 21.525, n: 42.36, e: 22.062 },
    tiles: [8, 6] as [number, number],
    files: { raw: 'data/kumanovo_raw.json', scene: 'public/kumanovo.json', terrainBin: 'public/kumanovo-terrain.bin', terrainJson: 'public/kumanovo-terrain.json', overture: 'data/kumanovo_overture.json' },
    cut: [
      { s: 42.04, w: 22.045, n: 42.34, e: 22.062 }, // Кратово's map
      // the Serbian border
      { s: 42.29, w: 21.525, n: 42.36, e: 21.625 }, { s: 42.28, w: 21.625, n: 42.36, e: 21.675 }, { s: 42.29, w: 21.675, n: 42.36, e: 21.725 },
      { s: 42.31, w: 21.725, n: 42.36, e: 21.775 }, { s: 42.35, w: 21.775, n: 42.36, e: 21.875 }, { s: 42.34, w: 22.025, n: 42.36, e: 22.062 },
    ],
    terrain: { cell: 20, smooth: 1, flatWater: true, waterPad: 30, rivers: { river: [6, 2], stream: [2.5, 1.2], canal: [2, 1] }, points: [] } as TerrainSpec,
  },
} satisfies Record<string, { bbox: Box; tiles: [number, number]; files: CityFiles; terrain: TerrainSpec; cut?: Box[] }>;

export type CityName = keyof typeof CITIES;
const isCity = (s: string | undefined): s is CityName => !!s && s in CITIES;

export const CITY: CityName = process.argv.slice(2).find(isCity) ?? (isCity(process.env.CITY) ? process.env.CITY : 'skopje');
export const FILES: CityFiles = CITIES[CITY].files;
export const BBOX = CITIES[CITY].bbox;
/** the rectangles a map leaves out (`cut`): its neighbours' maps inside its bounding rectangle */
export const CUT: Box[] = (CITIES[CITY] as { cut?: Box[] }).cut ?? [];
/** whether a point lies in one of the cut rectangles */
export const inCut = (lat: number, lon: number): boolean => CUT.some((c) => lat > c.s && lat < c.n && lon > c.w && lon < c.e);
export const lat0 = (BBOX.s + BBOX.n) / 2;
export const lon0 = (BBOX.w + BBOX.e) / 2;
const R = 6378137;
export const kx = (Math.cos((lat0 * Math.PI) / 180) * R * Math.PI) / 180;
export const ky = (R * Math.PI) / 180;
// x = east, z = south
export const proj = (lat: number, lon: number): Pt => [(lon - lon0) * kx, -(lat - lat0) * ky];
export const unproj = (x: number, z: number): [lat: number, lon: number] => [lat0 - z / ky, lon0 + x / kx];
export const W = (BBOX.e - BBOX.w) * kx;
export const H = (BBOX.n - BBOX.s) * ky;
