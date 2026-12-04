// The cities on the map and everything that differs between them: data files, camera views,
// labels, the race route, walking info spots. Names are map data (Macedonian, untranslated).
// The city comes from the address (`?city=kavadarci`); without it the map opens on Skopje.
import type { Key } from './i18n.ts';
import type { Vec3 } from './types.ts';
import type { TreeThin } from './city.ts';

export const CITY_IDS = ['skopje', 'kavadarci', 'rostuse', 'ohrid', 'bitola', 'krusevo', 'prilep', 'dojran', 'berovo', 'tetovo', 'resen', 'brod', 'kamenica', 'kocani', 'medzitlija', 'golobrdo', 'kratovo', 'negotino', 'stip', 'strumica', 'vevcani', 'batinci', 'matka', 'demirkapija', 'valandovo', 'vinica', 'korab', 'probistip', 'gevgelija', 'krivapalanka', 'svetinikole', 'debarca', 'delcevo', 'demirhisar', 'radovis', 'novaci', 'crnagora', 'novoselo', 'stobi', 'kicevo', 'mariovo', 'veles', 'kumanovo'] as const;
export type CityId = (typeof CITY_IDS)[number];

/** People living on each map, for the order of the city menu (largest first): the towns in the map's name, 2021 census
 *  of the settlements (Wikipedia's lists, 2026-11-28). Villages where no 2021 figure was found: their last one (Вевчани
 *  2018, Ростуше and Меџитлија 2002). Голо Брдо: Пешкопија (Albania, 2023). Кораб and Матка have no town: 0, last.
 *  A new map needs its line here (a missing one fails the typecheck). */
export const POPULATION: Record<CityId, number> = {
  skopje: 526502, tetovo: 63176 + 32814, bitola: 69287, prilep: 63308, kumanovo: 75051, ohrid: 38818 + 15009, stip: 42000, strumica: 33825, veles: 43716, kicevo: 31000,
  kavadarci: 32038, kocani: 24632, radovis: 16690, gevgelija: 15156 + 5244, golobrdo: 14710, krivapalanka: 13481, delcevo: 13585, svetinikole: 13220, rostuse: 11735 + 872 + 212,
  negotino: 12488, probistip: 9760, vinica: 8584, berovo: 5850 + 2471, resen: 7904, demirhisar: 7260, batinci: 7267, kratovo: 5401,
  kamenica: 4368, krusevo: 4104, valandovo: 3671, brod: 3643, demirkapija: 2643, vevcani: 2343, debarca: 4410, dojran: 997 + 413,
  medzitlija: 155, korab: 0, matka: 0, novaci: 0, crnagora: 0, novoselo: 0, stobi: 0, mariovo: 0,
};
/** The city menu's order (the owner's rule, 2026-11-28): these first, in this order; then the rest by POPULATION,
 *  the most people first; MENU_LAST at the very bottom. */
export const MENU_FIRST: CityId[] = ['skopje', 'kavadarci', 'ohrid', 'krusevo', 'bitola', 'rostuse'];
export const MENU_LAST: CityId[] = ['golobrdo'];
export const MENU_ORDER: CityId[] = [
  ...MENU_FIRST,
  ...CITY_IDS.filter((id) => !MENU_FIRST.includes(id) && !MENU_LAST.includes(id)).sort((a, b) => POPULATION[b] - POPULATION[a]),
  ...MENU_LAST,
];
export const DEFAULT_CITY: CityId = 'skopje';
export const isCityId = (s: string | null | undefined): s is CityId => !!s && (CITY_IDS as readonly string[]).includes(s);

/** A camera view: around a lat/lon, an exact place from the data (with a lat/lon fallback) or a scene point. */
export interface ViewSpec { ll?: [lat: number, lon: number]; place?: string; xyz?: Vec3; d: number; polar: number; az: number }
export type LabelKind = 'district' | 'landmark' | 'river';
/** [name, lat, lon, lift above the ground, key in data.places (exact OSM position, preferred), kind (default landmark)] */
export type LabelSpec = [name: string, lat: number, lon: number, lift: number, key?: string, kind?: LabelKind];
/** Race ring: [name, lat, lon, height above ground, key in data.places]; lat/lon null = next to the Millennium Cross. */
export type RingSpec = [name: string, lat: number | null, lon: number | null, agl: number, key?: string];
/** Walking info card: [key (text: i18n `info.<key>`), name, lat, lon, radius, key in data.places] */
export type SpotSpec = [key: string, name: string, lat: number, lon: number, radius: number, place?: string];

export interface CitySpec {
  id: CityId;
  /** the town's name (map data) and its old telephone code, shown on the badge */
  name: string;
  code: string;
  /** the browser tab's icon (public/): Skopje's coat of arms, Kavadarci's flag, Bitola's clock tower, Ohrid's Канео… */
  icon: string;
  files: { scene: string; terrainBin: string; terrainJson: string };
  /** expected scene JSON size, for the progress bar when the server sends no length */
  sceneBytes: number;
  /** camera views; `center` is the default, `overview` the whole map */
  views: Record<string, ViewSpec>;
  /** district names, shown when zoomed out */
  districts: [name: string, lat: number, lon: number, lift?: number][];
  labels: LabelSpec[];
  route: RingSpec[];
  spots: SpotSpec[];
  /** paragliders circle over the slope north of the Millennium Cross (Skopje only) */
  gliders: boolean;
  /** red ЈСП city buses in the traffic and the drivable double-decker (🚌): Skopje only */
  buses: boolean;
  /** heights are drawn this many times taller than real (1 = true heights) */
  terrainExag: number;
  /** far-ground textures at half size for chunks whose draped ground has fewer vertices than this
   *  (bare hills); 0 / unset: every chunk at full size (Skopje) */
  sparseFar?: number;
  /** fewer, larger trees in green areas far from the town (loading time and memory); unset: everywhere alike (Skopje) */
  treeThin?: TreeThin;
  /** the tree line, m above the map's lowest point: green areas above it stay bare (high mountains); unset: none */
  treeLine?: number;
  /** vineyards and fields on open, gentle land up to this height (m); unset: none (Skopje) */
  vineyards?: number;
  /** the share of those plots that are vineyards, the rest fields (default 0.52, Tikveš) */
  vineShare?: number;
  /** rice paddies on the low plain (Кочани): [share of the farm plots, up to this height in m above the map's lowest point] */
  rice?: [share: number, top: number];
  /** how the walking person looks: Итар Пејо in folk costume, a man in a dark suit (Kavadarci), or
   *  Милтон Манаки with his film camera (Bitola; his action films an оро instead of dancing it) */
  walker: 'pejo' | 'suit' | 'manaki' | 'singo';
  /** the companion Шарпланинец in the dark coat of the Пелистер sheepdogs (Bitola); unset: grey-sand */
  darkDog?: boolean;
  /** weather preset 'vodno' is called by the local mountain; the firefighting water source */
  snowLabel: Key;
  refillLabel: Key;
  /** the record time is kept per race route */
  bestRaceKey: string;
  /** the firefighting tow banner (map data, not translated): after a fire is out; after a roll or a loop */
  banners: { fire: string; roll: string };
}

export const CITIES: Record<CityId, CitySpec> = {
  skopje: {
    id: 'skopje', name: 'Скопје', code: '091', icon: './favicon-skopje.svg',
    files: { scene: './skopje.json', terrainBin: './terrain.bin', terrainJson: './terrain.json' },
    sceneBytes: 7e6,
    views: {
      center: { ll: [41.9968, 21.4318], d: 620, polar: 0.74, az: 0.08 },
      kale: { ll: [42.0012, 21.4355], d: 640, polar: 0.72, az: 0.3 },
      park: { place: 'park', ll: [42.0075, 21.4190], d: 1000, polar: 0.72, az: -0.25 },
      vodno: { ll: [41.9725, 21.4020], d: 3600, polar: 1.02, az: Math.PI - 0.25 },
      overview: { xyz: [0, 60, 600], d: 19000, polar: 0.7, az: 0 },
    },
    districts: [
      ['Центар', 41.9930, 21.4250], ['Карпош', 42.0040, 21.3920], ['Аеродром', 41.9850, 21.4720],
      ['Кисела Вода', 41.9760, 21.4420], ['Чаир', 42.0110, 21.4420], ['Бутел', 42.0330, 21.4430],
      ['Гази Баба', 42.0130, 21.4800], ['Ѓорче Петров', 42.0090, 21.3560], ['Шуто Оризари', 42.0380, 21.4250],
      ['Водно', 41.9690, 21.4000, 120],
    ],
    labels: [
      ['Плоштад Македонија', 41.9955, 21.4319, 30, 'square'], ['Камен мост', 41.9970, 21.4331, 14], ['Кале', 42.0008, 21.4335, 40, 'kale'],
      ['Стара чаршија', 42.0018, 21.4378, 20, 'bazaar'], ['Порта Македонија', 41.99445, 21.43242, 30, 'porta'], ['Градски парк', 42.0075, 21.4190, 25, 'park'],
      ['Национална арена', 42.00575, 21.42551, 40, 'arena'], ['Зоолошка градина', 42.0064, 21.41767, 20, 'zoo'], ['Вардар', 41.9994, 21.4110, 6, undefined, 'river'],
      ['Телекомуникациски центар', 41.99834, 21.42988, 34, 'telecom'], ['Даут-пашин амам', 41.99872, 21.43572, 14, 'hamam'],
      ['Св. Спас', 42.00082, 21.43572, 10, 'spas'], ['Сити Мол', 42.00468, 21.39177, 24, 'mall'],
      ['Железничка станица', 41.99096, 21.44589, 24, 'station'],
    ],
    route: [
      ['Плоштад Македонија', 41.9955, 21.4319, 85, 'square'],
      ['Камен мост', 41.9970, 21.4331, 65],
      ['Кале', 42.0003, 21.4327, 105],
      ['Стара чаршија', 42.0018, 21.4378, 85, 'bazaar'],
      ['Национална арена', 42.00575, 21.42551, 95, 'arena'],
      ['Градски парк', 42.0075, 21.4190, 85, 'park'],
      ['Зоолошка градина', 42.0064, 21.41767, 95, 'zoo'],
      ['Карпош', 42.0040, 21.3950, 130],
      ['Средно Водно', 41.9800, 21.4070, 120],
      ['Милениумски крст', null, null, 125],
      ['Кисела Вода', 41.9820, 21.4400, 115],
      ['Плоштад', 41.9955, 21.4319, 80, 'square'],
    ],
    spots: [
      ['square', 'Плоштад Македонија', 41.9955, 21.4319, 60, 'square'],
      ['bridge', 'Камен мост', 41.9970, 21.4331, 35],
      ['kale', 'Кале', 42.0008, 21.4335, 110, 'kale'],
      ['bazaar', 'Стара чаршија', 42.0018, 21.4378, 90, 'bazaar'],
      ['hamam', 'Даут-пашин амам', 41.99872, 21.43572, 40, 'hamam'],
      ['spas', 'Св. Спас', 42.00082, 21.43572, 35, 'spas'],
      ['porta', 'Порта Македонија', 41.99445, 21.43242, 40, 'porta'],
      ['station', 'Железничка станица', 41.99096, 21.44589, 80, 'station'],
      ['telecom', 'Телекомуникациски центар', 41.99834, 21.42988, 60, 'telecom'],
    ],
    gliders: true,
    buses: true,
    terrainExag: 1.12, // Skopje's look since v1 (Vodno a little more dramatic)
    walker: 'pejo',
    snowLabel: 'weather.vodno',
    refillLabel: 'fire.refill',
    bestRaceKey: 'skopje.bestRace',
    banners: { fire: 'Стојанче го спаси градот', roll: 'Село гори, баба се чешла' },
  },
  kavadarci: {
    id: 'kavadarci', name: 'Кавадарци', code: '043', icon: './favicon-kavadarci.svg',
    files: { scene: './kavadarci.json', terrainBin: './kavadarci-terrain.bin', terrainJson: './kavadarci-terrain.json' },
    sceneBytes: 2.4e6,
    views: {
      center: { place: 'square', ll: [41.43344, 22.01227], d: 560, polar: 0.74, az: 0.08 },
      ossuary: { place: 'ossuary', ll: [41.43261, 22.02287], d: 520, polar: 0.8, az: 0.6 },
      vatasa: { place: 'vatasa', ll: [41.40188, 22.02834], d: 700, polar: 0.78, az: -0.3 },
      lake: { ll: [41.3380, 21.9620], d: 19500, polar: 0.73, az: 1.66 }, // the whole of Тиквешко Езеро from the east: the dam on the right
      dam: { place: 'dam', ll: [41.4031, 21.9378], d: 650, polar: 1.05, az: 2.3 }, // Брана Тиквеш from downstream, the lake behind
      ludamara: { ll: [41.43900, 22.01585], d: 120, polar: 1.0, az: -0.3 }, // the Луда Мара's channel from upstream, a bridge and a cascade
      // the map is 17.7 × 23.6 km, longer north–south than the narrow lens (28°) shows from the south:
      // seen from the east, the length runs across the screen
      overview: { ll: [41.3620, 21.9700], d: 25000, polar: 0.6, az: Math.PI / 2 },
    },
    districts: [
      ['Кавадарци', 41.4380, 22.0090], ['Ваташа', 41.4164, 22.0191], ['Глишиќ', 41.4528, 22.0247],
      ['Тиквешко Езеро', 41.3093, 21.9728], // its widest part, half way along
      // villages round the lake and along the Црна Река (OSM place nodes)
      ['Возарци', 41.4286, 21.9242], ['Шивец', 41.4480, 21.9309], ['Дреново', 41.4191, 21.8897],
      ['Брушани', 41.4007, 21.9544], ['Ресава', 41.3883, 21.9776], ['Драдња', 41.3958, 21.9062],
      ['Добротино', 41.3742, 21.9345], ['Шешково', 41.3698, 21.9095], ['Праведник', 41.3422, 21.9337],
      ['Галиште', 41.3201, 21.8645], ['Бегниште', 41.3678, 21.9975], ['Кошани', 41.3562, 22.0149],
      ['Драгожел', 41.3227, 22.0174],
    ],
    labels: [
      ['Плоштад Маршал Тито', 41.43344, 22.01227, 24, 'square'],
      ['Споменик на револуцијата', 41.43322, 22.01231, 9, 'revolution'],
      ['Дом на културата', 41.434017, 22.012032, 16, 'culture'],
      ['Зелен пазар', 41.434509, 22.012778, 14, 'market'],
      ['Општина Кавадарци', 41.43287, 22.01222, 18, 'townhall'],
      ['Споменик Киро Крстев и Димче Мирчев', 41.43364, 22.01948, 13, 'heroes'],
      ['Спомен-костурница', 41.43261, 22.02287, 28, 'ossuary'],
      ['Музеј Галерија', 41.43437, 22.01652, 16, 'museum'],
      ['Градски стадион', 41.43511, 22.02336, 14, 'stadium'],
      ['Св. Димитриј', 41.43459, 22.00856, 20, 'dimitrij'],
      ['Св. Петка', 41.44312, 22.00832, 25, 'petka'],
      ['Спомен-парк Ваташа', 41.40188, 22.02834, 24, 'vatasa'],
      ['Катунишко Езеро', 41.39186, 22.03766, 12, 'katunisko'],
      ['Луда Мара', 41.43333, 22.01575, 6, undefined, 'river'],
      ['Брана Тиквеш', 41.40300, 21.93780, 22, 'dam'],
      ['Црна Река', 41.4336, 21.9204, 6, undefined, 'river'], // below the dam, past Возарци
      ['Црна Река', 41.2824, 21.8929, 6, undefined, 'river'], // where it flows into the lake
      ['ХЕЦ Тиквеш', 41.40473, 21.93636, 24, 'hpp'],
    ],
    route: [
      ['Плоштад Маршал Тито', 41.43344, 22.01227, 70, 'square'],
      ['Св. Димитриј', 41.43459, 22.00856, 75, 'dimitrij'],
      ['Глишиќ', 41.4528, 22.0247, 95],
      ['Спомен-костурница', 41.43261, 22.02287, 85, 'ossuary'],
      ['Споменик Киро Крстев и Димче Мирчев', 41.43364, 22.01948, 70, 'heroes'],
      ['Ваташа', 41.4164, 22.0191, 90],
      ['Спомен-парк Ваташа', 41.40188, 22.02834, 85, 'vatasa'],
      ['Тиквешко Езеро', 41.3952, 21.9690, 55],
      ['Брана Тиквеш', 41.4012, 21.9372, 45], // over the water just in front of the crest
      ['Музеј Галерија', 41.43437, 22.01652, 70, 'museum'],
      ['Плоштад', 41.43344, 22.01227, 65, 'square'],
    ],
    spots: [
      ['k.square', 'Плоштад Маршал Тито', 41.43344, 22.01227, 55, 'square'],
      ['k.revolution', 'Споменик на револуцијата', 41.43322, 22.01231, 18, 'revolution'],
      ['k.townhall', 'Општина Кавадарци', 41.43287, 22.01222, 34, 'townhall'],
      ['k.culture', 'Дом на културата „Иван Мазов-Климе“', 41.434017, 22.012032, 30, 'culture'],
      ['k.market', 'Градски зелен пазар', 41.434509, 22.012778, 32, 'market'],
      ['k.heroes', 'Споменик Киро Крстев и Димче Мирчев', 41.43364, 22.01948, 30, 'heroes'],
      ['k.stadium', 'Градски стадион', 41.43511, 22.02336, 75, 'stadium'],
      ['k.ossuary', 'Спомен-костурница', 41.43261, 22.02287, 60, 'ossuary'],
      ['k.museum', 'Музеј Галерија Кавадарци', 41.43437, 22.01652, 35, 'museum'],
      ['k.vatasa', 'Спомен-парк Ваташа', 41.40188, 22.02834, 70, 'vatasa'],
      ['k.lake', 'Катунишко Езеро', 41.39186, 22.03766, 90, 'katunisko'],
      ['k.dam', 'Брана Тиквеш', 41.40300, 21.93780, 90, 'dam'],
    ],
    gliders: false,
    buses: false, // Kavadarci has no red ЈСП buses
    terrainExag: 1, // true heights
    // ~1.1 million forest trees on the hills round Тиквешко Езеро took most of the loading time:
    // full density round the town, a tenth (drawn larger) from ~9 km out
    treeThin: { ll: [41.43344, 22.01227], near: 3500, far: 9000, min: 0.1, grow: 1.7 },
    sparseFar: 1500, // most of the 432 chunks are bare hills round the lake: their far textures at half size
    vineyards: 520, // Тиквеш: vineyards and fields on the gentle hills round the town (aerial image)
    walker: 'suit',
    snowLabel: 'weather.hills',
    refillLabel: 'fire.refill.lake',
    bestRaceKey: 'skopje.bestRace.kavadarci',
    banners: { fire: 'Митко го спаси градот!', roll: 'Шо ги ебам нека му а мислат' },
  },
  bitola: {
    id: 'bitola', name: 'Битола', code: '097', icon: './favicon-bitola.svg',
    files: { scene: './bitola.json', terrainBin: './bitola-terrain.bin', terrainJson: './bitola-terrain.json' },
    sceneBytes: 5.3e6,
    views: {
      center: { place: 'square', ll: [41.03019, 21.3349], d: 560, polar: 0.74, az: 0.08 },
      shirok: { ll: [41.02700, 21.33610], d: 420, polar: 0.82, az: -0.15 }, // Широк Сокак from the south, Магнолија at its end
      heraclea: { place: 'heraclea', ll: [41.01111, 21.3424], d: 520, polar: 0.8, az: 0.4 },
      pelister: { place: 'pelister', ll: [41.00266, 21.18319], d: 5200, polar: 0.95, az: -Math.PI / 2 }, // the peak from the town, the plain behind the camera
      lakes: { place: 'golemo', ll: [40.96804, 21.20457], d: 1500, polar: 0.9, az: 0.4 }, // Пелистерски очи: Големо and Мало Езеро
      overview: { ll: [41.0200, 21.2830], d: 21000, polar: 0.62, az: 0 },
    },
    districts: [
      ['Битола', 41.0340, 21.3420], ['Баир', 41.03818, 21.33388], ['Ушици', 41.04037, 21.34186], ['Боримечка', 41.02177, 21.34748],
      ['Ново Стрежево', 41.05031, 21.33879], ['Горно Оризари', 41.05037, 21.34596], ['Пелистер', 41.00266, 21.18319, 80],
      // villages in the plain and on the slopes of Баба (OSM place nodes)
      ['Буково', 40.99475, 21.33244], ['Брусник', 41.02337, 21.28552], ['Лавци', 41.01445, 21.30206], ['Дихово', 41.0308, 21.26421],
      ['Нижеполе', 41.00891, 21.24456], ['Магарево', 41.04268, 21.23827], ['Трново', 41.04284, 21.24662], ['Братин Дол', 41.05527, 21.26149],
      ['Ротино', 41.05694, 21.2108], ['Раштани', 41.05271, 21.32543], ['Крклино', 41.07283, 21.33393], ['Кравари', 40.99576, 21.37883],
      ['Крстоар', 40.9917, 21.34701], ['Орехово', 40.98321, 21.31125], ['Бистрица', 40.98019, 21.36771], ['Поешево', 41.01564, 21.39125],
      ['Долно Оризари', 41.05098, 21.37793], ['Карамани', 41.06418, 21.39689],
    ],
    labels: [
      ['Плоштад Магнолија', 41.03019, 21.3349, 24, 'square'],
      ['Саат-кула', 41.03049, 21.33474, 34, 'clock'],
      ['Широк Сокак', 41.02600, 21.33610, 14],
      ['Безистен', 41.03280, 21.33650, 14, 'bezisten'],
      ['Стара чаршија', 41.03350, 21.33720, 20],
      ['Ајдар-кади џамија', 41.03497, 21.33847, 22, 'ajdar'],
      ['Исак џамија', 41.0321, 21.33402, 22, 'isak'],
      ['Св. Димитриј', 41.02999, 21.33392, 20, 'dimitrij'],
      ['Дом на култура', 41.02797, 21.33473, 16, 'culture'],
      ['Музеј на Битола', 41.0238, 21.33565, 16, 'museum'],
      ['Градски парк', 41.0225, 21.3330, 20, 'park'],
      ['Хераклеа Линкестис', 41.01111, 21.3424, 18, 'heraclea'],
      ['Драгор', 41.0323, 21.32275, 6, undefined, 'river'],
      ['Пелистер', 41.00266, 21.18319, 40, 'pelister'],
      ['Големо Езеро', 40.96804, 21.20457, 12, 'golemo'],
      ['Мало Езеро', 40.97743, 21.18625, 10, 'malo'],
    ],
    route: [
      ['Плоштад Магнолија', 41.03019, 21.3349, 70, 'square'],
      ['Широк Сокак', 41.02600, 21.33610, 60],
      ['Градски парк', 41.0225, 21.3330, 75, 'park'],
      ['Хераклеа Линкестис', 41.01111, 21.3424, 70, 'heraclea'],
      ['Буково', 40.99475, 21.33244, 90],
      ['Нижеполе', 41.00891, 21.24456, 110],
      ['Големо Езеро', 40.96804, 21.20457, 80, 'golemo'],
      ['Пелистер', 41.00266, 21.18319, 90, 'pelister'],
      ['Магарево', 41.04268, 21.23827, 110],
      ['Дихово', 41.0308, 21.26421, 95],
      ['Ајдар-кади џамија', 41.03497, 21.33847, 75, 'ajdar'],
      ['Плоштад', 41.03019, 21.3349, 65, 'square'],
    ],
    spots: [
      ['b.square', 'Плоштад Магнолија', 41.03019, 21.3349, 55, 'square'],
      ['b.clock', 'Саат-кула', 41.03049, 21.33474, 25, 'clock'],
      ['b.shirok', 'Широк Сокак', 41.02600, 21.33610, 60],
      ['b.bezisten', 'Безистен', 41.03280, 21.33650, 35, 'bezisten'],
      ['b.ajdar', 'Ајдар-кади џамија', 41.03497, 21.33847, 30, 'ajdar'],
      ['b.isak', 'Исак џамија', 41.0321, 21.33402, 30, 'isak'],
      ['b.dimitrij', 'Св. Димитриј', 41.02999, 21.33392, 30, 'dimitrij'],
      ['b.museum', 'Музеј на Битола', 41.0238, 21.33565, 40, 'museum'],
      ['b.heraclea', 'Хераклеа Линкестис', 41.01111, 21.3424, 120, 'heraclea'],
      ['b.pelister', 'Пелистер', 41.00266, 21.18319, 120, 'pelister'],
      ['b.lakes', 'Пелистерски очи', 40.96804, 21.20457, 200, 'golemo'],
    ],
    gliders: false,
    buses: false, // no red ЈСП buses (and no drivable double-decker) in Bitola
    terrainExag: 1, // true heights
    // the national park's forest on Баба: full density round the town, thinner (drawn larger) up the mountain
    treeThin: { ll: [41.03019, 21.3349], near: 4000, far: 9000, min: 0.12, grow: 1.6 },
    sparseFar: 1500,
    // Пелагонија: wheat and other fields on the plain round the town, a few vineyards
    vineyards: 700,
    vineShare: 0.08,
    walker: 'manaki',
    darkDog: true,
    snowLabel: 'weather.pelister',
    refillLabel: 'fire.refill.pelister',
    bestRaceKey: 'skopje.bestRace.bitola',
    banners: { fire: 'Манаки го сними спасувањето!', roll: 'Ај на Широк Сокак!' },
  },
  ohrid: {
    id: 'ohrid', name: 'Охрид, Струга', code: '096', icon: './favicon-ohrid.svg',
    files: { scene: './ohrid.json', terrainBin: './ohrid-terrain.bin', terrainJson: './ohrid-terrain.json' },
    sceneBytes: 9.4e6,
    views: {
      center: { place: 'square', ll: [41.11276, 20.79939], d: 600, polar: 0.74, az: 0.08 },
      kaneo: { place: 'kaneo', ll: [41.11112, 20.78877], d: 330, polar: 0.92, az: 0.9 }, // from the lake, the church on its rock
      samuil: { place: 'samuil', ll: [41.11524, 20.79109], d: 700, polar: 0.8, az: -0.2 },
      plaosnik: { place: 'plaosnik', ll: [41.11242, 20.79098], d: 380, polar: 0.82, az: 0.5 },
      struga: { place: 'struga', ll: [41.17780, 20.67850], d: 1400, polar: 0.78, az: 0.2 },
      naum: { place: 'naum', ll: [40.91395, 20.74064], d: 520, polar: 0.85, az: 2.6 },
      olake: { ll: [41.00000, 20.73500], d: 13000, polar: 1.18, az: Math.PI }, // down the length of the lake from above Ohrid, Св. Наум and Pogradec far off
      // the map is 19 × 35 km, much longer north–south: seen from the north, down the lake (the far end in the haze)
      overview: { ll: [41.05000, 20.73000], d: 24000, polar: 0.95, az: Math.PI },
    },
    districts: [
      ['Охрид', 41.1172, 20.8030], ['Струга', 41.1780, 20.6780], ['Охридско Езеро', 41.0300, 20.7200, 0],
      ['Поградец', 40.9020, 20.6540], ['Пештани', 41.0090, 20.8110], ['Трпејца', 40.9580, 20.7800], ['Љубаништа', 40.9230, 20.7600],
      ['Лагадин', 41.0560, 20.8060], ['Велгошти', 41.1270, 20.8240], ['Калишта', 41.1600, 20.6560], ['Радожда', 41.1050, 20.6380],
      ['Подмоље', 41.1460, 20.7490], ['Шум', 41.1900, 20.7160], ['Лин', 41.0600, 20.6350], ['Галичица', 40.9900, 20.8350, 120],
    ],
    labels: [
      ['Св. Јован Канео', 41.11112, 20.78877, 18, 'kaneo'],
      ['Самоилова тврдина', 41.11524, 20.79109, 30, 'samuil'],
      ['Плаошник', 41.11242, 20.79098, 22, 'plaosnik'],
      ['Св. Софија', 41.11205, 20.79418, 20, 'sofija'],
      ['Антички театар', 41.11465, 20.79380, 12, 'theatre'],
      ['Стара чаршија', 41.11420, 20.79950, 18],
      ['Чинар', 41.11602, 20.80032, 14],
      ['Св. Наум', 40.91395, 20.74064, 22, 'naum'],
      ['Залив на коските', 40.99436, 20.79813, 14, 'bones'],
      ['Црн Дрим', 41.17750, 20.67600, 6, undefined, 'river'],
    ],
    route: [
      ['Плоштад', 41.11276, 20.79939, 70, 'square'],
      ['Св. Софија', 41.11205, 20.79418, 75, 'sofija'],
      ['Св. Јован Канео', 41.11112, 20.78877, 60, 'kaneo'],
      ['Самоилова тврдина', 41.11524, 20.79109, 90, 'samuil'],
      ['Подмоље', 41.1460, 20.7490, 70],
      ['Струга', 41.17780, 20.67850, 70, 'struga'],
      ['Калишта', 41.1600, 20.6560, 60],
      ['Охридско Езеро', 41.0800, 20.7200, 45],
      ['Св. Наум', 40.91395, 20.74064, 70, 'naum'],
      ['Залив на коските', 40.99436, 20.79813, 55, 'bones'],
      ['Плаошник', 41.11242, 20.79098, 75, 'plaosnik'],
      ['Плоштад', 41.11276, 20.79939, 65, 'square'],
    ],
    spots: [
      ['o.square', 'Плоштад', 41.11276, 20.79939, 60, 'square'],
      ['o.kaneo', 'Св. Јован Канео', 41.11112, 20.78877, 40, 'kaneo'],
      ['o.samuil', 'Самоилова тврдина', 41.11524, 20.79109, 120, 'samuil'],
      ['o.plaosnik', 'Плаошник', 41.11242, 20.79098, 50, 'plaosnik'],
      ['o.sofija', 'Св. Софија', 41.11205, 20.79418, 40, 'sofija'],
      ['o.theatre', 'Антички театар', 41.11465, 20.79380, 40, 'theatre'],
      ['o.struga', 'Струга', 41.17780, 20.67850, 120, 'struga'],
      ['o.naum', 'Св. Наум', 40.91395, 20.74064, 80, 'naum'],
      ['o.bones', 'Залив на коските', 40.99436, 20.79813, 80, 'bones'],
      ['o.lake', 'Охридско Езеро', 41.11050, 20.79900, 60],
    ],
    gliders: false,
    buses: false, // no red ЈСП buses: Skopje only
    terrainExag: 1, // true heights
    // Галичица's forest and the hills round the lake: full density round Ohrid, thinner (drawn larger) far out
    treeThin: { ll: [41.11276, 20.79939], near: 4000, far: 10000, min: 0.1, grow: 1.7 },
    sparseFar: 1500,
    walker: 'pejo',
    snowLabel: 'weather.galicica',
    refillLabel: 'fire.refill.ohrid',
    bestRaceKey: 'skopje.bestRace.ohrid',
    banners: { fire: 'Охридската пастрмка го спаси градот!', roll: 'Ајде на Канео!' },
  },
  rostuse: {
    id: 'rostuse', name: 'Ростуше, Дебар, Маврово', code: '042', icon: './favicon-rostuse.svg',
    files: { scene: './rostuse.json', terrainBin: './rostuse-terrain.bin', terrainJson: './rostuse-terrain.json' },
    sceneBytes: 5e6,
    views: {
      center: { ll: [41.61050, 20.59950], d: 650, polar: 0.76, az: 0.08 },
      bigorski: { place: 'bigorski', ll: [41.62116, 20.60940], d: 190, polar: 0.98, az: -1.9 }, // from the valley (west), the konaks up the slope
      debar: { ll: [41.52150, 20.52650], d: 1400, polar: 0.8, az: 0.2 },
      mavrovo: { ll: [41.68500, 20.76500], d: 6500, polar: 1.0, az: 0.5 }, // Мавровско Езеро from the south, Бистра behind the camera
      galicnik: { place: 'galicnik', ll: [41.59403, 20.65312], d: 700, polar: 0.86, az: -0.6 },
      // the map is 27 × 37 km of mountains: seen from the south-west, the two lakes at the ends
      overview: { ll: [41.59000, 20.68000], d: 23000, polar: 0.92, az: -0.6 },
    },
    districts: [
      ['Ростуше', 41.6105, 20.5995], ['Дебар', 41.5215, 20.5265], ['Маврово', 41.6500, 20.7370], ['Маврови Анови', 41.7050, 20.7600],
      ['Галичник', 41.5940, 20.6531], ['Жировница', 41.6740, 20.5870], ['Бистра', 41.6300, 20.7000, 80],
      ['Дебарско Езеро', 41.4600, 20.5500, 0], ['Мавровско Езеро', 41.6900, 20.7700, 0],
    ],
    labels: [
      ['Бигорски манастир', 41.62116, 20.60940, 30, 'bigorski'],
      ['Св. Никола', 41.66003, 20.73552, 12, 'nikola'],
      ['Брана Шпиље', 41.49385, 20.50558, 16, 'dam'],
      ['Свети Град', 41.44833, 20.59319, 16, 'svetigrad'],
      ['Дримколски манастир', 41.41366, 20.57021, 14],
      ['Радика', 41.6000, 20.5900, 6, undefined, 'river'],
      ['Црн Дрим', 41.4300, 20.5500, 6, undefined, 'river'],
    ],
    route: [
      ['Ростуше', 41.6105, 20.5995, 80],
      ['Бигорски манастир', 41.62116, 20.60940, 80, 'bigorski'],
      ['Жировница', 41.6740, 20.5870, 90],
      ['Маврово', 41.6500, 20.7370, 90],
      ['Мавровско Езеро', 41.6900, 20.7700, 50],
      ['Маврови Анови', 41.7050, 20.7600, 80],
      ['Галичник', 41.5940, 20.6531, 100, 'galicnik'],
      ['Дебар', 41.5215, 20.5265, 90],
      ['Брана Шпиље', 41.49385, 20.50558, 60, 'dam'],
      ['Дебарско Езеро', 41.4600, 20.5500, 50],
      ['Ростуше', 41.6105, 20.5995, 70],
    ],
    spots: [
      ['r.rostuse', 'Ростуше', 41.6105, 20.5995, 150],
      ['r.bigorski', 'Бигорски манастир', 41.62116, 20.60940, 60, 'bigorski'],
      ['r.debar', 'Дебар', 41.5215, 20.5265, 300],
      ['r.debarlake', 'Дебарско Езеро', 41.49385, 20.50558, 300, 'dam'],
      ['r.mavrovo', 'Мавровско Езеро', 41.6500, 20.7370, 300],
      ['r.nikola', 'Св. Никола', 41.66003, 20.73552, 50, 'nikola'],
      ['r.galicnik', 'Галичник', 41.5940, 20.6531, 200, 'galicnik'],
    ],
    gliders: false,
    buses: false, // no red ЈСП buses: Skopje only
    terrainExag: 1, // true heights
    // the forests of Бистра and the Радика valley: full density round Ростуше and Бигорски, thinner (drawn larger) far out
    treeThin: { ll: [41.61500, 20.60500], near: 2500, far: 7000, min: 0.035, grow: 2.2 },
    sparseFar: 1500,
    walker: 'pejo',
    snowLabel: 'weather.bistra',
    refillLabel: 'fire.refill.rostuse',
    bestRaceKey: 'skopje.bestRace.rostuse',
    banners: { fire: 'Бигорски е спасен!', roll: 'Ајде на Галичка свадба!' },
  },
  prilep: {
    id: 'prilep', name: 'Прилеп', code: '098', icon: './favicon-prilep.svg',
    files: { scene: './prilep.json', terrainBin: './prilep-terrain.bin', terrainJson: './prilep-terrain.json' },
    sceneBytes: 4.4e6,
    views: {
      center: { place: 'square', ll: [41.34560, 21.55300], d: 560, polar: 0.74, az: 0.08 },
      markovi: { ll: [41.36165, 21.53850], d: 1100, polar: 0.86, az: 0.35 }, // the fortress hill from the town
      mogila: { place: 'mogila', ll: [41.33424, 21.55457], d: 240, polar: 0.92, az: 0.5 },
      treskavec: { place: 'treskavec', ll: [41.40378, 21.53811], d: 520, polar: 0.9, az: 0.5 },
      plake: { ll: [41.38750, 21.60000], d: 1300, polar: 0.98, az: 0.6 }, // under the clouds (about 1 km up)
      overview: { ll: [41.36000, 21.56000], d: 17000, polar: 0.66, az: 0 },
    },
    districts: [
      ['Прилеп', 41.3440, 21.5560], ['Варош', 41.3585, 21.5330], ['Дабница', 41.3725, 21.5605], ['Оревоец', 41.3666, 21.5983],
      ['Лениште', 41.3584, 21.6272], ['Селце', 41.3257, 21.5936], ['Златоврв', 41.40604, 21.54194, 60], ['Маркови Кули', 41.36165, 21.53850, 40],
    ],
    labels: [
      ['Саат-кула', 41.34589, 21.55505, 44, 'pclock'],
      ['Стара чаршија', 41.34560, 21.55500, 18],
      ['Чарши џамија', 41.34553, 21.55530, 16],
      ['Маркови Кули', 41.36165, 21.53850, 40],
      ['Могила на непобедените', 41.33424, 21.55457, 14, 'mogila'],
      ['Трескавец', 41.40378, 21.53811, 24, 'treskavec'],
      ['Прилепско Езеро', 41.38750, 21.60000, 10],
      ['Театар Војдан Чернодрински', 41.34166, 21.55804, 16],
      ['Варошки манастир', 41.36027, 21.53426, 14],
    ],
    route: [
      ['Плоштад', 41.34560, 21.55300, 70, 'square'],
      ['Саат-кула', 41.34589, 21.55505, 80, 'pclock'],
      ['Варош', 41.3585, 21.5330, 80],
      ['Маркови Кули', 41.36165, 21.53850, 110],
      ['Трескавец', 41.40378, 21.53811, 90, 'treskavec'],
      ['Дабница', 41.3725, 21.5605, 80],
      ['Прилепско Езеро', 41.38750, 21.60000, 50],
      ['Оревоец', 41.3666, 21.5983, 80],
      ['Селце', 41.3257, 21.5936, 90],
      ['Могила на непобедените', 41.33424, 21.55457, 60, 'mogila'],
      ['Плоштад', 41.34560, 21.55300, 65, 'square'],
    ],
    spots: [
      ['p.square', 'Плоштад', 41.34560, 21.55300, 60, 'square'],
      ['p.clock', 'Саат-кула', 41.34589, 21.55505, 30, 'pclock'],
      ['p.markovi', 'Маркови Кули', 41.36165, 21.53850, 200],
      ['p.mogila', 'Могила на непобедените', 41.33424, 21.55457, 50, 'mogila'],
      ['p.treskavec', 'Трескавец', 41.40378, 21.53811, 80, 'treskavec'],
      ['p.lake', 'Прилепско Езеро', 41.38750, 21.60000, 250],
    ],
    gliders: false,
    buses: false, // no red ЈСП buses: Skopje only
    terrainExag: 1, // true heights
    treeThin: { ll: [41.34560, 21.55300], near: 3500, far: 8000, min: 0.12, grow: 1.6 },
    sparseFar: 1500,
    // Пелагонија north of the town: tobacco and wheat fields, a few vineyards
    vineyards: 760,
    vineShare: 0.1,
    walker: 'pejo',
    snowLabel: 'weather.zlatovrv',
    refillLabel: 'fire.refill.prilep',
    bestRaceKey: 'skopje.bestRace.prilep',
    banners: { fire: 'Крале Марко го спаси Прилеп!', roll: 'Ај на Пивофест!' },
  },
  krusevo: {
    id: 'krusevo', name: 'Крушево', code: '048', icon: './favicon-krusevo.svg',
    files: { scene: './krusevo.json', terrainBin: './krusevo-terrain.bin', terrainJson: './krusevo-terrain.json' },
    sceneBytes: 1.5e6,
    views: {
      center: { place: 'square', ll: [41.36858, 21.24895], d: 520, polar: 0.76, az: 0.08 },
      makedonium: { place: 'makedonium', ll: [41.37741, 21.24837], d: 110, polar: 1.08, az: 2.6 },
      meckin: { place: 'meckin', ll: [41.33773, 21.25800], d: 90, polar: 1.1, az: 0.4 },
      overview: { ll: [41.36800, 21.25000], d: 13000, polar: 0.66, az: 0 },
    },
    districts: [
      ['Крушево', 41.3700, 21.2480], ['Бушева Планина', 41.3900, 21.2250, 60], ['Вршник', 41.40254, 21.22326, 40],
    ],
    labels: [
      ['Плоштад Никола Мартиноски', 41.36858, 21.24895, 18, 'square'],
      ['Македониум', 41.37741, 21.24837, 24, 'makedonium'],
      ['Мечкин Камен', 41.33773, 21.25800, 18, 'meckin'],
      ['Спомен-куќа на Тоше Проески', 41.37441, 21.24629, 16, 'toshe'],
      ['Св. Никола', 41.36837, 21.24903, 18, 'nikola'],
      ['Музеј на Илинденското востание', 41.36907, 21.24529, 14, 'museum'],
      ['Споменик на Питу Гули', 41.36497, 21.24973, 10, 'pitu'],
      ['Крушевско Езеро', 41.37900, 21.24250, 8],
    ],
    route: [
      ['Плоштад', 41.36858, 21.24895, 60, 'square'],
      ['Св. Никола', 41.36837, 21.24903, 70, 'nikola'],
      ['Македониум', 41.37741, 21.24837, 70, 'makedonium'],
      ['Крушевско Езеро', 41.37900, 21.24250, 45],
      ['Вршник', 41.40254, 21.22326, 80],
      ['Мечкин Камен', 41.33773, 21.25800, 60, 'meckin'],
      ['Питу Гули', 41.36497, 21.24973, 60, 'pitu'],
      ['Плоштад', 41.36858, 21.24895, 55, 'square'],
    ],
    spots: [
      ['kr.square', 'Плоштад Никола Мартиноски', 41.36858, 21.24895, 50, 'square'],
      ['kr.makedonium', 'Македониум', 41.37741, 21.24837, 60, 'makedonium'],
      ['kr.meckin', 'Мечкин Камен', 41.33773, 21.25800, 50, 'meckin'],
      ['kr.toshe', 'Спомен-куќа на Тоше Проески', 41.37441, 21.24629, 30, 'toshe'],
      ['kr.lake', 'Крушевско Езеро', 41.37900, 21.24250, 120],
    ],
    gliders: false,
    buses: false, // no red ЈСП buses: Skopje only
    terrainExag: 1, // true heights
    treeThin: { ll: [41.36858, 21.24895], near: 3000, far: 7000, min: 0.12, grow: 1.6 },
    sparseFar: 1500,
    walker: 'pejo',
    snowLabel: 'weather.busheva',
    refillLabel: 'fire.refill.krusevo',
    bestRaceKey: 'skopje.bestRace.krusevo',
    banners: { fire: 'Питу Гули го спаси Крушево!', roll: 'Да живее Крушевската Република!' },
  },
  kamenica: {
    id: 'kamenica', name: 'Македонска Каменица', code: '033', icon: './favicon-kamenica.svg',
    files: { scene: './kamenica.json', terrainBin: './kamenica-terrain.bin', terrainJson: './kamenica-terrain.json' },
    sceneBytes: 1.8e6,
    views: {
      center: { place: 'square', ll: [42.02165, 22.58816], d: 480, polar: 0.78, az: 0.1 },
      uspenie: { place: 'uspenie', ll: [42.02192, 22.58817], d: 95, polar: 1.08, az: 0.5 },
      kalimanci: { place: 'dam', ll: [41.97286, 22.58144], d: 1500, polar: 1.0, az: 2.7 },
      sasa: { place: 'mine', ll: [42.11426, 22.51931], d: 1500, polar: 0.9, az: 2.4 },
      overview: { ll: [42.01000, 22.60000], d: 19500, polar: 0.66, az: 0 },
    },
    districts: [
      ['Македонска Каменица', 42.0230, 22.5880], ['Саса', 42.09592, 22.54309, 30], ['Луковица', 42.02003, 22.61399, 30],
      ['Моштица', 42.07123, 22.57705, 30], ['Осогово', 42.1080, 22.6100, 60],
      ['Калиманци', 41.96531, 22.62984, 30], ['Бигла', 41.95721, 22.67400, 30],
    ],
    labels: [
      ['Плоштад', 42.02165, 22.58816, 14, 'square'],
      ['Успение на Пресвета Богородица', 42.02192, 22.58817, 22, 'uspenie'],
      ['Парк на рударите', 42.02181, 22.58855, 10, 'miners'],
      ['Стадион на ФК Саса', 42.01740, 22.58930, 10, 'stadium'],
      ['Езеро Калиманци', 41.99863, 22.60999, 8],
      ['Брана Калиманци', 41.97286, 22.58144, 20, 'dam'],
      ['Калата', 41.98655, 22.59090, 20, 'kalata'],
      ['Рудник Саса', 42.11426, 22.51931, 30, 'mine'],
      ['Каменичка Река', 42.04280, 22.56134, 6, undefined, 'river'],
      ['Брегалница', 41.98880, 22.66170, 6, undefined, 'river'],
    ],
    route: [
      ['Плоштад', 42.02165, 22.58816, 60, 'square'],
      ['Успение', 42.02192, 22.58817, 70, 'uspenie'],
      ['Каменичка Река', 42.04280, 22.56134, 60],
      ['Саса', 42.09592, 22.54309, 70, 'sasa'],
      ['Рудник Саса', 42.11426, 22.51931, 80, 'mine'],
      ['Осогово', 42.10469, 22.59506, 90],
      ['Езеро Калиманци', 42.00402, 22.58942, 40],
      ['Калата', 41.98655, 22.59090, 60, 'kalata'],
      ['Брана Калиманци', 41.97286, 22.58144, 60, 'dam'],
      ['Езеро Калиманци', 41.99593, 22.60757, 40],
      ['Езеро Калиманци', 41.99144, 22.63781, 40],
      ['Брегалница', 41.98880, 22.66170, 50],
      ['Плоштад', 42.02165, 22.58816, 55, 'square'],
    ],
    spots: [
      ['km.square', 'Плоштад', 42.02165, 22.58816, 50, 'square'],
      ['km.uspenie', 'Успение на Пресвета Богородица', 42.02192, 22.58817, 40, 'uspenie'],
      ['km.miners', 'Парк на рударите', 42.02181, 22.58855, 30, 'miners'],
      ['km.lake', 'Езеро Калиманци', 41.97976, 22.58096, 150],
      ['km.kalata', 'Калата', 41.98655, 22.59090, 60, 'kalata'],
      ['km.sasa', 'Рудник Саса', 42.11426, 22.51931, 150, 'mine'],
    ],
    gliders: false,
    buses: false, // no red ЈСП buses: Skopje only
    terrainExag: 1, // true heights
    treeThin: { ll: [42.02165, 22.58816], near: 3000, far: 8000, min: 0.12, grow: 1.6 },
    sparseFar: 1500,
    walker: 'pejo',
    snowLabel: 'weather.osogovo',
    refillLabel: 'fire.refill.kamenica',
    bestRaceKey: 'skopje.bestRace.kamenica',
    banners: { fire: 'Калиманци ја спаси Каменица!', roll: 'Среќно, рудари!' },
  },
  dojran: {
    id: 'dojran', name: 'Дојран', code: '034', icon: './favicon-dojran.svg',
    files: { scene: './dojran.json', terrainBin: './dojran-terrain.bin', terrainJson: './dojran-terrain.json' },
    sceneBytes: 1.4e6,
    views: {
      center: { place: 'square', ll: [41.18694, 22.72239], d: 460, polar: 0.8, az: 1.9 },
      dclock: { place: 'dclock', ll: [41.18503, 22.71975], d: 70, polar: 1.12, az: 1.6 },
      ilija: { place: 'ilija', ll: [41.18881, 22.71922], d: 95, polar: 1.05, az: 2.3 },
      mandra: { place: 'mandra', ll: [41.19628, 22.71722], d: 110, polar: 1.15, az: -1.9 },
      dlake: { ll: [41.19200, 22.71900], d: 2600, polar: 1.3, az: 1.9 }, // from over the lake back to Стар Дојран and its hills, under the clouds
      overview: { ll: [41.20500, 22.74000], d: 14500, polar: 0.66, az: 0 },
    },
    districts: [
      ['Стар Дојран', 41.18273, 22.72160], ['Нов Дојран', 41.21791, 22.70391], ['Дојрани', 41.17859, 22.76106, 40],
      ['Сретеново', 41.17261, 22.73157, 30], ['Николиќ', 41.26369, 22.74751, 30],
    ],
    labels: [
      ['Трите Јавори', 41.18694, 22.72239, 12, 'square'],
      ['Саат-кула', 41.18503, 22.71975, 20, 'dclock'],
      ['Св. Илија', 41.18881, 22.71922, 18, 'ilija'],
      ['Св. Марија Магдалена', 41.18783, 22.71964, 14, 'magdalena'],
      ['Мандра', 41.19628, 22.71722, 8, 'mandra'],
      ['Градска плажа', 41.18659, 22.72290, 8, 'beach'],
      ['Музеј на Дојран', 41.18703, 22.72207, 12, 'museum'],
      ['Споменик „Солунски фронт“', 41.19499, 22.68785, 14, 'front'],
      ['Кале Тепе', 41.19096, 22.68649, 30, 'kale'],
      ['Дојранско Езеро', 41.21152, 22.74612, 8],
    ],
    route: [
      ['Трите Јавори', 41.18694, 22.72239, 55, 'square'],
      ['Саат-кула', 41.18503, 22.71975, 60, 'dclock'],
      ['Мандра', 41.19628, 22.71722, 30, 'mandra'],
      ['Нов Дојран', 41.21791, 22.70391, 60, 'novdojran'],
      ['Дојранско Езеро', 41.24000, 22.73500, 35],
      ['Дојранско Езеро', 41.21152, 22.76500, 35],
      ['Дојрани', 41.17859, 22.76106, 60, 'doirani'],
      ['Дојранско Езеро', 41.19500, 22.74000, 35],
      ['Кале Тепе', 41.19096, 22.68649, 70, 'kale'],
      ['Солунски фронт', 41.19499, 22.68785, 60, 'front'],
      ['Св. Илија', 41.18881, 22.71922, 60, 'ilija'],
      ['Трите Јавори', 41.18694, 22.72239, 50, 'square'],
    ],
    spots: [
      ['dj.square', 'Трите Јавори', 41.18694, 22.72239, 50, 'square'],
      ['dj.clock', 'Саат-кула', 41.18503, 22.71975, 40, 'dclock'],
      ['dj.ilija', 'Св. Илија', 41.18881, 22.71922, 40, 'ilija'],
      ['dj.mandra', 'Мандра', 41.19628, 22.71722, 90, 'mandra'],
      ['dj.lake', 'Дојранско Езеро', 41.18659, 22.72290, 120, 'beach'],
      ['dj.front', 'Споменик „Солунски фронт“', 41.19499, 22.68785, 50, 'front'],
    ],
    gliders: false,
    buses: false, // no red ЈСП buses: Skopje only
    terrainExag: 1, // true heights
    treeThin: { ll: [41.18694, 22.72239], near: 3000, far: 7000, min: 0.12, grow: 1.6 },
    sparseFar: 1500,
    walker: 'pejo',
    snowLabel: 'weather.hills', // the hills round the lake (Беласица is outside the map)
    refillLabel: 'fire.refill.dojran',
    bestRaceKey: 'skopje.bestRace.dojran',
    banners: { fire: 'Дојранското Езеро го спаси Дојран!', roll: 'Ајде на дојранска мандра!' },
  },
  vevcani: {
    id: 'vevcani', name: 'Вевчани', code: '046', icon: './favicon-vevcani.svg',
    files: { scene: './vevcani.json', terrainBin: './vevcani-terrain.bin', terrainJson: './vevcani-terrain.json' },
    sceneBytes: 5e6,
    views: {
      center: { ll: [41.24030, 20.59230], d: 480, polar: 0.8, az: 0.2 },
      vvsprings: { ll: [41.23940, 20.58600], d: 150, polar: 0.55, az: 0.3 }, // the footbridges below the springs, from above (thick wood)
      vvnikola: { place: 'nikola', ll: [41.23963, 20.58969], d: 110, polar: 0.95, az: 0.3 },
      vvglobocica: { place: 'globocica', ll: [41.29500, 20.63700], d: 1800, polar: 1.1, az: 0.3 }, // under the clouds
      vvjablanica: { ll: [41.26000, 20.52500], d: 5000, polar: 0.9, az: 1.2 }, // the ridge from the east, over the villages
      // the map is an L round Охрид's map: its wide north part from the south-east
      overview: { ll: [41.27000, 20.64000], d: 24000, polar: 0.85, az: 0.3 },
    },
    districts: [
      ['Вевчани', 41.24027, 20.59227], ['Лабуништа', 41.26888, 20.59795, 30], ['Подгорци', 41.25930, 20.59717, 30],
      ['Требеништа', 41.20756, 20.75265, 30], ['Октиси', 41.23196, 20.60545, 30], ['Долна Белица', 41.21195, 20.63516, 30],
      ['Горна Белица', 41.22517, 20.55644, 30], ['Велешта', 41.24058, 20.64194, 30], ['Враништа', 41.21127, 20.66507, 30],
      ['Драслајца', 41.21597, 20.69258, 30], ['Делогожди', 41.25767, 20.72171, 30], ['Бороец', 41.28781, 20.59833, 30],
      ['Јабланица', 41.31978, 20.57327, 30], ['Глобочица', 41.31643, 20.64284, 30], ['Ботун', 41.28640, 20.78939, 30],
      ['Мислодежда', 41.30095, 20.69072, 30], ['Луково', 41.35568, 20.60837, 30], ['Вишни', 41.19412, 20.59297, 30],
      ['Јабланица', 41.27000, 20.51000, 150], ['Езеро Глобочица', 41.29500, 20.63700, 0],
    ],
    labels: [
      ['Вевчански извори', 41.23948, 20.58478, 10, 'springs'],
      ['Св. Никола', 41.23963, 20.58969, 18, 'nikola'],
      ['Св. Варвара', 41.24709, 20.59418, 12, 'varvara'],
      ['Св. Петка', 41.22474, 20.55662, 12, 'belica'],
      ['Св. Димитриј', 41.32908, 20.60077, 12, 'dimitrij'],
      ['Стар Локовски манастир', 41.38836, 20.65667, 12, 'lokov'],
      ['Црн Камен', 41.24620, 20.52182, 20, 'crnkamen'],
      ['Стрижак', 41.28461, 20.52955, 20, 'strizak'],
      ['Брана Глобочица', 41.33731, 20.63433, 14],
      ['Црн Дрим', 41.25000, 20.67000, 6, undefined, 'river'],
    ],
    route: [
      ['Вевчани', 41.24030, 20.59230, 60],
      ['Вевчански извори', 41.23948, 20.58478, 40, 'springs'],
      ['Горна Белица', 41.22517, 20.55644, 70],
      ['Црн Камен', 41.24620, 20.52182, 110, 'crnkamen'],
      ['Стрижак', 41.28461, 20.52955, 110, 'strizak'],
      ['Јабланица', 41.31978, 20.57327, 80],
      ['Брана Глобочица', 41.33731, 20.63433, 60],
      ['Езеро Глобочица', 41.29500, 20.63700, 50],
      ['Делогожди', 41.25767, 20.72171, 60],
      ['Требеништа', 41.20756, 20.75265, 60],
      ['Лабуништа', 41.26888, 20.59795, 60],
      ['Вевчани', 41.24030, 20.59230, 55],
    ],
    spots: [
      ['vv.village', 'Вевчани', 41.24030, 20.59230, 80],
      ['vv.springs', 'Вевчански извори', 41.23948, 20.58478, 60, 'springs'],
      ['vv.nikola', 'Св. Никола', 41.23963, 20.58969, 50, 'nikola'],
      ['vv.labunista', 'Лабуништа', 41.26888, 20.59795, 80],
      ['vv.globocica', 'Брана Глобочица', 41.33731, 20.63433, 200],
      ['vv.jablanica', 'Црн Камен', 41.24620, 20.52182, 300, 'crnkamen'],
    ],
    gliders: false,
    buses: false, // no red ЈСП buses: Skopje only
    terrainExag: 1, // true heights
    treeThin: { ll: [41.24030, 20.59230], near: 3000, far: 9000, min: 0.04, grow: 2.2 },
    sparseFar: 1500,
    walker: 'pejo',
    snowLabel: 'weather.jablanica',
    refillLabel: 'fire.refill.vevcani',
    bestRaceKey: 'skopje.bestRace.vevcani',
    banners: { fire: 'Изворите го спасија Вевчани!', roll: 'Поздрав од Вевчани!' },
  },
  matka: {
    id: 'matka', name: 'Матка', code: '02', icon: './favicon-matka.svg',
    files: { scene: './matka.json', terrainBin: './matka-terrain.bin', terrainJson: './matka-terrain.json' },
    sceneBytes: 5.6e6,
    views: {
      center: { place: 'andrej', ll: [41.95059, 21.29917], d: 420, polar: 0.85, az: 0.2 },
      mtandrej: { place: 'andrej', ll: [41.95059, 21.29917], d: 110, polar: 1.02, az: 0.5 },
      mtsisevo: { place: 'sisevo', ll: [41.95186, 21.30419], d: 170, polar: 0.62, az: 0.9 }, // from above: the church stands in thick wood
      mtlake: { ll: [41.93600, 21.29500], d: 1600, polar: 1.1, az: Math.PI }, // up the canyon from the south, under the clouds
      mtvrelo: { place: 'vrelo', ll: [41.93016, 21.29227], d: 420, polar: 0.98, az: -0.6 },
      mtbogorodica: { place: 'bogorodica', ll: [41.96190, 21.29630], d: 260, polar: 0.92, az: 0.3 },
      mttreska: { place: 'treska', ll: [41.98396, 21.31312], d: 1100, polar: 0.92, az: 0.2 },
      // the map is an L round Скопје and Брод (their maps are cut out): its wide north part from the south-east
      overview: { ll: [41.97500, 21.23000], d: 25000, polar: 0.85, az: 0.3 },
    },
    districts: [
      ['Сарај', 41.99992, 21.32820], ['Кондово', 42.01167, 21.31360, 30], ['Љубин', 42.00144, 21.30892, 30],
      ['Глумово', 41.97973, 21.30445, 30], ['Шишево', 41.97555, 21.31004, 30], ['Долна Матка', 41.96766, 21.30525, 30],
      ['Горна Матка', 41.96919, 21.28650, 30], ['Арнакија', 41.98701, 21.28860, 30], ['Бојане', 42.00000, 21.19244, 30],
      ['Буковиќ', 41.97416, 21.23902, 30], ['Ласкарци', 41.97143, 21.21034, 30], ['Семениште', 41.96702, 21.26101, 30],
      ['Копаница', 42.00699, 21.23849, 30], ['Рашче', 42.02348, 21.25146, 30], ['Горно Свиларе', 42.04360, 21.27920, 30],
      ['Кучково', 42.05751, 21.30619, 30], ['Јегуновце', 42.07348, 21.12019, 30], ['Желино', 41.98156, 21.06197, 30],
      ['Церово', 41.99242, 21.13520, 30], ['Групчин', 41.96766, 21.13134, 30], ['Добарце', 41.95476, 21.08909, 30],
      ['Паничари', 41.95368, 21.21097, 30], ['Мерово', 41.93740, 21.17450, 30], ['Гургурница', 41.84489, 21.10542, 30],
      ['Растеш', 41.74690, 21.10401, 30], ['Сува Гора', 41.94000, 21.22000, 150], ['Езеро Матка', 41.93800, 21.29600, 0],
    ],
    labels: [
      ['Св. Андреја', 41.95059, 21.29917, 16, 'andrej'],
      ['Св. Никола Шишевски', 41.95186, 21.30419, 18, 'sisevo'],
      ['Брана Матка', 41.95235, 21.29882, 12],
      ['Пештера Врело', 41.93016, 21.29227, 10, 'vrelo'],
      ['Манастир Матка', 41.96190, 21.29630, 14, 'bogorodica'],
      ['Езеро Матка', 41.94200, 21.29700, 8],
      ['Езеро Треска', 41.98396, 21.31312, 8, 'treska'],
      ['Св. Ѓорѓија', 42.06909, 21.30018, 14, 'gjorgjija'],
      ['Раса', 41.94068, 21.24636, 20],
      ['Треска', 41.97200, 21.30700, 6, undefined, 'river'],
    ],
    route: [
      ['Св. Андреја', 41.95059, 21.29917, 60, 'andrej'],
      ['Езеро Матка', 41.94200, 21.29700, 40],
      ['Пештера Врело', 41.93016, 21.29227, 50, 'vrelo'],
      ['Св. Никола Шишевски', 41.95186, 21.30419, 70, 'sisevo'],
      ['Манастир Матка', 41.96190, 21.29630, 60, 'bogorodica'],
      ['Езеро Треска', 41.98396, 21.31312, 50, 'treska'],
      ['Сарај', 41.99992, 21.32820, 60],
      ['Кучково', 42.05751, 21.30619, 70],
      ['Бојане', 42.00000, 21.19244, 70],
      ['Ласкарци', 41.97143, 21.21034, 70],
      ['Семениште', 41.96702, 21.26101, 70],
      ['Св. Андреја', 41.95059, 21.29917, 55, 'andrej'],
    ],
    spots: [
      ['ma.andrej', 'Св. Андреја', 41.95059, 21.29917, 50, 'andrej'],
      ['ma.dam', 'Брана Матка', 41.95235, 21.29882, 50],
      ['ma.sisevo', 'Св. Никола Шишевски', 41.95186, 21.30419, 50, 'sisevo'],
      ['ma.vrelo', 'Пештера Врело', 41.93016, 21.29227, 80, 'vrelo'],
      ['ma.bogorodica', 'Манастир Матка', 41.96190, 21.29630, 60, 'bogorodica'],
      ['ma.treska', 'Езеро Треска', 41.98396, 21.31312, 200, 'treska'],
    ],
    gliders: false,
    buses: false, // no red ЈСП buses: Skopje only
    terrainExag: 1, // true heights
    treeThin: { ll: [41.95059, 21.29917], near: 3000, far: 9000, min: 0.04, grow: 2.2 },
    sparseFar: 1500,
    walker: 'pejo',
    snowLabel: 'weather.hills',
    refillLabel: 'fire.refill.matka',
    bestRaceKey: 'skopje.bestRace.matka',
    banners: { fire: 'Треска ја спаси Матка!', roll: 'Поздрав од Матка!' },
  },
  kocani: {
    id: 'kocani', name: 'Кочани', code: '0903', icon: './favicon-kocani.svg',
    files: { scene: './kocani.json', terrainBin: './kocani-terrain.bin', terrainJson: './kocani-terrain.json' },
    sceneBytes: 1.3e6,
    views: {
      center: { ll: [41.91900, 22.41000], d: 700, polar: 0.8, az: 0.15 },
      kkula: { place: 'kkula', ll: [41.92156, 22.40906], d: 100, polar: 1.0, az: 0.4 },
      ksaat: { place: 'ksaat', ll: [41.92341, 22.41207], d: 95, polar: 0.98, az: -0.5 },
      ksloboda: { place: 'ksloboda', ll: [41.91889, 22.40700], d: 75, polar: 0.9, az: 0.5 },
      kpole: { ll: [41.88000, 22.39000], d: 2600, polar: 1.05, az: 0.2 }, // the rice fields of Кочанско Поле toward the town, under the clouds
      overview: { ll: [41.86500, 22.39000], d: 21000, polar: 0.72, az: 0 },
    },
    districts: [
      ['Кочани', 41.92113, 22.41142], ['Облешево', 41.88343, 22.33468, 30], ['Грдовци', 41.88126, 22.42037, 30],
      ['Зрновци', 41.85365, 22.44595, 30], ['Оризари', 41.92020, 22.44547, 30], ['Бели', 41.92805, 22.38023, 30],
      ['Тркање', 41.90494, 22.36159, 30], ['Бања', 41.91157, 22.33335, 30], ['Видовиште', 41.84493, 22.39764, 30],
      ['Мородвис', 41.84773, 22.41695, 30], ['Прибачево', 41.88682, 22.44237, 30],
      ['Долни Подлог', 41.88705, 22.36965, 30], ['Мојанци', 41.87375, 22.38153, 30], ['Теранци', 41.85154, 22.35495, 30],
      ['Кочанско Поле', 41.86500, 22.40500, 0], ['Плачковица', 41.81200, 22.41000, 150],
    ],
    labels: [
      ['Средновековна кула', 41.92156, 22.40906, 24, 'kkula'],
      ['Саат-кула', 41.92341, 22.41207, 20, 'ksaat'],
      ['Споменик на слободата', 41.91889, 22.40700, 16, 'ksloboda'],
      ['Општина Кочани', 41.92151, 22.41127, 16, 'townhall'],
      ['Св. Ѓорѓи', 41.91728, 22.40872, 16, 'gjorgji'],
      ['Св. Преображение', 41.91479, 22.42553, 14, 'preobrazenie'],
      ['Џамија Дуди Ханум', 41.92448, 22.41015, 14, 'dudi'],
      ['Споменик на Никола Карев', 41.91566, 22.41278, 10, 'karev'],
      ['Градски стадион', 41.90876, 22.40612, 14, 'stadium'],
      ['Манастир Добра Вода', 41.93802, 22.45968, 12, 'dobravoda'],
      ['Мородвис', 41.84845, 22.41794, 12, 'morodvis'],
      ['Оризишта', 41.88000, 22.39500, 6],
      ['Брегалница', 41.86600, 22.39400, 6, undefined, 'river'],
      ['Кочанска Река', 41.90358, 22.38287, 6, undefined, 'river'],
    ],
    route: [
      ['Средновековна кула', 41.92156, 22.40906, 60, 'kkula'],
      ['Споменик на слободата', 41.91889, 22.40700, 55, 'ksloboda'],
      ['Оризари', 41.92020, 22.44547, 60],
      ['Манастир Добра Вода', 41.93802, 22.45968, 60, 'dobravoda'],
      ['Прибачево', 41.88682, 22.44237, 50],
      ['Зрновци', 41.85365, 22.44595, 55],
      ['Мородвис', 41.84845, 22.41794, 55, 'morodvis'],
      ['Оризишта', 41.86600, 22.39400, 35],
      ['Облешево', 41.88343, 22.33468, 55],
      ['Бања', 41.91157, 22.33335, 60],
      ['Тркање', 41.90494, 22.36159, 50],
      ['Саат-кула', 41.92341, 22.41207, 55, 'ksaat'],
    ],
    spots: [
      ['ko.town', 'Кочани', 41.92120, 22.41090, 70],
      ['ko.kula', 'Средновековна кула', 41.92156, 22.40906, 40, 'kkula'],
      ['ko.saat', 'Саат-кула', 41.92341, 22.41207, 40, 'ksaat'],
      ['ko.sloboda', 'Споменик на слободата', 41.91889, 22.40700, 60, 'ksloboda'],
      ['ko.gjorgji', 'Св. Ѓорѓи', 41.91728, 22.40872, 50, 'gjorgji'],
      ['ko.rice', 'Оризишта', 41.90200, 22.40000, 150],
    ],
    gliders: false,
    buses: false, // no red ЈСП buses: Skopje only
    terrainExag: 1, // true heights
    treeThin: { ll: [41.92113, 22.41142], near: 3000, far: 8000, min: 0.06, grow: 2 },
    sparseFar: 1500,
    // Кочанско Поле: rice paddies on the low plain along the Брегалница, wheat and other fields above it, a few vineyards
    vineyards: 260,
    vineShare: 0.06,
    rice: [0.8, 40],
    walker: 'pejo',
    snowLabel: 'weather.plackovica',
    refillLabel: 'fire.refill.kocani',
    bestRaceKey: 'skopje.bestRace.kocani',
    banners: { fire: 'Брегалница го спаси Кочани!', roll: 'Свири, Кочани оркестар!' },
  },
  medzitlija: {
    id: 'medzitlija', name: 'Меџитлија', code: '047', icon: './favicon-medzitlija.svg',
    files: { scene: './medzitlija.json', terrainBin: './medzitlija-terrain.bin', terrainJson: './medzitlija-terrain.json' },
    sceneBytes: 1.3e6,
    views: {
      center: { ll: [40.92700, 21.42900], d: 620, polar: 0.8, az: 0.3 },
      mzdzamija: { ll: [40.92712, 21.42932], d: 95, polar: 1.2, az: 2.3 }, // from the north-east, as the photos
      mzgranica: { ll: [40.91814, 21.41744], d: 520, polar: 0.75, az: 1.9 }, // both canopies, the Greek one on the left
      mzvelusina: { place: 'mzvcrkva', ll: [40.92788, 21.34013], d: 95, polar: 1.05, az: -2.5 }, // the church and its tower, the konak behind
      mzpole: { ll: [40.91000, 21.39000], d: 2600, polar: 1.12, az: -1.75 }, // the fields of the plain from the west toward the border, under the clouds
      overview: { ll: [40.90250, 21.31750], d: 24000, polar: 0.72, az: 0 },
    },
    districts: [
      ['Меџитлија', 40.92798, 21.42909], ['Кременица', 40.92367, 21.45772, 30], ['Лажец', 40.91209, 21.37829, 30],
      ['Породин', 40.93615, 21.37266, 30], ['Велушина', 40.92769, 21.35340, 30], ['Граешница', 40.90095, 21.34326, 30],
      ['Канино', 40.94587, 21.35445, 30], ['Барешани', 40.95299, 21.35550, 30], ['Острец', 40.92977, 21.30100, 30],
      ['Кишава', 40.88761, 21.31288, 30], ['Драгош', 40.88261, 21.35296, 30],
      ['Негочани', 40.90874, 21.42130, 30], ['Клабучишта', 40.87877, 21.40865, 30], ['Света Петка', 40.87974, 21.38103, 30],
      ['Опсирино', 40.87079, 21.35536, 30], ['Раково', 40.85653, 21.31305, 30], ['Битуша', 40.85988, 21.36907, 30],
      ['Горно Каленик', 40.86031, 21.45307, 30], ['Долно Каленик', 40.86478, 21.46684, 30],
      ['Пелагонија', 40.94500, 21.42500, 0], ['Баба', 40.91000, 21.23000, 150],
    ],
    labels: [
      ['Џамија', 40.92709, 21.42932, 26],
      ['Граничен премин Меџитлија', 40.92015, 21.41643, 18],
      ['Граничен премин Негочани', 40.91614, 21.41844, 18],
      ['Велушки манастир', 40.92788, 21.34013, 18, 'mzvcrkva'],
      ['Железничка станица Кременица', 40.91307, 21.46178, 12, 'kstation'],
      ['Св. Атанасиј', 40.92328, 21.45779, 12, 'katanasij'],
      ['Барешански манастир', 40.95221, 21.35054, 12, 'baresani'],
      ['Остречка џамија', 40.92958, 21.29940, 14, 'ostrec'],
      ['Св. Илија', 40.87834, 21.35798, 12, 'ilija'],
      ['Споменик на Коле Канински', 40.93608, 21.37221, 10, 'kaninski'],
      ['Рибници', 40.95198, 21.41083, 6],
      ['Вирој', 40.95195, 21.21137, 6],
      ['Негочанска Река', 40.90020, 21.39570, 6, undefined, 'river'],
      ['Лажечка Река', 40.89930, 21.36520, 6, undefined, 'river'],
    ],
    route: [
      ['Џамија', 40.92709, 21.42932, 60],
      ['Кременица', 40.92367, 21.45772, 55],
      ['Железничка станица', 40.91307, 21.46178, 50, 'kstation'],
      ['Негочани', 40.90874, 21.42130, 55],
      ['Клабучишта', 40.87877, 21.40865, 60],
      ['Света Петка', 40.87974, 21.38103, 60],
      ['Драгош', 40.88261, 21.35296, 60],
      ['Граешница', 40.90095, 21.34326, 60],
      ['Велушки манастир', 40.92788, 21.34013, 60, 'mzvcrkva'],
      ['Барешани', 40.95299, 21.35550, 60],
      ['Породин', 40.93615, 21.37266, 55],
      ['Лажец', 40.91209, 21.37829, 50],
      ['Граничен премин', 40.92015, 21.41643, 55],
    ],
    spots: [
      ['md.village', 'Меџитлија', 40.92740, 21.42975, 80],
      ['md.dzamija', 'Џамија', 40.92709, 21.42932, 40],
      ['md.granica', 'Граничен премин Меџитлија', 40.92015, 21.41643, 70],
      ['md.velusina', 'Велушки манастир', 40.92788, 21.34013, 60, 'mzvcrkva'],
      ['md.kremenica', 'Железничка станица Кременица', 40.91307, 21.46178, 50, 'kstation'],
      ['md.pole', 'Пелагонија', 40.93500, 21.40500, 200],
    ],
    gliders: false,
    buses: false, // no red ЈСП buses: Skopje only
    terrainExag: 1, // true heights
    treeThin: { ll: [40.92798, 21.42909], near: 4000, far: 9000, min: 0.12, grow: 1.6 },
    sparseFar: 1500,
    // Пелагонија: wheat and other fields on the plain on both sides of the border, a few vineyards
    vineyards: 300,
    vineShare: 0.08,
    walker: 'pejo',
    snowLabel: 'weather.baba',
    refillLabel: 'fire.refill.medzitlija',
    bestRaceKey: 'skopje.bestRace.medzitlija',
    banners: { fire: 'Пелагонија е спасена!', roll: 'Поздрав од Пелагонија!' },
  },
  kratovo: {
    id: 'kratovo', name: 'Кратово – Ѕинго Land', code: '031', icon: './favicon-kratovo.svg',
    files: { scene: './kratovo.json', terrainBin: './kratovo-terrain.bin', terrainJson: './kratovo-terrain.json' },
    sceneBytes: 2.3e6,
    views: {
      center: { place: 'krsquare', ll: [42.07800, 22.18172], d: 520, polar: 0.82, az: 0.35 },
      krkuli: { ll: [42.07860, 22.18080], d: 230, polar: 0.95, az: 0.6 }, // Симиќева, Златковичева and the Саат-кула along the river
      krmostovi: { ll: [42.07840, 22.18160], d: 150, polar: 1.0, az: -0.9 }, // Грофчански and Чаршијски мост from upstream
      krradin: { place: 'krradin', ll: [42.07556, 22.18439], d: 110, polar: 0.85, az: -0.9 },
      krkukli: { place: 'krkukli', ll: [42.10558, 22.05483], d: 260, polar: 1.0, az: 0.5 },
      krsingo: { place: 'krsingo', ll: [42.07911, 22.17281], d: 60, polar: 0.78, az: -1.45 }, // the house and its mural on the west wall
      krkratis: { place: 'krkratis', ll: [42.07762, 22.18084], d: 95, polar: 1.05, az: 0.75 }, // the hotel's front and its terrace
      krbazen: { place: 'krbazen', ll: [42.08027, 22.17845], d: 140, polar: 0.9, az: 0.4 }, // the pool from the south
      krgranica: { ll: [42.06880, 22.17208], d: 70, polar: 1.05, az: -0.6 }, // from the south-west: the canopy, the barrier, the flag
      krsign: { ll: [42.07150, 22.18030], d: 480, polar: 1.2, az: 3.0 }, // from over the town toward Баба, the letters on its face
      knezevo: { ll: [42.11100, 22.31000], d: 1700, polar: 1.12, az: 2.6 }, // the lake from the south-east, the dam on the right, under the clouds
      overview: { ll: [42.16000, 22.22000], d: 26000, polar: 0.72, az: 0 },
    },
    districts: [
      ['Кратово', 42.07940, 22.17970], ['Куклица', 42.10500, 22.06900, 30], ['Кетеново', 42.10500, 22.08900, 30],
      ['Туралево', 42.08000, 22.12600, 30], ['Живалево', 42.09200, 22.11700, 30], ['Железница', 42.08400, 22.15300, 30],
      ['Шлегово', 42.06600, 22.16300, 30], ['Приковци', 42.06000, 22.14600, 30], ['Секулица', 42.04600, 22.05300, 30],
      ['Близанци', 42.05200, 22.21700, 30], ['Луково', 42.04700, 22.24500, 30], ['Мушково', 42.09500, 22.24900, 30],
      ['Којково', 42.08300, 22.27100, 30], ['Каврак', 42.12000, 22.27200, 30], ['Нежилово', 42.11400, 22.22900, 30],
      ['Главовица', 42.04700, 22.47700, 30], ['Полаки', 42.04300, 22.42700, 30],
      ['Ранковце', 42.16900, 22.11700, 30], ['Петралица', 42.21200, 22.18300, 30], ['Љубинци', 42.17000, 22.14400, 30],
      ['Гиновци', 42.17200, 22.16000, 30], ['Опила', 42.14300, 22.14800, 30], ['Одрено', 42.16000, 22.17000, 30],
      ['Псача', 42.16700, 22.20200, 30], ['Мождивњак', 42.16100, 22.24700, 30], ['Трновац', 42.12900, 22.07600, 30],
      ['Крилатица', 42.12600, 22.12000, 30], ['Ветуница', 42.15500, 22.09000, 30], ['Отошница', 42.19700, 22.08000, 30],
      ['Радибуш', 42.20000, 22.11000, 30], ['Милутинце', 42.20900, 22.15300, 30], ['Станча', 42.23500, 22.08400, 30],
      ['Криви Камен', 42.23900, 22.13700, 30], ['Баратлија', 42.24200, 22.20300, 30], ['Баштево', 42.22800, 22.24100, 30],
      ['Метежево', 42.27900, 22.22700, 30], ['Огут', 42.29400, 22.22400, 30], ['Нерав', 42.28900, 22.16800, 30],
      ['Герман', 42.27800, 22.10400, 30], ['Длабочица', 42.29300, 22.05000, 30],
      ['Калово', 42.33600, 22.17300, 30], ['Лесница', 42.33300, 22.13800, 30], ['Горњи Козји Дол', 42.32400, 22.10800, 30],
      ['Славиште', 42.19000, 22.14000, 0], ['Осогово', 42.09000, 22.40000, 150],
    ],
    labels: [
      ['Саат-кула', 42.07921, 22.18181, 26, 'krsaat'],
      ['Симиќева кула', 42.07870, 22.17947, 30, 'krsimic'],
      ['Златковичева кула', 42.07883, 22.18098, 22, 'krzlatko'],
      ['Крстева кула', 42.07691, 22.18260, 24, 'krkrste'],
      ['Хаџикостова кула', 42.07686, 22.18226, 20, 'krhadzi'],
      ['Емин-бегова кула', 42.07695, 22.18235, 18, 'kremin'],
      ['Радин мост', 42.07556, 22.18439, 14, 'krradin'],
      ['Грофчански мост', 42.07824, 22.18124, 12, 'krgrof'],
      ['Чаршијски мост', 42.07861, 22.18192, 12, 'krcarsija'],
      ['Јокширски мост', 42.07933, 22.18257, 12, 'krjoksir'],
      ['Св. Ѓорѓи Кратовски', 42.07780, 22.17607, 12, 'krgjorgji'],
      ['Хотел Кратис', 42.07762, 22.18084, 20, 'krkratis'],
      ['Ѕингова куќа', 42.07911, 22.17281, 12, 'krsingo'],
      ['ЅИНГО LAND', 42.07117, 22.18026, 60],
      ['Граница на Ѕинго Land', 42.06880, 22.17208, 12],
      ['Базен', 42.08027, 22.17845, 8, 'krbazen'],
      ['Св. Јован Претеча', 42.07590, 22.18311, 12, 'krjovan'],
      ['Камени Кукли', 42.10558, 22.05483, 14, 'krkukli'],
      ['Кнежевско Езеро', 42.11303, 22.31501, 8, 'knezevo'],
      ['Брана Кнежево', 42.10775, 22.30682, 20, 'krdam'],
      ['Света Троица', 42.27891, 22.10426, 12, 'krtrojca'],
      ['Кратовска Река', 42.07300, 22.18700, 6, undefined, 'river'],
      ['Крива Река', 42.17500, 22.13000, 6, undefined, 'river'],
      ['Злетовица', 42.08800, 22.30000, 6, undefined, 'river'],
    ],
    route: [
      ['Саат-кула', 42.07921, 22.18181, 60, 'krsaat'],
      ['Радин мост', 42.07556, 22.18439, 50, 'krradin'],
      ['Близанци', 42.05200, 22.21700, 60],
      ['Брана Кнежево', 42.10775, 22.30682, 60, 'krdam'],
      ['Кнежевско Езеро', 42.11303, 22.31501, 40, 'knezevo'],
      ['Мушково', 42.09500, 22.24900, 60],
      ['Нежилово', 42.11400, 22.22900, 60],
      ['Петралица', 42.21200, 22.18300, 60],
      ['Ранковце', 42.16900, 22.11700, 55],
      ['Отошница', 42.19700, 22.08000, 55],
      ['Камени Кукли', 42.10558, 22.05483, 45, 'krkukli'],
      ['Туралево', 42.08000, 22.12600, 60],
      ['Симиќева кула', 42.07870, 22.17947, 60, 'krsimic'],
    ],
    spots: [
      ['kr.town', 'Кратово', 42.07800, 22.18172, 70, 'krsquare'],
      ['kr.kuli', 'Симиќева кула', 42.07870, 22.17947, 40, 'krsimic'],
      ['kr.saat', 'Саат-кула', 42.07921, 22.18181, 35, 'krsaat'],
      ['kr.mostovi', 'Грофчански мост', 42.07824, 22.18124, 35, 'krgrof'],
      ['kr.radin', 'Радин мост', 42.07556, 22.18439, 40, 'krradin'],
      ['kr.kratis', 'Хотел Кратис', 42.07762, 22.18084, 35, 'krkratis'],
      ['kr.singo', 'Ѕингова куќа', 42.07911, 22.17281, 30, 'krsingo'],
      ['kr.sign', 'ЅИНГО LAND', 42.07117, 22.18026, 90],
      ['kr.granica', 'Граница на Ѕинго Land', 42.06880, 22.17208, 40],
      ['kr.bazen', 'Базен', 42.08027, 22.17845, 60, 'krbazen'],
      ['kr.kukli', 'Камени Кукли', 42.10558, 22.05483, 120, 'krkukli'],
      ['kr.knezevo', 'Кнежевско Езеро', 42.10775, 22.30682, 200, 'krdam'],
    ],
    gliders: false,
    buses: false, // no red ЈСП buses: Skopje only
    terrainExag: 1, // true heights
    treeThin: { ll: [42.07940, 22.17970], near: 4000, far: 9000, min: 0.12, grow: 1.6 },
    sparseFar: 1500,
    // Славиште and the valleys round Кратово: wheat and other fields on the gentle land, a few vineyards
    vineyards: 200,
    vineShare: 0.05,
    walker: 'singo', // Ѕинго in the miner's helmet of „Силекс“ (src/walk.ts)
    snowLabel: 'weather.osogovo',
    refillLabel: 'fire.refill.kratovo',
    bestRaceKey: 'skopje.bestRace.kratovo',
    banners: { fire: 'Кратово е спасено!', roll: 'Поздрав од Ѕинго Land!' },
  },
  stip: {
    id: 'stip', name: 'Штип', code: '092', icon: './favicon-stip.svg',
    files: { scene: './stip.json', terrainBin: './stip-terrain.bin', terrainJson: './stip-terrain.json' },
    sceneBytes: 2.0e6,
    views: {
      center: { place: 'sqstip', ll: [41.73770, 22.19313], d: 620, polar: 0.82, az: 0.3 },
      isar: { place: 'isar', ll: [41.73850, 22.18656], d: 280, polar: 0.95, az: 0.5 }, // the fortress hill over the town and the Отиња
      bezisten: { place: 'bezisten', ll: [41.73754, 22.19263], d: 110, polar: 0.95, az: 0.4 },
      novoselo: { ll: [41.73550, 22.18300], d: 320, polar: 0.9, az: -0.6 }, // Ново Село's churches under Исар, from the west
      bargala: { place: 'bargala', ll: [41.79965, 22.29008], d: 220, polar: 0.95, az: 0.4 },
      bregalnica: { ll: [41.78000, 22.22000], d: 2600, polar: 1.05, az: 2.6 }, // the valley from the north-east toward the town, under the clouds
      overview: { ll: [41.77250, 22.19100], d: 26000, polar: 0.72, az: 0 },
    },
    districts: [
      ['Штип', 41.73747, 22.19359], ['Ново Село', 41.73561, 22.18268], ['Баби', 41.76044, 22.20330], ['Леваци', 41.74069, 22.20829],
      ['Дузлак', 41.74958, 22.21059], ['Кежовица', 41.73346, 22.17732], ['Пребег', 41.74669, 22.17992],
      ['Карбинци', 41.81681, 22.23500, 30], ['Лакавица', 41.63873, 22.23602, 30], ['Три Чешми', 41.77297, 22.13376, 30],
      ['Криви Дол', 41.78648, 22.10472, 30], ['Сарчиево', 41.80992, 22.13486, 30], ['Долни Балван', 41.80457, 22.20237, 30],
      ['Таринци', 41.79871, 22.22943, 30], ['Козјак', 41.80923, 22.27389, 30], ['Радање', 41.77978, 22.27668, 30],
      ['Крупиште', 41.84217, 22.25053, 30], ['Уларци', 41.85834, 22.26483, 30], ['Чешиново', 41.86942, 22.28619, 30],
      ['Соколарци', 41.89705, 22.27944, 30], ['Спанчево', 41.90759, 22.31054, 30], ['Лепопелци', 41.90214, 22.21069, 30],
      ['Гујновци', 41.89194, 22.19920, 30], ['Лезово', 41.91658, 22.18291, 30], ['Бучиште', 41.92910, 22.19735, 30],
      ['Пестришно', 41.90911, 22.13372, 30], ['Мустафино', 41.84000, 22.07645, 30], ['Доброшани', 41.74158, 22.07718, 30],
      ['Софилари', 41.70841, 22.13756, 30], ['Драгоево', 41.67308, 22.13241, 30], ['Селце', 41.64952, 22.17121, 30],
      ['Пухче', 41.62823, 22.19803, 30], ['Горачино', 41.64149, 22.27820, 30], ['Шашаварлија', 41.71681, 22.28809, 30],
      ['Голем Габер', 41.75105, 22.30408, 30], ['Пенуш', 41.71196, 22.10761, 30],
    ],
    labels: [
      ['Исар', 41.73850, 22.18656, 30, 'isar'],
      ['Безистен', 41.73754, 22.19263, 14, 'bezisten'],
      ['Општина Штип', 41.73597, 22.19143, 14, 'townhall'],
      ['Св. Архангел Михаил', 41.73894, 22.18813, 12, 'mihailf'],
      ['Св. Спас', 41.73480, 22.18478, 12, 'spas'],
      ['Св. Јован Крстител', 41.73692, 22.18411, 12, 'jovan'],
      ['Св. Никола', 41.73657, 22.18887, 12, 'nikola'],
      ['Св. Илија', 41.73574, 22.19550, 12, 'ilija'],
      ['Св. Троица', 41.72971, 22.17517, 12, 'trojca'],
      ['Кадин Ана џамија', 41.73786, 22.19792, 12, 'kadin'],
      ['Хусамедин-пашина џамија', 41.73567, 22.19558, 12, 'husamedin'],
      ['Музеј Штип', 41.73665, 22.18975, 12, 'museum'],
      ['Народен театар', 41.73770, 22.19832, 12, 'theatre'],
      ['Спомен-костурница', 41.73831, 22.18752, 12, 'memorial'],
      ['Клисебаир', 41.72029, 22.19334, 20, 'klisebair'],
      ['Кежовица', 41.73341, 22.17737, 10, 'kezovica'],
      ['Градски стадион', 41.74282, 22.19038, 14, 'stadium'],
      ['Железничка станица', 41.75560, 22.17336, 10, 'station'],
      ['Баргала', 41.79965, 22.29008, 16, 'bargala'],
      ['Брегалница', 41.73000, 22.15500, 6, undefined, 'river'],
      ['Отиња', 41.73700, 22.19800, 6, undefined, 'river'],
      ['Злетовица', 41.88000, 22.24500, 6, undefined, 'river'],
      ['Козјачка Река', 41.79500, 22.28500, 6, undefined, 'river'],
    ],
    route: [
      ['Исар', 41.73850, 22.18656, 60, 'isar'],
      ['Безистен', 41.73754, 22.19263, 45, 'bezisten'],
      ['Баби', 41.76044, 22.20330, 55],
      ['Карбинци', 41.81681, 22.23500, 55],
      ['Крупиште', 41.84217, 22.25053, 55],
      ['Соколарци', 41.89705, 22.27944, 60],
      ['Чешиново', 41.86942, 22.28619, 55],
      ['Баргала', 41.79965, 22.29008, 50, 'bargala'],
      ['Радање', 41.77978, 22.27668, 55],
      ['Шашаварлија', 41.71681, 22.28809, 60],
      ['Лакавица', 41.63873, 22.23602, 60],
      ['Софилари', 41.70841, 22.13756, 55],
      ['Три Чешми', 41.77297, 22.13376, 55],
      ['Клисебаир', 41.72029, 22.19334, 60, 'klisebair'],
    ],
    spots: [
      ['st.town', 'Штип', 41.73770, 22.19313, 70, 'sqstip'],
      ['st.isar', 'Исар', 41.73850, 22.18656, 90, 'isar'],
      ['st.bezisten', 'Безистен', 41.73754, 22.19263, 35, 'bezisten'],
      ['st.novoselo', 'Ново Село', 41.73561, 22.18268, 80],
      ['st.kezovica', 'Кежовица', 41.73341, 22.17737, 50, 'kezovica'],
      ['st.bargala', 'Баргала', 41.79965, 22.29008, 120, 'bargala'],
    ],
    gliders: false,
    buses: false, // no red ЈСП buses: Skopje only
    terrainExag: 1, // true heights
    treeThin: { ll: [41.73747, 22.19359], near: 4000, far: 9000, min: 0.12, grow: 1.6 },
    sparseFar: 1500,
    // the Брегалница valley and the plain round Карбинци: wheat and other fields, some vineyards on the slopes
    vineyards: 300, // m above the map's lowest point (195 m): the farmland up to ~500 m
    vineShare: 0.1,
    walker: 'pejo',
    snowLabel: 'weather.hills',
    refillLabel: 'fire.refill.stip',
    bestRaceKey: 'skopje.bestRace.stip',
    banners: { fire: 'Брегалница го спаси Штип!', roll: 'Поздрав од Штип!' },
  },
  strumica: {
    id: 'strumica', name: 'Струмица', code: '0902', icon: './favicon-strumica.svg',
    files: { scene: './strumica.json', terrainBin: './strumica-terrain.bin', terrainJson: './strumica-terrain.json' },
    sceneBytes: 5.5e6,
    views: {
      center: { place: 'sqstrumica', ll: [41.43902, 22.63710], d: 620, polar: 0.82, az: 0.3 },
      carevi: { place: 'carevi', ll: [41.43243, 22.63007], d: 300, polar: 0.95, az: 0.6 }, // the fortress hill over the town
      leontij: { place: 'leontij', ll: [41.45058, 22.59024], d: 110, polar: 1.0, az: 0.4 },
      eleusa: { ll: [41.47485, 22.56517], d: 110, polar: 1.0, az: 0.5 },
      vodocha: { ll: [41.41715, 22.56158], d: 1800, polar: 1.1, az: 0.4 }, // the lake from the south-east, the dam on the left, under the clouds
      pole: { ll: [41.47000, 22.60000], d: 2600, polar: 1.05, az: -0.6 }, // the Струмица plain toward the town
      overview: { ll: [41.49000, 22.49000], d: 24000, polar: 0.72, az: 0 },
    },
    districts: [
      ['Струмица', 41.43901, 22.63741], ['Водоча', 41.44980, 22.59207, 30], ['Вељуса', 41.47660, 22.56782, 30],
      ['Баница', 41.44624, 22.61007, 30], ['Попчево', 41.41522, 22.59198, 30], ['Раборци', 41.39732, 22.60012, 30],
      ['Три Води', 41.39593, 22.63138, 30], ['Добрејци', 41.46191, 22.65237, 30], ['Василево', 41.47421, 22.64394, 30],
      ['Градошорци', 41.48236, 22.62413, 30], ['Ангелци', 41.47859, 22.61477, 30], ['Седларци', 41.48973, 22.58375, 30],
      ['Едрениково', 41.50600, 22.58752, 30], ['Ново Владевци', 41.51934, 22.61277, 30], ['Сушево', 41.52884, 22.62924, 30],
      ['Требичино', 41.51622, 22.54614, 30], ['Дукатино', 41.54420, 22.54532, 30], ['Радичево', 41.53900, 22.56881, 30],
      ['Злеово', 41.55653, 22.60237, 30], ['Покрајчево', 41.57318, 22.57197, 30], ['Јаргулица', 41.58783, 22.56226, 30],
      ['Калуѓерица', 41.57072, 22.51538, 30], ['Сулдурци', 41.58235, 22.48564, 30], ['Воиславци', 41.58812, 22.47079, 30],
      ['Горни Липовиќ', 41.51066, 22.49285, 30], ['Долни Липовиќ', 41.50413, 22.45804, 30], ['Ракитец', 41.54310, 22.42516, 30],
      ['Дедино', 41.57145, 22.42392, 30], ['Габревци', 41.56440, 22.37896, 30], ['Конче', 41.49565, 22.38547, 30],
      ['Лубница', 41.50211, 22.36638, 30], ['Скоруша', 41.54310, 22.32454, 30], ['Рич', 41.44272, 22.51945, 30],
      ['Белотино', 41.43419, 22.54508, 30], ['Струмичко Поле', 41.47500, 22.59500, 0],
    ],
    labels: [
      ['Цареви Кули', 41.43243, 22.63007, 30, 'carevi'],
      ['Плоштад Гоце Делчев', 41.43902, 22.63710, 12, 'sqstrumica'],
      ['Манастир Св. Леонтиј', 41.45058, 22.59024, 14, 'leontij'],
      ['Св. Богородица Елеуса', 41.47485, 22.56517, 14, 'eleusa'],
      ['Водочко Езеро', 41.41715, 22.56158, 10, 'vodocha'],
      ['Брана Водоча', 41.42091, 22.56663, 20, 'vdam'],
      ['Мантово', 41.57297, 22.33891, 10, 'mantovo'],
      ['Градски парк', 41.44539, 22.63662, 10, 'park'],
      ['Стадион „Младост“', 41.44613, 22.63776, 14, 'stadium'],
      ['Театар „Антон Панов“', 41.44494, 22.64011, 12, 'theatre'],
      ['Дом на културата', 41.43907, 22.63647, 12, 'kultura'],
      ['Орта џамија', 41.43572, 22.63483, 12, 'orta'],
      ['Св. Кирил и Методиј', 41.43440, 22.63578, 12, 'kiril'],
      ['Св. 15 Тивериополски маченици', 41.42998, 22.64112, 12, 'maccenici'],
      ['Св. Григориј Палама', 41.43689, 22.64410, 12, 'palama'],
      ['Музеј Струмица', 41.43541, 22.63643, 10, 'museum'],
      ['Сулдуречки манастир', 41.58107, 22.48270, 12, 'suldurci'],
      ['Струмица', 41.54171, 22.58294, 6, undefined, 'river'],
      ['Водочница', 41.45154, 22.58876, 6, undefined, 'river'],
      ['Тркајна', 41.39656, 22.62234, 6, undefined, 'river'],
    ],
    route: [
      ['Цареви Кули', 41.43243, 22.63007, 60, 'carevi'],
      ['Плоштад Гоце Делчев', 41.43902, 22.63710, 45, 'sqstrumica'],
      ['Василево', 41.47421, 22.64394, 55],
      ['Сушево', 41.52884, 22.62924, 55],
      ['Злеово', 41.55653, 22.60237, 55],
      ['Јаргулица', 41.58783, 22.56226, 60],
      ['Сулдурци', 41.58235, 22.48564, 55],
      ['Мантово', 41.57297, 22.33891, 50, 'mantovo'],
      ['Конче', 41.49565, 22.38547, 55],
      ['Горни Липовиќ', 41.51066, 22.49285, 55],
      ['Вељуса', 41.47485, 22.56517, 45, 'eleusa'],
      ['Водочко Езеро', 41.41715, 22.56158, 40, 'vodocha'],
      ['Водоча', 41.45058, 22.59024, 45, 'leontij'],
      ['Раборци', 41.39732, 22.60012, 55],
    ],
    spots: [
      ['sr.town', 'Струмица', 41.43902, 22.63710, 70, 'sqstrumica'],
      ['sr.carevi', 'Цареви Кули', 41.43243, 22.63007, 120, 'carevi'],
      ['sr.leontij', 'Манастир Св. Леонтиј', 41.45058, 22.59024, 60, 'leontij'],
      ['sr.eleusa', 'Св. Богородица Елеуса', 41.47485, 22.56517, 50],
      ['sr.vodocha', 'Водочко Езеро', 41.42091, 22.56663, 200, 'vdam'],
      ['sr.mantovo', 'Мантово', 41.57297, 22.33891, 300, 'mantovo'],
    ],
    gliders: false,
    buses: false, // no red ЈСП buses: Skopje only
    terrainExag: 1, // true heights
    treeThin: { ll: [41.43901, 22.63741], near: 4000, far: 9000, min: 0.12, grow: 1.6 },
    sparseFar: 1500,
    // Струмичко Поле: vegetable fields and orchards on the plain, a few vineyards on the slopes
    vineyards: 330, // m above the map's lowest point (77 m, the Вардар in the south-west corner): the farmland up to ~400 m
    vineShare: 0.08,
    walker: 'pejo',
    snowLabel: 'weather.hills',
    refillLabel: 'fire.refill.strumica',
    bestRaceKey: 'skopje.bestRace.strumica',
    banners: { fire: 'Струмица е спасена!', roll: 'Поздрав од Струмица!' },
  },
  valandovo: {
    id: 'valandovo', name: 'Валандово', code: '034', icon: './favicon-valandovo.svg',
    files: { scene: './valandovo.json', terrainBin: './valandovo-terrain.bin', terrainJson: './valandovo-terrain.json' },
    sceneBytes: 2.3e6,
    views: {
      center: { place: 'valandovo', ll: [41.31734, 22.56198], d: 620, polar: 0.82, az: 0.3 },
      vaisar: { place: 'idomenae', ll: [41.27758, 22.49377], d: 320, polar: 0.95, az: 0.5 }, // the hill over Марвинци
      vamirlake: { place: 'mirlake', ll: [41.31321, 22.40443], d: 900, polar: 1.0, az: 0.4 },
      vavardar: { ll: [41.34000, 22.44500], d: 1600, polar: 1.05, az: -0.5 }, // the Вардар at Удово and Давидово
      vaanska: { ll: [41.30500, 22.53000], d: 2600, polar: 1.05, az: 0.6 }, // the Анска Река's orchards toward the town
      overview: { ll: [41.31500, 22.49000], d: 24000, polar: 0.72, az: 0 },
    },
    districts: [
      ['Валандово', 41.31734, 22.56198], ['Раброво', 41.32112, 22.57952, 30], ['Пирава', 41.31982, 22.53270, 30],
      ['Јосифово', 41.33179, 22.47537, 30], ['Удово', 41.34714, 22.43559, 30], ['Давидово', 41.33179, 22.43229, 30],
      ['Миравци', 41.30881, 22.43534, 30], ['Габрово', 41.28582, 22.40155, 30], ['Петрово', 41.29540, 22.38357, 30],
      ['Милетково', 41.28350, 22.46259, 30], ['Смоквица', 41.25887, 22.46977, 30], ['Марвинци', 41.28360, 22.49860, 30],
      ['Грчиште', 41.25683, 22.49814, 30], ['Балинци', 41.28867, 22.51442, 30], ['Брајковци', 41.29228, 22.52309, 30],
      ['Казандол', 41.27486, 22.57297, 30], ['Дедели', 41.28392, 22.60526, 30], ['Собри', 41.29319, 22.63461, 30],
      ['Чалакли', 41.30409, 22.63931, 30], ['Мемешли', 41.33403, 22.64320, 30], ['Орманли', 41.34687, 22.65003, 30],
      ['Костурино', 41.35712, 22.60958, 30], ['Градец', 41.37808, 22.40190, 30],
    ],
    labels: [
      ['Исар (Идомене)', 41.27758, 22.49377, 30, 'idomenae'],
      ['Миравско Езеро', 41.31321, 22.40443, 10, 'mirlake'],
      ['Градски стадион', 41.31218, 22.55823, 14, 'stadium'],
      ['Св. Димитриј', 41.32157, 22.55722, 12, 'vdimitrij'],
      ['Св. Ѓорѓи', 41.32613, 22.54834, 12, 'vgjorgji'],
      ['Св. Илија', 41.31917, 22.57978, 12, 'rabrovo'],
      ['Св. Атанасиј', 41.34283, 22.44158, 12, 'udovo'],
      ['Успение на Пресвета Богородица', 41.33305, 22.47526, 12, 'josifovo'],
      ['Спомен-костурница', 41.34328, 22.44320, 12, 'kostur'],
      ['Висока Чука', 41.27371, 22.32375, 20],
      ['Красица', 41.30055, 22.63443, 20],
      ['Вардар', 41.33068, 22.45355, 6, undefined, 'river'],
      ['Анска Река', 41.29733, 22.54953, 6, undefined, 'river'],
    ],
    route: [
      ['Валандово', 41.31734, 22.56198, 45, 'valandovo'],
      ['Раброво', 41.32112, 22.57952, 50],
      ['Костурино', 41.35712, 22.60958, 55],
      ['Орманли', 41.34687, 22.65003, 55],
      ['Собри', 41.29319, 22.63461, 55],
      ['Казандол', 41.27486, 22.57297, 55],
      ['Исар', 41.27758, 22.49377, 55, 'idomenae'],
      ['Смоквица', 41.25887, 22.46977, 55],
      ['Габрово', 41.28582, 22.40155, 55],
      ['Миравско Езеро', 41.31321, 22.40443, 45, 'mirlake'],
      ['Удово', 41.34714, 22.43559, 50],
      ['Јосифово', 41.33179, 22.47537, 50],
      ['Пирава', 41.31982, 22.53270, 50],
    ],
    spots: [
      ['va.town', 'Валандово', 41.31734, 22.56198, 70, 'valandovo'],
      ['va.isar', 'Исар (Идомене)', 41.27758, 22.49377, 120, 'idomenae'],
      ['va.mirlake', 'Миравско Езеро', 41.31321, 22.40443, 200, 'mirlake'],
      ['va.vardar', 'Вардар', 41.33068, 22.45355, 250],
    ],
    gliders: false,
    buses: false, // no red ЈСП buses: Skopje only
    terrainExag: 1, // true heights
    treeThin: { ll: [41.31734, 22.56198], near: 4000, far: 9000, min: 0.12, grow: 1.6 },
    sparseFar: 1500,
    // the Валандово valley: orchards (pomegranates, figs) and fields, a few vineyards on the slopes
    vineyards: 250, // m above the map's lowest point (54 m, the Вардар in the south-west): the farmland up to ~300 m
    vineShare: 0.12,
    walker: 'pejo',
    snowLabel: 'weather.hills',
    refillLabel: 'fire.refill.valandovo',
    bestRaceKey: 'skopje.bestRace.valandovo',
    banners: { fire: 'Валандово е спасено!', roll: 'Поздрав од Валандово!' },
  },
  vinica: {
    id: 'vinica', name: 'Виница', code: '033', icon: './favicon-vinica.svg',
    files: { scene: './vinica.json', terrainBin: './vinica-terrain.bin', terrainJson: './vinica-terrain.json' },
    sceneBytes: 2.24e6,
    views: {
      center: { place: 'vinica', ll: [41.88474, 22.50445], d: 650, polar: 0.8, az: 0.3 },
      vnkale: { place: 'vkale', ll: [41.87694, 22.50266], d: 320, polar: 0.95, az: 0.2 }, // the hill south-west of the town, the town behind it
      vnistibanja: { place: 'istlake', ll: [41.93563, 22.51189], d: 950, polar: 1.0, az: 0.3 },
      vnblatec: { place: 'blatec', ll: [41.83680, 22.57875], d: 1100, polar: 1.15, az: 2.9 }, // from the north, Плачковица behind it
      vnbregalnica: { ll: [41.90500, 22.48200], d: 1400, polar: 1.0, az: -0.4 }, // the river and the rice paddies west of the town
      vnistok: { ll: [41.89000, 22.64000], d: 2300, polar: 1.22, az: -1.6 }, // from the west over Драгобраште: Пекљани, Трсино, the hills toward Делчево
      overview: { ll: [41.87250, 22.58500], d: 23000, polar: 0.72, az: 0 },
    },
    districts: [
      ['Виница', 41.88474, 22.50445], ['Лески', 41.86876, 22.48082, 30], ['Градец', 41.84896, 22.51055, 30],
      ['Блатец', 41.83680, 22.57875, 30], ['Јакимово', 41.90009, 22.51132, 30], ['Истибања', 41.93031, 22.50120, 30],
      ['Липец', 41.84151, 22.55269, 30], ['Пекљани', 41.87525, 22.62869, 30], ['Трсино', 41.91168, 22.64867, 30],
      ['Црн Камен', 41.92266, 22.53683, 30], ['Драгобраште', 41.89541, 22.60326, 30],
      ['Грљани', 41.94064, 22.61067, 30], ['Виничка Кршла', 41.90961, 22.55517, 30], ['Трстија', 41.93494, 22.64513, 30],
      ['Плачковица', 41.81500, 22.60000, 150],
    ],
    labels: [
      ['Виничко Кале', 41.87694, 22.50266, 30, 'vkale'],
      ['Музеј Теракота', 41.88419, 22.50496, 14, 'vmuzej'],
      ['Св. Архангел Михаил', 41.88212, 22.50547, 12, 'vmihail'],
      ['Св. Лука', 41.88468, 22.51299, 12, 'vluka'],
      ['Св. Павле', 41.88454, 22.50502, 10, 'vpavle'],
      ['Свет Крст', 41.87890, 22.51059, 20, 'vkrst'],
      ['Горица', 41.89614, 22.48837, 14, 'vgorica'],
      ['Куќа на Ќазим-бег', 41.88219, 22.50828, 10, 'vkazim'],
      ['Истибањско Езеро', 41.93563, 22.51189, 10, 'istlake'],
      ['Чупино Брдо', 41.80793, 22.56069, 30, 'chupino'],
      ['Киселица', 41.93540, 22.54977, 20],
      ['Брегалница', 41.90831, 22.48015, 6, undefined, 'river'],
      ['Виничка Река', 41.87276, 22.51509, 6, undefined, 'river'],
      ['Пекљанска Река', 41.87599, 22.59351, 6, undefined, 'river'],
    ],
    route: [
      ['Виница', 41.88474, 22.50445, 45, 'vinica'],
      ['Виничко Кале', 41.87694, 22.50266, 50, 'vkale'],
      ['Лески', 41.86876, 22.48082, 50],
      ['Градец', 41.84896, 22.51055, 55],
      ['Липец', 41.84151, 22.55269, 55],
      ['Блатец', 41.83680, 22.57875, 55, 'blatec'],
      ['Пекљани', 41.87525, 22.62869, 55],
      ['Трсино', 41.91168, 22.64867, 60],
      ['Драгобраште', 41.89541, 22.60326, 55],
      ['Виничка Кршла', 41.90961, 22.55517, 55],
      ['Црн Камен', 41.92266, 22.53683, 55],
      ['Истибањско Езеро', 41.93563, 22.51189, 45, 'istlake'],
      ['Истибања', 41.93031, 22.50120, 50, 'istibanja'],
      ['Јакимово', 41.90009, 22.51132, 50],
      ['Свет Крст', 41.87890, 22.51059, 50, 'vkrst'],
    ],
    spots: [
      ['vn.town', 'Виница', 41.88474, 22.50445, 70, 'vinica'],
      ['vn.kale', 'Виничко Кале', 41.87694, 22.50266, 120, 'vkale'],
      ['vn.icons', 'Музеј Теракота', 41.88419, 22.50496, 40, 'vmuzej'],
      ['vn.istibanja', 'Истибањско Езеро', 41.93563, 22.51189, 200, 'istlake'],
      ['vn.blatec', 'Блатец', 41.83680, 22.57875, 200, 'blatec'],
      ['vn.bregalnica', 'Брегалница', 41.90831, 22.48015, 250],
    ],
    gliders: false,
    buses: false, // no red ЈСП buses: Skopje only
    terrainExag: 1, // true heights
    treeThin: { ll: [41.88474, 22.50445], near: 3500, far: 8500, min: 0.08, grow: 1.8 },
    sparseFar: 1500,
    // the east end of Кочанско Поле: rice paddies on the low plain along the Брегалница west of the town, fields and a few
    // vineyards above it
    vineyards: 260, // m above the map's lowest point (332 m, the Брегалница at the west edge)
    vineShare: 0.08,
    rice: [0.6, 40],
    walker: 'pejo',
    snowLabel: 'weather.plackovica',
    refillLabel: 'fire.refill.vinica',
    bestRaceKey: 'skopje.bestRace.vinica',
    banners: { fire: 'Виница е спасена!', roll: 'Поздрав од Виница!' },
  },
  probistip: {
    id: 'probistip', name: 'Пробиштип', code: '032', icon: './favicon-probistip.svg',
    files: { scene: './probistip.json', terrainBin: './probistip-terrain.bin', terrainJson: './probistip-terrain.json' },
    sceneBytes: 0.92e6,
    views: {
      center: { place: 'probistip', ll: [41.99984, 22.17848], d: 650, polar: 0.8, az: 0.3 },
      pblesnovo: { place: 'pblesnovo', ll: [42.01330, 22.22750], d: 300, polar: 0.95, az: 0.4 }, // the monastery's court, Илин врв behind it
      pbzletovo: { place: 'pbzletovo', ll: [41.98830, 22.23473], d: 750, polar: 1.0, az: 0.3 },
      pbmine: { ll: [41.98300, 22.17800], d: 1100, polar: 1.0, az: -0.5 }, // the mine's works and the tailings pond south of the town
      pblake: { place: 'pblake', ll: [41.96300, 22.41000], d: 1100, polar: 1.05, az: 0.1 }, // from the dam up the lake
      pbosogovo: { place: 'pbponikva', ll: [42.03484, 22.35580], d: 2000, polar: 1.15, az: 0.2 }, // Пониква on Осогово from the south
      overview: { ll: [41.99250, 22.27850], d: 28000, polar: 0.72, az: 0 },
    },
    districts: [
      ['Пробиштип', 41.99984, 22.17848], ['Злетово', 41.98830, 22.23473, 30], ['Лесново', 42.01405, 22.22921, 30],
      ['Добрево', 42.02415, 22.19706, 30], ['Древено', 42.00738, 22.21214, 30], ['Турско Рудари', 41.98135, 22.25753, 30],
      ['Шталковица', 41.99609, 22.28422, 30], ['Ратавица', 41.96783, 22.21742, 30], ['Бунеш', 41.95258, 22.23616, 30],
      ['Пантелеј', 41.96564, 22.31660, 30], ['Нивичани', 41.95515, 22.33822, 30], ['Стрмош', 41.98197, 22.16270, 30],
      ['Плешенци', 41.99822, 22.13502, 30], ['Долни Стубол', 41.99927, 22.12186, 30], ['Горно Барбарево', 41.99348, 22.07077, 30],
      ['Марчино', 42.02486, 22.17704, 30], ['Неокази', 41.96066, 22.19135, 30], ['Дренак', 41.96681, 22.15053, 30],
      ['Јастребник', 42.00456, 22.41801, 30], ['Костин Дол', 42.02059, 22.45387, 30],
      ['Осогово', 42.02000, 22.36000, 150],
    ],
    labels: [
      ['Лесновски манастир', 42.01330, 22.22750, 20, 'pblesnovo'],
      ['Св. Архангел Михаил', 42.01330, 22.22820, 12, 'pbmihail'],
      ['Св. Гаврил Лесновски', 41.99988, 22.17842, 10, 'pbgavril'],
      ['Аквапарк', 42.00590, 22.17550, 10, 'pbaqua'],
      ['Кочанско Езеро', 41.96300, 22.41000, 10, 'pblake'],
      ['Брана Гратче', 41.95940, 22.40830, 10],
      ['Кундиско Езеро', 42.03070, 22.15520, 10, 'pbkundino'],
      ['Св. Пантелејмон', 41.96860, 22.30910, 12, 'pbpantelej'],
      ['Зеленград', 42.03291, 22.30860, 30, 'pbzelengrad'],
      ['Пониква', 42.03484, 22.35580, 30, 'pbponikva'],
      ['Илин врв', 42.01940, 22.22820, 30],
      ['Јастребничка Чука', 42.00500, 22.40680, 30],
      ['Злетовица', 41.99260, 22.24210, 6, undefined, 'river'],
      ['Кочанска Река', 41.95500, 22.41000, 6, undefined, 'river'],
    ],
    route: [
      ['Пробиштип', 41.99984, 22.17848, 45, 'probistip'],
      ['Марчино', 42.02486, 22.17704, 50],
      ['Добрево', 42.02415, 22.19706, 50, 'pbdobrevo'],
      ['Лесновски манастир', 42.01330, 22.22750, 50, 'pblesnovo'],
      ['Злетово', 41.98830, 22.23473, 50, 'pbzletovo'],
      ['Турско Рудари', 41.98135, 22.25753, 50],
      ['Шталковица', 41.99609, 22.28422, 55],
      ['Зеленград', 42.03291, 22.30860, 60, 'pbzelengrad'],
      ['Пониква', 42.03484, 22.35580, 60, 'pbponikva'],
      ['Јастребник', 42.00456, 22.41801, 60, 'pbjastrebnik'],
      ['Кочанско Езеро', 41.96300, 22.41000, 45, 'pblake'],
      ['Св. Пантелејмон', 41.96860, 22.30910, 55, 'pbpantelej'],
      ['Ратавица', 41.96783, 22.21742, 50],
      ['Неокази', 41.96066, 22.19135, 50],
      ['Стрмош', 41.98197, 22.16270, 50],
    ],
    spots: [
      ['pb.town', 'Пробиштип', 41.99984, 22.17848, 70, 'probistip'],
      ['pb.lesnovo', 'Лесновски манастир', 42.01330, 22.22750, 120, 'pblesnovo'],
      ['pb.zletovo', 'Злетово', 41.98830, 22.23473, 150, 'pbzletovo'],
      ['pb.mine', 'Рудник Злетово', 41.98300, 22.17800, 250],
      ['pb.lake', 'Кочанско Езеро', 41.96300, 22.41000, 250, 'pblake'],
      ['pb.osogovo', 'Пониква', 42.03484, 22.35580, 200, 'pbponikva'],
    ],
    gliders: false,
    buses: false, // no red ЈСП buses: Skopje only
    terrainExag: 1, // true heights
    treeThin: { ll: [41.99984, 22.17848], near: 3500, far: 8500, min: 0.1, grow: 1.6 },
    sparseFar: 1500,
    // the Злетовица valley and the low hills round Пробиштип: fields and a few vineyards, the Осогово slopes wooded
    vineyards: 250, // m above the map's lowest point (388 m, the Злетовица at the south edge)
    vineShare: 0.08,
    walker: 'pejo',
    snowLabel: 'weather.osogovo',
    refillLabel: 'fire.refill.probistip',
    bestRaceKey: 'skopje.bestRace.probistip',
    banners: { fire: 'Пробиштип е спасен!', roll: 'Поздрав од Пробиштип!' },
  },
  kumanovo: {
    id: 'kumanovo', name: 'Куманово', code: '0901', icon: './favicon-kumanovo.svg',
    files: { scene: './kumanovo.json', terrainBin: './kumanovo-terrain.bin', terrainJson: './kumanovo-terrain.json' },
    sceneBytes: 13.58e6,
    views: {
      center: { place: 'kmsquare', ll: [42.13586, 21.71851], d: 650, polar: 0.82, az: 0.3 },
      kmnikola: { place: 'kmnikola', ll: [42.13745, 21.72084], d: 400, polar: 0.9, az: -0.3 }, // Св. Никола and the centre
      kmglaznja: { ll: [42.18800, 21.55500], d: 2200, polar: 1.0, az: 0.4 }, // Езеро Глажња above Липково
      kmnagoricane: { place: 'kmnagoricane', ll: [42.19832, 21.82816], d: 900, polar: 1.0, az: 0.3 }, // Старо Нагоричане and Св. Ѓорѓи
      kmkokino: { place: 'kmkokino', ll: [42.26338, 21.95312], d: 1500, polar: 1.0, az: 0.5 }, // Кокино's megalithic observatory
      overview: { ll: [42.17000, 21.79000], d: 26000, polar: 0.72, az: 0 }, // 26 km: the controls' limit
    },
    districts: [
      ['Куманово', 42.13591, 21.71855], ['Никуштак', 42.08176, 21.59238, 30], ['Виштица', 42.09994, 21.59388, 30], ['Ропалце', 42.10983, 21.61705, 30],
      ['Пчиња', 42.03901, 21.74943, 30], ['Вак’в', 42.02417, 21.74382, 30], ['Шопско Рударе', 42.07267, 22.01572, 30], ['Кокошиње', 42.01337, 21.96487, 30],
      ['Страчинци', 42.04718, 21.53131, 30], ['Орланци', 42.04776, 21.59292, 30], ['Мојанци', 42.04658, 21.57178, 30], ['Алашевце', 42.18573, 21.59037, 30],
      ['Младо Нагоричане', 42.16121, 21.82747, 30], ['Старо Нагоричане', 42.19902, 21.82942, 30], ['Жегљане', 42.27107, 21.91059, 30], ['Драгоманце', 42.21932, 21.86842, 30],
      ['Кокино', 42.25862, 21.94057, 30], ['Стрновац', 42.20055, 21.87120, 30], ['Ајватовци', 42.00530, 21.61025, 30], ['Режановце', 42.15744, 21.67528, 30],
      ['Лопате', 42.14958, 21.66417, 30], ['Оризари', 42.16257, 21.61646, 30], ['Опае', 42.16065, 21.65483, 30], ['Скачковце', 42.04745, 21.82415, 30],
      ['Колицко', 42.01693, 21.81541, 30], ['Орашац', 42.06274, 21.79962, 30], ['Студена Бара', 42.02355, 21.72626, 30], ['Текија', 42.00733, 21.66601, 30],
      ['Брзак', 42.06518, 21.67610, 30], ['Дељадровци', 42.01507, 21.66992, 30], ['Бучинци', 42.03270, 21.64103, 30], ['Бујковци', 42.00391, 21.64987, 30],
      ['Агино Село', 42.04796, 21.68103, 30], ['Мршевци', 42.01699, 21.65468, 30], ['Романовце', 42.09480, 21.69279, 30], ['Рамно', 42.28180, 21.98110, 30],
      ['Буковљане', 42.30811, 21.99105, 30], ['Арбанашко', 42.26350, 21.97822, 30], ['Татомир', 42.03309, 21.99660, 30], ['Страцин', 42.15110, 22.03223, 30],
      ['Грушино', 42.06098, 21.62065, 30], ['Белановце', 42.23467, 21.56258, 30], ['Злокуќане', 42.24751, 21.54178, 30], ['Клечевце', 42.11631, 21.85614, 30],
      ['Бељаковце', 42.11420, 21.93209, 30], ['Макреш', 42.17630, 21.88173, 30], ['Д`лга', 42.00665, 21.78317, 30], ['Зубовце', 42.09620, 21.83507, 30],
      ['Карабичане', 42.22886, 21.74179, 30], ['Градиште', 42.02400, 21.88752, 30], ['Габреш', 42.00847, 21.85690, 30], ['К`шање', 42.02924, 21.94485, 30],
      ['Речица', 42.17432, 21.69499, 30], ['Горно Коњаре', 42.18124, 21.72732, 30], ['Довезенце', 42.12095, 21.89966, 30], ['Биљановце', 42.11013, 21.73322, 30],
      ['Јачинце', 42.09588, 21.88300, 30], ['Љубодраг', 42.11798, 21.66135, 30], ['Кутлибег', 42.05055, 21.90833, 30], ['Пезово', 42.04402, 21.92718, 30],
      ['Кучкарево', 42.03412, 21.86030, 30], ['Ново Село', 42.09574, 21.63225, 30], ['Новосељане', 42.06425, 21.85391, 30], ['Мургаш', 42.06930, 21.90102, 30],
      ['Косматац', 42.07110, 21.87674, 30], ['Шупљи Камен', 42.10383, 21.80509, 30], ['Черкези', 42.12395, 21.68124, 30], ['Табановце', 42.21431, 21.70805, 30],
      ['Сушево', 42.24685, 21.76548, 30], ['Умин Дол', 42.08619, 21.62513, 30], ['Сопот', 42.24257, 21.72688, 30], ['Тромеѓа', 42.13477, 21.76402, 30],
      ['Дејловце', 42.25261, 22.00040, 30], ['Враготурце', 42.28916, 21.88294, 30], ['Брешко', 42.20898, 21.96396, 30], ['Аљинце', 42.20959, 21.99911, 30],
      ['Војник', 42.15890, 21.87184, 30], ['Бајловце', 42.23027, 21.96190, 30], ['Дренок', 42.20179, 22.02954, 30], ['М’гленце', 42.33492, 21.95030, 30],
      ['Малотино', 42.28569, 21.93197, 30], ['Облавце', 42.15924, 21.91025, 30], ['Коинце', 42.24919, 21.85673, 30], ['Никуљане', 42.21681, 21.79637, 30],
      ['Стрезовце', 42.14980, 21.87297, 30], ['Орах', 42.18064, 21.93512, 30], ['Пелинце', 42.28788, 21.85715, 30], ['Степанце', 42.25077, 21.90458, 30],
      ['Челопек', 42.22809, 21.82590, 30], ['Руѓинце', 42.14627, 21.97580, 30], ['Цветишница', 42.30104, 22.01529, 30], ['Цвиланце', 42.21257, 21.92896, 30],
      ['Димонце', 42.10537, 21.98706, 30], ['Коњух', 42.08137, 21.95936, 30], ['Пендак', 42.12323, 22.02153, 30], ['Широка Планина', 42.30778, 22.03361, 30],
      ['Четирце', 42.21561, 21.76142, 30], ['Доброшане', 42.10764, 21.75327, 30], ['Арачиново', 42.02530, 21.55777, 30], ['Воиновиќ', 42.22944, 21.71714, 30],
      ['Ваксинце', 42.20612, 21.66305, 30], ['Слупчане', 42.17333, 21.62777, 30], ['Лојане 440', 42.23333, 21.66500, 30], ['Матејче', 42.12556, 21.59778, 30],
      ['Отља', 42.14422, 21.58779, 30], ['Липково', 42.15720, 21.58601, 30], ['Костурник', 42.19135, 21.70842, 30], ['Брњарци', 42.03352, 21.54786, 30],
      ['Ваклинци', 42.01136, 22.02324, 30], ['Кумановско Поле', 42.10000, 21.80000, 150], ['Скопска Црна Гора', 42.15000, 21.53500, 150],
    ],
    labels: [
      ['Градски Плоштад', 42.13586, 21.71851, 6, 'kmsquare'],
      ['Св. Никола', 42.13745, 21.72084, 8, 'kmnikola'],
      ['Саат-кула', 42.13469, 21.71917, 6, 'kmclock'],
      ['Спомен-костурница', 42.14535, 21.72259, 8, 'kmkosturnica'],
      ['Зебрњак', 42.14914, 21.78532, 10, 'kmzebrnjak'],
      ['Св. Ѓорѓи', 42.19832, 21.82816, 10, 'kmnagoricane'],
      ['Кокино', 42.26338, 21.95312, 12, 'kmkokino'],
      ['Езеро Глажња', 42.19644, 21.54524, 6],
      ['Липковско Езеро', 42.17090, 21.57001, 6],
      ['Копљача', 42.33636, 22.02296, 40, 'kmkopljaca'],
      ['Човек', 42.10610, 21.52918, 40, 'kmcovek'],
    ],
    route: [
      ['Куманово', 42.13586, 21.71851, 45, 'kumanovo'],
      ['Спомен-костурница', 42.14535, 21.72259, 45, 'kmkosturnica'],
      ['Зебрњак', 42.14914, 21.78532, 60, 'kmzebrnjak'],
      ['Младо Нагоричане', 42.16121, 21.82747, 45],
      ['Старо Нагоричане', 42.19902, 21.82942, 45, 'kmstaro'],
      ['Кокино', 42.26338, 21.95312, 60, 'kmkokino'],
      ['Копљача', 42.33636, 22.02296, 70, 'kmkopljaca'],
      ['Коњух', 42.08137, 21.95936, 45],
      ['Татомир', 42.03309, 21.99660, 45],
      ['Романовце', 42.09480, 21.69279, 45],
      ['Арачиново', 42.02497, 21.56540, 45],
      ['Човек', 42.10610, 21.52918, 80, 'kmcovek'],
      ['Матејче', 42.12556, 21.59778, 45, 'kmmatejce'],
      ['Липково', 42.15720, 21.58601, 45, 'kmlipkovo'],
      ['Езеро Глажња', 42.19644, 21.54524, 40],
      ['Ваксинце', 42.20612, 21.66305, 45],
      ['Св. Никола', 42.13745, 21.72084, 45, 'kmnikola'],
    ],
    spots: [
      ['km.kumanovo', 'Куманово', 42.13586, 21.71851, 70, 'kmsquare'],
      ['km.kokino', 'Кокино', 42.26338, 21.95312, 150, 'kmkokino'],
      ['km.nagoricane', 'Старо Нагоричане', 42.19832, 21.82816, 100, 'kmnagoricane'],
      ['km.glaznja', 'Езеро Глажња', 42.19644, 21.54524, 300],
    ],
    gliders: false,
    buses: false, // no red ЈСП buses: Skopje only
    terrainExag: 1, // true heights
    treeThin: { ll: [42.13586, 21.71851], near: 3500, far: 8500, min: 0.1, grow: 1.6 },
    sparseFar: 1500,
    vineyards: 250, // m above the map's lowest point (221 m)
    vineShare: 0.12,
    walker: 'pejo',
    snowLabel: 'weather.hills',
    refillLabel: 'fire.refill.kumanovo',
    bestRaceKey: 'skopje.bestRace.kumanovo',
    banners: { fire: 'Куманово е спасено!', roll: 'Поздрав од Куманово!' },
  },
  veles: {
    id: 'veles', name: 'Велес', code: '093', icon: './favicon-veles.svg',
    files: { scene: './veles.json', terrainBin: './veles-terrain.bin', terrainJson: './veles-terrain.json' },
    sceneBytes: 10.39e6,
    views: {
      center: { place: 'veles', ll: [41.71615, 21.78342], d: 650, polar: 0.82, az: 0.3 },
      vlvardar: { place: 'vlclock', ll: [41.71500, 21.78000], d: 1300, polar: 0.95, az: -0.4 }, // the town on its slopes either side of the Вардар
      vlmladost: { ll: [41.77435, 21.76128], d: 1800, polar: 1.0, az: 0.3 }, // Езеро Младост north of the town
      vlcaska: { place: 'vlcaska', ll: [41.64723, 21.69130], d: 2500, polar: 1.05, az: 0.6 }, // Чашка under Јакупица's foothills
      vlairport: { place: 'vlpetrovec', ll: [41.96160, 21.62140], d: 2500, polar: 1.0, az: 0.2 }, // Скопје's airport by Петровец
      overview: { ll: [41.79000, 21.70000], d: 26000, polar: 0.72, az: 0 }, // 26 km: the controls' limit
    },
    districts: [
      ['Велес', 41.71887, 21.77057], ['Караџали', 41.77911, 21.90023, 30], ['Капиново', 41.62606, 21.46117, 30], ['Папрадиште', 41.64207, 21.43940, 30],
      ['Нежилово', 41.64995, 21.45387, 30], ['Градовци', 41.84910, 21.57992, 30], ['Огњанци', 41.92144, 21.58326, 30], ['Морани', 41.90914, 21.54825, 30],
      ['Страхојадица', 41.85965, 21.60693, 30], ['Зелениково', 41.88604, 21.58697, 30], ['Ново Село', 41.85467, 21.62240, 30], ['Пакошево', 41.87355, 21.61854, 30],
      ['Вражале', 41.88317, 21.55769, 30], ['Брезница', 41.87107, 21.72516, 30], ['Бањица', 41.69963, 21.66600, 30], ['Голозинци', 41.64250, 21.62887, 30],
      ['Еловец', 41.64631, 21.65503, 30], ['Раковец', 41.66354, 21.66393, 30], ['Клуковец', 41.70622, 21.69560, 30], ['Раштани', 41.72397, 21.71227, 30],
      ['Бузалково', 41.73881, 21.67376, 30], ['Сливник', 41.71757, 21.67197, 30], ['Ораовец', 41.63551, 21.75952, 30], ['Мелница', 41.64410, 21.59142, 30],
      ['Горно Врановци', 41.68108, 21.55570, 30], ['Долно Каласлари', 41.68923, 21.83785, 30], ['Црквино', 41.65737, 21.79509, 30], ['Чалошево', 41.75469, 21.79671, 30],
      ['Отовица', 41.77395, 21.77887, 30], ['Кумарино', 41.77726, 21.81819, 30], ['Сојаклари', 41.79404, 21.79924, 30], ['Мамутчево', 41.78873, 21.82912, 30],
      ['Горно Јаболчиште', 41.72431, 21.48610, 30], ['Долно Јаболчиште', 41.72633, 21.51310, 30], ['Палиград', 41.82662, 21.49606, 30], ['Рамни Габер', 41.86423, 21.51949, 30],
      ['Црвена Вода', 41.85823, 21.45898, 30], ['Аџиматово', 41.79984, 21.94002, 30], ['Ќоселари', 41.75790, 21.94223, 30], ['Ногаевци', 41.62887, 21.90505, 30],
      ['Кочилари', 41.66532, 21.86348, 30], ['Грнчиште', 41.62353, 21.82217, 30], ['Делисинци', 41.78236, 21.99558, 30], ['Богословец', 41.77297, 22.02118, 30],
      ['Блаце', 41.87160, 21.66582, 30], ['Кожле', 41.84066, 21.68221, 30], ['Летевци', 41.84872, 21.70470, 30], ['С’лп', 41.78097, 21.68522, 30],
      ['Белештевица', 41.76329, 21.69788, 30], ['Башино Село', 41.74840, 21.75974, 30], ['Ветерско', 41.82346, 21.70470, 30], ['Карабуниште', 41.80956, 21.65407, 30],
      ['Дорфулија', 41.76587, 21.89344, 30], ['Бадар', 41.86528, 21.69002, 30], ['Лисиче', 41.67627, 21.60613, 30], ['’Рлевци', 41.73531, 21.64045, 30],
      ['Дреново', 41.72953, 21.57205, 30], ['Градманци', 41.89816, 21.72256, 30], ['Миладиновци', 41.97849, 21.64889, 30], ['Долно Лисиче', 41.95533, 21.53544, 30],
      ['Каратманово', 41.76336, 21.86784, 30], ['Сопот', 41.78410, 21.71788, 30], ['Горно Оризари', 41.68638, 21.73442, 30], ['Горно Каласлари', 41.69739, 21.83854, 30],
      ['Новачани', 41.76730, 21.74657, 30], ['Добрино', 41.79819, 21.60872, 30], ['Дејковец', 41.79172, 21.56733, 30], ['Ќојлија', 41.94434, 21.62464, 30],
      ['Умово', 41.86879, 21.42961, 30], ['Калдирец', 41.83288, 21.45919, 30], ['Чашка', 41.64723, 21.69130, 30], ['Лозово', 41.78366, 21.90618, 30],
      ['Сарамзалино', 41.78836, 21.94281, 30], ['Петровец', 41.93863, 21.61605, 30], ['Смесница', 41.84453, 21.62444, 30], ['Алдинци', 41.80190, 21.42848, 30],
      ['Орешани', 41.89865, 21.60439, 30], ['Таор', 41.89940, 21.61090, 30], ['Ржаничино', 41.92551, 21.63016, 30], ['Долно Коњари', 41.94313, 21.70848, 30],
      ['Средно Коњари', 41.95661, 21.71540, 30], ['Горно Коњари', 41.97424, 21.72307, 30], ['Катланово', 41.89211, 21.68087, 30], ['Кадино', 41.96927, 21.59699, 30],
      ['Мралино', 41.95529, 21.60051, 30], ['Јурумлери', 41.96665, 21.55639, 30], ['Гоце Делчев', 41.97412, 21.54266, 30], ['Идризово', 41.95778, 21.57424, 30],
      ['Илинден', 41.99377, 21.57751, 30], ['Марино', 41.98758, 21.59098, 30], ['Бунарџик', 41.99472, 21.61725, 30], ['Трубарево', 41.98088, 21.52575, 30],
      ['Јакупица', 41.68000, 21.48000, 150], ['Овче Поле', 41.78000, 21.95000, 150],
    ],
    labels: [
      ['Св. Пантелејмон', 41.70658, 21.78167, 10, 'vlpantelejmon'],
      ['Саат-кула', 41.71408, 21.78405, 8, 'vlclock'],
      ['Споменик на Гемиџиите', 41.71615, 21.78342, 6, 'vlgemidzii'],
      ['Спомен-костурница', 41.72339, 21.78942, 8, 'vlkosturnica'],
      ['Маркови Кули', 41.83818, 21.69923, 10, 'vlmarkovi'],
      ['Таурезиум', 41.90005, 21.61341, 8, 'vltaurezium'],
      ['Езеро Младост', 41.77435, 21.76128, 6],
      ['Езеро Лисиче', 41.69513, 21.59654, 6, 'vllisice'],
      ['Меѓународен аеродром Скопје', 41.96160, 21.62140, 20],
      ['Лисец', 41.75412, 21.52685, 40, 'vllisec'],
      ['Кале', 41.66361, 21.50528, 40, 'vlkale'],
      ['Вардар', 41.73500, 21.77300, 6, undefined, 'river'],
    ],
    route: [
      ['Велес', 41.71615, 21.78342, 45, 'veles'],
      ['Св. Пантелејмон', 41.70658, 21.78167, 50, 'vlpantelejmon'],
      ['Езеро Младост', 41.77435, 21.76128, 40],
      ['Лозово', 41.78366, 21.90618, 45, 'vllozovo'],
      ['Ногаевци', 41.62887, 21.90505, 45],
      ['Чашка', 41.64723, 21.69130, 45, 'vlcaska'],
      ['Нежилово', 41.64995, 21.45387, 45, 'vlnezilovo'],
      ['Кале', 41.66361, 21.50528, 90, 'vlkale'],
      ['Езеро Лисиче', 41.69513, 21.59654, 40, 'vllisice'],
      ['Лисец', 41.75412, 21.52685, 80, 'vllisec'],
      ['Палиград', 41.82662, 21.49606, 45],
      ['Маркови Кули', 41.83818, 21.69923, 50, 'vlmarkovi'],
      ['Катланово', 41.89211, 21.68087, 45, 'vlkatlanovo'],
      ['Таурезиум', 41.90005, 21.61341, 45, 'vltaurezium'],
      ['Петровец', 41.93863, 21.61605, 45, 'vlpetrovec'],
      ['Аеродром', 41.96160, 21.62140, 50],
      ['Миладиновци', 41.97849, 21.64889, 45],
    ],
    spots: [
      ['vl.veles', 'Велес', 41.71615, 21.78342, 70, 'veles'],
      ['vl.pantelejmon', 'Св. Пантелејмон', 41.70658, 21.78167, 100, 'vlpantelejmon'],
      ['vl.mladost', 'Езеро Младост', 41.77435, 21.76128, 300],
      ['vl.airport', 'Меѓународен аеродром Скопје', 41.96160, 21.62140, 500],
    ],
    gliders: false,
    buses: false, // no red ЈСП buses: Skopje only
    terrainExag: 1, // true heights
    treeThin: { ll: [41.71615, 21.78342], near: 3500, far: 8500, min: 0.1, grow: 1.6 },
    sparseFar: 1500,
    treeLine: 1600, // m above the map's lowest point (135 m): ~1735 m
    vineyards: 300, // m above the map's lowest point (135 m)
    vineShare: 0.2,
    walker: 'pejo',
    snowLabel: 'weather.hills',
    refillLabel: 'fire.refill.veles',
    bestRaceKey: 'skopje.bestRace.veles',
    banners: { fire: 'Велес е спасен!', roll: 'Поздрав од Велес!' },
  },
  mariovo: {
    id: 'mariovo', name: 'Мариово', code: '048', icon: './favicon-mariovo.svg',
    files: { scene: './mariovo.json', terrainBin: './mariovo-terrain.bin', terrainJson: './mariovo-terrain.json' },
    sceneBytes: 2.43e6,
    views: {
      center: { place: 'mariovo', ll: [41.18155, 21.82458], d: 650, polar: 0.82, az: 0.3 },
      mrcrna: { ll: [41.19016, 21.71326], d: 2500, polar: 1.0, az: 0.5 }, // the Црна in its gorge below Манастир
      mrmanastir: { place: 'mrmanastir', ll: [41.16651, 21.72781], d: 1500, polar: 1.0, az: -0.3 }, // Манастир and the ruins of Мариовски манастир
      mrstaravina: { place: 'mrstaravina', ll: [41.08993, 21.73332], d: 1800, polar: 1.0, az: 0.2 }, // Старавина, the old village high in the south
      mrkajmak: { place: 'mrkajmak', ll: [40.93065, 21.78620], d: 4000, polar: 1.1, az: 0 }, // Кајмакчалан from the north
      overview: { ll: [41.13000, 21.82000], d: 26000, polar: 0.72, az: 0 }, // 26 km: the controls' limit
    },
    districts: [
      ['Витолиште', 41.18155, 21.82458], ['Манастир', 41.16651, 21.72781, 30], ['Крушевица', 41.20642, 21.65276, 30], ['Рапеш', 41.10413, 21.64934, 30],
      ['Градешница', 41.08479, 21.76115, 30], ['Старавина', 41.08993, 21.73332, 30], ['Будимирци', 41.05624, 21.72878, 30], ['Зовиќ', 41.11631, 21.71198, 30],
      ['Ивени', 41.04351, 21.64284, 30], ['Царевиќ', 41.35628, 21.77218, 30], ['Дрен', 41.32948, 21.77946, 30], ['Мал', 41.37194, 21.79928, 30],
      ['Топлица', 41.40080, 21.74180, 30], ['Ореовец', 41.38760, 21.63570, 30], ['Крстец', 41.40381, 21.67028, 30], ['Мрежичко', 41.21032, 21.99639, 30],
      ['Рожден', 41.18753, 21.95379, 30], ['Мајден', 41.15373, 21.94304, 30], ['Кесендре', 41.39316, 21.83231, 30], ['Скочивир', 40.97328, 21.63641, 30],
      ['Кален', 41.25754, 21.64596, 30], ['Пештани', 41.27993, 21.67163, 30], ['Мелница', 41.16525, 21.78319, 30], ['Вепрчани', 41.27009, 21.75018, 30],
      ['Врпско', 41.23895, 21.81359, 30], ['Смолани', 41.33782, 21.77590, 30], ['Гуѓаково', 41.28419, 21.79791, 30], ['Совиќ', 40.90806, 21.65349, 30],
      ['Беловодица', 41.33767, 21.70289, 30], ['Полчиште', 41.14772, 21.82445, 30], ['Живово', 41.20810, 21.81622, 30], ['Ржаново', 41.16352, 21.95500, 30],
      ['Тројаци', 41.37219, 21.73963, 30], ['Бешиште', 41.13934, 21.78241, 30], ['Голем', 41.37808, 21.80744, 30], ['Дуње', 41.25619, 21.69361, 30],
      ['Чаниште', 41.16492, 21.68552, 30], ['Плетвар', 41.36889, 21.65295, 30], ['Мариово', 41.17000, 21.76000, 150], ['Ниџе', 40.96000, 21.80000, 150],
    ],
    labels: [
      ['Мариовски манастир', 41.16512, 21.72640, 10, 'mrmariovomon'],
      ['Маркови Кули', 41.20614, 21.71817, 10, 'mrmarkovi'],
      ['Беловодички манастир', 41.34043, 21.68977, 12, 'mrbelovodica'],
      ['Тројачки манастир', 41.36677, 21.74045, 12, 'mrtrojaci'],
      ['Чанишки манастир', 41.15861, 21.68637, 12, 'mrcaniste'],
      ['Дренски манастир', 41.32291, 21.78004, 12, 'mrdren'],
      ['Мелнички манастир', 41.16366, 21.78120, 12, 'mrmelnica'],
      ['Саточки манастир', 41.11598, 21.80495, 12, 'mrsatoka'],
      ['Кајмакчалан', 40.93065, 21.78620, 40, 'mrkajmak'],
      ['Старков Гроб', 40.94342, 21.70542, 40, 'mrstarkov'],
      ['Црна Река', 41.19016, 21.71326, 6, undefined, 'river'],
    ],
    route: [
      ['Витолиште', 41.18155, 21.82458, 45, 'mariovo'],
      ['Мелница', 41.16525, 21.78319, 45],
      ['Манастир', 41.16651, 21.72781, 45, 'mrmanastir'],
      ['Маркови Кули', 41.20614, 21.71817, 50, 'mrmarkovi'],
      ['Крушевица', 41.20642, 21.65276, 45, 'mrkrusevica'],
      ['Беловодица', 41.33767, 21.70289, 45],
      ['Тројаци', 41.37219, 21.73963, 45, 'mrtrojacivil'],
      ['Дрен', 41.32948, 21.77946, 45],
      ['Врпско', 41.23895, 21.81359, 45],
      ['Мајден', 41.15373, 21.94304, 45, 'mrmajden'],
      ['Бешиште', 41.13934, 21.78241, 45, 'mrbesiste'],
      ['Градешница', 41.08479, 21.76115, 45, 'mrgradesnica'],
      ['Кајмакчалан', 40.93065, 21.78620, 90, 'mrkajmak'],
      ['Старков Гроб', 40.94342, 21.70542, 80, 'mrstarkov'],
      ['Скочивир', 40.97328, 21.63641, 45, 'mrskocivir'],
      ['Зовиќ', 41.11631, 21.71198, 45],
      ['Старавина', 41.08993, 21.73332, 45, 'mrstaravina'],
    ],
    spots: [
      ['mr.vitoliste', 'Витолиште', 41.18155, 21.82458, 70, 'mariovo'],
      ['mr.crna', 'Црна Река', 41.19016, 21.71326, 300],
      ['mr.manastir', 'Мариовски манастир', 41.16512, 21.72640, 150, 'mrmariovomon'],
      ['mr.kajmak', 'Кајмакчалан', 40.93065, 21.78620, 500, 'mrkajmak'],
    ],
    gliders: false,
    buses: false, // no red ЈСП buses: Skopje only
    terrainExag: 1, // true heights
    treeThin: { ll: [41.18155, 21.82458], near: 3500, far: 8500, min: 0.1, grow: 1.6 },
    sparseFar: 1500,
    treeLine: 1600, // m above the map's lowest point (119 m): ~1720 m
    vineyards: 300, // m above the map's lowest point (119 m)
    vineShare: 0.1,
    walker: 'pejo',
    snowLabel: 'weather.hills',
    refillLabel: 'fire.refill.mariovo',
    bestRaceKey: 'skopje.bestRace.mariovo',
    banners: { fire: 'Мариово е спасено!', roll: 'Поздрав од Мариово!' },
  },
  kicevo: {
    id: 'kicevo', name: 'Кичево', code: '095', icon: './favicon-kicevo.svg',
    files: { scene: './kicevo.json', terrainBin: './kicevo-terrain.bin', terrainJson: './kicevo-terrain.json' },
    sceneBytes: 7.39e6,
    views: {
      center: { place: 'kicevo', ll: [41.51030, 20.96026], d: 650, polar: 0.82, az: 0.3 },
      kcprecista: { place: 'kcprecista', ll: [41.45963, 20.93493], d: 900, polar: 1.0, az: 0.3 }, // Пречиста (Кичевски манастир) in the forest south of the town
      kcoslomej: { ll: [41.55600, 21.00000], d: 2200, polar: 1.0, az: -0.4 }, // Осломеј: the power plant's lake and the mine
      kcsuvagora: { place: 'kcdobravoda', ll: [41.64000, 21.04000], d: 4500, polar: 1.1, az: 0.2 }, // Сува Гора up to Добра Вода, its top
      kctreska: { ll: [41.50000, 21.07000], d: 3000, polar: 1.05, az: 0.6 }, // the Треска's upper valley east of the town
      overview: { ll: [41.53000, 21.04000], d: 26000, polar: 0.72, az: 0 }, // 26 km: the controls' limit
    },
    districts: [
      ['Кичево', 41.50890, 20.95852], ['Mramorec', 41.38374, 20.87655, 30], ['Брезово', 41.34196, 21.12384, 30], ['Лисичани', 41.46118, 21.05612, 30],
      ['Атишта', 41.45415, 21.03826, 30], ['Вранештица', 41.44443, 21.02683, 30], ['Мало', 41.40281, 20.99913, 30], ['Големо', 41.39968, 20.99374, 30],
      ['Староец', 41.46179, 20.99894, 30], ['Жубрино', 41.58691, 21.01086, 30], ['Крушица', 41.52490, 21.05327, 30], ['Орланци', 41.50285, 21.03910, 30],
      ['Јагол', 41.62724, 21.00692, 30], ['Поповјани', 41.61428, 21.00795, 30], ['Арангел', 41.59590, 21.02310, 30], ['Речани-Челопечко', 41.50806, 21.06897, 30],
      ['Србиново', 41.70736, 20.96029, 30], ['Другово', 41.48717, 20.93080, 30], ['Туин', 41.61991, 21.04553, 30], ['Рабетино', 41.54433, 21.06682, 30],
      ['Дупјани', 41.54170, 21.07295, 30], ['Светораче', 41.52787, 21.07078, 30], ['Извор', 41.48027, 20.82141, 30], ['Тајмиште', 41.64007, 20.85854, 30],
      ['Мраморец', 41.38163, 20.87642, 30], ['Турје', 41.41391, 20.86554, 30], ['Сливово', 41.40538, 20.84436, 30], ['Арбиново', 41.37030, 20.82880, 30],
      ['Лавчани', 41.48586, 20.86762, 30], ['Манастирско', 41.47221, 20.94519, 30], ['Видрани', 41.45922, 20.90822, 30], ['Кладник', 41.44042, 20.97253, 30],
      ['Поположани', 41.47777, 20.91210, 30], ['Козица', 41.41975, 20.93347, 30], ['Подвис', 41.47594, 20.88673, 30], ['Јаворец', 41.51968, 20.87901, 30],
      ['Србјани', 41.48550, 20.95025, 30], ['Горна', 41.49628, 20.81596, 30], ['Свињиште', 41.43631, 20.91745, 30], ['Брждани', 41.44680, 20.90669, 30],
      ['Јудово', 41.44497, 20.87369, 30], ['Белица', 41.40246, 20.94768, 30], ['Малкоец', 41.45819, 20.82816, 30], ['Раштани', 41.54019, 20.94135, 30],
      ['Кнежино', 41.52253, 20.91512, 30], ['Мамудовци', 41.53124, 20.98519, 30], ['Трапчин', 41.55973, 20.96197, 30], ['Бачишта', 41.60513, 20.90730, 30],
      ['Црвивци', 41.55703, 20.98464, 30], ['Стрелци', 41.54123, 21.00219, 30], ['Колибари', 41.57228, 20.96096, 30], ['Зајас', 41.60730, 20.93868, 30],
      ['Долно', 41.59572, 20.96808, 30], ['Колари', 41.63463, 20.91375, 30], ['Лешница', 41.57160, 20.90924, 30], ['Мидинци', 41.61793, 20.92574, 30],
      ['Горно', 41.60625, 20.96529, 30], ['Букојчани', 41.62507, 20.95900, 30], ['Гарани', 41.53920, 21.01612, 30], ['Падалиште', 41.68702, 20.97290, 30],
      ['Србица', 41.58832, 21.03165, 30], ['Шутово', 41.54896, 21.02311, 30], ['Премка', 41.55171, 21.03311, 30], ['Преглово', 41.46504, 21.11888, 30],
      ['Дворци', 41.46441, 21.09383, 30], ['Миокази', 41.48380, 21.05208, 30], ['Козичино', 41.53204, 21.08911, 30], ['Челопеци', 41.47376, 21.02723, 30],
      ['Карбуница', 41.46483, 20.97783, 30], ['Бенче', 41.69300, 21.09985, 30], ['Ижиште', 41.48814, 21.08549, 30], ['Долна', 41.71723, 20.90247, 30],
      ['Страјане', 41.72325, 20.99948, 30], ['Симница', 41.71952, 20.88118, 30], ['Сретково', 41.70557, 20.84597, 30], ['Бигор', 41.48887, 20.98708, 30],
      ['Житоше', 41.42008, 21.29218, 30], ['Пуста', 41.41376, 21.15754, 30], ['Јакреново', 41.44847, 21.26245, 30], ['Белушино', 41.43692, 21.25325, 30],
      ['Селце', 41.41911, 21.25229, 30], ['Борино', 41.43638, 21.28523, 30], ['Кочиште', 41.34462, 21.17106, 30], ['Цер', 41.41692, 21.07257, 30],
      ['Грешница', 41.57213, 20.93773, 30], ['Зашле', 41.37245, 21.14420, 30], ['Церово', 41.72192, 20.84414, 30], ['Сува Гора', 41.63000, 21.06000, 150],
      ['Бушева Планина', 41.42000, 21.20000, 150],
    ],
    labels: [
      ['Кичевски манастир Пречиста', 41.45963, 20.93493, 12, 'kcprecista'],
      ['Селечки манастир', 41.40857, 21.22019, 12, 'kcselecki'],
      ['Китино Кале', 41.51301, 20.96647, 10, 'kckale'],
      ['Саат-кула', 41.51193, 20.97024, 8, 'kcclock'],
      ['Осломејско Езеро', 41.55324, 21.00843, 6],
      ['Добра Вода', 41.66049, 21.05228, 40, 'kcdobravoda'],
      ['Јошков Камен', 41.56222, 21.10502, 40, 'kcjoskov'],
      ['Треска', 41.52555, 21.08670, 6, undefined, 'river'],
    ],
    route: [
      ['Кичево', 41.51030, 20.96026, 45, 'kicevo'],
      ['Китино Кале', 41.51301, 20.96647, 45, 'kckale'],
      ['Другово', 41.48717, 20.93080, 45, 'kcdrugovo'],
      ['Пречиста', 41.45963, 20.93493, 50, 'kcprecista'],
      ['Извор', 41.48027, 20.82141, 45, 'kcizvor'],
      ['Зајас', 41.60730, 20.93868, 45, 'kczajas'],
      ['Осломејско Езеро', 41.55324, 21.00843, 40],
      ['Србица', 41.58832, 21.03165, 45, 'kcsrbica'],
      ['Добра Вода', 41.66049, 21.05228, 80, 'kcdobravoda'],
      ['Јошков Камен', 41.56222, 21.10502, 80, 'kcjoskov'],
      ['Треска', 41.52555, 21.08670, 40],
      ['Брезово', 41.34196, 21.12384, 45, 'kcbrezovo'],
      ['Селечки манастир', 41.40857, 21.22019, 50, 'kcselecki'],
      ['Житоше', 41.42008, 21.29218, 45, 'kczitose'],
      ['Кочиште', 41.34462, 21.17106, 45],
      ['Цер', 41.41692, 21.07257, 45],
      ['Саат-кула', 41.51193, 20.97024, 45, 'kcclock'],
    ],
    spots: [
      ['kc.kicevo', 'Кичево', 41.51030, 20.96026, 70, 'kicevo'],
      ['kc.precista', 'Кичевски манастир Пречиста', 41.45963, 20.93493, 150, 'kcprecista'],
      ['kc.oslomej', 'Осломејско Езеро', 41.55324, 21.00843, 300],
      ['kc.suvagora', 'Сува Гора', 41.66049, 21.05228, 500, 'kcdobravoda'],
    ],
    gliders: false,
    buses: false, // no red ЈСП buses: Skopje only
    terrainExag: 1, // true heights
    treeThin: { ll: [41.51030, 20.96026], near: 3500, far: 8500, min: 0.1, grow: 1.6 },
    sparseFar: 1500,
    treeLine: 1250, // m above the map's lowest point (467 m): ~1720 m
    vineyards: 200, // m above the map's lowest point (467 m)
    vineShare: 0.03,
    walker: 'pejo',
    snowLabel: 'weather.hills',
    refillLabel: 'fire.refill.kicevo',
    bestRaceKey: 'skopje.bestRace.kicevo',
    banners: { fire: 'Кичево е спасено!', roll: 'Поздрав од Кичево!' },
  },
  stobi: {
    id: 'stobi', name: 'Стоби', code: '043', icon: './favicon-stobi.svg',
    files: { scene: './stobi.json', terrainBin: './stobi-terrain.bin', terrainJson: './stobi-terrain.json' },
    sceneBytes: 2.82e6,
    views: {
      center: { place: 'stobi', ll: [41.57677, 21.94586], d: 650, polar: 0.82, az: 0.3 },
      ststobi: { place: 'stsite', ll: [41.55206, 21.97426], d: 900, polar: 0.95, az: 0.4 }, // Стоби's ruins between the Вардар and the Црна
      stvardar: { ll: [41.57000, 21.96000], d: 2500, polar: 1.0, az: -0.4 }, // the Вардар past Градско and Стоби
      strosoman: { place: 'strosoman', ll: [41.51652, 21.94230], d: 1800, polar: 1.0, az: 0.2 }, // Росоман among its vineyards
      stazot: { place: 'stnebregovo', ll: [41.45012, 21.55818], d: 3500, polar: 1.05, az: 0.6 }, // Небрегово and Азот's hills toward Ќавено
      overview: { ll: [41.51500, 21.74000], d: 26000, polar: 0.72, az: 0 }, // 26 km: the controls' limit
    },
    districts: [
      ['Градско', 41.57677, 21.94586], ['Росоман', 41.51652, 21.94230, 30], ['Паликура', 41.53690, 21.97564, 30], ['Рибарци', 41.50913, 21.96190, 30],
      ['Уланци', 41.58791, 21.94407, 30], ['Виничани', 41.60080, 21.89697, 30], ['Водоврати', 41.58209, 21.87789, 30], ['Горно Чичево', 41.55354, 21.86242, 30],
      ['Долно Чичево', 41.54836, 21.87622, 30], ['Крушевица', 41.53327, 21.88396, 30], ['Сирково', 41.50590, 21.89015, 30], ['Камен Дол', 41.47908, 21.89243, 30],
      ['Трстеник', 41.47453, 21.91889, 30], ['Манастирец', 41.48763, 21.94390, 30], ['Мрзен Ораовец', 41.48329, 21.85404, 30], ['Курија', 41.52689, 22.01423, 30],
      ['Сопот', 41.49074, 22.02407, 30], ['Марена', 41.46879, 22.02728, 30], ['Џидимирци', 41.54966, 22.05882, 30], ['Подлес', 41.52817, 21.81951, 30],
      ['Крајници', 41.57014, 21.77883, 30], ['Војница', 41.60360, 21.74976, 30], ['Долно Врановци', 41.58850, 21.70515, 30], ['Стари Град', 41.58136, 21.66533, 30],
      ['Мартолци', 41.56696, 21.65280, 30], ['Извор', 41.55498, 21.69758, 30], ['Поменово', 41.51656, 21.67137, 30], ['Смиловци', 41.49246, 21.69371, 30],
      ['Степанци', 41.49493, 21.65117, 30], ['Владиловци', 41.51781, 21.73992, 30], ['Никодин', 41.44301, 21.73051, 30], ['Ракле', 41.42142, 21.75057, 30],
      ['Фариш', 41.45389, 21.80047, 30], ['Мрамор', 41.42074, 21.81692, 30], ['Раец', 41.42479, 21.84777, 30], ['Ново Село', 41.60328, 21.64813, 30],
      ['Крива Круша', 41.60031, 21.62300, 30], ['Плевење', 41.57678, 21.61650, 30], ['Теово', 41.57898, 21.57184, 30], ['Согле', 41.59126, 21.55261, 30],
      ['Бистрица', 41.61690, 21.51655, 30], ['Богомила', 41.59328, 21.47170, 30], ['Мокрени', 41.54853, 21.50275, 30], ['Ораов Дол', 41.52813, 21.53237, 30],
      ['Габровник', 41.52543, 21.49469, 30], ['Гостиражни', 41.55402, 21.43084, 30], ['Слепче', 41.50004, 21.45335, 30], ['Браилово', 41.47672, 21.45952, 30],
      ['Десово', 41.46107, 21.48923, 30], ['Дреновци', 41.46886, 21.54361, 30], ['Небрегово', 41.45012, 21.55818, 30], ['Дупјачани', 41.44074, 21.52220, 30],
      ['Забрчани', 41.42804, 21.49746, 30], ['Долнени', 41.42390, 21.45449, 30], ['Горно Село', 41.42014, 21.53342, 30], ['Присад', 41.41606, 21.60609, 30],
      ['Сенокос', 41.41420, 21.46984, 30], ['Мало Мраморани', 41.41360, 21.48693, 30], ['Азот', 41.52000, 21.62000, 150],
    ],
    labels: [
      ['Стоби', 41.55206, 21.97426, 8, 'stsite'],
      ['Антички театар', 41.55151, 21.97450, 6, 'sttheatre'],
      ['Присадски манастир', 41.42864, 21.62030, 12, 'stprisad'],
      ['Никодински манастир', 41.43825, 21.74316, 12, 'stnikodin'],
      ['Спомен-дом на Блаже Конески', 41.44931, 21.55841, 8, 'stkoneski'],
      ['Ќавено', 41.45309, 21.60774, 40, 'stkaveno'],
      ['Клепа', 41.57034, 21.81445, 40, 'stklepa'],
      ['Вардар', 41.58500, 21.94000, 6, undefined, 'river'],
      ['Црна Река', 41.47000, 21.93500, 6, undefined, 'river'],
    ],
    route: [
      ['Градско', 41.57677, 21.94586, 45, 'stobi'],
      ['Стоби', 41.55206, 21.97426, 45, 'stsite'],
      ['Паликура', 41.53690, 21.97564, 45, 'stpalikura'],
      ['Курија', 41.52689, 22.01423, 45],
      ['Росоман', 41.51652, 21.94230, 45, 'strosoman'],
      ['Манастирец', 41.48763, 21.94390, 45],
      ['Мрзен Ораовец', 41.48329, 21.85404, 45],
      ['Никодински манастир', 41.43825, 21.74316, 50, 'stnikodin'],
      ['Присадски манастир', 41.42864, 21.62030, 50, 'stprisad'],
      ['Ќавено', 41.45309, 21.60774, 70, 'stkaveno'],
      ['Небрегово', 41.45012, 21.55818, 45, 'stnebregovo'],
      ['Долнени', 41.42390, 21.45449, 45, 'stdolneni'],
      ['Слепче', 41.50004, 21.45335, 45, 'stslepce'],
      ['Теово', 41.57898, 21.57184, 45],
      ['Извор', 41.55498, 21.69758, 45, 'stizvor'],
      ['Клепа', 41.57034, 21.81445, 70, 'stklepa'],
      ['Горно Чичево', 41.55354, 21.86242, 45, 'stcicevo'],
    ],
    spots: [
      ['st.gradsko', 'Градско', 41.57677, 21.94586, 70, 'stobi'],
      ['st.stobi', 'Стоби', 41.55206, 21.97426, 150, 'stsite'],
      ['st.rosoman', 'Росоман', 41.51652, 21.94230, 150, 'strosoman'],
      ['st.nebregovo', 'Небрегово', 41.45012, 21.55818, 100, 'stnebregovo'],
    ],
    gliders: false,
    buses: false, // no red ЈСП buses: Skopje only
    terrainExag: 1, // true heights
    treeThin: { ll: [41.57677, 21.94586], near: 3500, far: 8500, min: 0.1, grow: 1.6 },
    sparseFar: 1500,
    // Тиквеш's north: vineyards round Росоман and along the Вардар
    vineyards: 250, // m above the map's lowest point (121 m)
    vineShare: 0.4,
    walker: 'pejo',
    snowLabel: 'weather.hills',
    refillLabel: 'fire.refill.stobi',
    bestRaceKey: 'skopje.bestRace.stobi',
    banners: { fire: 'Стоби е спасен!', roll: 'Поздрав од Стоби!' },
  },
  novoselo: {
    id: 'novoselo', name: 'Ново Село', code: '034', icon: './favicon-novoselo.svg',
    files: { scene: './novoselo.json', terrainBin: './novoselo-terrain.bin', terrainJson: './novoselo-terrain.json' },
    sceneBytes: 13.74e6,
    views: {
      center: { place: 'novoselo', ll: [41.41263, 22.88356], d: 650, polar: 0.82, az: 0.3 },
      nssmolari: { place: 'nssmolari', ll: [41.36601, 22.89946], d: 900, polar: 1.0, az: 0.3 }, // Смоларски водопад in the forest above Смолари
      nskoleshino: { place: 'nskoleshino', ll: [41.36944, 22.80686], d: 900, polar: 1.0, az: -0.3 }, // Колешински водопад above Колешино
      nsbelasica: { place: 'nstumba', ll: [41.35000, 22.88000], d: 4000, polar: 1.1, az: 0 }, // Беласица's ridge to Тумба, from the north
      nsbosilovo: { place: 'nsbosilovo', ll: [41.44104, 22.72806], d: 2500, polar: 1.0, az: 0.4 }, // Струмичко Поле at Босилово
      overview: { ll: [41.45000, 22.84000], d: 26000, polar: 0.72, az: 0 }, // 26 km: the controls' limit
    },
    districts: [
      ['Ново Село', 41.41263, 22.88356], ['Босилово', 41.44104, 22.72806, 30], ['Турново', 41.43928, 22.77713, 30], ['Моноспитово', 41.41469, 22.75258, 30],
      ['Муртино', 41.41445, 22.72743, 30], ['Банско', 41.38544, 22.74768, 30], ['Габрово', 41.37650, 22.79406, 30], ['Колешино', 41.38014, 22.81533, 30],
      ['Борисово', 41.37871, 22.82600, 30], ['Мокриево', 41.37618, 22.83530, 30], ['Мокрино', 41.37878, 22.85470, 30], ['Смолари', 41.37621, 22.90421, 30],
      ['Дражево', 41.37268, 22.92091, 30], ['Самоилово', 41.40273, 22.90410, 30], ['Ново Коњарево', 41.39396, 22.94020, 30], ['Старо Коњарево', 41.36816, 22.95287, 30],
      ['Бајково', 41.41838, 22.92760, 30], ['Бадолен', 41.44385, 22.95367, 30], ['Стиник', 41.46544, 22.92574, 30], ['Барбарево', 41.46376, 22.89694, 30],
      ['Зубово', 41.40829, 22.83815, 30], ['Сушица', 41.44043, 22.83599, 30], ['Секирник', 41.43915, 22.79446, 30], ['Радово', 41.45034, 22.76717, 30],
      ['Штука', 41.46763, 22.80909, 30], ['Иловица', 41.47298, 22.80408, 30], ['Бориево', 41.42166, 22.76592, 30], ['Еднокуќево', 41.43155, 22.73301, 30],
      ['Робово', 41.43516, 22.70846, 30], ['Дабиље', 41.44236, 22.69181, 30], ['Сачево', 41.42061, 22.70015, 30], ['Свидовица', 41.39123, 22.69797, 30],
      ['Куклиш', 41.40540, 22.66335, 30], ['Градско Балдовци', 41.42278, 22.66213, 30], ['Старо Балдовци', 41.46447, 22.74879, 30], ['Петралинци', 41.47035, 22.72656, 30],
      ['Сарај', 41.47577, 22.70245, 30], ['Пиперево', 41.47268, 22.67481, 30], ['Просениково', 41.45940, 22.68207, 30], ['Гечерлија', 41.48609, 22.71425, 30],
      ['Дрвош', 41.49644, 22.77235, 30], ['Чанаклија', 41.51514, 22.73186, 30], ['Нова Маала', 41.52590, 22.69994, 30], ['Доброшинци', 41.52529, 22.67649, 30],
      ['Висока Маала', 41.55541, 22.68484, 30], ['Суви Лаки', 41.56091, 22.80893, 30], ['Двориште', 41.59011, 22.91429, 30], ['Кочули', 41.31116, 22.69621, 30],
      ['Башибос', 41.30822, 22.69172, 30], ['Прстен', 41.31645, 22.66157, 30], ['Дорломбос', 41.33921, 22.66988, 30], ['Куртамзали', 41.29476, 22.69423, 30],
      ['Џумабос', 41.29669, 22.68203, 30], ['Беласица', 41.33500, 22.80000, 150], ['Огражден', 41.53000, 22.86000, 150], ['Струмичко Поле', 41.44000, 22.78000, 150],
    ],
    labels: [
      ['Смоларски водопад', 41.36601, 22.89946, 10, 'nssmolari'],
      ['Колешински водопад', 41.36944, 22.80686, 10, 'nskoleshino'],
      ['Габровски водопади', 41.37537, 22.78909, 10, 'nsgabrovo'],
      ['Римски терми', 41.38245, 22.75380, 8, 'nsbansko'],
      ['Сушички манастир', 41.44282, 22.84481, 12, 'nssusica'],
      ['Новоселско Езеро', 41.42371, 22.88768, 6, 'nsezero'],
      ['Езеро Турија', 41.57147, 22.66477, 6, 'nsturija'],
      ['Тумба', 41.33845, 22.92755, 40, 'nstumba'],
      ['Огражденец', 41.54080, 22.87479, 40, 'nsograzden'],
      ['Струмица', 41.42500, 22.80000, 6, undefined, 'river'],
    ],
    route: [
      ['Ново Село', 41.41263, 22.88356, 45, 'novoselo'],
      ['Самоилово', 41.40273, 22.90410, 45],
      ['Смоларски водопад', 41.36601, 22.89946, 50, 'nssmolari'],
      ['Тумба', 41.33845, 22.92755, 80, 'nstumba'],
      ['Мокрино', 41.37878, 22.85470, 45],
      ['Колешински водопад', 41.36944, 22.80686, 50, 'nskoleshino'],
      ['Габрово', 41.37650, 22.79406, 45],
      ['Банско', 41.38544, 22.74768, 45, 'nsbanskovil'],
      ['Кочули', 41.31116, 22.69621, 45],
      ['Свидовица', 41.39123, 22.69797, 45],
      ['Босилово', 41.44104, 22.72806, 45, 'nsbosilovo'],
      ['Петралинци', 41.47035, 22.72656, 45],
      ['Езеро Турија', 41.57147, 22.66477, 40, 'nsturija'],
      ['Суви Лаки', 41.56091, 22.80893, 45],
      ['Огражденец', 41.54080, 22.87479, 80, 'nsograzden'],
      ['Стиник', 41.46544, 22.92574, 45],
      ['Сушички манастир', 41.44282, 22.84481, 50, 'nssusica'],
    ],
    spots: [
      ['ns.novoselo', 'Ново Село', 41.41263, 22.88356, 70, 'novoselo'],
      ['ns.smolari', 'Смоларски водопад', 41.36601, 22.89946, 150, 'nssmolari'],
      ['ns.belasica', 'Беласица', 41.33845, 22.92755, 500, 'nstumba'],
      ['ns.bosilovo', 'Босилово', 41.44104, 22.72806, 200, 'nsbosilovo'],
    ],
    gliders: false,
    buses: false, // no red ЈСП buses: Skopje only
    terrainExag: 1, // true heights
    treeThin: { ll: [41.41263, 22.88356], near: 3500, far: 8500, min: 0.1, grow: 1.6 },
    sparseFar: 1500,
    // Струмичко Поле: vegetables, early fruit, tobacco; a few vineyards
    vineyards: 250, // m above the map's lowest point (114 m)
    vineShare: 0.08,
    walker: 'pejo',
    snowLabel: 'weather.hills',
    refillLabel: 'fire.refill.novoselo',
    bestRaceKey: 'skopje.bestRace.novoselo',
    banners: { fire: 'Ново Село е спасено!', roll: 'Поздрав од Ново Село!' },
  },
  crnagora: {
    id: 'crnagora', name: 'Скопска Црна Гора', code: '02', icon: './favicon-crnagora.svg',
    files: { scene: './crnagora.json', terrainBin: './crnagora-terrain.bin', terrainJson: './crnagora-terrain.json' },
    sceneBytes: 6.82e6,
    views: {
      center: { place: 'crnagora', ll: [42.10974, 21.41830], d: 650, polar: 0.82, az: 0.3 },
      cgmonasteries: { place: 'cgbogorodica', ll: [42.12566, 21.42825], d: 1500, polar: 1.0, az: 0.4 }, // Кучевиште's monasteries above the village
      cgblace: { place: 'cgblace', ll: [42.15299, 21.32500], d: 1800, polar: 1.0, az: -0.5 }, // Блаце, the border crossing and the Лепенец gorge
      cgljuboten: { place: 'cgljuboten', ll: [42.20684, 21.11910], d: 3000, polar: 1.1, az: 0.9 }, // Љуботен from the south-east
      cgsar: { place: 'cgvratnica', ll: [42.13000, 21.05000], d: 4500, polar: 1.1, az: 0.2 }, // Шар's ridge above Вратница and Теарце
      overview: { ll: [42.16000, 21.20000], d: 26000, polar: 0.72, az: 0 }, // 26 km: the controls' limit
    },
    districts: [
      ['Кучевиште', 42.10974, 21.41830], ['Чучер-Сандево', 42.09949, 21.38686, 30], ['Бањане', 42.10831, 21.38708, 30], ['Мирковци', 42.09387, 21.40609, 30],
      ['Побожје', 42.11196, 21.43821, 30], ['Љубанци', 42.10561, 21.45495, 30], ['Љуботен', 42.09481, 21.47040, 30], ['Глуво', 42.08626, 21.39842, 30],
      ['Бразда', 42.07957, 21.39903, 30], ['Горњане', 42.11074, 21.37726, 30], ['Горно Оризари', 42.06121, 21.40901, 30], ['Раштак', 42.08464, 21.49127, 30],
      ['Булачани', 42.06983, 21.50131, 30], ['Бродец', 42.14145, 21.44383, 30], ['Танушевци', 42.24137, 21.39824, 30], ['Гошинце', 42.21246, 21.51972, 30],
      ['Лукаре', 42.23217, 21.50252, 30], ['Блаце', 42.15299, 21.33170, 30], ['Хани и Елезит', 42.14971, 21.29651, 30], ['Никиштане', 42.06670, 21.33607, 30],
      ['Орман', 42.06711, 21.35623, 30], ['Радуша', 42.08370, 21.21071, 30], ['Дворце', 42.09878, 21.16872, 30], ['Нераште', 42.10689, 21.10829, 30],
      ['Орашје', 42.12937, 21.13637, 30], ['Одри', 42.12656, 21.09029, 30], ['Првце', 42.12739, 21.07494, 30], ['Беловиште', 42.13633, 21.10398, 30],
      ['Вратница', 42.14277, 21.11612, 30], ['Старо Село', 42.14846, 21.13591, 30], ['Рогачево', 42.15660, 21.15702, 30], ['Јажинце', 42.16398, 21.17580, 30],
      ['Глобочица', 42.16863, 21.19090, 30], ['Доброште', 42.10397, 21.07843, 30], ['Јелошник', 42.10105, 21.05574, 30], ['Брезно', 42.08652, 21.03851, 30],
      ['Глоѓи', 42.08739, 21.06233, 30], ['Пршовце', 42.08046, 21.06353, 30], ['Теарце', 42.07819, 21.05385, 30], ['Вејце', 42.08264, 20.92471, 30],
      ['Скопска Црна Гора', 42.18000, 21.43000, 150], ['Шар Планина', 42.12000, 20.96000, 150],
    ],
    labels: [
      ['Манастир Св. Богородица', 42.12566, 21.42825, 12, 'cgbogorodica'],
      ['Манастир Св. Архангели', 42.13220, 21.41414, 12, 'cgarhangeli'],
      ['Манастир Св. Никола', 42.10979, 21.46957, 12, 'cgnikola'],
      ['Манастир Св. Илија', 42.08552, 21.40978, 12, 'cgilija'],
      ['Манастир Св. Никита', 42.10765, 21.37996, 12, 'cgnikita'],
      ['Вратничко Езеро', 42.11883, 21.12705, 6, 'cgvratlake'],
      ['Љуботен', 42.20684, 21.11910, 40, 'cgljuboten'],
      ['Пескови', 42.13988, 20.97960, 40, 'cgbistra'],
      ['Рамно', 42.19140, 21.44514, 40, 'cgramno'],
      ['Лепенец', 42.12000, 21.31400, 6, undefined, 'river'],
    ],
    route: [
      ['Кучевиште', 42.10974, 21.41830, 45, 'crnagora'],
      ['Св. Богородица', 42.12566, 21.42825, 50, 'cgbogorodica'],
      ['Рамно', 42.19140, 21.44514, 70, 'cgramno'],
      ['Танушевци', 42.24137, 21.39824, 45, 'cgtanusevci'],
      ['Бродец', 42.14145, 21.44383, 45],
      ['Блаце', 42.15299, 21.33170, 45, 'cgblace'],
      ['Лепенец', 42.12000, 21.31400, 40],
      ['Глобочица', 42.16863, 21.19090, 45, 'cgglobocica'],
      ['Љуботен', 42.20684, 21.11910, 80, 'cgljuboten'],
      ['Вратница', 42.14277, 21.11612, 45, 'cgvratnica'],
      ['Вратничко Езеро', 42.11883, 21.12705, 50, 'cgvratlake'],
      ['Пескови', 42.13988, 20.97960, 80, 'cgbistra'],
      ['Теарце', 42.07819, 21.05385, 45, 'cgtearce'],
      ['Радуша', 42.08370, 21.21071, 45],
      ['Никиштане', 42.06670, 21.33607, 45],
      ['Бањане', 42.10831, 21.38708, 45, 'cgbanjane'],
      ['Чучер-Сандево', 42.09949, 21.38686, 45, 'cgcucer'],
    ],
    spots: [
      ['cg.kucheviste', 'Кучевиште', 42.10974, 21.41830, 70, 'crnagora'],
      ['cg.monasteries', 'Манастир Св. Богородица', 42.12566, 21.42825, 150, 'cgbogorodica'],
      ['cg.blace', 'Блаце', 42.15299, 21.33170, 200, 'cgblace'],
      ['cg.ljuboten', 'Љуботен', 42.20684, 21.11910, 500, 'cgljuboten'],
    ],
    gliders: false,
    buses: false, // no red ЈСП buses: Skopje only
    terrainExag: 1, // true heights
    treeThin: { ll: [42.10974, 21.41830], near: 3500, far: 8500, min: 0.1, grow: 1.6 },
    sparseFar: 1500,
    treeLine: 1420, // m above the map's lowest point (277 m): ~1700 m
    // a few vineyards on the slopes above Скопско Поле
    vineyards: 250, // m above the map's lowest point (277 m)
    vineShare: 0.05,
    walker: 'pejo',
    snowLabel: 'weather.hills',
    refillLabel: 'fire.refill.crnagora',
    bestRaceKey: 'skopje.bestRace.crnagora',
    banners: { fire: 'Скопска Црна Гора е спасена!', roll: 'Поздрав од Скопска Црна Гора!' },
  },
  novaci: {
    id: 'novaci', name: 'Новаци', code: '047', icon: './favicon-novaci.svg',
    files: { scene: './novaci.json', terrainBin: './novaci-terrain.bin', terrainJson: './novaci-terrain.json' },
    sceneBytes: 4.15e6,
    views: {
      center: { place: 'novaci', ll: [41.04177, 21.45780], d: 650, polar: 0.82, az: 0.3 },
      nvtec: { ll: [41.05840, 21.48420], d: 1400, polar: 0.95, az: 0.6 }, // ТЕЦ Битола's chimneys and the Суводол mine
      nvsuvodol: { place: 'nvsuvodol', ll: [41.06936, 21.54852], d: 1500, polar: 1.0, az: 0.3 }, // Суводолско Езеро
      nvcrna: { place: 'nvbrod', ll: [40.95077, 21.56206], d: 2600, polar: 1.05, az: -0.4 }, // the Црна at Брод
      nvpelagonija: { place: 'nvtopolcani', ll: [41.22765, 21.43087], d: 3500, polar: 1.05, az: 0.2 }, // the plain round Тополчани
      overview: { ll: [41.08000, 21.51500], d: 26000, polar: 0.72, az: 0 }, // 26 km: the controls' limit
    },
    districts: [
      ['Новаци', 41.04177, 21.45780], ['Добромири', 41.07039, 21.45552, 30], ['Трн', 41.07208, 21.41196, 30],
      ['Логоварди', 41.03117, 21.40905, 30], ['Рибарци', 41.01750, 21.46848, 30], ['Гнеотино', 40.98418, 21.48538, 30],
      ['Оптичари', 40.98928, 21.42043, 30], ['Средно Егри', 40.95878, 21.46191, 30], ['Бач', 40.93170, 21.55762, 30],
      ['Гермијан', 40.91740, 21.53092, 30], ['Живојно', 40.90618, 21.59551, 30], ['Брод', 40.95077, 21.56206, 30],
      ['Велесело', 40.97228, 21.56082, 30], ['Добровени', 40.94960, 21.60122, 30], ['Тепавци', 40.99332, 21.56003, 30],
      ['Гнилеш', 41.01351, 21.58537, 30], ['Полог', 41.00855, 21.61592, 30], ['Паралово', 41.04215, 21.55357, 30],
      ['Грумази', 41.04388, 21.58438, 30], ['Долно Орехово', 41.06424, 21.56184, 30], ['Мегленци', 41.08042, 21.52676, 30],
      ['Арматуш', 41.09758, 21.52503, 30], ['Горно Агларци', 41.08469, 21.47620, 30], ['Далбеговци', 41.10900, 21.47363, 30],
      ['Дедебалци', 41.11578, 21.48422, 30], ['Радобор', 41.11793, 21.44161, 30], ['Маково', 41.11874, 21.61032, 30],
      ['Црничани', 41.12470, 21.53954, 30], ['Путурус', 41.13471, 21.52960, 30], ['Трап', 41.13163, 21.47093, 30],
      ['Будаково', 41.13913, 21.47620, 30], ['Долна Чарлија', 41.14066, 21.43810, 30], ['Орле', 41.14711, 21.61336, 30],
      ['Мојно', 41.14982, 21.56576, 30], ['Алинци', 41.15165, 21.50530, 30], ['Мусинци', 41.16643, 21.53660, 30],
      ['Добрушево', 41.16725, 21.48118, 30], ['Вашарејца', 41.17286, 21.40698, 30], ['Ношпал', 41.18243, 21.45097, 30],
      ['Лопатица', 41.18280, 21.59593, 30], ['Подмол', 41.19984, 21.56378, 30], ['Клепач', 41.20444, 21.45941, 30],
      ['Канатларци', 41.21106, 21.50387, 30], ['Тополчани', 41.22765, 21.43087, 30], ['Марул', 41.23017, 21.54914, 30],
      ['Бонче', 41.22931, 21.59899, 30], ['Загорани', 41.26286, 21.43209, 30], ['Мало Рувци', 41.26252, 21.51505, 30],
      ['Чумово', 41.28237, 21.56947, 30], ['Волково', 41.30153, 21.56794, 30], ['Галичани', 41.30756, 21.48391, 30],
      ['Пелагонија', 41.15000, 21.48000, 150],
    ],
    labels: [
      ['ТЕЦ „Битола“', 41.05840, 21.48420, 30],
      ['Суводолско Езеро', 41.06936, 21.54852, 6, 'nvsuvodol'],
      ['Суводолски манастир', 41.07451, 21.53974, 12, 'nvsuvodolmon'],
      ['Новачки манастир', 41.04488, 21.43864, 12, 'nvnovacimon'],
      ['Писокалски манастир', 41.24868, 21.60794, 12, 'nvpisokal'],
      ['Загорански манастир', 41.25905, 21.42342, 12, 'nvzagorani'],
      ['Волковско Езеро', 41.29623, 21.56567, 6, 'nvvolkovo'],
      ['Марков Ѕид', 41.29939, 21.58964, 10, 'nvmarkov'],
      ['Пелагон', 41.20789, 21.61622, 10, 'nvpelagon'],
      ['Братска гробница', 41.20462, 21.45727, 8, 'nvbratska'],
      ['Џаула', 41.04889, 21.60389, 40, 'nvdzaula'],
      ['Висока', 41.20796, 21.61629, 40, 'nvvisoka'],
      ['Коњарник', 41.29804, 21.60730, 40, 'nvkonjarnik'],
      ['Црна Река', 40.97000, 21.55000, 6, undefined, 'river'],
      ['Црна Река', 41.13000, 21.45000, 6, undefined, 'river'],
    ],
    route: [
      ['Новаци', 41.04177, 21.45780, 45, 'novaci'],
      ['ТЕЦ „Битола“', 41.05300, 21.48420, 60],
      ['Суводолско Езеро', 41.06936, 21.54852, 40, 'nvsuvodol'],
      ['Паралово', 41.04215, 21.55357, 45, 'nvparalovo'],
      ['Џаула', 41.04889, 21.60389, 70, 'nvdzaula'],
      ['Полог', 41.00855, 21.61592, 50],
      ['Брод', 40.95077, 21.56206, 45, 'nvbrod'],
      ['Бач', 40.93170, 21.55762, 45, 'nvbac'],
      ['Гермијан', 40.91740, 21.53092, 45],
      ['Гнеотино', 40.98418, 21.48538, 45],
      ['Добромири', 41.07039, 21.45552, 45, 'nvdobromiri'],
      ['Будаково', 41.13913, 21.47620, 45],
      ['Тополчани', 41.22765, 21.43087, 45, 'nvtopolcani'],
      ['Галичани', 41.30756, 21.48391, 45],
      ['Волковско Езеро', 41.29623, 21.56567, 45, 'nvvolkovo'],
      ['Висока', 41.20796, 21.61629, 70, 'nvvisoka'],
      ['Мојно', 41.14982, 21.56576, 45],
    ],
    spots: [
      ['nv.novaci', 'Новаци', 41.04177, 21.45780, 70, 'novaci'],
      ['nv.tec', 'ТЕЦ „Битола“', 41.05840, 21.48420, 300],
      ['nv.crna', 'Црна Река', 40.95077, 21.56206, 200, 'nvbrod'],
      ['nv.pelagonija', 'Пелагонија', 41.15000, 21.48000, 500],
    ],
    gliders: false,
    buses: false, // no red ЈСП buses: Skopje only
    terrainExag: 1, // true heights
    treeThin: { ll: [41.04177, 21.45780], near: 3500, far: 8500, min: 0.1, grow: 1.6 },
    sparseFar: 1500,
    // Пелагонија: wheat, tobacco and other fields on the plain, a few vineyards
    vineyards: 250, // m above the map's lowest point (534 m)
    vineShare: 0.06,
    walker: 'pejo',
    snowLabel: 'weather.hills',
    refillLabel: 'fire.refill.novaci',
    bestRaceKey: 'skopje.bestRace.novaci',
    banners: { fire: 'Новаци се спасени!', roll: 'Поздрав од Новаци!' },
  },
  radovis: {
    id: 'radovis', name: 'Радовиш', code: '032', icon: './favicon-radovis.svg',
    files: { scene: './radovis.json', terrainBin: './radovis-terrain.bin', terrainJson: './radovis-terrain.json' },
    sceneBytes: 2.55e6,
    views: {
      center: { place: 'radovis', ll: [41.63983, 22.46459], d: 650, polar: 0.82, az: 0.3 },
      rdsquare: { place: 'rdsquare', ll: [41.63889, 22.46061], d: 300, polar: 0.9, az: -0.3 }, // the square, Св. Тројца, the town hall
      rdbucim: { place: 'rdbucim', ll: [41.67133, 22.33990], d: 2200, polar: 1.0, az: 0.5 }, // the Бучим mine and Тополничко Езеро
      rdplackovica: { place: 'rdlisec', ll: [41.78052, 22.50691], d: 3000, polar: 1.05, az: 0.2 }, // Плачковица with Лисец from the south
      rdpole: { ll: [41.63000, 22.52000], d: 3500, polar: 1.05, az: -0.6 }, // Радовишко Поле east of the town toward Ораовица and Подареш
      overview: { ll: [41.70000, 22.57000], d: 26000, polar: 0.72, az: 0 }, // 26 km: the controls' limit
    },
    districts: [
      ['Радовиш', 41.63983, 22.46459], ['Ињево', 41.61427, 22.42823, 30], ['Ораовица', 41.62451, 22.51367, 30],
      ['Подареш', 41.61463, 22.54238, 30], ['Тополница', 41.65671, 22.37664, 30], ['Дамјан', 41.61258, 22.36179, 30],
      ['Погулево', 41.60596, 22.37586, 30], ['Бучим', 41.67133, 22.33990, 30], ['Супруге', 41.67977, 22.40295, 30],
      ['Коџалија', 41.68912, 22.41895, 30], ['Али Коч', 41.67887, 22.42857, 30], ['Прналија', 41.66111, 22.41273, 30],
      ['Штурово', 41.68037, 22.47636, 30], ['Калаузлија', 41.66972, 22.49393, 30], ['Козбунар', 41.72600, 22.47225, 30],
      ['Смиланци', 41.69659, 22.60518, 30], ['Вртешка', 41.75931, 22.41853, 30], ['Кучица', 41.74203, 22.38149, 30],
      ['Муратлија', 41.75037, 22.38753, 30], ['Ебеплија', 41.75986, 22.36965, 30], ['Кепекчелија', 41.77989, 22.33671, 30],
      ['Калаузлија', 41.78572, 22.33348, 30], ['Лаки', 41.79657, 22.66840, 30], ['Будинарци', 41.76374, 22.77501, 30],
      ['Митрашинци', 41.77565, 22.74089, 30], ['Мачево', 41.75181, 22.80351, 30], ['Владимирово', 41.70921, 22.79347, 30],
      ['Русиново', 41.68773, 22.80777, 30], ['Плачковица', 41.76000, 22.52000, 150], ['Радовишко Поле', 41.63000, 22.50000, 150],
    ],
    labels: [
      ['Плоштад „Св. Спасо Радовишки“', 41.63889, 22.46061, 8, 'rdsquare'],
      ['Св. Тројца', 41.63507, 22.46777, 12, 'rdtrojca'],
      ['Св. Илија', 41.64444, 22.45660, 10, 'rdilija'],
      ['Општина', 41.63450, 22.46654, 10, 'rdtownhall'],
      ['Стар мост', 41.64143, 22.46091, 6],
      ['Рудник Бучим', 41.67133, 22.33990, 14, 'rdbucim'],
      ['Тополничко Езеро', 41.68073, 22.37632, 6, 'rdtopolnica'],
      ['Споменик на Малешевскиот одред', 41.72134, 22.65696, 10, 'rdmemorial'],
      ['Лисец', 41.78052, 22.50691, 40, 'rdlisec'],
      ['Бел Камен', 41.77098, 22.56384, 40, 'rdbelkamen'],
    ],
    route: [
      ['Радовиш', 41.63983, 22.46459, 45, 'radovis'],
      ['Ињево', 41.61427, 22.42823, 45],
      ['Дамјан', 41.61258, 22.36179, 45],
      ['Тополничко Езеро', 41.68073, 22.37632, 40, 'rdtopolnica'],
      ['Рудник Бучим', 41.67133, 22.33990, 50, 'rdbucim'],
      ['Кучица', 41.74203, 22.38149, 50],
      ['Вртешка', 41.75931, 22.41853, 55],
      ['Лисец', 41.78052, 22.50691, 80, 'rdlisec'],
      ['Бел Камен', 41.77098, 22.56384, 80, 'rdbelkamen'],
      ['Лаки', 41.79657, 22.66840, 55, 'rdlaki'],
      ['Митрашинци', 41.77565, 22.74089, 50],
      ['Владимирово', 41.70921, 22.79347, 50],
      ['Малешевски одред', 41.72134, 22.65696, 55, 'rdmemorial'],
      ['Смиланци', 41.69659, 22.60518, 50, 'rdsmilanci'],
      ['Подареш', 41.61463, 22.54238, 45, 'rdpodares'],
      ['Ораовица', 41.62451, 22.51367, 45],
      ['Св. Тројца', 41.63507, 22.46777, 45, 'rdtrojca'],
    ],
    spots: [
      ['rd.town', 'Радовиш', 41.63983, 22.46459, 70, 'radovis'],
      ['rd.square', 'Плоштад „Св. Спасо Радовишки“', 41.63889, 22.46061, 60, 'rdsquare'],
      ['rd.bucim', 'Рудник Бучим', 41.67133, 22.33990, 400, 'rdbucim'],
      ['rd.plackovica', 'Плачковица', 41.78052, 22.50691, 400, 'rdlisec'],
      ['rd.pole', 'Радовишко Поле', 41.63000, 22.50000, 400],
    ],
    gliders: false,
    buses: false, // no red ЈСП buses: Skopje only
    terrainExag: 1, // true heights
    treeThin: { ll: [41.63983, 22.46459], near: 3500, far: 8500, min: 0.1, grow: 1.6 },
    sparseFar: 1500,
    // the bare tops of Плачковица (Лисец 1754 m) above ~1600 m
    treeLine: 1290, // m above the map's lowest point (313 m): ~1600 m
    // Радовишко Поле: tobacco, wheat and other fields, some vineyards on the slopes
    vineyards: 350,
    vineShare: 0.15,
    walker: 'pejo',
    snowLabel: 'weather.hills',
    refillLabel: 'fire.refill.radovis',
    bestRaceKey: 'skopje.bestRace.radovis',
    banners: { fire: 'Радовиш е спасен!', roll: 'Поздрав од Радовиш!' },
  },
  demirhisar: {
    id: 'demirhisar', name: 'Демир Хисар', code: '047', icon: './favicon-demirhisar.svg',
    files: { scene: './demirhisar.json', terrainBin: './demirhisar-terrain.bin', terrainJson: './demirhisar-terrain.json' },
    sceneBytes: 5.73e6,
    views: {
      center: { place: 'demirhisar', ll: [41.22399, 21.20341], d: 650, polar: 0.82, az: 0.3 },
      dhslepce: { place: 'dhslepce', ll: [41.22678, 21.15080], d: 450, polar: 0.95, az: 0.5 }, // Слепченски манастир above the village
      dhstrezevo: { ll: [41.12745, 21.17376], d: 2600, polar: 1.0, az: 0.3 }, // Стрежевско Езеро from the south
      dhcrna: { ll: [41.26000, 21.25000], d: 3500, polar: 1.05, az: -0.6 }, // the Црна's upper valley from Демир Хисар toward Журче
      dhpelagonija: { place: 'dhkrivo', ll: [41.33679, 21.33171], d: 2600, polar: 1.05, az: 0.4 }, // Кривогаштани and the edge of Пелагонија
      overview: { ll: [41.26750, 21.30500], d: 26000, polar: 0.72, az: 0 }, // 26 km: the controls' limit
    },
    districts: [
      ['Демир Хисар', 41.22399, 21.20341], ['Слепче', 41.23386, 21.17658, 30], ['Суводол', 41.21064, 21.22088, 30],
      ['Кутретино', 41.20871, 21.21375, 30], ['Стругово', 41.19926, 21.18072, 30], ['Загориче', 41.18927, 21.19548, 30],
      ['Утово', 41.18287, 21.19328, 30], ['Обедник', 41.15906, 21.15890, 30], ['Стрежево', 41.13724, 21.18845, 30],
      ['Лера', 41.10232, 21.17239, 30], ['Рамна', 41.08976, 21.18584, 30], ['Габалавци', 41.13430, 21.24194, 30],
      ['Црновец', 41.15716, 21.22472, 30], ['Лопатица', 41.15973, 21.25287, 30], ['Лисолај', 41.14873, 21.30147, 30],
      ['Драгарино', 41.09730, 21.30940, 30], ['Могила', 41.10800, 21.37900, 30], ['Беранци', 41.15954, 21.35898, 30],
      ['Ивањевци', 41.20560, 21.35835, 30], ['Подино', 41.21913, 21.34449, 30], ['Трновци', 41.25078, 21.32945, 30],
      ['Чепигово', 41.24791, 21.39447, 30], ['Бела Црква', 41.28019, 21.34563, 30], ['Бучин', 41.27436, 21.31580, 30],
      ['Пресил', 41.29593, 21.31390, 30], ['Крушеани', 41.31139, 21.34862, 30], ['Кривогаштани', 41.33679, 21.33171, 30],
      ['Кореница', 41.35657, 21.32542, 30], ['Годивле', 41.36938, 21.31802, 30], ['Подвис', 41.39266, 21.32611, 30],
      ['Вранче', 41.39347, 21.37283, 30], ['Бело Поле', 41.40980, 21.39774, 30], ['Сарандиново', 41.43529, 21.41203, 30],
      ['Врбјани', 41.33120, 21.38843, 30], ['Славеј', 41.33835, 21.40585, 30], ['Големо Коњари', 41.34063, 21.43740, 30],
      ['Журче', 41.28344, 21.23670, 30], ['Прибилци', 41.27179, 21.20123, 30], ['Сладуево', 41.25706, 21.20802, 30],
      ['Белче', 41.24497, 21.20348, 30], ['Бараково', 41.24982, 21.22900, 30], ['Сопотница', 41.29314, 21.15379, 30],
      ['Ракитница', 41.31638, 21.18996, 30], ['Бирино', 41.31236, 21.26836, 30], ['Пелагонија', 41.30000, 21.40000, 150],
    ],
    labels: [
      ['Слепченски манастир', 41.22678, 21.15080, 12, 'dhslepce'],
      ['Добромирски манастир', 41.23864, 21.15068, 12, 'dhdobromir'],
      ['Журчански манастир', 41.29616, 21.25322, 12, 'dhzurce'],
      ['Лисолајски манастир', 41.14818, 21.32168, 12, 'dhlisolaj'],
      ['Пашинорувчански манастир', 41.27140, 21.39017, 12, 'dhpasino'],
      ['Белополски манастир', 41.41397, 21.41227, 12, 'dhbelopole'],
      ['Успение на Пресвета Богородица', 41.27272, 21.20441, 10, 'dhuspenie'],
      ['Стрежевско Езеро', 41.12745, 21.17376, 6],
      ['Кале', 41.22668, 21.28941, 40, 'dhkale'],
      ['Бел Камен', 41.11550, 21.20380, 40, 'dhbelkamen'],
      ['Црна Река', 41.22900, 21.20900, 6, undefined, 'river'],
    ],
    route: [
      ['Демир Хисар', 41.22399, 21.20341, 45, 'demirhisar'],
      ['Слепченски манастир', 41.22678, 21.15080, 50, 'dhslepce'],
      ['Сопотница', 41.29314, 21.15379, 50],
      ['Журчански манастир', 41.29616, 21.25322, 50, 'dhzurce'],
      ['Кривогаштани', 41.33679, 21.33171, 45, 'dhkrivo'],
      ['Бело Поле', 41.40980, 21.39774, 45],
      ['Големо Коњари', 41.34063, 21.43740, 45],
      ['Пашинорувчански манастир', 41.27140, 21.39017, 50, 'dhpasino'],
      ['Ивањевци', 41.20560, 21.35835, 45],
      ['Могила', 41.10800, 21.37900, 45, 'dhmogila'],
      ['Лисолајски манастир', 41.14818, 21.32168, 50, 'dhlisolaj'],
      ['Кале', 41.22668, 21.28941, 70, 'dhkale'],
      ['Габалавци', 41.13430, 21.24194, 50],
      ['Стрежевско Езеро', 41.12745, 21.17376, 40],
      ['Обедник', 41.15906, 21.15890, 50],
      ['Суводол', 41.21064, 21.22088, 45, 'dhsuvodol'],
      ['Успение на Пресвета Богородица', 41.27272, 21.20441, 45, 'dhuspenie'],
    ],
    spots: [
      ['dh.town', 'Демир Хисар', 41.22399, 21.20341, 70, 'demirhisar'],
      ['dh.slepce', 'Слепченски манастир', 41.22678, 21.15080, 100, 'dhslepce'],
      ['dh.strezevo', 'Стрежевско Езеро', 41.12745, 21.17376, 400],
      ['dh.crna', 'Црна Река', 41.22900, 21.20900, 150],
      ['dh.pelagonija', 'Пелагонија', 41.33679, 21.33171, 400, 'dhkrivo'],
    ],
    gliders: false,
    buses: false, // no red ЈСП buses: Skopje only
    terrainExag: 1, // true heights
    treeThin: { ll: [41.22399, 21.20341], near: 3500, far: 8500, min: 0.1, grow: 1.6 },
    sparseFar: 1500,
    // Пелагонија's edge and the Црна's valley: wheat, tobacco and other fields, a few vineyards
    vineyards: 300, // m above the map's lowest point (575 m)
    vineShare: 0.05,
    walker: 'pejo',
    snowLabel: 'weather.hills',
    refillLabel: 'fire.refill.demirhisar',
    bestRaceKey: 'skopje.bestRace.demirhisar',
    banners: { fire: 'Демир Хисар е спасен!', roll: 'Поздрав од Демир Хисар!' },
  },
  delcevo: {
    id: 'delcevo', name: 'Делчево', code: '033', icon: './favicon-delcevo.svg',
    files: { scene: './delcevo.json', terrainBin: './delcevo-terrain.bin', terrainJson: './delcevo-terrain.json' },
    sceneBytes: 3.89e6,
    views: {
      center: { place: 'delcevo', ll: [41.96683, 22.77677], d: 650, polar: 0.82, az: 0.3 },
      dlcentre: { place: 'dltownhall', ll: [41.96644, 22.77346], d: 320, polar: 0.9, az: -0.3 }, // the town hall, the museum, Гоце Делчев
      dlbregalnica: { ll: [41.94000, 22.78000], d: 3200, polar: 1.05, az: 0.2 }, // up the Брегалница's valley toward the town, from the south
      dllosana: { place: 'dllosana', ll: [41.87580, 22.76922], d: 1100, polar: 0.95, az: 0.4 }, // the Лошана reservoir
      dlrazlovci: { place: 'dlrazlovci', ll: [41.84465, 22.76861], d: 900, polar: 0.9, az: 0.3 }, // Разловци under Плачковица
      dlmalesevo: { ll: [41.79000, 22.95000], d: 3500, polar: 1.05, az: -0.6 }, // Малешевски Планини with Кадијца on the border
      overview: { ll: [41.87500, 22.87750], d: 26000, polar: 0.72, az: 0 }, // 26 km: the controls' limit
    },
    districts: [
      ['Делчево', 41.96683, 22.77677], ['Звегор', 41.96614, 22.79882, 30], ['Габрово', 41.98622, 22.79974, 30],
      ['Полето', 41.98498, 22.77378, 30], ['Ветрен', 42.00611, 22.75086, 30], ['Киселица', 42.01720, 22.75101, 30],
      ['Драмче', 42.00830, 22.71560, 30], ['Стамер', 41.95167, 22.82002, 30], ['Град', 41.93813, 22.84206, 30],
      ['Вирче', 41.90918, 22.84799, 30], ['Тработивиште', 41.89075, 22.81544, 30], ['Нов Истевник', 41.86343, 22.82783, 30],
      ['Стар Истевник', 41.87225, 22.85433, 30], ['Разловци', 41.84465, 22.76861, 30], ['Панчарево', 41.85663, 22.90160, 30],
      ['Црник', 41.82184, 22.88228, 30], ['Негрево', 41.77707, 22.89697, 30],
      ['Малешевски Планини', 41.78000, 22.97000, 150], ['Голак', 41.90000, 22.73500, 120],
    ],
    labels: [
      ['Општина', 41.96644, 22.77346, 10, 'dltownhall'],
      ['Музеј на град Делчево', 41.96653, 22.77312, 8, 'dlmuseum'],
      ['Дом на културата', 41.96658, 22.77322, 8, 'dldom'],
      ['Гоце Делчев', 41.96438, 22.77429, 8, 'dlgoce'],
      ['Св. Богородица', 41.96392, 22.77494, 12, 'dlnikola'],
      ['Џамија', 41.96546, 22.76923, 10, 'dlmosque'],
      ['Манастир Балаклија', 41.96597, 22.75955, 12, 'dlbalaklija'],
      ['Стадион „Гоце Делчев“', 41.95939, 22.78210, 8, 'dlstadium'],
      ['Лошана', 41.87580, 22.76922, 6, 'dllosana'],
      ['Чуката', 42.00738, 23.03845, 10, 'dlchukata'],
      ['Чавка', 41.90408, 22.73504, 40, 'dlcavka'],
      ['Кадијца', 41.78946, 22.96345, 40, 'dlkadijca'],
      ['Иљов Врв', 41.76911, 23.00832, 40, 'dlilov'],
      ['Брегалница', 41.96200, 22.77700, 6, undefined, 'river'],
      ['Брегалница', 41.92000, 22.79000, 6, undefined, 'river'],
    ],
    route: [
      ['Делчево', 41.96683, 22.77677, 45, 'delcevo'],
      ['Манастир Балаклија', 41.96597, 22.75955, 45, 'dlbalaklija'],
      ['Драмче', 42.00830, 22.71560, 50, 'dldrame'],
      ['Киселица', 42.01720, 22.75101, 50],
      ['Габрово', 41.98622, 22.79974, 50, 'dlgabrovo'],
      ['Стамер', 41.95167, 22.82002, 50],
      ['Град', 41.93813, 22.84206, 50, 'dlgrad'],
      ['Вирче', 41.90918, 22.84799, 50],
      ['Панчарево', 41.85663, 22.90160, 55],
      ['Кадијца', 41.78946, 22.96345, 80, 'dlkadijca'],
      ['Црник', 41.82184, 22.88228, 55],
      ['Стар Истевник', 41.87225, 22.85433, 50],
      ['Разловци', 41.84465, 22.76861, 50, 'dlrazlovci'],
      ['Лошана', 41.87580, 22.76922, 45, 'dllosana'],
      ['Чавка', 41.90408, 22.73504, 70, 'dlcavka'],
      ['Тработивиште', 41.89075, 22.81544, 50],
      ['Гоце Делчев', 41.96438, 22.77429, 45, 'dlgoce'],
    ],
    spots: [
      ['dl.town', 'Делчево', 41.96683, 22.77677, 70, 'delcevo'],
      ['dl.goce', 'Гоце Делчев', 41.96438, 22.77429, 60, 'dlgoce'],
      ['dl.balaklija', 'Манастир Балаклија', 41.96597, 22.75955, 80, 'dlbalaklija'],
      ['dl.bregalnica', 'Брегалница', 41.96200, 22.77700, 120],
      ['dl.razlovci', 'Разловци', 41.84465, 22.76861, 120, 'dlrazlovci'],
      ['dl.malesevo', 'Малешевски Планини', 41.78946, 22.96345, 400, 'dlkadijca'],
    ],
    gliders: false,
    buses: false, // no red ЈСП buses: Skopje only
    terrainExag: 1, // true heights
    treeThin: { ll: [41.96683, 22.77677], near: 3500, far: 8500, min: 0.1, grow: 1.6 },
    sparseFar: 1500,
    // the bare tops of Малешевски Планини (Кадијца 1932 m) above ~1650 m
    treeLine: 1320, // m above the map's lowest point (327 m): ~1650 m
    // the fields of the Брегалница's valley round the town and Звегор; a few vineyards
    vineyards: 450,
    vineShare: 0.05,
    walker: 'pejo',
    snowLabel: 'weather.hills',
    refillLabel: 'fire.refill.delcevo',
    bestRaceKey: 'skopje.bestRace.delcevo',
    banners: { fire: 'Делчево е спасено!', roll: 'Поздрав од Делчево!' },
  },
  debarca: {
    id: 'debarca', name: 'Славна Дебарца', code: '046', icon: './favicon-debarca.svg',
    files: { scene: './debarca.json', terrainBin: './debarca-terrain.bin', terrainJson: './debarca-terrain.json' },
    sceneBytes: 1.92e6,
    views: {
      center: { place: 'belcista', ll: [41.30279, 20.83127], d: 650, polar: 0.82, az: 0.3 },
      dbblato: { place: 'dbblato', ll: [41.31220, 20.82374], d: 900, polar: 0.95, az: 0.6 }, // Белчишко Блато beside Белчишта
      dbslatino: { ll: [41.35297, 20.84757], d: 1200, polar: 1.0, az: 0.3 }, // Слатинско Езеро under Пресека
      dbsmilevo: { place: 'dbsmilevo', ll: [41.15467, 21.11004], d: 700, polar: 0.9, az: -0.4 }, // Смилево in the hills of the south-east
      dbvalley: { ll: [41.22000, 20.88000], d: 4500, polar: 1.05, az: 0.2 }, // the valley of the Сатеска from the south toward Белчишта
      overview: { ll: [41.24500, 20.96750], d: 26000, polar: 0.72, az: 0 }, // 26 km: the controls' limit
    },
    districts: [
      ['Белчишта', 41.30279, 20.83127], ['Издеглавје', 41.33655, 20.82632, 30], ['Слатино', 41.34863, 20.86606, 30],
      ['Слатински Чифлик', 41.33620, 20.85026, 30], ['Оздолени', 41.33183, 20.85479, 30], ['Сошани', 41.32028, 20.87138, 30],
      ['Велмеј', 41.29860, 20.90198, 30], ['Злести', 41.28204, 20.83022, 30], ['Лешани', 41.27701, 20.86121, 30],
      ['Брежани', 41.27164, 20.96132, 30], ['Сирула', 41.23470, 20.84504, 30], ['Куратица', 41.24277, 20.89156, 30],
      ['Расино', 41.20475, 20.85925, 30], ['Речица', 41.21327, 20.94066, 30], ['Свиништа', 41.20261, 20.94383, 30],
      ['Плаќе', 41.21901, 20.97293, 30], ['Завој', 41.19067, 20.90753, 30], ['Опеница', 41.18285, 20.86874, 30],
      ['Косел', 41.17365, 20.83428, 30], ['Скребатно', 41.15337, 20.89196, 30], ['Долно Крушје', 41.15870, 20.98194, 30],
      ['Лева Река', 41.15869, 21.00641, 30], ['Кривени', 41.14005, 21.02384, 30], ['Избишта', 41.13124, 21.00473, 30],
      ['Смилево', 41.15467, 21.11004, 30], ['Боиште', 41.19583, 21.10219, 30], ['Церово', 41.21613, 21.09173, 30],
      ['Вирово', 41.23303, 21.09048, 30], ['Мренога', 41.25606, 21.10782, 30], ['Слоештица', 41.26620, 21.07731, 30],
      ['Базерник', 41.28187, 21.04801, 30], ['Мало Илино', 41.29885, 21.03768, 30], ['Големо Илино', 41.31318, 21.00098, 30],
      ['Бабино', 41.29961, 21.08008, 30], ['Жван', 41.28644, 21.11906, 30], ['Доленци', 41.31513, 21.09791, 30],
      ['Железнец', 41.32620, 21.06295, 30], ['Велмевци', 41.34634, 21.01031, 30], ['Прострање', 41.35757, 20.99437, 30],
      ['Дебарца', 41.26000, 20.86000, 150],
    ],
    labels: [
      ['Белчишко Блато', 41.31220, 20.82374, 6, 'dbblato'],
      ['Слатинско Езеро', 41.35297, 20.84757, 6, 'dbslatino'],
      ['Споменик „Илинденски херои“', 41.15127, 20.98782, 10, 'dbmonument'],
      ['Сталев Камен', 41.22743, 21.03311, 40, 'dbstalev'],
      ['Лиска', 41.32400, 20.95469, 40, 'dbliska'],
      ['Магарево', 41.35408, 20.93466, 40, 'dbmagarevo'],
      ['Сатеска', 41.27000, 20.83800, 6, undefined, 'river'],
      ['Црна Река', 41.31428, 21.08026, 6, undefined, 'river'],
    ],
    route: [
      ['Белчишта', 41.30279, 20.83127, 45, 'belcista'],
      ['Белчишко Блато', 41.31220, 20.82374, 40, 'dbblato'],
      ['Издеглавје', 41.33655, 20.82632, 45, 'dbizdeglavje'],
      ['Слатинско Езеро', 41.35297, 20.84757, 40, 'dbslatino'],
      ['Сошани', 41.32028, 20.87138, 45],
      ['Велмеј', 41.29860, 20.90198, 45],
      ['Лиска', 41.32400, 20.95469, 70, 'dbliska'],
      ['Големо Илино', 41.31318, 21.00098, 50],
      ['Железнец', 41.32620, 21.06295, 50],
      ['Слоештица', 41.26620, 21.07731, 50],
      ['Сталев Камен', 41.22743, 21.03311, 70, 'dbstalev'],
      ['Смилево', 41.15467, 21.11004, 50, 'dbsmilevo'],
      ['Илинденски херои', 41.15127, 20.98782, 50, 'dbmonument'],
      ['Скребатно', 41.15337, 20.89196, 50],
      ['Опеница', 41.18285, 20.86874, 50],
      ['Куратица', 41.24277, 20.89156, 50, 'dbkuratica'],
      ['Лешани', 41.27701, 20.86121, 45],
    ],
    spots: [
      ['db.belcista', 'Белчишта', 41.30279, 20.83127, 80, 'belcista'],
      ['db.blato', 'Белчишко Блато', 41.31220, 20.82374, 200, 'dbblato'],
      ['db.slatino', 'Слатинско Езеро', 41.35297, 20.84757, 200, 'dbslatino'],
      ['db.smilevo', 'Смилево', 41.15467, 21.11004, 100, 'dbsmilevo'],
      ['db.debarca', 'Дебарца', 41.26000, 20.86000, 500],
    ],
    gliders: false,
    buses: false, // no red ЈСП buses: Skopje only
    terrainExag: 1, // true heights
    treeThin: { ll: [41.30279, 20.83127], near: 3500, far: 8500, min: 0.1, grow: 1.6 },
    sparseFar: 1500,
    // the bare tops of Илинска Планина and Бигла above ~1700 m
    treeLine: 1040, // m above the map's lowest point (661 m): ~1700 m
    // the fields of the Сатеска valley round Белчишта; no vineyards up here
    vineyards: 250,
    vineShare: 0.02,
    walker: 'pejo',
    snowLabel: 'weather.hills',
    refillLabel: 'fire.refill.debarca',
    bestRaceKey: 'skopje.bestRace.debarca',
    banners: { fire: 'Дебарца е спасена!', roll: 'Поздрав од Дебарца!' },
  },
  svetinikole: {
    id: 'svetinikole', name: 'Свети Николе', code: '032', icon: './favicon-svetinikole.svg',
    files: { scene: './svetinikole.json', terrainBin: './svetinikole-terrain.bin', terrainJson: './svetinikole-terrain.json' },
    sceneBytes: 1.42e6,
    views: {
      center: { place: 'svetinikole', ll: [41.86473, 21.94205], d: 650, polar: 0.82, az: 0.3 },
      snsquare: { place: 'snsquare', ll: [41.86472, 21.94051], d: 300, polar: 0.9, az: -0.3 }, // Плоштад „Илинден“, the town hall, Св. Никола
      snlake: { ll: [41.91404, 21.98258], d: 2600, polar: 1.0, az: 0.4 }, // Езеро Мавровица north-east of the town
      sngjurishte: { place: 'sngjurishte', ll: [41.90314, 21.83758], d: 450, polar: 0.95, az: 0.5 }, // Ѓуришки манастир on its hill
      snpole: { ll: [41.84000, 21.97000], d: 3500, polar: 1.05, az: -0.5 }, // Овче Поле south of the town toward Амзабегово and Ерџелија
      overview: { ll: [41.90000, 21.906], d: 26000, polar: 0.72, az: 0 }, // 26 km: the controls' limit
    },
    districts: [
      ['Свети Николе', 41.86473, 21.94205], ['Ерџелија', 41.83463, 22.03774, 30], ['Амзабегово', 41.81171, 21.99465, 30],
      ['Кадрифаково', 41.80885, 22.04633, 30], ['Пеширово', 41.82238, 21.98438, 30], ['Горно Црнилиште', 41.81657, 21.96510, 30],
      ['Долно Црнилиште', 41.81671, 21.95417, 30], ['Кнежје', 41.84713, 21.90580, 30], ['Ѓуземелци', 41.82876, 21.87611, 30],
      ['Милино', 41.80387, 21.86736, 30], ['Иванковци', 41.84903, 21.82020, 30], ['Лугунци', 41.83488, 21.77914, 30],
      ['Рудник', 41.84299, 21.75622, 30], ['Крушје', 41.87683, 21.76707, 30], ['Џидимирци', 41.89590, 21.79246, 30],
      ['Горобинци', 41.87477, 21.87549, 30], ['Трстеник', 41.89023, 21.85810, 30], ['Сопот', 41.90011, 21.86578, 30],
      ['Преод', 41.90956, 21.85179, 30], ['Крушица', 41.91468, 21.82269, 30], ['Дивље', 41.92702, 21.76801, 30],
      ['Сушица', 41.95909, 21.78137, 30], ['Живиње', 41.97949, 21.80912, 30], ['Винце', 41.99442, 21.75717, 30],
      ['Малино', 41.94898, 21.84335, 30], ['Алакинци', 41.94397, 21.88023, 30], ['Стањевци', 41.95622, 21.90170, 30],
      ['Павлешенци', 41.99907, 21.90152, 30], ['Долно Ѓуѓанци', 41.96676, 21.95579, 30], ['Горно Ѓуѓанци', 41.99243, 21.98665, 30],
      ['Строиманци', 41.99389, 22.01114, 30], ['Орел', 41.93848, 21.97597, 30], ['Немањици', 41.91607, 22.01081, 30],
      ['Ранченци', 41.92495, 22.04995, 30], ['Патетино', 41.95330, 22.06161, 30], ['Овче Поле', 41.84000, 21.96000, 150],
    ],
    labels: [
      ['Плоштад „Илинден“', 41.86472, 21.94051, 8, 'snsquare'],
      ['Општина', 41.86478, 21.94159, 10, 'sntownhall'],
      ['Св. Никола', 41.86629, 21.94233, 12, 'snnikola'],
      ['Св. Лидија Македонска', 41.86120, 21.93932, 10, 'snlidija'],
      ['Народен музеј', 41.86501, 21.94189, 8, 'snmuseum'],
      ['Дом на културата', 41.86430, 21.94027, 8, 'sndom'],
      ['Градски парк', 41.86471, 21.93875, 6, 'snpark'],
      ['Езеро Мавровица', 41.91404, 21.98258, 6],
      ['Ѓуришки манастир', 41.90314, 21.83758, 12, 'sngjurishte'],
      ['Билазора', 41.84974, 21.90997, 10, 'snbilazora'],
      ['Мездра', 41.92072, 21.92569, 10, 'snmezdra'],
      ['Градиште', 41.89891, 21.83633, 30, 'sngradiste'],
      ['Венец', 41.92534, 21.77697, 30, 'snvenec'],
      ['Светиниколска Река', 41.84500, 21.97000, 6, undefined, 'river'],
    ],
    route: [
      ['Свети Николе', 41.86473, 21.94205, 45, 'svetinikole'],
      ['Езеро Мавровица', 41.91404, 21.98258, 40],
      ['Немањици', 41.91607, 22.01081, 50],
      ['Ранченци', 41.92495, 22.04995, 50],
      ['Ерџелија', 41.83463, 22.03774, 50, 'snerdzelija'],
      ['Кадрифаково', 41.80885, 22.04633, 50],
      ['Амзабегово', 41.81171, 21.99465, 50, 'snamzabegovo'],
      ['Горно Црнилиште', 41.81657, 21.96510, 50],
      ['Билазора', 41.84974, 21.90997, 45, 'snbilazora'],
      ['Милино', 41.80387, 21.86736, 50],
      ['Иванковци', 41.84903, 21.82020, 50],
      ['Ѓуришки манастир', 41.90314, 21.83758, 50, 'sngjurishte'],
      ['Венец', 41.92534, 21.77697, 60, 'snvenec'],
      ['Живиње', 41.97949, 21.80912, 50],
      ['Стањевци', 41.95622, 21.90170, 50],
      ['Мездра', 41.92072, 21.92569, 50, 'snmezdra'],
      ['Плоштад „Илинден“', 41.86472, 21.94051, 45, 'snsquare'],
    ],
    spots: [
      ['sn.town', 'Свети Николе', 41.86473, 21.94205, 70, 'svetinikole'],
      ['sn.nikola', 'Св. Никола', 41.86629, 21.94233, 60, 'snnikola'],
      ['sn.pole', 'Овче Поле', 41.84000, 21.96000, 400],
      ['sn.lake', 'Езеро Мавровица', 41.91404, 21.98258, 250],
      ['sn.bilazora', 'Билазора', 41.84974, 21.90997, 150, 'snbilazora'],
      ['sn.gjurishte', 'Ѓуришки манастир', 41.90314, 21.83758, 120, 'sngjurishte'],
    ],
    gliders: false,
    buses: false, // no red ЈСП buses: Skopje only
    terrainExag: 1, // true heights
    treeThin: { ll: [41.86473, 21.94205], near: 3500, far: 8500, min: 0.1, grow: 1.6 },
    sparseFar: 1500,
    // Овче Поле: wheat and other fields on the open plain and the gentle hills, a few vineyards toward Ерџелија
    vineyards: 380, // m above the map's lowest point (232 m)
    vineShare: 0.1,
    walker: 'pejo',
    snowLabel: 'weather.hills',
    refillLabel: 'fire.refill.svetinikole',
    bestRaceKey: 'skopje.bestRace.svetinikole',
    banners: { fire: 'Свети Николе е спасен!', roll: 'Поздрав од Свети Николе!' },
  },
  krivapalanka: {
    id: 'krivapalanka', name: 'Крива Паланка', code: '031', icon: './favicon-krivapalanka.svg',
    files: { scene: './krivapalanka.json', terrainBin: './krivapalanka-terrain.bin', terrainJson: './krivapalanka-terrain.json' },
    sceneBytes: 2.1e6,
    views: {
      center: { place: 'krivapalanka', ll: [42.20381, 22.33367], d: 650, polar: 0.82, az: 0.3 },
      kposogovo: { place: 'kpjoakim', ll: [42.20863, 22.36231], d: 320, polar: 0.95, az: 0.5 }, // the monastery on its hill above the town
      kpbazaar: { ll: [42.20280, 22.33450], d: 330, polar: 0.9, az: -0.3 }, // the old bazaar by the Крива Река and Св. Димитриј
      kpdevebair: { place: 'kpdevebair', ll: [42.22049, 22.45876], d: 600, polar: 0.95, az: -0.4 }, // the crossing, Гюешево past it
      kpreka: { ll: [42.20000, 22.39000], d: 2600, polar: 1.05, az: -1.3 }, // up the Крива Река from the town toward Деве Баир
      kpruen: { place: 'kpruen', ll: [42.15801, 22.51627], d: 2600, polar: 1.1, az: -0.2 }, // Руен, Осогово's top, from the north
      overview: { ll: [42.25000, 22.42000], d: 26000, polar: 0.72, az: 0 }, // 26 km: the controls' limit
    },
    districts: [
      ['Крива Паланка', 42.20381, 22.33367], ['Конопница', 42.18121, 22.28651, 30], ['Т\'лминци', 42.18653, 22.26225, 30],
      ['Градец', 42.21953, 22.30138, 30], ['Осиче', 42.24999, 22.30569, 30], ['Габар', 42.25071, 22.26035, 30],
      ['Добровница', 42.27532, 22.32243, 30], ['Трново', 42.27543, 22.38238, 30], ['Мала Црцорија', 42.28663, 22.34921, 30],
      ['Голема Црцорија', 42.31457, 22.33419, 30], ['Голеш', 42.32891, 22.33131, 30], ['Крстов Дол', 42.30720, 22.29842, 30],
      ['Подржи Коњ', 42.30490, 22.26796, 30], ['Варовиште', 42.21556, 22.36100, 30], ['Жидилово', 42.22483, 22.39826, 30],
      ['Кркља', 42.21482, 22.39623, 30], ['Узем', 42.22212, 22.42440, 30], ['Костур', 42.20571, 22.43700, 30],
      ['Дурачка Река', 42.18163, 22.36078, 30], ['Станци', 42.17687, 22.37648, 30], ['Б\'с', 42.18780, 22.38765, 30],
      ['Осогово', 42.15000, 22.42000, 150],
    ],
    labels: [
      ['Осоговски манастир', 42.20950, 22.36301, 20, 'kpbogorodica'],
      ['Св. Јоаким Осоговски', 42.20863, 22.36231, 12, 'kpjoakim'],
      ['Рождество на Пресвета Богородица', 42.20883, 22.36237, 10, 'kpbogorodica'],
      ['Св. Димитриј', 42.20227, 22.33567, 12, 'kpdimitrij'],
      ['Стара чаршија', 42.20280, 22.33450, 8],
      ['Градски музеј', 42.20201, 22.33490, 8, 'kpmuseum'],
      ['Градски стадион', 42.21108, 22.34294, 8, 'kpstadium'],
      ['Граничен премин Деве Баир', 42.22049, 22.45876, 14, 'kpdevebair'],
      ['Граничен премин Голеш', 42.32646, 22.33151, 14, 'kpgoles'],
      ['Станечки водопади', 42.17633, 22.39643, 10, 'kpvodopadi'],
      ['Руен', 42.15801, 22.51627, 40, 'kpruen'],
      ['Царев Врв', 42.12617, 22.45210, 40, 'kpcarev'],
      ['Трновски Ветер', 42.27035, 22.38196, 10, 'kpveter'],
      ['Крива Река', 42.20150, 22.34500, 6, undefined, 'river'],
      ['Крива Река', 42.19800, 22.42500, 6, undefined, 'river'],
    ],
    route: [
      ['Крива Паланка', 42.20381, 22.33367, 45, 'krivapalanka'],
      ['Осоговски манастир', 42.20950, 22.36301, 50, 'kpbogorodica'],
      ['Варовиште', 42.21556, 22.36100, 50],
      ['Жидилово', 42.22483, 22.39826, 55],
      ['Узем', 42.22212, 22.42440, 55],
      ['Деве Баир', 42.22049, 22.45876, 55, 'kpdevebair'],
      ['Костур', 42.20571, 22.43700, 55],
      ['Руен', 42.15801, 22.51627, 80, 'kpruen'],
      ['Царев Врв', 42.12617, 22.45210, 80, 'kpcarev'],
      ['Станечки водопади', 42.17633, 22.39643, 55, 'kpvodopadi'],
      ['Дурачка Река', 42.18163, 22.36078, 50],
      ['Конопница', 42.18121, 22.28651, 50],
      ['Градец', 42.21953, 22.30138, 50],
      ['Добровница', 42.27532, 22.32243, 55],
      ['Голема Црцорија', 42.31457, 22.33419, 55],
      ['Трново', 42.27543, 22.38238, 55],
      ['Стара чаршија', 42.20280, 22.33450, 45],
    ],
    spots: [
      ['kp.town', 'Крива Паланка', 42.20381, 22.33367, 70, 'krivapalanka'],
      ['kp.osogovo', 'Осоговски манастир', 42.20950, 22.36301, 120, 'kpbogorodica'],
      ['kp.bazaar', 'Стара чаршија', 42.20280, 22.33450, 80],
      ['kp.devebair', 'Деве Баир', 42.22049, 22.45876, 150, 'kpdevebair'],
      ['kp.reka', 'Крива Река', 42.20150, 22.34500, 150],
      ['kp.ruen', 'Руен', 42.15801, 22.51627, 300, 'kpruen'],
    ],
    gliders: false,
    buses: false, // no red ЈСП buses: Skopje only
    terrainExag: 1, // true heights
    treeThin: { ll: [42.20381, 22.33367], near: 3500, far: 8500, min: 0.1, grow: 1.6 },
    sparseFar: 1500,
    // the high pastures of Осогово above ~1750 m (Руен 2251 m) stay bare
    treeLine: 1200, // m above the map's lowest point (547 m): ~1750 m
    // the fields and meadows of the Крива Река valley; no vineyards up here
    vineyards: 400,
    vineShare: 0.02,
    walker: 'pejo',
    snowLabel: 'weather.osogovo',
    refillLabel: 'fire.refill.krivapalanka',
    bestRaceKey: 'skopje.bestRace.krivapalanka',
    banners: { fire: 'Крива Паланка е спасена!', roll: 'Поздрав од Крива Паланка!' },
  },
  gevgelija: {
    id: 'gevgelija', name: 'Гевгелија, Богданци', code: '034', icon: './favicon-gevgelija.svg',
    files: { scene: './gevgelija.json', terrainBin: './gevgelija-terrain.bin', terrainJson: './gevgelija-terrain.json' },
    sceneBytes: 4.3e6,
    views: {
      center: { place: 'gevgelija', ll: [41.13887, 22.50332], d: 650, polar: 0.82, az: 0.3 },
      gvbogdanci: { place: 'gvbogdanci', ll: [41.20161, 22.57765], d: 650, polar: 0.85, az: 0.4 },
      gvwind: { ll: [41.22400, 22.55900], d: 1500, polar: 1.12, az: 2.7 }, // the wind farm's ridge from the north-west, the rotors facing the camera
      gvbanji: { place: 'gvbanji', ll: [41.17163, 22.49106], d: 380, polar: 0.92, az: 0.5 },
      gvborder: { place: 'gvborder', ll: [41.12767, 22.55154], d: 520, polar: 0.9, az: -0.6 }, // Богородица – Евзони on the motorway
      gvvardar: { ll: [41.15500, 22.52500], d: 2400, polar: 1.05, az: 0.2 }, // the Вардар past Гевгелија toward the border
      overview: { ll: [41.17000, 22.53500], d: 26000, polar: 0.72, az: 0 }, // 26 km: the controls' limit
    },
    districts: [
      ['Гевгелија', 41.13887, 22.50332], ['Богданци', 41.20161, 22.57765], ['Негорци', 41.18346, 22.47964, 30],
      ['Богородица', 41.14042, 22.54929, 30], ['Мачуково', 41.10470, 22.55756, 30], ['Сехово', 41.12208, 22.51086, 30],
      ['Моин', 41.13372, 22.44960, 30], ['Ново Конско', 41.15537, 22.43829, 30], ['Ума', 41.15045, 22.32781, 30],
      ['Серменин', 41.21921, 22.34533, 30], ['Кованец', 41.22470, 22.41375, 30], ['Прдејци', 41.20764, 22.50131, 30],
      ['Мрзенци', 41.16555, 22.50252, 30], ['Ѓавато', 41.19389, 22.53606, 30], ['Стојаково', 41.15615, 22.57805, 30],
      ['Селемли', 41.15077, 22.61743, 30], ['Фурка', 41.24117, 22.61330, 30], ['Црничани', 41.23580, 22.65452, 30],
    ],
    labels: [
      ['Негорски Бањи', 41.17163, 22.49106, 14, 'gvbanji'],
      ['Вардарски Рид', 41.14857, 22.52179, 20, 'gvrid'],
      ['Ветерен парк Богданци', 41.22600, 22.56000, 110],
      ['Граничен премин Богородица', 41.12767, 22.55154, 14, 'gvborder'],
      ['Св. Спас', 41.13916, 22.51091, 12, 'gvspas'],
      ['Св. Кирил и Методиј', 41.13898, 22.50426, 12, 'gvkiril'],
      ['Св. Петар и Павле', 41.13872, 22.50513, 12, 'gvpetar'],
      ['Централен Парк', 41.13917, 22.50256, 8, 'gvpark'],
      ['Два Коња', 41.14586, 22.50018, 8, 'gvkonji'],
      ['Споменик на слободата', 41.15826, 22.50068, 10, 'gvsloboda'],
      ['Градски парк Богданци', 41.20355, 22.57613, 8, 'gvbpark'],
      ['Св. Атанасиј', 41.20404, 22.57635, 12, 'gvbatanas'],
      ['Св. Атанасиј Велики', 41.18364, 22.47936, 12, 'gvnatanas'],
      ['Селемлиско Езеро', 41.14303, 22.61443, 8, 'gvselemli'],
      ['Вардар', 41.17200, 22.52600, 6, undefined, 'river'],
    ],
    route: [
      ['Гевгелија', 41.13887, 22.50332, 45, 'gevgelija'],
      ['Вардарски Рид', 41.14857, 22.52179, 55, 'gvrid'],
      ['Богородица', 41.14042, 22.54929, 50],
      ['Стојаково', 41.15615, 22.57805, 50],
      ['Селемли', 41.15077, 22.61743, 50],
      ['Богданци', 41.20161, 22.57765, 50, 'gvbogdanci'],
      ['Ветерен парк', 41.23000, 22.56300, 150],
      ['Фурка', 41.24117, 22.61330, 55],
      ['Прдејци', 41.20764, 22.50131, 55],
      ['Негорци', 41.18346, 22.47964, 50],
      ['Негорски Бањи', 41.17163, 22.49106, 45, 'gvbanji'],
      ['Ново Конско', 41.15537, 22.43829, 55],
      ['Моин', 41.13372, 22.44960, 55],
      ['Сехово', 41.12208, 22.51086, 50],
    ],
    spots: [
      ['gv.town', 'Гевгелија', 41.13887, 22.50332, 70, 'gevgelija'],
      ['gv.bogdanci', 'Богданци', 41.20161, 22.57765, 70, 'gvbogdanci'],
      ['gv.banji', 'Негорски Бањи', 41.17163, 22.49106, 120, 'gvbanji'],
      ['gv.rid', 'Вардарски Рид', 41.14857, 22.52179, 120, 'gvrid'],
      ['gv.border', 'Богородица', 41.12767, 22.55154, 150, 'gvborder'],
      ['gv.wind', 'Ветерен парк Богданци', 41.22600, 22.56000, 400],
      ['gv.vardar', 'Вардар', 41.17200, 22.52600, 250],
    ],
    gliders: false,
    buses: false, // no red ЈСП buses: Skopje only
    terrainExag: 1, // true heights
    treeThin: { ll: [41.13887, 22.50332], near: 4000, far: 9000, min: 0.12, grow: 1.6 },
    sparseFar: 1500,
    // the Гевгелија plain: fields, orchards and the vineyards of the Гевгелиско-Валандовско wine region
    vineyards: 250, // m above the map's lowest point (the Вардар at the Greek border): the farmland up to ~300 m
    vineShare: 0.3,
    walker: 'pejo',
    snowLabel: 'weather.hills',
    refillLabel: 'fire.refill.gevgelija',
    bestRaceKey: 'skopje.bestRace.gevgelija',
    banners: { fire: 'Гевгелија е спасена!', roll: 'Поздрав од Гевгелија!' },
  },
  korab: {
    id: 'korab', name: 'Кораб', code: '042', icon: './favicon-korab.svg',
    files: { scene: './korab.json', terrainBin: './korab-terrain.bin', terrainJson: './korab-terrain.json' },
    sceneBytes: 0.44e6,
    views: {
      // Голем Кораб from the east, over the high pastures above Стрезимир
      center: { place: 'kbkorab', ll: [41.79034, 20.54686], d: 3000, polar: 1.15, az: 1.3 },
      kbkorab: { place: 'kbkorab', ll: [41.79034, 20.54686], d: 1500, polar: 1.0, az: 2.3 }, // the summit from the north-east
      kbwaterfall: { place: 'kbwaterfall', ll: [41.76777, 20.54607], d: 2000, polar: 1.05, az: 1.0 }, // the waterfall's valley under Мал Кораб, from the north-east
      kbradika: { ll: [41.80500, 20.64500], d: 3500, polar: 1.15, az: 2.9 }, // the upper Радика from the north, toward Горна Река
      kbshar: { ll: [41.88500, 20.63000], d: 5500, polar: 1.12, az: 0.1 }, // the border ridge of Шар Планина from the south
      kbreka: { place: 'kbzuzne', ll: [41.75303, 20.62636], d: 1600, polar: 0.95, az: 0.2 }, // Жужње, Нистрово and Бибање
      // the map is 19 × 22 km: seen from the south-east, Кораб on the left, the Шар ridge at the back
      overview: { ll: [41.82500, 20.61000], d: 24000, polar: 0.9, az: 0.6 },
    },
    districts: [
      ['Жужње', 41.75303, 20.62636, 30], ['Нистрово', 41.73414, 20.63716, 30], ['Бибање', 41.73196, 20.62794, 30],
      ['Нивиште', 41.73103, 20.59121, 30], ['Ничпур', 41.74362, 20.67330, 30], ['Богдево', 41.74325, 20.70012, 30],
      ['Кракорница', 41.75583, 20.69363, 30], ['Бродец', 41.78854, 20.68696, 30], ['Стрезимир', 41.80522, 20.61963, 30],
      ['Кораб', 41.78500, 20.55500, 150], ['Шар Планина', 41.88000, 20.65000, 150], ['Горна Река', 41.75500, 20.66000, 40],
    ],
    labels: [
      ['Голем Кораб', 41.79034, 20.54686, 30, 'kbkorab'],
      ['Мал Кораб', 41.76935, 20.53554, 25, 'kbmalkorab'],
      ['Корабски водопад', 41.76777, 20.54607, 20, 'kbwaterfall'],
      ['Корабска Врата', 41.81508, 20.56481, 20, 'kbvrata'],
      ['Бело Капче', 41.78737, 20.56966, 20, 'kbbelokapce'],
      ['Црна Чука', 41.79843, 20.57253, 20, 'kbcrnacuka'],
      ['Калабак', 41.91751, 20.57577, 20, 'kbkallabak'],
      ['Шерупа', 41.87720, 20.59438, 20, 'kbsherupa'],
      ['Венец', 41.84834, 20.71860, 20, 'kbvenec'],
      ['Големокорабско Езеро', 41.78700, 20.55250, 10, 'kbgolemlake'],
      ['Малокорабско Езеро', 41.77200, 20.54150, 10, 'kbmallake'],
      ['Св. Петка', 41.78900, 20.68500, 12, 'kbbrodec'],
      ['Караула Стрезимир', 41.80522, 20.61963, 12, 'kbstrezimir'],
      ['Радика', 41.81700, 20.64300, 6, undefined, 'river'],
      ['Радика', 41.76500, 20.65500, 6, undefined, 'river'],
    ],
    route: [
      ['Стрезимир', 41.80522, 20.61963, 60, 'kbstrezimir'],
      ['Корабска Врата', 41.81508, 20.56481, 80, 'kbvrata'],
      ['Голем Кораб', 41.79034, 20.54686, 90, 'kbkorab'],
      ['Мал Кораб', 41.76935, 20.53554, 90, 'kbmalkorab'],
      ['Корабски водопад', 41.76777, 20.54607, 70, 'kbwaterfall'],
      ['Бело Капче', 41.78737, 20.56966, 80, 'kbbelokapce'],
      ['Шерупа', 41.87720, 20.59438, 80, 'kbsherupa'],
      ['Калабак', 41.91751, 20.57577, 80, 'kbkallabak'],
      ['Радика', 41.86000, 20.64000, 60],
      ['Венец', 41.84834, 20.71860, 80, 'kbvenec'],
      ['Бродец', 41.78854, 20.68696, 60, 'kbbrodecv'],
      ['Богдево', 41.74325, 20.70012, 60, 'kbbogdevo'],
      ['Ничпур', 41.74362, 20.67330, 60, 'kbnicpur'],
      ['Нистрово', 41.73414, 20.63716, 60, 'kbnistrovo'],
      ['Жужње', 41.75303, 20.62636, 60, 'kbzuzne'],
    ],
    spots: [
      ['kb.korab', 'Голем Кораб', 41.79034, 20.54686, 250, 'kbkorab'],
      ['kb.waterfall', 'Корабски водопад', 41.76777, 20.54607, 150, 'kbwaterfall'],
      ['kb.pastures', 'Стрезимир', 41.80522, 20.61963, 300, 'kbstrezimir'],
      ['kb.radika', 'Радика', 41.81700, 20.64300, 300],
      ['kb.shar', 'Шар Планина', 41.88500, 20.63000, 600],
      ['kb.reka', 'Горна Река', 41.75303, 20.62636, 300, 'kbzuzne'],
    ],
    gliders: false,
    buses: false, // no red ЈСП buses: Skopje only
    terrainExag: 1, // true heights
    // bare high mountains: the woods of the Радика valley at full density round Горна Река, thinner (drawn larger) far out
    treeThin: { ll: [41.75500, 20.65000], near: 3000, far: 9000, min: 0.05, grow: 2 },
    treeLine: 850, // ~1780 m: the beech woods end there, above them pastures, scree and rock (the map's lowest point 928 m)
    sparseFar: 1500,
    walker: 'pejo',
    snowLabel: 'weather.korab',
    refillLabel: 'fire.refill.korab',
    bestRaceKey: 'skopje.bestRace.korab',
    banners: { fire: 'Радика го спаси Кораб!', roll: 'Поздрав од Кораб!' },
  },
  golobrdo: {
    id: 'golobrdo', name: 'Голо Брдо', code: '046', icon: './favicon-golobrdo.svg',
    files: { scene: './golobrdo.json', terrainBin: './golobrdo-terrain.bin', terrainJson: './golobrdo-terrain.json' },
    sceneBytes: 3.4e6,
    views: {
      center: { place: 'square', ll: [41.68457, 20.43049], d: 650, polar: 0.78, az: 0.1 }, // Пешкопија's centre from the south
      gbxhamija: { place: 'gbxhamija', ll: [41.57824, 20.46576], d: 75, polar: 1.12, az: 0.4 }, // from the south, as the photos
      gbherbel: { place: 'gbherbel', ll: [41.61814, 20.47097], d: 60, polar: 1.1, az: -2.4 }, // the porch and the bell frame
      gbdrim: { ll: [41.52500, 20.46500], d: 2600, polar: 1.25, az: 3.0 }, // down the Црн Дрим's valley from the north, toward Дебар
      gbostren: { ll: [41.43000, 20.46000], d: 2600, polar: 1.08, az: -0.3 }, // Острени and the slopes of Голо Брдо
      // the map is 7.5 × 37 km: seen from the south-west along its length, Пешкопија at the far end
      overview: { ll: [41.53000, 20.44500], d: 26000, polar: 1.15, az: -0.3 },
    },
    districts: [
      ['Пешкопија', 41.68488, 20.42871], ['Макелари', 41.58897, 20.48638, 30], ['Горно Блато', 41.56363, 20.48951, 30],
      ['Долно Блато', 41.56240, 20.47764, 30], ['Ербеле', 41.62002, 20.46981, 30], ['Доволјани', 41.62083, 20.44865, 30],
      ['Граждани', 41.61108, 20.47526, 30], ['Алајбеговци', 41.57953, 20.46415, 30], ['Мајтаре', 41.56874, 20.47155, 30],
      ['Хомеш', 41.55219, 20.42795, 30], ['Горна Горица', 41.52877, 20.44503, 30], ['Шупенци', 41.53089, 20.42327, 30],
      ['Окшатина', 41.56378, 20.42856, 30], ['Тополјани', 41.58592, 20.42498, 30], ['Белово', 41.69700, 20.47504, 30],
      ['Мелани', 41.65492, 20.46459, 30], ['Дешат', 41.71202, 20.41514, 30], ['Спас', 41.55077, 20.48164, 30],
      ['Трбач', 41.48865, 20.47925, 30], ['Стригичани', 41.48851, 20.40757, 30], ['Љуболеш', 41.47555, 20.42700, 30],
      ['Радоешта', 41.44664, 20.47110, 30], ['Големо Острени', 41.43072, 20.45768, 30], ['Мало Острени', 41.43070, 20.49646, 30],
      ['Оржаново', 41.41956, 20.44752, 30], ['Лешничани', 41.42651, 20.41061, 30],
      ['Дибра', 41.64000, 20.43500, 0], ['Голо Брдо', 41.41500, 20.46500, 0],
    ],
    labels: [
      ['Алајбегова џамија', 41.57824, 20.46576, 22, 'gbxhamija'],
      ['Св. Преображение', 41.61814, 20.47097, 16, 'gbherbel'],
      ['Нова џамија', 41.68449, 20.43238, 20, 'gbxhamiare'],
      ['Музеј на Дибра', 41.68569, 20.42890, 14, 'gbmuzej'],
      ['Граничен премин Блато', 41.56315, 20.49231, 14],
      ['Лапидар', 41.52115, 20.43394, 10],
      ['Црн Дрим', 41.52800, 20.46120, 6, undefined, 'river'],
      ['Црн Дрим', 41.61300, 20.43650, 6, undefined, 'river'],
    ],
    route: [
      ['Пешкопија', 41.68457, 20.43049, 80],
      ['Белово', 41.69700, 20.47504, 70],
      ['Мелани', 41.65492, 20.46459, 70],
      ['Ербеле', 41.61814, 20.47097, 60, 'gbherbel'],
      ['Алајбегова џамија', 41.57824, 20.46576, 55, 'gbxhamija'],
      ['Макелари', 41.58897, 20.48638, 60],
      ['Граничен премин Блато', 41.56315, 20.49231, 55],
      ['Црн Дрим', 41.52800, 20.46120, 45],
      ['Трбач', 41.48865, 20.47925, 70],
      ['Големо Острени', 41.43072, 20.45768, 80],
      ['Љуболеш', 41.47555, 20.42700, 80],
      ['Горна Горица', 41.52877, 20.44503, 70],
      ['Окшатина', 41.56378, 20.42856, 70],
      ['Тополјани', 41.58592, 20.42498, 70],
      ['Пешкопија', 41.68457, 20.43049, 70],
    ],
    spots: [
      ['gb.peshkopi', 'Пешкопија', 41.68457, 20.43049, 150],
      ['gb.xhamija', 'Алајбегова џамија', 41.57824, 20.46576, 40, 'gbxhamija'],
      ['gb.herbel', 'Св. Преображение', 41.61814, 20.47097, 40, 'gbherbel'],
      ['gb.blato', 'Граничен премин Блато', 41.56315, 20.49231, 80],
      ['gb.drim', 'Црн Дрим', 41.52800, 20.46120, 200],
      ['gb.golobrdo', 'Голо Брдо', 41.43072, 20.45768, 250],
    ],
    gliders: false,
    buses: false, // no red ЈСП buses: Skopje only
    terrainExag: 1, // true heights
    // the wooded slopes of Дешат and the hills of Голо Брдо: full density round Пешкопија, thinner (drawn larger) far out
    treeThin: { ll: [41.66000, 20.44500], near: 3000, far: 9000, min: 0.05, grow: 2 },
    sparseFar: 1500,
    walker: 'pejo',
    snowLabel: 'weather.hills',
    refillLabel: 'fire.refill.golobrdo',
    bestRaceKey: 'skopje.bestRace.golobrdo',
    banners: { fire: 'Црн Дрим го спаси Голо Брдо!', roll: 'Поздрав од Голо Брдо!' },
  },
  batinci: {
    id: 'batinci', name: 'Батинци', code: '02', icon: './favicon-batinci.svg',
    files: { scene: './batinci.json', terrainBin: './batinci-terrain.bin', terrainJson: './batinci-terrain.json' },
    sceneBytes: 3.9e6,
    views: {
      center: { ll: [41.91966, 21.48139], d: 520, polar: 0.8, az: 0.3 },
      markov: { place: 'markov', ll: [41.89354, 21.40228], d: 85, polar: 1.08, az: 0.6 },
      dracevo: { place: 'dsquare', ll: [41.93762, 21.51881], d: 520, polar: 0.82, az: 0.2 },
      overview: { ll: [41.90500, 21.46500], d: 15000, polar: 0.66, az: 0 },
    },
    districts: [
      ['Батинци', 41.91966, 21.48139], ['Драчево', 41.93239, 21.52193], ['Пинтија', 41.95100, 21.48579, 30],
      ['Долно Количани', 41.88640, 21.48610, 30], ['Студеничани', 41.92014, 21.53531, 30],
    ],
    labels: [
      ['Марков манастир', 41.89354, 21.40228, 22, 'markov'],
      ['Плоштад на Бранителите', 41.93762, 21.51881, 12, 'dsquare'],
      ['Св. Спас', 41.93500, 21.51779, 14, 'spas'],
      ['Св. Еремија', 41.94534, 21.48383, 12, 'eremija'],
      ['Маркова Река', 41.91647, 21.46279, 6, undefined, 'river'],
    ],
    route: [
      ['Батинци', 41.91966, 21.48139, 60],
      ['Маркова Река', 41.92203, 21.47754, 40],
      ['Пинтија', 41.95100, 21.48579, 60],
      ['Драчево', 41.93762, 21.51881, 60, 'dsquare'],
      ['Студеничани', 41.92014, 21.53531, 60],
      ['Долно Количани', 41.88640, 21.48610, 70],
      ['Маркова Река', 41.91110, 21.44228, 40],
      ['Марков манастир', 41.89354, 21.40228, 60, 'markov'],
      ['Маркова Река', 41.90720, 21.42244, 40],
      ['Батинци', 41.91966, 21.48139, 55],
    ],
    spots: [
      ['bt.batinci', 'Батинци', 41.91966, 21.48139, 80],
      ['bt.markov', 'Марков манастир', 41.89354, 21.40228, 50, 'markov'],
      ['bt.dracevo', 'Драчево', 41.93762, 21.51881, 60, 'dsquare'],
      ['bt.river', 'Маркова Река', 41.92203, 21.47754, 60],
    ],
    gliders: false,
    buses: false, // no red ЈСП buses: Skopje only
    terrainExag: 1, // true heights
    treeThin: { ll: [41.91966, 21.48139], near: 3000, far: 7000, min: 0.12, grow: 1.6 },
    sparseFar: 1500,
    walker: 'pejo',
    snowLabel: 'weather.hills',
    refillLabel: 'fire.refill.batinci',
    bestRaceKey: 'skopje.bestRace.batinci',
    banners: { fire: 'Маркова Река го спаси Батинци!', roll: 'Поздрав од Батинци!' },
  },
  berovo: {
    id: 'berovo', name: 'Берово, Пехчево', code: '033', icon: './favicon-berovo.svg',
    files: { scene: './berovo.json', terrainBin: './berovo-terrain.bin', terrainJson: './berovo-terrain.json' },
    sceneBytes: 1.8e6,
    views: {
      center: { place: 'square', ll: [41.70654, 22.85682], d: 480, polar: 0.8, az: 0.3 },
      mihail: { place: 'mihail', ll: [41.70104, 22.85902], d: 90, polar: 1.08, az: 0.6 },
      blake: { place: 'lake', ll: [41.66800, 22.90300], d: 1600, polar: 1.0, az: 2.4 },
      bdam: { ll: [41.67078, 22.89440], d: 230, polar: 1.12, az: -0.95 },
      pehcevo: { place: 'pehcevo', ll: [41.76357, 22.88730], d: 600, polar: 0.82, az: 0.2 },
      overview: { ll: [41.70500, 22.88000], d: 19500, polar: 0.62, az: 0 },
    },
    districts: [
      ['Берово', 41.70667, 22.85356], ['Пехчево', 41.76357, 22.88730], ['Ратево', 41.67633, 22.85144, 30],
      ['Смојмирово', 41.73678, 22.84107, 30], ['Чифлик', 41.76099, 22.85659, 30], ['Спиково', 41.73952, 22.91755, 30],
      ['Умлена', 41.76830, 22.83679, 30], ['Негрево', 41.77500, 22.89697, 30],
    ],
    labels: [
      ['Плоштад „Димитар Беровски“', 41.70654, 22.85682, 12, 'square'],
      ['Св. Архангел Михаил', 41.70104, 22.85902, 16, 'mihail'],
      ['Рождество на Пресвета Богородица', 41.70676, 22.85707, 30, 'rozdestvo'],
      ['Градски парк', 41.70858, 22.85225, 10, 'park'],
      ['Беровско Езеро', 41.66800, 22.90300, 8, 'lake'],
      ['Брана', 41.67078, 22.89440, 20],
      ['Спиковски водопад', 41.73176, 22.93313, 20, 'spikovo'],
      ['Плоштад „Св. Петар и Павле“', 41.76207, 22.88728, 12],
      ['Ратевска Река', 41.67528, 22.85196, 6, undefined, 'river'],
    ],
    route: [
      ['Плоштад', 41.70654, 22.85682, 60, 'square'],
      ['Св. Архангел Михаил', 41.70104, 22.85902, 60, 'mihail'],
      ['Ратево', 41.67633, 22.85144, 60, 'ratevo'],
      ['Ратевска Река', 41.67117, 22.88225, 50],
      ['Брана', 41.67078, 22.89440, 45],
      ['Беровско Езеро', 41.66800, 22.90300, 40],
      ['Беровско Езеро', 41.66400, 22.91200, 40],
      ['Спиковски водопад', 41.73176, 22.93313, 80, 'spikovo'],
      ['Пехчево', 41.76357, 22.88730, 60, 'pehcevo'],
      ['Смојмирово', 41.73678, 22.84107, 60],
      ['Плоштад', 41.70654, 22.85682, 55, 'square'],
    ],
    spots: [
      ['br.square', 'Плоштад „Димитар Беровски“', 41.70654, 22.85682, 50, 'square'],
      ['br.mihail', 'Св. Архангел Михаил', 41.70104, 22.85902, 45, 'mihail'],
      ['br.rozdestvo', 'Рождество на Пресвета Богородица', 41.70676, 22.85707, 35, 'rozdestvo'],
      ['br.lake', 'Беровско Езеро', 41.67480, 22.89700, 150],
      ['br.dam', 'Брана', 41.67078, 22.89440, 60],
      ['br.pehcevo', 'Пехчево', 41.76207, 22.88728, 80],
    ],
    gliders: false,
    buses: false, // no red ЈСП buses: Skopje only
    terrainExag: 1, // true heights
    treeThin: { ll: [41.70654, 22.85682], near: 3000, far: 8000, min: 0.12, grow: 1.6 },
    sparseFar: 1500,
    walker: 'pejo',
    snowLabel: 'weather.hills',
    refillLabel: 'fire.refill.berovo',
    bestRaceKey: 'skopje.bestRace.berovo',
    banners: { fire: 'Беровско Езеро го спаси Берово!', roll: 'Поздрав од Малешево!' },
  },
  tetovo: {
    id: 'tetovo', name: 'Тетово, Гостивар', code: '094', icon: './favicon-tetovo.svg',
    files: { scene: './tetovo.json', terrainBin: './tetovo-terrain.bin', terrainJson: './tetovo-terrain.json' },
    sceneBytes: 16e6,
    views: {
      center: { place: 'square', ll: [42.01008, 20.97057], d: 560, polar: 0.78, az: 0.1 },
      sarena: { place: 'sarena', ll: [42.00573, 20.96676], d: 95, polar: 1.05, az: 2.6 },
      tkale: { place: 'tkale', ll: [42.01938, 20.96008], d: 520, polar: 0.92, az: 0.5 }, // the fortress hill from the town
      lesok: { place: 'lesok', ll: [42.06681, 21.02798], d: 160, polar: 0.98, az: 0.4 },
      gostivar: { place: 'gsaat', ll: [41.79490, 20.91095], d: 240, polar: 0.95, az: 0.2 },
      vrutok: { place: 'vrutok', ll: [41.76403, 20.83696], d: 900, polar: 0.95, az: -0.5 },
      popova: { place: 'popova', ll: [42.01333, 20.88800], d: 1500, polar: 0.96, az: 0.9 }, // Попова Шапка, Титов Врв behind
      // the map is 28 × 39 km: the Полог valley from the south-east, Шар Планина along its west side
      overview: { ll: [41.90000, 20.89000], d: 24000, polar: 0.9, az: 0.55 },
    },
    districts: [
      ['Тетово', 42.00683, 20.97286], ['Гостивар', 41.79202, 20.90817], ['Боговиње', 41.92495, 20.91435, 30],
      ['Камењане', 41.94446, 20.92666, 30], ['Чегране', 41.83722, 20.97438, 30], ['Брвеница', 41.96617, 20.98049, 30],
      ['Шипковица', 42.03500, 20.91555, 30], ['Лешок', 42.06584, 21.03124, 30], ['Врапчиште', 41.83396, 20.88392, 30],
      ['Добри Дол', 41.86584, 20.88749, 30], ['Пирок', 41.91195, 20.91037, 30], ['Мала Речица', 41.99302, 20.94767, 30],
      ['Вруток', 41.76787, 20.83781, 30], ['Попова Шапка', 42.01333, 20.88800, 40], ['Шар Планина', 41.95500, 20.76000, 120],
    ],
    labels: [
      ['Плоштад „Илинден“', 42.01008, 20.97057, 12, 'square'],
      ['Шарена џамија', 42.00573, 20.96676, 22, 'sarena'],
      ['Арабати Баба Теќе', 42.00395, 20.95685, 14, 'teke'],
      ['Тетовско Кале', 42.01938, 20.96008, 20, 'tkale'],
      ['Лешочки манастир', 42.06681, 21.02798, 24, 'lesok'],
      ['Саат-кула', 41.79490, 20.91095, 36, 'gsaat'],
      ['Извор на Вардар', 41.76403, 20.83696, 10, 'vrutok'],
      ['Титов Врв', 41.99201, 20.79824, 20, 'titov'],
      ['Боговињско Езеро', 41.95015, 20.79306, 8, 'bogovinje'],
      ['Црно Езеро', 41.92620, 20.79120, 8],
      ['Бегов амам', 42.00628, 20.96735, 10],
      ['Вардар', 41.86000, 20.95600, 6, undefined, 'river'],
      ['Пена', 42.00900, 20.95500, 6, undefined, 'river'],
    ],
    route: [
      ['Плоштад „Илинден“', 42.01008, 20.97057, 70, 'square'],
      ['Шарена џамија', 42.00573, 20.96676, 60, 'sarena'],
      ['Тетовско Кале', 42.01938, 20.96008, 70, 'tkale'],
      ['Лешочки манастир', 42.06681, 21.02798, 70, 'lesok'],
      ['Попова Шапка', 42.01333, 20.88800, 90],
      ['Титов Врв', 41.99201, 20.79824, 110, 'titov'],
      ['Боговињско Езеро', 41.95015, 20.79306, 70, 'bogovinje'],
      ['Извор на Вардар', 41.76403, 20.83696, 80, 'vrutok'],
      ['Гостивар', 41.79490, 20.91095, 80, 'gsaat'],
      ['Вардар', 41.86000, 20.95600, 50],
      ['Плоштад „Илинден“', 42.01008, 20.97057, 60, 'square'],
    ],
    spots: [
      ['te.square', 'Плоштад „Илинден“', 42.01008, 20.97057, 60, 'square'],
      ['te.sarena', 'Шарена џамија', 42.00573, 20.96676, 45, 'sarena'],
      ['te.teke', 'Арабати Баба Теќе', 42.00395, 20.95685, 90, 'teke'],
      ['te.kale', 'Тетовско Кале', 42.01938, 20.96008, 150, 'tkale'],
      ['te.lesok', 'Лешочки манастир', 42.06681, 21.02798, 70, 'lesok'],
      ['te.gostivar', 'Саат-кула', 41.79490, 20.91095, 50, 'gsaat'],
      ['te.vrutok', 'Извор на Вардар', 41.76403, 20.83696, 120, 'vrutok'],
      ['te.popova', 'Попова Шапка', 42.01333, 20.88800, 250],
    ],
    gliders: false,
    buses: false, // no red ЈСП buses: Skopje only
    terrainExag: 1, // true heights
    // the forests of Шар Планина: full density round Тетово, thinner (drawn larger) far out
    treeThin: { ll: [42.00683, 20.97286], near: 3000, far: 9000, min: 0.04, grow: 2.2 },
    sparseFar: 1500,
    walker: 'pejo', // with the Шарпланинец, at home here
    snowLabel: 'weather.shar',
    refillLabel: 'fire.refill.tetovo',
    bestRaceKey: 'skopje.bestRace.tetovo',
    banners: { fire: 'Шар Планина го спаси Тетово!', roll: 'Поздрав од Полог!' },
  },
  brod: {
    id: 'brod', name: 'Македонски Брод', code: '045', icon: './favicon-brod.svg',
    files: { scene: './brod.json', terrainBin: './brod-terrain.bin', terrainJson: './brod-terrain.json' },
    sceneBytes: 4.3e6,
    views: {
      center: { place: 'square', ll: [41.50676, 21.21943], d: 480, polar: 0.8, az: 0.1 },
      zrze: { place: 'zrze', ll: [41.52130, 21.34220], d: 170, polar: 0.98, az: 0.5 },
      pesna: { place: 'pesna', ll: [41.54793, 21.25259], d: 600, polar: 0.95, az: -0.4 },
      kozjak: { place: 'kozjak', ll: [41.78000, 21.19900], d: 2000, polar: 1.12, az: 0.4 }, // under the clouds
      spdam: { ll: [41.92477, 21.26415], d: 230, polar: 0.9, az: Math.PI / 2 }, // from below the dam (east)
      solunska: { place: 'solunska', ll: [41.70391, 21.40416], d: 2600, polar: 0.92, az: -0.9 },
      // the map is 25 × 53 km along the Треска: seen from the south, the lakes to the north
      overview: { ll: [41.69000, 21.27000], d: 25000, polar: 0.9, az: 0.25 },
    },
    districts: [
      ['Македонски Брод', 41.50749, 21.21654], ['Самоков', 41.68049, 21.15040, 30], ['Девич', 41.55103, 21.22651, 30],
      ['Зрзе', 41.51583, 21.35244, 30], ['Требино', 41.52771, 21.21116, 30], ['Суводол', 41.52103, 21.23866, 30],
      ['Сланско', 41.48813, 21.22901, 30], ['Дебреште', 41.47899, 21.32710, 30], ['Модриште', 41.63937, 21.24399, 30],
      ['Калуѓерец', 41.66120, 21.24135, 30], ['Брезница', 41.73647, 21.22744, 30], ['Нова Брезница', 41.88677, 21.27839, 30],
      ['Јакупица', 41.72000, 21.37000, 150], ['Езеро Козјак', 41.80000, 21.19500, 0],
    ],
    labels: [
      ['Македонски Брод', 41.50676, 21.21943, 14, 'square'],
      ['Манастир Зрзе', 41.52130, 21.34220, 18, 'zrze'],
      ['Пешна', 41.54793, 21.25259, 14, 'pesna'],
      ['Девини Кули', 41.54175, 21.23741, 14, 'devini'],
      ['Брана Козјак', 41.87870, 21.19250, 20, 'kdam'],
      ['Брана Света Петка', 41.92477, 21.26415, 20],
      ['Акумулација Света Петка', 41.90286, 21.22774, 8, 'svpetka'],
      ['Езеро Козјак', 41.78000, 21.19900, 8, 'kozjak'],
      ['Солунска Глава', 41.70391, 21.40416, 20, 'solunska'],
      ['Треска', 41.52500, 21.21500, 6, undefined, 'river'],
    ],
    route: [
      ['Македонски Брод', 41.50676, 21.21943, 70, 'square'],
      ['Пешна', 41.54793, 21.25259, 80, 'pesna'],
      ['Зрзе', 41.52130, 21.34220, 80, 'zrze'],
      ['Солунска Глава', 41.70391, 21.40416, 120, 'solunska'],
      ['Езеро Козјак', 41.72000, 21.17500, 50],
      ['Езеро Козјак', 41.80000, 21.19500, 50],
      ['Брана Козјак', 41.87870, 21.19250, 70, 'kdam'],
      ['Света Петка', 41.90286, 21.22774, 50, 'svpetka'],
      ['Брана Света Петка', 41.92477, 21.26415, 60],
      ['Самоков', 41.68049, 21.15040, 80],
      ['Македонски Брод', 41.50676, 21.21943, 60, 'square'],
    ],
    spots: [
      ['mb.square', 'Македонски Брод', 41.50676, 21.21943, 80, 'square'],
      ['mb.zrze', 'Манастир Зрзе', 41.52130, 21.34220, 60, 'zrze'],
      ['mb.pesna', 'Пешна', 41.54793, 21.25259, 120, 'pesna'],
      ['mb.kozjak', 'Брана Козјак', 41.87870, 21.19250, 250, 'kdam'],
      ['mb.spetka', 'Брана Света Петка', 41.92477, 21.26415, 120],
      ['mb.solunska', 'Солунска Глава', 41.70391, 21.40416, 300, 'solunska'],
    ],
    gliders: false,
    buses: false, // no red ЈСП buses: Skopje only
    terrainExag: 1, // true heights
    treeThin: { ll: [41.50749, 21.21654], near: 2500, far: 8000, min: 0.04, grow: 2.2 },
    sparseFar: 1500,
    walker: 'pejo',
    snowLabel: 'weather.jakupica',
    refillLabel: 'fire.refill.brod',
    bestRaceKey: 'skopje.bestRace.brod',
    banners: { fire: 'Козјак го спаси Брод!', roll: 'Поздрав од Порече!' },
  },
  resen: {
    id: 'resen', name: 'Ресен', code: '047', icon: './favicon-resen.svg',
    files: { scene: './resen.json', terrainBin: './resen-terrain.bin', terrainJson: './resen-terrain.json' },
    sceneBytes: 6.8e6,
    views: {
      center: { place: 'square', ll: [41.09001, 21.01292], d: 480, polar: 0.8, az: 0.1 },
      saraj: { place: 'saraj', ll: [41.08813, 21.01590], d: 120, polar: 1.0, az: 0.2 },
      golemgrad: { place: 'gpetar', ll: [40.86950, 20.98900], d: 900, polar: 1.0, az: 0.5 },
      kurbinovo: { place: 'kurbinovo', ll: [40.98603, 21.08516], d: 160, polar: 0.98, az: -0.5 },
      prespa: { ll: [40.97900, 21.04600], d: 2000, polar: 1.12, az: -Math.PI / 2 }, // from over the lake east to Претор and Баба; under the clouds
      mprespa: { ll: [40.76000, 21.07000], d: 2000, polar: 1.12, az: 0.3 },
      // the map is 27 × 50 km: both lakes from the south-east, Галичица along the west
      overview: { ll: [40.91000, 21.00000], d: 25000, polar: 0.9, az: 0.35 },
    },
    districts: [
      ['Ресен', 41.09005, 21.01306], ['Љубојно', 40.89373, 21.13924, 30], ['Брајчино', 40.90741, 21.16000, 30],
      ['Претор', 40.97908, 21.06318, 30], ['Отешево', 40.98960, 20.91521, 30], ['Стење', 40.93982, 20.91170, 30],
      ['Коњско', 40.91093, 20.98735, 30], ['Курбиново', 40.98562, 21.06880, 30], ['Царев Двор', 41.04301, 21.00709, 30],
      ['Езерани', 41.02866, 21.02191, 30], ['Асамати', 40.98628, 21.05107, 30], ['Наколец', 40.89551, 21.11015, 30],
      ['Галичица', 40.97000, 20.86500, 150], ['Баба', 40.98000, 21.13000, 150],
      ['Преспанско Езеро', 40.92000, 21.02000, 0], ['Мала Преспа', 40.76000, 21.07000, 0],
    ],
    labels: [
      ['Плоштад', 41.09001, 21.01292, 12, 'square'],
      ['Ресенски сарај', 41.08813, 21.01590, 24, 'saraj'],
      ['Голем Град', 40.86950, 20.98900, 30, 'gpetar'],
      ['Св. Ѓорѓи, Курбиново', 40.98603, 21.08516, 14, 'kurbinovo'],
      ['Езерани', 41.02866, 21.02191, 10],
      ['Св. Ахил', 40.78815, 21.07934, 14, 'achilleios'],
    ],
    route: [
      ['Ресен', 41.09001, 21.01292, 70, 'square'],
      ['Ресенски сарај', 41.08813, 21.01590, 60, 'saraj'],
      ['Езерани', 41.02866, 21.02191, 50],
      ['Курбиново', 40.98603, 21.08516, 70, 'kurbinovo'],
      ['Претор', 40.97908, 21.06318, 50],
      ['Голем Град', 40.86950, 20.98900, 60, 'gpetar'],
      ['Мала Преспа', 40.78815, 21.07934, 50, 'achilleios'],
      ['Љубојно', 40.89373, 21.13924, 70],
      ['Стење', 40.93982, 20.91170, 60],
      ['Отешево', 40.98960, 20.91521, 60],
      ['Ресен', 41.09001, 21.01292, 60, 'square'],
    ],
    spots: [
      ['rs.square', 'Ресен', 41.09001, 21.01292, 70, 'square'],
      ['rs.saraj', 'Ресенски сарај', 41.08813, 21.01590, 60, 'saraj'],
      ['rs.golemgrad', 'Голем Град', 40.86950, 20.98900, 300, 'gpetar'],
      ['rs.kurbinovo', 'Св. Ѓорѓи, Курбиново', 40.98603, 21.08516, 50, 'kurbinovo'],
      ['rs.lake', 'Преспанско Езеро', 40.97908, 21.06318, 200],
      ['rs.achil', 'Св. Ахил', 40.78815, 21.07934, 120, 'achilleios'],
    ],
    gliders: false,
    buses: false, // no red ЈСП buses: Skopje only
    terrainExag: 1, // true heights
    treeThin: { ll: [41.09005, 21.01306], near: 2500, far: 8000, min: 0.04, grow: 2.2 },
    sparseFar: 1500,
    walker: 'pejo',
    snowLabel: 'weather.baba',
    refillLabel: 'fire.refill.resen',
    bestRaceKey: 'skopje.bestRace.resen',
    banners: { fire: 'Преспа го спаси Ресен!', roll: 'Поздрав од Преспа!' },
  },
  negotino: {
    id: 'negotino', name: 'Неготино', code: '043', icon: './favicon-negotino.svg',
    files: { scene: './negotino.json', terrainBin: './negotino-terrain.bin', terrainJson: './negotino-terrain.json' },
    sceneBytes: 1.2e6,
    views: {
      center: { place: 'ngsquare', ll: [41.48431, 22.09079], d: 520, polar: 0.8, az: 0.1 },
      ngatanas: { place: 'ngatanas', ll: [41.48776, 22.09356], d: 110, polar: 0.98, az: -0.25 }, // from Партизанска, the bell tower on the left
      ngmanastir: { place: 'ngmanastir', ll: [41.49363, 22.10811], d: 150, polar: 0.98, az: 0.35 }, // the porch side, the bell tower behind
      ngtec: { ll: [41.45742, 22.16064], d: 900, polar: 1.22, az: 2.75 }, // the chimney from the Вардар to the north, all of it in view
      ngvardar: { ll: [41.51500, 22.12000], d: 2000, polar: 1.15, az: -2.5 }, // the Вардар's bends by Криволак, under the clouds
      // the map is 21.5 × 17.3 km, wider east–west: from the south
      overview: { ll: [41.51900, 22.19100], d: 27000, polar: 0.72, az: 0 },
    },
    districts: [
      ['Неготино', 41.48442, 22.09059], ['Тимјаник', 41.46835, 22.08219, 30], ['Дуброво', 41.47039, 22.14611, 30],
      ['Војшанци', 41.47562, 22.16525, 30], ['Бистренци', 41.44825, 22.20198, 30], ['Липа', 41.47867, 22.24618, 30],
      ['Брусник', 41.51168, 22.20617, 30], ['Калањево', 41.50540, 22.26466, 30], ['Пепелиште', 41.51894, 22.12836, 30],
      ['Криволак', 41.52728, 22.12140, 30], ['Вардар Чифлик', 41.54195, 22.11237, 30], ['Црвени Брегови', 41.53852, 22.08754, 30],
      ['Загорци', 41.54838, 22.30415, 30], ['Гарван', 41.55930, 22.28985, 30], ['Пиперово', 41.57478, 22.26899, 30],
      ['Лесковица', 41.59597, 22.24551, 30],
    ],
    labels: [
      ['Плоштад', 41.48431, 22.09079, 12, 'ngsquare'],
      ['Општина Неготино', 41.48357, 22.08901, 26, 'ngtownhall'],
      ['Дом на култура', 41.48445, 22.09117, 12, 'ngdom'],
      ['Св. Атанасиј Велики', 41.48776, 22.09356, 20, 'ngatanas'],
      ['Неготински манастир', 41.49363, 22.10811, 20, 'ngmanastir'],
      ['Спомен-костурница', 41.49066, 22.09903, 10, 'ngkosturnica'],
      ['Антигонеја', 41.50341, 22.10039, 8, 'ngantigona'],
      ['ЖС Неготино', 41.49770, 22.10448, 12, 'ngstation'],
      ['ТЕЦ Неготино', 41.45742, 22.16064, 135],
      ['Орлово Брдо', 41.57050, 22.13086, 20, 'orlovo'],
      ['Вардар', 41.50111, 22.12305, 6, undefined, 'river'],
    ],
    route: [
      ['Плоштад', 41.48431, 22.09079, 60, 'ngsquare'],
      ['Св. Атанасиј Велики', 41.48776, 22.09356, 50, 'ngatanas'],
      ['Неготински манастир', 41.49363, 22.10811, 50, 'ngmanastir'],
      ['Антигонеја', 41.50341, 22.10039, 50, 'ngantigona'],
      ['Пепелиште', 41.51894, 22.12836, 55],
      ['Вардар', 41.54035, 22.11734, 40],
      ['Орлово Брдо', 41.57050, 22.13086, 60, 'orlovo'],
      ['Пиперово', 41.57478, 22.26899, 60],
      ['Брусник', 41.51168, 22.20617, 60],
      ['Липа', 41.47867, 22.24618, 60],
      ['ТЕЦ Неготино', 41.46000, 22.16064, 90],
      ['Дуброво', 41.47039, 22.14611, 55],
      ['Тимјаник', 41.46835, 22.08219, 55],
      ['Плоштад', 41.48431, 22.09079, 60, 'ngsquare'],
    ],
    spots: [
      ['ng.town', 'Неготино', 41.48431, 22.09079, 70, 'ngsquare'],
      ['ng.atanas', 'Св. Атанасиј Велики', 41.48776, 22.09356, 40, 'ngatanas'],
      ['ng.manastir', 'Неготински манастир', 41.49363, 22.10811, 50, 'ngmanastir'],
      ['ng.antigona', 'Антигонеја', 41.50341, 22.10039, 120, 'ngantigona'],
      ['ng.tec', 'ТЕЦ Неготино', 41.45742, 22.16064, 250],
    ],
    gliders: false,
    buses: false, // no red ЈСП buses: Skopje only
    terrainExag: 1, // true heights
    treeThin: { ll: [41.48442, 22.09059], near: 3500, far: 9000, min: 0.1, grow: 1.7 },
    sparseFar: 1500,
    // Повардарие: vineyards and fields on the gentle land round the town and along the Вардар (the Тиквеш share)
    vineyards: 420,
    walker: 'suit', // the developer's walker, as on Кавадарци
    snowLabel: 'weather.hills',
    refillLabel: 'fire.refill',
    bestRaceKey: 'skopje.bestRace.negotino',
    banners: { fire: 'Неготино е спасено!', roll: 'Поздрав од Повардарие!' },
  },
  demirkapija: {
    id: 'demirkapija', name: 'Демир Капија', code: '043', icon: './favicon-demirkapija.svg',
    files: { scene: './demirkapija.json', terrainBin: './demirkapija-terrain.bin', terrainJson: './demirkapija-terrain.json' },
    sceneBytes: 1.9e6,
    views: {
      // the town at the mouth of the gorge with the wineries west of it, from the south
      center: { ll: [41.41000, 22.23700], d: 1500, polar: 0.86, az: 0.25 },
      dkpopova: { place: 'dkpopova', ll: [41.41063, 22.22630], d: 120, polar: 1.02, az: 0.75 }, // the tower and the arcade from the lawn
      dkvila: { place: 'dkvila', ll: [41.41424, 22.23290], d: 110, polar: 0.98, az: 0.35 }, // Вила Марија in its park, the peacocks
      dkmarija: { place: 'dkmarija', ll: [41.41431, 22.23325], d: 330, polar: 0.92, az: 0.6 }, // the royal winery: cellars, tanks, apartments, amphitheatre
      dkverdisso: { place: 'dkverdisso', ll: [41.41549, 22.22856], d: 130, polar: 1.0, az: 1.0 }, // the hotel and its pool from the lawn
      dkklisura: { ll: [41.39900, 22.26900], d: 2100, polar: 1.05, az: 0.75 }, // up the gorge from its south-east end toward the town
      dkkozuf: { place: 'dkski', ll: [41.17829, 22.20021], d: 1700, polar: 1.08, az: 0.2 }, // the ski centre under Зелен Брег
      overview: { ll: [41.29000, 22.19100], d: 27000, polar: 0.85, az: Math.PI }, // from the north: the vineyards, Кожуф behind
    },
    districts: [
      ['Демир Капија', 41.40871, 22.24186], ['Корешница', 41.43476, 22.23762, 30], ['Бесвица', 41.38390, 22.18309, 30],
      ['Чифлик', 41.39094, 22.22202, 30], ['Барово', 41.34462, 22.14040, 30], ['Бохула', 41.28778, 22.16108, 30],
      ['Чемерско', 41.29359, 22.14172, 30], ['Конопиште', 41.24800, 22.07624, 30], ['Радња', 41.27543, 22.21920, 30],
      ['Крњево', 41.30819, 22.12769, 30], ['Долна Бошава', 41.29472, 22.10620, 30], ['Горна Бошава', 41.28316, 22.10801, 30],
      ['Страгово', 41.32438, 22.10456, 30], ['Вешје', 41.38579, 22.13696, 30], ['Дрен', 41.36692, 22.24619, 30],
      ['Драчевица', 41.34998, 22.19655, 30], ['Кошарка', 41.40108, 22.31516, 30], ['Челевец', 41.42410, 22.27777, 30],
      ['Прждево', 41.42028, 22.16641, 30], ['Тремник', 41.43960, 22.15349, 30], ['Долни Дисан', 41.42910, 22.09518, 30],
      ['Горни Дисан', 41.39242, 22.10763, 30], ['Клисура', 41.38418, 22.29324, 30],
      ['Демиркаписка Клисура', 41.39800, 22.27400, 120], ['Кожуф', 41.15500, 22.19500, 200],
    ],
    labels: [
      ['Попова Кула', 41.41063, 22.22630, 26, 'dkpopova'],
      ['Хотел Вердисо', 41.41549, 22.22856, 16, 'dkverdisso'],
      ['Кралска винарија Кралица Марија', 41.41431, 22.23325, 18, 'dkmarija'],
      ['Вила Марија', 41.41424, 22.23290, 16, 'dkvila'],
      ['Амфитеатар', 41.41377, 22.23439, 8, 'dkamfi'],
      ['Винарија Грков', 41.31542, 22.12812, 14, 'dkgrkov'],
      ['Музеј на виното', 41.40865, 22.24467, 12, 'dkmuzej'],
      ['Успение на Пресвета Богородица', 41.40920, 22.23675, 14, 'dkcrkva'],
      ['Железничка станица', 41.40933, 22.24462, 10, 'dkstanica'],
      ['Демиркаписки Прозори', 41.41053, 22.26094, 30, 'dkprozori'],
      ['Ски центар Кожуф', 41.17829, 22.20021, 20, 'dkski'],
      ['Зелен Брег', 41.16198, 22.20555, 12],
      ['Порта', 41.15557, 22.17086, 12, 'dkporta'],
      ['Дудица', 41.12611, 22.14406, 12, 'dkdudica'],
      ['Св. Ѓорѓи', 41.33910, 22.25456, 12],
      ['Моклишко Езеро', 41.36612, 22.06163, 6],
      ['Вардар', 41.41700, 22.21500, 6, undefined, 'river'],
      ['Бошава', 41.31655, 22.16328, 6, undefined, 'river'],
    ],
    // the wine road: from Попова Кула past the hotel and the royal winery, through the town, down the gorge and back
    // over the vineyards of the Бошава valley and Крњево
    route: [
      ['Попова Кула', 41.41063, 22.22630, 60, 'dkpopova'],
      ['Хотел Вердисо', 41.41549, 22.22856, 50, 'dkverdisso'],
      ['Вила Марија', 41.41424, 22.23290, 50, 'dkvila'],
      ['Демир Капија', 41.40890, 22.24450, 60],
      ['Демиркаписки Прозори', 41.41053, 22.26094, 70, 'dkprozori'],
      ['Демиркаписка Клисура', 41.39400, 22.27800, 60],
      ['Клисура', 41.38418, 22.29324, 60],
      ['Дрен', 41.36692, 22.24619, 70],
      ['Драчевица', 41.34998, 22.19655, 70],
      ['Винарија Грков', 41.31542, 22.12812, 60, 'dkgrkov'],
      ['Барово', 41.34462, 22.14040, 70],
      ['Бесвица', 41.38390, 22.18309, 60],
      ['Кралица Марија', 41.41377, 22.23439, 50, 'dkamfi'],
    ],
    spots: [
      ['dk.town', 'Демир Капија', 41.40890, 22.24450, 70],
      ['dk.popova', 'Попова Кула', 41.41063, 22.22630, 60, 'dkpopova'],
      ['dk.marija', 'Кралица Марија', 41.41431, 22.23325, 90, 'dkmarija'],
      ['dk.vila', 'Вила Марија', 41.41424, 22.23290, 40, 'dkvila'],
      ['dk.verdisso', 'Хотел Вердисо', 41.41549, 22.22856, 50, 'dkverdisso'],
      ['dk.muzej', 'Музеј на виното', 41.40865, 22.24467, 30, 'dkmuzej'],
      ['dk.grkov', 'Винарија Грков', 41.31542, 22.12812, 60, 'dkgrkov'],
      ['dk.klisura', 'Демиркаписка Клисура', 41.41023, 22.25282, 120],
      ['dk.kozuf', 'Ски центар Кожуф', 41.17829, 22.20021, 150, 'dkski'],
    ],
    gliders: false,
    buses: false, // no red ЈСП buses: Skopje only
    terrainExag: 1, // true heights
    treeThin: { ll: [41.40871, 22.24186], near: 3000, far: 9000, min: 0.06, grow: 2 },
    sparseFar: 1500, // most of the map is the bare and wooded slopes of Кожуф
    // the Демир Капија vineyards: on the gentle slopes round the town and in the Бошава valley, almost all vines
    vineyards: 650,
    vineShare: 0.8,
    walker: 'pejo',
    snowLabel: 'weather.kozuf',
    refillLabel: 'fire.refill.tetovo', // „Наполни вода од Вардар“
    bestRaceKey: 'skopje.bestRace.demirkapija',
    banners: { fire: 'Вардар ја спаси Демир Капија!', roll: 'На здравје од Демир Капија!' },
  },
};

/** The city named in the address (`?city=`), else Skopje. */
export function cityFromUrl(): CityId {
  const q = new URLSearchParams(location.search).get('city')?.toLowerCase();
  return isCityId(q) ? q : DEFAULT_CITY;
}

/** The address for a city: `?city=` is left out for the default one; other parameters (`?lang=`) stay. */
export function urlForCity(id: CityId): string {
  const u = new URL(location.href);
  if (id === DEFAULT_CITY) u.searchParams.delete('city'); else u.searchParams.set('city', id);
  u.hash = '';
  return u.pathname + u.search;
}
