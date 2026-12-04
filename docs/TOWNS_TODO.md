# Towns to do

**Finished: 16 maps, all on the site** (v16.0.0, 2026-11-23; 02 Матка and 046 Вевчани added in it): 091 Скопје, 043 Кавадарци, 097 Битола,
096 Охрид (with Струга), 098 Прилеп, 048 Крушево, 042 Ростуше (with Дебар and Маврово),
033 Македонска Каменица (with Саса), 034 Дојран, 02 Батинци, 033 Берово (with Пехчево), 094 Тетово (with Гостивар),
045 Македонски Брод, 047 Ресен, 02 Матка, 046 Вевчани. **Released in v32.0.0 (2026-11-24), 23 maps in all:** 0903 Кочани,
047 Меџитлија, 031 Кратово (developer Бранко Славков), 092 Штип and 0902 Струмица (developer Калина Јовановска), 043 Неготино
and 043 Демир Капија (developer Ристе Самарџиев). **Built since, not released:** 046 Голо Брдо (2026-11-25, on `develop`), 034 Валандово (2026-11-26, branch
`city-valandovo`, developer Филип Калковалиев), 033 Виница (2026-11-28, branch `claude/city-vinica-3fcf8e`),
042 Кораб (2026-11-28, branch `claude/city-korab-3dbf80`; badge and name unconfirmed), 032 Пробиштип (2026-11-28, branch
`claude/city-probistip-e002cd`), 034 Гевгелија, Богданци (2026-11-28, branch `claude/city-gevgelija-bbf1a8`), 031 Крива Паланка
(2026-11-28, branch `claude/city-krivapalanka-10d12c`), 032 Свети Николе (2026-12-04, on `develop`), 046 Славна Дебарца (2026-12-04, on `develop`), 033 Делчево (2026-12-04, on `develop`), 047 Демир Хисар (2026-12-04, on `develop`), 032 Радовиш (2026-12-04, on `develop`), 047 Новаци (2026-12-04, on `develop`), 02 Скопска Црна Гора (2026-12-04, on `develop`), 034 Ново Село (2026-12-04, on `develop`), 043 Стоби (2026-12-04, on `develop`), 095 Кичево (2026-12-04, on `develop`), 048 Мариово (2026-12-04, on `develop`), 093 Велес (2026-12-04, on `develop`), 0901 Куманово (2026-12-04, on `develop`).
Details in the first table below.

![Map extents: done (solid, ✓) and to do (dashed)](towns-map.png)

The map is drawn by [scripts/towns-map.html](../scripts/towns-map.html) (d3 from a CDN). The zones themselves are
[src/zones.ts](../src/zones.ts), one list with the app's country view: move a town from `PLANNED` to `EXISTING` (and
add it to `CITY_OF`) when it is built; `CUTS` holds the corners a planned map leaves out where a neighbour already
is, `SHAPES` the full outline of a map that is not a rectangle with cut corners, `LABEL_AT` where a name goes when
the box's middle is not on the map; the line under the map lists overlaps. The page imports that file, so it only
opens through the dev server. With `npm run dev` running:

```bash
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=2 --window-size=1640,1330 --virtual-time-budget=8000 --screenshot=docs/towns-map.png http://localhost:5173/scripts/towns-map.html
```

**To do: 20 new maps, 0 of them left** (Кочани, Меџитлија, Кратово, Штип, Струмица, Неготино, Демир Капија, Голо Брдо, Валандово, Виница, Кораб, Пробиштип, Гевгелија and Крива Паланка, Свети Николе, Славна Дебарца, Делчево, Демир Хисар, Радовиш, Новаци, Скопска Црна Гора, Ново Село, Стоби, Кичево, Мариово, Велес, Куманово built since; 43 maps finished on 2026-12-04), all edge to edge, no overlaps, the whole country covered. Largest first (km², official
towns on it):

| Map | ~km² | Towns | | Map | ~km² | Towns |
|---|---|---|---|---|---|---|
| ~~Куманово~~ built | 1620 | Куманово | | ~~Струмица~~ built | 690 | Струмица |
| ~~Велес~~ built | 1540 | Велес | | ~~Славна Дебарца~~ built | 630 | — |
| ~~Мариово*~~ built | 1460 | — | | ~~Свети Николе~~ built | 580 | Свети Николе |
| ~~Кичево~~ built | 1160 | Кичево | | ~~Крива Паланка~~ built | 570 | Крива Паланка |
| ~~Стоби*~~ built | 1150 | — | | ~~Гевгелија~~ built | 510 | Гевгелија, Богданци |
| ~~Ново Село*~~ built | 1060 | — | | ~~Валандово~~ built | 410 | Валандово |
| ~~Скопска Црна Гора*~~ built | 1010 | — | | ~~Пробиштип~~ built | 380 | Пробиштип |
| ~~Новаци*~~ built | 970 | — | | ~~Неготино~~ built | 370 | Неготино |
| ~~Радовиш~~ built | 900 | Радовиш | | ~~Кораб*~~ built | 370 | — |
| ~~Штип~~ built | 820 | Штип | | ~~Виница~~ built | 340 | Виница |
| ~~Демир Капија~~ built | 820 | Демир Капија | | ~~Голо Брдо*~~ built | 280 | — |
| ~~Демир Хисар~~ built | 810 | Демир Хисар | | ~~Меџитлија*~~ built | 300 | — |
| ~~Делчево~~ built | 770 | Делчево | | ~~Кочани~~ built | 190 | Кочани |
| ~~Кратово~~ built | 790 | Кратово | | | | |

\* working names. Only Гевгелија holds two towns now (Богданци is next to it). For comparison, the largest finished
maps are Брод and Ресен (about 1320 km² each); areas include the parts across the borders.

**Cut corners.** Where two maps would overlap, the newer map leaves the corner out (an outline with 90° corners).
In the app a map is still one rectangle (download tiles, terrain grid, chunks): when such a map is built, its
terrain stays the full rectangle and every OSM feature in the cut rectangles is cut away (`cut` in a city's entry
in `scripts/config.ts`, `cutOsm()` in `scripts/osm.ts`, used by `prepare.ts` and `terrain.ts`; first used by Матка:
points and buildings with a corner inside are dropped, roads and rivers split at the edge, areas clipped; download
tiles wholly inside a cut are skipped), so the corner shows bare relief, as outside a map. The cuts so far:
Славна Дебарца (Охрид's corner), Мариово (Кавадарци's), Вевчани (all of Охрид's
map: Вевчани is an L around its north-west; built: Охрид's map and the stepped border edge cut), Делчево (Берово's and Радовиш's), Радовиш (Делчево's), Кратово (Крива Паланка's), Новаци (Меџитлија's south-east strip, 40.85–40.955 N, 21.40–21.47 E).
Гевгелија (Дојран's). Велес, Матка (built: Скопје's and Брод's corners cut), Кичево, Демир Хисар, Стоби, Скопска Црна Гора, Крива Паланка, Делчево, Мариово, Вевчани, Кораб,
Куманово and Ново Село are not rectangles with one corner cut but outlines that go around several maps
(`shapes` in the plan page); in the app they would be their bounding rectangle with those maps cut out.

Planned with the owner on 2026-11-21 and redrawn on 2026-11-23, when every part of the country got a map and the
widened Скопје was given up for the Матка map. The order to build them is below (quick wins first). How to build one:
[ADDING_A_CITY.md](ADDING_A_CITY.md).

Coordinates are approximate, written from memory while planning: **check every point in OSM before
drawing a bbox**. Badge codes: the plan is in "Badge codes" below (old codes first); the owner confirms
each one when its map is started.

## Badge codes: old codes first (plan of 2026-11-23, to be checked by the owner)

The badge shows a phone code. **Old codes first:** the town that owned an old (Yugoslav-era) code gets it; every
other map in that old group gets its town's new code (today's area code); where that new code is also taken, the
maps share it or the owner picks a third number. 43 maps do not fit into 11 old and 12 new codes, so some codes
are shared. Within a shared group the owner may give a free number to the map whose town never had a code of
its own.

**Old codes** (the owner's list, 2026-11-23): 091 Скопје · 0901 Куманово, Кратово, Крива Паланка · 092 Штип,
Пробиштип, Свети Николе · 0902 Струмица, Валандово, Радовиш · 0903 Кочани, Виница, Делчево, Берово, Пехчево ·
093 Т. Велес, Кавадарци, Гевгелија, Дојран · 094 Тетово, Гостивар, Маврово · 095 Кичево, Македонски Брод,
Неготино (?) · 096 Охрид, Струга, Ресен, Дебар · 097 Битола, Демир Хисар · 098 Прилеп, Крушево.

**New codes** ([Wikipedia](https://mk.wikipedia.org/wiki/Повикувачки_броеви_во_Македонија)): 02 Скопје,
Арачиново, Чучер-Сандево, Илинден, Петровец, Сопиште, Студеничани, Зелениково · 031 Куманово, Липково, Кратово,
Крива Паланка, Ранковце, Старо Нагоричане · 032 Штип, Пробиштип, Радовиш, Свети Николе, Конче, Карбинци, Лозово ·
033 Кочани, Делчево, Берово, Пехчево, Виница, Македонска Каменица, Зрновци, Чешиново-Облешево · 034 Струмица,
Валандово, Василево, Босилово, Ново Село, Дојран, Богданци, Гевгелија · 042 Гостивар, Врапчиште, Маврово и
Ростуше · 043 Велес, Кавадарци, Неготино, Демир Капија, Чашка, Градско, Росоман · 044 Тетово, Јегуновце,
Боговиње, Брвеница, Теарце, Желино · 045 Кичево, Македонски Брод, Пласница · 046 Охрид, Струга, Вевчани, Дебрца,
Дебар, Центар Жупа · 047 Битола, Ресен, Новаци, Могила, Демир Хисар · 048 Прилеп, Крушево, Кривогаштани, Долнени.

| Map | Old | New | Badge (plan) | Note |
|---|---|---|---|---|
| Скопје ✓ | **091** | 02 | **091** | as now |
| Матка ✓ | 091 | 02 | 02 | as now; shares 02 |
| Батинци ✓ | 091 | 02 | 02 | as now; shares 02 |
| Скопска Црна Гора | 091 | 02 | 02 | shares 02 |
| Куманово ✓ | **0901** | 031 | **0901** |; built 2026-12-04 |
| Кратово ✓ | 0901 | 031 | 031 | shares 031; built 2026-11-24 |
| Крива Паланка ✓ | 0901 | 031 | 031 | shares 031; built 2026-11-28 |
| Штип ✓ | **092** | 032 | **092** | built 2026-11-24 |
| Пробиштип ✓ | 092 | 032 | 032 | shares 032; built 2026-11-28 |
| Свети Николе ✓ | 092 | 032 | 032 | shares 032; built 2026-12-04 |
| Радовиш ✓ | 0902 | 032 | 032 | shares 032; built 2026-12-04 |
| Струмица ✓ | **0902** | 034 | **0902** | built 2026-11-24 |
| Валандово | 0902 | 034 | 034 | shares 034 |
| Ново Село | 0902 | 034 | 034 | shares 034 |
| Кочани ✓ | **0903** | 033 | **0903** | built 2026-11-24 |
| Каменица ✓ | 0903 | 033 | 033 | as now; shares 033 |
| Берово, Пехчево ✓ | 0903 | 033 | 033 | as now; shares 033 |
| Виница ✓ | 0903 | 033 | 033 | shares 033; built 2026-11-28 |
| Делчево ✓ | 0903 | 033 | 033 | shares 033; built 2026-12-04 |
| Велес ✓ | **093** | 043 | **093** |; built 2026-12-04 |
| Кавадарци ✓ | 093 | 043 | 043 | as now; shares 043 |
| Демир Капија ✓ | 093 / 095 | 043 | 043 | shares 043; not on the old list; built 2026-11-24 |
| Стоби | 093 | 043 | 043 | shares 043 |
| Неготино ✓ | 095 (?) | 043 | 043 | shares 043; built 2026-11-24 |
| Дојран ✓ | 093 | 034 | 034 | as now; shares 034 |
| Гевгелија, Богданци ✓ | 093 | 034 | 034 | shares 034; built 2026-11-28 |
| Тетово, Гостивар ✓ | **094** | 044 / 042 | **094** | as now |
| Ростуше, Дебар, Маврово ✓ | 094 / 096 | 042 / 046 | 042 | as now |
| Кораб ✓ | 094 / 096 | 042 / 046 | 042 | shares 042 with Ростуше; built 2026-11-28 (code and name unconfirmed, chosen during the unattended build: Горна Река's villages are in Маврово и Ростуше, 042) |
| Кичево ✓ | **095** | 045 | **095** |; built 2026-12-04 |
| Брод ✓ | 095 | 045 | 045 | as now |
| Охрид, Струга ✓ | **096** | 046 | **096** | as now |
| Ресен ✓ | 096 | 047 | 047 | as now; shares 047 |
| Вевчани ✓ | 096 | 046 | 046 | as now; shares 046 |
| Славна Дебарца ✓ | 096 | 046 | 046 | shares 046; built 2026-12-04 |
| Голо Брдо ✓ | 096 | 046 | 046 | shares 046; built 2026-11-25 (code and name unconfirmed, chosen during the unattended build) |
| Битола ✓ | **097** | 047 | **097** | as now |
| Демир Хисар ✓ | 097 | 047 | 047 | shares 047; built 2026-12-04 |
| Новаци ✓ | 097 | 047 | 047 | shares 047; built 2026-12-04 |
| Меџитлија ✓ | 097 | 047 | 047 | shares 047; built 2026-11-24 |
| Прилеп ✓ | **098** | 048 | **098** | changed 2026-11-23 (was 048) |
| Крушево ✓ | 098 | 048 | **048** | changed 2026-11-23 (was 098) |
| Мариово | 098 | 048 | 048 | shares 048 |

**Shared codes:** 02 Матка, Батинци, Скопска Црна Гора · 031 Кратово, Крива Паланка · 032 Пробиштип, Свети Николе,
Радовиш · 033 Каменица, Берово, Виница, Делчево · 034 Дојран, Гевгелија, Валандово, Ново Село · 043 Кавадарци,
Неготино, Демир Капија, Стоби · 046 Вевчани, Славна Дебарца, Голо Брдо · 042 Ростуше, Кораб · 047 Ресен, Демир Хисар,
Новаци, Меџитлија · 048 Крушево, Мариово. Codes of one map only: the 11 old codes, 045 Брод.

**Maps on more than one code** (the badge follows the main town): Ростуше, Дебар, Маврово (Маврово 094 / Дебар
096; new: 042 / 046 with Центар Жупа); Мариово (mostly Прилеп's 098, parts of Кавадарци's 093 and Битола's 097);
Демир Хисар (097, Кривогаштани 098 / 048 since the Пелагонија split); Кичево (095, the strip round Крушево 098);
Стоби (093, Долнени's north edge 098); Демир Капија (093 / 095); Кораб (094 / 096). New codes only: Велес (043
with Петровец, Илинден, Зелениково 02 and Лозово 032), Куманово (031 with Арачиново 02), Штип (032 with
Чешиново-Облешево 033), Струмица (034 with Конче 032), Матка (02 with Желино 044 at its west edge).
Municipality seats placed on the maps from memory: check them.

**To check (owner):** Неготино 095 (next to Кавадарци's 093 it looks like a typo); the maps the old list does not
name were given their area town's code (Каменица, Батинци, Матка, Скопска Црна Гора, Ново Село, Демир Капија,
Стоби, Новаци, Меџитлија, Славна Дебарца, Голо Брдо, Мариово, Богданци). Прилеп 098 / Крушево 048 are on the site
(2026-11-23). A new map takes its code from this table (`code` in `CITIES`).

## Build order: quick wins first

Decided with the owner on 2026-11-23: the smallest maps first, so a new map reaches the site often. Area is the
main cost of a map (terrain, download, build time); the order can still change when a map's data turns out
bigger than its area suggests (dense villages: Тетово is 1100 km² and 16 MB). Ties keep the map with a town first.

| # | Map | ~km² | Towns | Section |
|---|---|---|---|---|
| 1 | ~~Кочани~~ built (2026-11-24, branch `city-kocani`) | 190 | Кочани | 23 |
| 2 | ~~Меџитлија*~~ built (2026-11-24, branch `city-medzitlija`) | 300 | — | 17 |
| 3 | ~~Голо Брдо*~~ built (2026-11-25, on `develop`) | 280 | — | 19 |
| 4 | ~~Виница~~ built (2026-11-28, branch `claude/city-vinica-3fcf8e`) | 340 | Виница | 32 |
| 5 | ~~Неготино~~ built (2026-11-24, branch `negotino`) | 370 | Неготино | 5 |
| 6 | ~~Кораб*~~ built (2026-11-28, branch `claude/city-korab-3dbf80`) | 370 | — | 18 |
| 7 | ~~Пробиштип~~ built (2026-11-28, branch `claude/city-probistip-e002cd`) | 380 | Пробиштип | 28 |
| 8 | ~~Валандово~~ built (2026-11-26, branch `city-valandovo`) | 410 | Валандово | 29 |
| 9 | ~~Матка*~~ built (2026-11-23, out of order) | 500 | — | 20 |
| 10 | ~~Гевгелија~~ built (2026-11-28, branch `claude/city-gevgelija-bbf1a8`) | 510 | Гевгелија, Богданци | 30 |
| 11 | ~~Крива Паланка~~ built (2026-11-28, branch `claude/city-krivapalanka-10d12c`) | 570 | Крива Паланка | 26 |
| 12 | ~~Свети Николе~~ built (2026-12-04, on `develop`) | 580 | Свети Николе | 22 |
| 13 | ~~Славна Дебарца~~ built (2026-12-04, on `develop`) | 630 | — | 27 |
| 14 | ~~Струмица~~ built (2026-11-24) | 690 | Струмица | 4 |
| 15 | ~~Вевчани~~ built (2026-11-23, out of order) | 690 | — | 12 |
| 16 | ~~Кратово~~ built (2026-11-24, branch `city-kratovo`, out of order) | 790 | Кратово | 2 |
| 17 | ~~Делчево~~ built (2026-12-04, on `develop`) | 770 | Делчево | 13 |
| 18 | ~~Демир Хисар~~ built (2026-12-04, on `develop`) | 810 | Демир Хисар | 11 |
| 19 | ~~Штип~~ built (2026-11-24, out of order) | 820 | Штип | 3 |
| 20 | ~~Демир Капија~~ built (2026-11-24, branch `demirkapija`, out of order) | 820 | Демир Капија | 31 |
| 21 | ~~Радовиш~~ built (2026-12-04, on `develop`) | 900 | Радовиш | 24 |
| 22 | ~~Новаци*~~ built (2026-12-04, on `develop`) | 970 | — | 34 |
| 23 | ~~Скопска Црна Гора*~~ built (2026-12-04, on `develop`) | 1010 | — | 33 |
| 24 | ~~Ново Село*~~ built (2026-12-04, on `develop`) | 1060 | — | 14 |
| 25 | ~~Стоби*~~ built (2026-12-04, on `develop`) | 1150 | — | 25 |
| 26 | ~~Кичево~~ built (2026-12-04, on `develop`) | 1160 | Кичево | 10 |
| 27 | ~~Мариово*~~ built (2026-12-04, on `develop`) | 1460 | — | 16 |
| 28 | ~~Велес~~ built (2026-12-04, on `develop`) | 1540 | Велес | 15 |
| 29 | ~~Куманово~~ built (2026-12-04, on `develop`) | 1620 | Куманово | 6 |

\* working names. Next to build: the first row not struck through (none left: every planned map is built, 2026-12-04). The country view's
„Наскоро“ list (click the Македонија card) shows the planned maps in this order, sorted by the area of their zones in
`src/zones.ts`.

**Data downloaded ahead** (2026-11-28, not in git): every planned map's raw OSM file (`data/<id>_raw.json`, from the
Geofabrik extracts with `pbf2overpass.py` on the zone's box; ids `svetinikole`, `debarca`, `delcevo`, `demirhisar`, `radovis`,
`novaci`, `crnagora`, `novoselo`, `stobi`, `kicevo`, `mariovo`, `veles`, `kumanovo`, the five working names provisional),
`data/greece.osm.pbf`, and the z15 terrain tiles of every zone in `data/terrarium`. A worker uses the raw file when its
bbox and cuts match the zone, otherwise rebuilds it (NOTES.md item 58).

## Finished (43 maps: 23 on the site, 20 on `develop` not released yet)

| Map | Also on it | `?city=` | bbox (s, w, n, e) |
|---|---|---|---|
| 091 Скопје | — | — | 41.955, 21.33, 42.055, 21.525 |
| 043 Кавадарци | Тиквешко Езеро | `kavadarci` | 41.25, 21.85, 41.462, 22.062 |
| 097 Битола | Хераклеа | `bitola` | 40.955, 21.165, 41.085, 21.40 |
| 096 Охрид | Струга, the whole lake | `ohrid` | 40.885, 20.615, 41.205, 20.845 |
| 098 Прилеп | Маркови Кули, Трескавец | `prilep` | 41.31, 21.49, 41.41, 21.63 |
| 048 Крушево | — | `krusevo` | 41.33, 21.19, 41.405, 21.31 |
| 042 Ростуше | Бигорски, Дебар, Маврово | `rostuse` | 41.39, 20.49, 41.725, 20.815 |
| 033 Македонска Каменица | Саса, Калиманци | `kamenica` | 41.945, 22.495, 42.125, 22.71 |
| 034 Дојран | the whole lake | `dojran` | 41.15, 22.66, 41.27, 22.82 |
| 02 Батинци | Марков манастир | `batinci` | 41.875, 21.385, 41.955, 21.545 |
| 033 Берово | Пехчево, Беровско Езеро | `berovo` | 41.65, 22.82, 41.778, 22.94 |
| 094 Тетово | Гостивар, Вруток, Шар Планина | `tetovo` | 41.725, 20.72, 42.075, 21.06 |
| 045 Македонски Брод | Козјак, Света Петка, Зрзе, Солунска Глава | `brod` | 41.45, 21.12, 41.926, 21.42 |
| 047 Ресен | the whole of Преспа, Голем Град, Мала Преспа | `resen` | 40.685, 20.845, 41.13, 21.165 |
| 02 Матка | Св. Андреја, Св. Никола Шишевски, Сарај, Сува Гора | `matka` | 41.725, 21.06, 42.075, 21.385 (Скопје's and Брод's corners cut) |
| 046 Вевчани | Лабуништа, Подгорци, Белица, Јабланица, Глобочица | `vevcani` | 41.035, 20.47, 41.39, 20.815 (Охрид's map and the steps past the border cut) |
| 046 Голо Брдо (not released yet) | Пешкопија, Макелари, Острени (Albania) | `golobrdo` | 41.39, 20.40, 41.725, 20.49 |
| 034 Валандово (not released yet) | Јосифово, Пиперево, Миравско Езеро | `valandovo` | 41.25, 22.32, 41.38, 22.66 |
| 033 Виница (not released yet) | Блатец, Истибања, Виничко Кале, Пекљани | `vinica` | 41.80, 22.46, 41.945, 22.71 |
| 042 Кораб (not released yet) | Голем Кораб, Корабски водопад, Горна Река (Жужње, Нистрово, Бродец), Шар Планина | `korab` | 41.725, 20.49, 41.925, 20.72 (the steps past the border cut) |
| 032 Пробиштип (not released yet) | Злетово, Лесновски манастир, Кочанско Езеро, Пониква | `probistip` | 41.945, 22.062, 42.04, 22.495 |
| 034 Гевгелија, Богданци (not released yet) | Негорци, Негорски Бањи, Богородица, the Богданци wind farm, the Вардар to the border | `gevgelija` | 41.10, 22.32, 41.25, 22.75 (Дојран's map cut out of the south-east corner) |
| 031 Крива Паланка (not released yet) | Осоговски манастир, the old bazaar, the Крива Река to Деве Баир, Руен, Голеш | `krivapalanka` | 42.125, 22.25, 42.38, 22.60 (the n edge stepping down along the border, five cut rectangles) |
| 032 Свети Николе (not released yet) | Овче Поле, Ерџелија, Амзабегово, Езеро Мавровица, Билазора | `svetinikole` | 41.80, 21.75, 42.00, 22.062 |
| 046 Славна Дебарца (not released yet) | Белчишта, Белчишко Блато, Слатинско Езеро, Смилево, the Сатеска | `debarca` | 41.13, 20.815, 41.36, 21.12 (Охрид's north-east corner cut) |
| 033 Делчево (not released yet) | Звегор, Габрово, Разловци, Лошана, Голак, Малешевски Планини | `delcevo` | 41.65, 22.71, 42.10, 23.045 (an L: Берово's and Радовиш's corner cut, the e edge stepping along the Bulgarian border) |
| 047 Демир Хисар (not released yet) | Слепче, Стрежевско Езеро, Могила, Кривогаштани, the Црна's upper valley, the east edge of Пелагонија | `demirhisar` | 41.085, 21.12, 41.45, 21.49 (an outline: Ресен's corner, Крушево's map, the planned Стоби and Новаци cut) |
| 032 Радовиш (not released yet) | Радовишко Поле, Бучим and Тополничко Езеро, Плачковица with Лисец, Смиланци | `radovis` | 41.60, 22.32, 41.80, 22.82 (Делчево's corner cut) |
| 047 Новаци (not released yet) | Добромири, Паралово, Бач, ТЕЦ Битола (its chimneys hand-built), Суводолско Езеро, the Црна, the slopes past the Greek border | `novaci` | 40.85, 21.40, 41.31, 21.63 (Меџитлија's south-east strip cut) |
| 02 Скопска Црна Гора (not released yet) | Кучевиште, Чучер-Сандево, Бањане and their monasteries, Танушевци, Блаце and the Лепенец, Вратница, Теарце, Шар from Љуботен to Пескови | `crnagora` | 42.055, 20.72, 42.30, 21.525 (Тетово's and Матка's maps cut in the south, the n edge stepping along the Kosovo border) |
| 034 Ново Село (not released yet) | Босилово and the east of Струмичко Поле, the Смолари, Колешино and Габрово waterfalls, Беласица to Тумба, the Roman baths at Банско, Сушички манастир, Огражден's south slopes, Езеро Турија | `novoselo` | 41.27, 22.66, 41.65, 23.02 (Радовиш's corner cut, the e and se edges stepping along the border) |
| 043 Стоби (not released yet) | Градско and Стоби's ruins at the Црна's mouth, Росоман and northern Тиквеш, the Вардар, Присадски and Никодински манастир, Небрегово (Блаже Конески's house), Азот to Ќавено | `stobi` | 41.41, 21.42, 41.62, 22.062 (Кавадарци's corner cut) |
| 095 Кичево (not released yet) | Китино Кале and the clock tower, Пречиста monastery, Другово, Зајас, Србица, Осломејско Езеро, the Треска's upper valley, Сува Гора to Добра Вода, Брезово, Житоше | `kicevo` | 41.33, 20.815, 41.725, 21.31 (an outline: Брод's, Крушево's and Славна Дебарца's maps cut) |
| 048 Мариово (not released yet) | Витолиште, Манастир, Старавина, Скочивир and the other villages, the Црна's gorge, Мариово's monasteries, Маркови Кули above Крушевица, Ниџе to Кајмакчалан | `mariovo` | 40.85, 21.63, 41.41, 22.062 (an outline: Кавадарци's map cut, the s edge stepping along the Greek border) |
| 093 Велес (not released yet) | the Вардар through the town, Св. Пантелејмон, the clock tower, Езеро Младост, Чашка and Езеро Лисиче under Јакупица, Маркови Кули, Катланово, Петровец and Скопје's airport, Лозово | `veles` | 41.62, 21.42, 42.00, 22.062 (an outline: Батинци's, Скопје's, Матка's and Свети Николе's maps cut) |
| 0901 Куманово (not released yet) | the town with Градски Плоштад, Св. Никола, the clock tower and the Спомен-костурница, Зебрњак, Старо Нагоричане and Св. Ѓорѓи, Кокино, Липково with Езеро Глажња and Липковско Езеро, Матејче, Копљача | `kumanovo` | 42.00, 21.525, 42.36, 22.062 (Кратово's map cut, the n edge stepping along the Serbian and Kosovo border) |

## Planned maps

### 1. 094 Тетово — built (v14.0.0)

- **Built** with n moved to 42.075 (Лешочки манастир at 42.067 N). Not done from the plan below: the ski lifts
  (aerialways), Арабати Баба Теќе as a model, the LinkedIn developer (the default link for now).

- **On it:** Тетово, Гостивар, Вруток, Шар Планина (Попова Шапка, Титов Врв).
- **Code:** **094** (decided). `?city=tetovo`, released in v14.0.1.
- **Extent:** **edge to edge with Ростуше** (decided): s = 41.725 (Rostuše's n). Draft: s 41.725,
  w ~20.72, n ~42.06, e ~21.06 (about 37 × 28 km), 20 m cells, `smooth: 1` (as Rostuše).
  Љуботен (42.19 N) is left out.
- **Landmarks:** Шарена џамија (painted façade), Арабати баба теке, Тетовско кале, Лешочки манастир;
  Гостивар's clock tower; the source of the Вардар at Вруток (springs, pools), ХЕЦ Вруток;
  Попова Шапка (ski lifts, hotels), Титов Врв, glacial lakes (Боговињско Езеро, `waterLevels`).
- **Per city:** `snowLabel` „снег на Шар“; the Шарпланинец companion is at home here; refill at the Вардар
  source and the glacial lakes; banners e.g. „Шар Планина го спаси Тетово!“ / „Поздрав од Полог!“.
- **Data:** ski lifts need aerialways (Skopje's gondola is a separate download, `data/aerialway.json`);
  Overture outlines for the Полог villages.
- **Open:** landmark priorities, the developer for the LinkedIn button.

### 2. 031 Кратово ✓ built (2026-11-24, branch `city-kratovo`, released in v32.0.0; NOTES.md item 46; developer Бранко Славков)

- **Built:** 42.04–42.36 N, **22.045**–22.495 E, Крива Паланка's corner (42.125–42.36 N, 22.25–22.495 E) cut. The plan's w edge
  (22.062) left the Камени Кукли of Куклица (42.105 N, 22.055 E) 600 m outside: widened to 22.045, Куманово's planned outline
  moved there (`SHAPES` in `src/zones.ts`: e edge 22.045 from 42.04 N up). The border in OSM runs at 42.30–42.36 N here: the n
  edge stays 42.36 (up to ~5 km of Serbia west of 22.17, as Куманово's 42.34).

- **On it:** Кратово, Кратовска Река, the crater's hills up to the border.
- **Code:** open (phone codes 031 / 032). `?city=kratovo`.
- **Extent:** Kratovo 42.08 N 22.18 E. Decided with the owner on 2026-11-23: s 42.04 (Пробиштип's n), w 22.062
  (Куманово's e), e 22.495 (Каменица's w), n ~42.36 (the border: check in OSM). **Cut corner** 42.125–42.36 N,
  22.25–22.495 E: the Крива Паланка map. The first Кратово map also held Пробиштип (split off as 28), Крива Паланка
  (26) and reached over Каменица to Делчево. About 750 km², 20 m cells.
- **Landmarks:** the town in its volcanic crater, medieval towers, stone bridges.

### 3. 092 Штип ✓ built (2026-11-24, released in v32.0.0; NOTES.md item 50; developer Калина Јовановска)

- **Built:** 41.60–41.945 N, 22.062–22.32 E as planned, `?city=stip`, badge 092. Raw file from Geofabrik's extract (Overpass
  cut off): 4,580 buildings, 3,448 roads, no Overture. No hand-built models yet. Refilling over the Брегалница.
- **On it:** Штип, Карбинци, the Брегалница from Штип toward Кочани's plain, Лакавица.
- **Name / code:** Штип, `?city=stip`, 092.
- **Extent:** Štip 41.74 N 22.19 E. On 2026-11-23 the owner split the first Штип map (which also held Кочани,
  Виница and Радовиш) in three: Штип keeps the west, s 41.60, w 22.062 (as Неготино's w), n 41.945 (Пробиштип's s),
  e 22.32 (Кочани's and Радовиш's w). About 38 × 21 km, 20 m cells. n meets Пробиштип, s Неготино and Струмица.
- **Landmarks:** Исар and Св. Архангел Михаил, Безистен, the Брегалница and its bridges.

### 4. 0902 Струмица ✓ built (2026-11-24, released in v32.0.0; NOTES.md item 51; developer Калина Јовановска)

- **Built:** 41.38–41.60 N, 22.32–22.66 E as planned, `?city=strumica`, badge 0902. OSM has only 605 buildings: Overture adds
  21,066. No hand-built models yet (Царевите кули, Водоча and Вељуса are views and labels only). Refilling over Водочко Езеро
  and Мантово.
- **On it:** Струмица, Водоча, Вељуса, Банско, the Струмица plain west of Ново Село's map.
- **Name / code:** Струмица, `?city=strumica`, 0902.
- **Extent:** Strumica 41.44 N 22.64 E (close to the east edge). Decided with the owner on 2026-11-23: s 41.38
  (Валандово's n), w 22.32 (Неготино's and Демир Капија's e), n 41.60 (Штип's and Радовиш's s), e 22.66 (Ново Село's w).
  The first Струмица map reached down to the Greek border; Валандово (29) and Гевгелија (30) were split off.
  About 690 km², 20 m cells.
- **Landmarks:** Царевите кули, Водоча and Вељуса monasteries (`byzChurch`).

### 5. 043 Неготино ✓ built (2026-11-24, branch `negotino`, released in v32.0.0; NOTES.md item 47; developer Ристе Самарџиев)

- **Built:** 41.445–41.60 N, 22.062–22.32 E as planned, `?city=negotino`, badge 043 (shared with Кавадарци). OSM has only 204
  buildings: Overture adds 5,072. Models: Неготински манастир with its bell tower, Св. Атанасиј Велики, ТЕЦ Неготино's
  chimney (~125 m, estimated) and fuel tanks. Refilling over the Вардар.
- **On it:** Неготино, Криволак, the Вардар between Градско's plain and Демир Капија, vineyards.
- **Name / code:** Неготино, `?city=negotino`, 043.
- **Extent:** Negotino 41.48 N 22.09 E (close to the west edge). Decided with the owner on 2026-11-23: w 22.062
  (Кавадарци's e), e 22.32 (Струмица's w), n 41.60 (Штип's s), s ~41.445 (Демир Капија's n: the first Неготино map
  reached the Greek border and was split). About 370 km², 20 m cells.
- **Landmarks:** vineyards (`vineyards` / `vineShare`), the Vardar and the railway.

### 6. 0901 Куманово ✓ built (2026-12-04, on `develop`, not released)

- **On it:** Куманово, Глажња lake (above Липково), Скачковце, Кокино, Старо Нагоричане.
- **Code:** open (phone code 031). `?city=kumanovo`.
- **Extent:** decided with the owner on 2026-11-23: n ~42.36 (the Serbian border: check in OSM), e 22.062 (Кратово's w),
  s 42.00 (Велес's and Свети Николе's n), w 21.525 (Скопје's e). A plain rectangle now: Свети Николе (22) and the
  part with Петровец, Катланово and the airport (to Велес, 15) were taken off its south. About 1800 km², 20 m cells.
  **Trimmed to the border** (2026-11-23): the n edge steps between 42.28 and 42.36, about 2 km past the OSM border
  with Serbia.
- **Landmarks:** Св. Никола; the lake and its dam (`waterLevels` if needed); Кокино's observatory,
  Старо Нагоричане's Св. Ѓорѓи.

### 7. 047 Ресен — built (v14.0.0)

- **Built** as drafted (s 40.685 takes in the whole of Мала Преспа); code 047 is the phone code, the owner may
  choose another. The lake level is set by hand (842.5 m). Not modelled: Св. Ахил's basilica, the orchards.

- **On it:** Ресен, the whole of Преспанско Езеро (Albanian and Greek shores too, as Ohrid's map
  reaches into Albania), Голем Град.
- **Code:** open (phone code 047). `?city=resen`.
- **Extent:** Resen 41.09 N 21.01 E; Great Prespa ~40.75–41.05 N, 20.90–21.13 E. Draft: s ~40.70,
  w 20.845, n ~41.13, e 21.165 (about 48 × 27 km), 20 m cells. **Edge to edge with Охрид** (its e 20.845)
  **and Битола** (its w 21.165), Галичица between the two lakes.
- **Open:** whether Мала Преспа is included (s ~40.70 takes it in).
- **Landmarks:** Сарај, Голем Град (ruins), Курбиново, shore villages, apple orchards. Lake level by hand
  (`waterLevels`, as Dojran).

### 8. 045 Македонски Брод — built (v14.0.0)

- **Built**: 41.45–41.926 N, 21.12–21.42 E (the north edge where Езеро Матка begins, 41.926 N); code 045 is
  the phone code, the owner may choose another. Overlaps Батинци's south-west corner a little (mountains).

- **On it:** Македонски Брод, the whole of Козјак lake and Света Петка lake (Треска), Солунска Глава
  (Јакупица), Зрзе monastery. **Not Матка** (decided): Матка goes on its own map (20).
- **Name / code:** open (`?city=brod`).
- **Extent:** Brod 41.51 N 21.22 E, Солунска Глава ~41.70 N ~21.38 E, Зрзе ~41.47 N ~21.35 E,
  Козјак dam ~41.87–41.90 N, Света Петка lake just below Матка (all to check). Draft: s ~41.45, w ~21.12,
  e ~21.42, n just past Света Петка's dam (about 50 × 25 km), 20 m cells. The north edge should meet the
  Матка map's south edge (it does, at 41.926).
  e above 21.385 overlaps Батинци's north-east corner; Крушево's n is 41.405, Прилеп's w 21.49.
- **Landmarks:** Зрзе on its cliff, the Козјак and Света Петка dams, Пешна cave and Брод on the Треска,
  Солунска Глава's summit.

### 9. Скопје widened (east, west, north) — replaced by the Матка map (20) and Куманово (6)

- **Replaced** (2026-11-23): the land around Скопје now goes to the planned Матка and Куманово maps, so Скопје
  keeps its extent and stays the pixel-checked reference. The notes below are kept for the record.


- **What:** the existing 091 Скопје map grows east, west and north. **Матка** (canyon, lake, dam,
  Св. Андреј, ~41.95 N 21.30 E) comes onto it.
- **Today:** s 41.955, w 21.33, n 42.055, e 21.525.
- **Edges to settle:** the Брод map ends at 41.926 N, where Езеро Матка begins: the widened Скопје should start
  there. Матка lies at or just below the present south edge, so widening west alone may
  cut it: the west strip probably has to reach a little south (to meet the Брод map). North and east
  move toward the Куманово map: decide where the two meet. The south edge stays on Батинци's n (41.955).
- **Caution:** Скопје is the reference map. Its terrain settings are "unchanged since v1 (the reference
  images depend on it)", and every release checks that Скопје stays pixel-identical. Widening it changes
  every view, so the pixel check needs a new baseline taken on purpose, and the saved camera links,
  views and labels need checking. Ask the owner before starting.

### 10. 095 Кичево ✓ built (2026-12-04, on `develop`, not released)

- **On it:** Кичево, Пречиста monastery, Другово, the Треска's upper valley, Бигла's north side.
- **Code:** open (phone code 045). `?city=kicevo`.
- **Extent:** w 20.815 (Ростуше's e), e 21.12 (Брод's w), n 41.725 (Тетово's s), s ~41.36 (Пресека, the pass to
  Охрид: check in OSM). The first Кичево map reached down to Ресен; on 2026-11-23 the owner split its south part off
  as Славна Дебарца (27). The same day it took the west of Пелагонија (21, dropped): an outline (`SHAPES`) that also runs
  under Брод (41.405–41.45 N, 21.12–21.31 E: over Крушево to its e side) and down Крушево's w side
  (41.33–41.405 N, 21.12–21.19 E). Its rectangle would be 41.33–41.725 N, 20.815–21.31 E. About 1160 km²,
  20 m cells. No overlaps.
- **Landmarks:** Пречиста, the town centre, the Треска's upper valley.

### 11. 047 Демир Хисар ✓ built (2026-12-04, on `develop`, not released)

- **On it:** Демир Хисар, Слепче monastery, Смилево, the hills down to Битола's map, the edge of Пелагонија
  between Крушево and Прилеп (Кривогаштани, Житоше, Ропотово).
- **Code:** open (phone code 047). `?city=demirhisar`.
- **Extent:** **edge to edge** (decided with the owner on 2026-11-23): w 21.12 (Славна Дебарца's e), e 21.40 (Битола's e and
  Новаци's w; first 21.49, trimmed so the two do not overlap), n 41.33 (Крушево's s), s 41.085 (Битола's n).
  Ресен's north-east corner (41.085–41.13 N, 21.12–21.165 E) is left out. Later on 2026-11-23 it took the east of
  Пелагонија (21, dropped): north of Новаци it reaches 21.49 (Прилеп's w) and up to 41.45 (Брод's s) east of Крушево
  (21.31) and 41.41 (Стоби's s) east of 21.42. An outline (`SHAPES`); its rectangle would be 41.085–41.45 N,
  21.12–21.49 E. About 810 km², 20 m cells. No overlaps.
- **Landmarks:** Слепче, Смилево (the Илинден congress), the Црна's upper valley.

### 12. 046 Вевчани — built (2026-11-23, branch `city-vevcani`)

- **Built** on the outline below (the plan page's `shapes`): the bounding rectangle 41.035–41.39 N, 20.47–20.815 E
  (terrain 1446 × 1977 cells of 20 m, 418–2216 m) with six `cut` rectangles: Охрид's map (41.035–41.205 N,
  20.615–20.815 E) and the five steps of the west edge past the border. Code **046** and the owner's LinkedIn
  (asked); in the city menu right after Македонска Каменица (the owner). Raw OSM from Geofabrik (Macedonia +
  Albania), 19,988 Overture outlines added. Models (src/vevcani.ts): Св. Никола (OSM's untagged outline), four
  wooden footbridges over the Вевчанска below the springs (widened into water with `waterLines`). Refill: Езеро
  Глобочица. Not done: the old houses, the springs' pools, Св. Варвара and the other churches (labels only).

- **On it:** Вевчани (springs, the old village), Лабуништа, Подгорци, the
  Albanian side as far as Ростуше's map reaches.
- **Code:** open (phone code 046). `?city=vevcani`.
- **Extent:** **edge to edge** (decided with the owner on 2026-11-23): n 41.39 (Ростуше's s), e 20.815 (Кичево's and Славна Дебарца's w),
  w 20.40 (Голо Брдо's w; first 20.49, moved so the border west of Вевчани is surely inside), s 40.885 (Охрид's s: extended down west of Охрид, the Albanian shore of the lake).
  **Cut corner:** Охрид's map (40.885–41.205 N, 20.615–20.815 E) is left out, so the map is an L: about 35 × 21 km
  above Охрид and an 18 km wide strip down its west side. 20 m cells. No overlaps.
  **Trimmed to the border** (2026-11-23): the w edge steps between 20.47 and 20.57, about 2 km past the OSM border
  with Albania, and the strip west of Охрид ends at 41.035 (south of it the shore is Albania).
- **Landmarks:** Вевчански извори (springs and wooden bridges), Св. Никола, the old houses; the Јабланица ridge.

### 13. 033 Делчево ✓ built (2026-12-04, on `develop`, not released)

- **On it:** Делчево, Голак, the Брегалница's upper valley, the hills between Каменица and Берово up to the
  Bulgarian border.
- **Code:** open (phone code 033). `?city=delcevo`.
- **Extent:** decided with the owner on 2026-11-23: e ~23.02 (the Bulgarian border: check in OSM), w 22.71
  (Каменица's and Крива Паланка's e, edge to edge), n ~42.20 (up to the Bulgarian border, Осогово: check in OSM), s 41.65 (Ново Село's n): it reaches down east of Берово to the border.
  **Cut corner:** 41.65–41.778 N, 22.71–22.94 E (Берово's map and, west of it, Радовиш's) is left out, so the map is
  an L. About 47 × 26 km plus a 7 × 14 km strip, 20 m cells.
  **Trimmed to the border** (2026-11-23): the n edge is 42.10 and the e edge steps from 22.84 (north) to 23.045
  (beside Берово), about 2 km past the OSM border with Bulgaria.
- **Landmarks:** the town on the Брегалница, Голак, the Делчево–Бадино border crossing.

### 14. Ново Село (name open)

- **On it:** Ново Село, Смоларски водопад, Колешино waterfall, Босилово, the Беласица ridge, Огражден's south slopes.
- **Name / code:** open (working name Ново Село; phone code 034).
- **Extent:** decided with the owner on 2026-11-23: n 41.65 (Берово's s), s 41.27 (Дојран's n), w 22.66 (Струмица's and Валандово's e),
  e ~23.02 (the Bulgarian and Greek border: check in OSM). About 42 × 30 km, 20 m cells. **Cut corner**
  (decided 2026-11-23): Радовиш's south-east corner (41.60–41.65 N, 22.66–22.82 E, about 5.5 × 13 km) stays on
  Радовиш's map and is left out of this one.
  This settles Струмица's open east edge: Колешино (22.81) is here.
  **Trimmed to the border** (2026-11-23): the e edge steps between 22.99 and 23.01 and the south-east corner below
  41.32 comes in to 22.87, about 2 km past the OSM border with Bulgaria and Greece; Радовиш's corner is part of the
  outline.
- **Landmarks:** Смолари and Колешино waterfalls, the Струмица river to the border, Беласица's beech forests.

### 15. 093 Велес ✓ built (2026-12-04, on `develop`, not released)

- **On it:** Велес, Чашка, Младост lake, the Вардар through Велес and the Тополка; north of it Петровец, Катланово
  and Скопје's airport (from the first Куманово map).
- **Code:** open (phone code 043). `?city=veles`.
- **Extent:** decided with the owner on 2026-11-23, an outline with 90° corners (`shapes` in the plan page):
  s 41.62 (Стоби's n), w 21.42 (Брод's e), e 22.062 (Штип's w) up to 41.80 (Свети Николе's s), then west of 21.75 up to
  42.00 (Свети Николе's n, Куманово's s), around Батинци (its e 21.545 and n 41.955, Скопје's e 21.525) and below
  Батинци at 41.875. Its rectangle would be 41.62–42.00 N, 21.42–22.062 E. The first Велес map reached down to
  Кавадарци (split off as Стоби, 25). About 1560 km², 20 m cells. No overlaps.
- **Landmarks:** Св. Пантелејмон, the clock tower, the Vardar bridges, the town on its slopes; Катланска Бања.

### 16. Мариово (name open)

- **On it:** Мариово (Витолиште, Мемориште, Скочивир, Старавина), Кајмакчалан and the Нице front, the Црна's gorge,
  Тиквешко Езеро's upper end.
- **Name / code:** open (working name Мариово).
- **Extent:** decided with the owner on 2026-11-23: n 41.41 (Стоби's s, level with Прилеп's n), s ~40.85 (past the Greek
  border everywhere: check in OSM), w 21.63 (Прилеп's and Новаци's e: the first Мариово map reached west to Битола and
  was split, 34), e 22.062 (Демир Капија's w), but only up to 41.25 east of 21.85: Кавадарци's map is left out.
  An outline (`SHAPES`). About 1460 km², 20 m cells; its south is Greece.
  **Trimmed to the border** (2026-11-23): the s edge steps from 41.11 (east) down to 40.87 (west), about 2 km past
  the OSM border with Greece.
- **Landmarks:** Кајмакчалан's chapel at the summit, the Црна in its canyon, Мариово's stone villages.

### 17. Меџитлија ✓ built (2026-11-24, branch `city-medzitlija`, released in v32.0.0; NOTES.md item 45)

- **Built:** 40.85–40.955 N, 21.165–**21.47** E: the plan's e edge (21.40) left the village of Меџитлија (21.429), its
  crossing (21.417) and Кременица (21.458) outside, so the box was widened east and that corner (40.85–40.955 N,
  21.40–21.47 E) cut out of Новаци's planned box (`CUTS` in `src/zones.ts`). 4,966 buildings (999 OSM, 3,995 Overture),
  the Greek half from Overpass. Modelled: the mosque of Меџитлија, both canopies of the border crossing, Велушки
  манастир. Badge 047, working name kept (the owner may rename it).

- **On it:** the strip of Пелагонија under Битола's map down to the Greek border: Меџитлија and its crossing,
  Кременица, Лажец; across the border the first villages of the Florina plain.
- **Name / code:** open (working name Меџитлија).
- **Extent:** decided with the owner on 2026-11-23: n 40.955 (Битола's s), s ~40.85 (as Мариово), w 21.165 (Ресен's e),
  e 21.40 (Новаци's w). About 12 × 20 km. The border runs through it (~40.91): its south half is Greece.
  It could also be added to Битола's map instead of being a map of its own.
- **Landmarks:** the border crossing, the fields, Пелистер's eastern foot.

### 18. 042 Кораб ✓ built (2026-11-28, branch `claude/city-korab-3dbf80`, not released)

- **Built** unattended (the owner was not asked): the trimmed zone, `?city=korab`, 41.725–41.925 N, 20.49–20.72 E with the
  two steps on the west as `cut` rectangles (41.775–41.925 × 20.49–20.50, 41.825–41.925 × 20.50–20.54), 20 m cells,
  928–2766 m (Голем Кораб's summit pinned to 2764 m). Raw OSM from Geofabrik's Macedonian, Albanian and Kosovo extracts
  (`pbf2overpass.py`; Overpass did not answer): 137 buildings, 402 roads; Overture adds 275 outlines (359 buildings in the
  scene). Refilling over the Радика (widened line). New `treeLine` (src/cities.ts): the alpine meadows above ~1780 m stay
  bare. **Unconfirmed, chosen during the unattended build:** the badge **042** (Горна Река's villages are in Маврово и
  Ростуше; shared with Ростуше) and the name **Кораб** (the working name); developer the owner (default). Not on it:
  Јеловјане (41.96 N, 20.90 E in OSM, on Тетово's map). Not done: the waterfall as a model (a label and a view only), sheepfolds
  beyond OSM's few farm buildings.


- **On it:** Кораб (the highest peak, 2764 m) and its waterfall, Јеловјане, the border ridge of Шар Планина west of
  Тетово's map, the upper Радика.
- **Name / code:** open (working name Кораб).
- **Extent:** decided with the owner on 2026-11-23: s 41.725 (Ростуше's n), n 42.075 (Тетово's n), w 20.49 (Ростуше's w),
  e 20.72 (Тетово's w). About 39 × 19 km, 20 m cells; much of the west is Albania and Kosovo. No overlaps.
  **Trimmed to the border** (2026-11-23): only 41.725–41.925 N is left (north of it, west of Тетово, is Kosovo and
  Albania), the w edge stepping from 20.49 to 20.54, about 2 km past the OSM border.
- **Landmarks:** Кораб's summit, Корабски водопад, high pastures and sheepfolds.

### 19. 046 Голо Брдо ✓ built (2026-11-25, on `develop`, not released; NOTES.md item 52)

- **Built** unattended (the owner was not asked): the box as planned, `?city=golobrdo`, 20 m cells, 407–1824 m. Raw OSM
  from Geofabrik's Macedonian and Albanian extracts (`pbf2overpass.py`; Overpass answered 502): 3,386 buildings, Overture
  adds 11,525. Models (src/golobrdo.ts): Xhamia e Allajbegisë in Бурим (Алајбеговци) and the church in Ербеле. Refilling
  over the Црн Дрим. **Unconfirmed, chosen during the unattended build:** the badge **046** (this table's plan) and the
  name **Голо Брдо** (the working name; only the north of the region lies on the map, the map's town is Пешкопија);
  developer the owner (default). Not done: Пешкопија's old mosque and museum as models (labels only), the Llixha springs.

- **On it:** the strip west of Ростуше along the border: the bend of the border by Дебар, the Црн Дрим below
  Дебарско Езеро, Пешкопија and Голо Брдо on the Albanian side.
- **Name / code:** open (working name Голо Брдо).
- **Extent:** decided with the owner on 2026-11-23: n 41.725 and s 41.39 (as Ростуше), e 20.49 (Ростуше's w), w ~20.40.
  About 37 × 7.5 km; almost all Albania. Could instead be added to Ростуше's map by moving its w edge.
- **Landmarks:** the Црн Дрим valley, the border villages.

### 20. 02 Матка — built (2026-11-23, branch `city-matka`)

- **Built** as planned: the bounding rectangle 41.725–42.075 N, 21.06–21.385 E (terrain 1348 × 1950 cells of 20 m,
  249–2448 m: Јакупица's north ridge lies in Брод's cut), with two `cut` rectangles: Скопје plus the strip above it
  (41.955–42.075 N, 21.33–21.385 E) and Брод (41.725–41.926 N, 21.12–21.385 E); Батинци lies just outside the
  rectangle. Code **02** and the owner's LinkedIn (asked). Raw OSM from Geofabrik (`pbf2overpass.py`; Overpass
  answered 502/504), 24,683 Overture outlines added to ~1,000 OSM buildings. Models (src/matka.ts): Св. Андреја,
  Св. Никола Шишевски, the Матка arch dam. New terrain option `waterPad` (the lake is only a few cells wide in its
  canyon). Not done: Св. Ѓорѓија in Кучково and the Матка monastery as models (generic buildings and labels).

- **On it:** Матка (canyon, lake, dam, Св. Андреј), Водно's west side, Сарај's villages west of Скопје, the land
  between Тетово's and Брод's maps.
- **Name / code:** open (working name Матка).
- **Extent:** decided with the owner on 2026-11-23, an outline with 90° corners (`shapes` in the plan page):
  n 42.075 (Тетово's n; Скопска Црна Гора's s) to Скопје's w (21.33; the strip above Скопје went to Скопска
  Црна Гора on 2026-11-23), down Скопје's w and along its s (41.955), Батинци's w (21.385), Брод's n (41.926) and w (21.12) to 41.725 (Кичево's n), west to
  21.06 and up Тетово's e. Its rectangle would be 41.725–42.075 N, 21.06–21.385 E. The first Матка map also
  reached north to the Kosovo border; its north half was split off as Скопска Црна Гора (33). About 540 km²,
  20 m cells. No overlaps.
- **Instead of widening Скопје** (9, above): this map and Скопска Црна Гора take the land the widened Скопје
  would have taken, so the reference map stays as it is.
- **Landmarks:** Матка, Св. Андреј, Св. Никола Шишевски, the Матка dam.

### 21. Пелагонија — dropped (2026-11-23)

Split up by the owner: the strip west of and above Крушево went to Кичево (10), the part between Крушево and Прилеп
to Демир Хисар (11), the strip above Прилеп to Стоби (25), the part east of Прилеп to Мариово (16).

### 22. 032 Свети Николе ✓ built (2026-12-04, on `develop`, not released)

- **On it:** Свети Николе, Овче Поле, Ерџелија, Амзабегово, the Светиниколска Река.
- **Code:** open (phone code 032). `?city=svetinikole`.
- **Extent:** decided with the owner on 2026-11-23, cut out of Куманово's map: s 41.80 (Велес's n), n 42.00
  (Куманово's s), w 21.75 (Велес's), e 22.062 (Штип's and Пробиштип's w). About 22 × 26 km, 20 m cells. No overlaps.
- **Landmarks:** the town centre and its church, Овче Поле's fields (`farmMask`), the hills toward Штип.

### 23. Кочани ✓ built (2026-11-24, branch `city-kocani`, released in v32.0.0; NOTES.md item 44)

- **Built:** the box below as planned, 2,902 buildings (OSM only; Overture adds nothing), the rice paddies (`rice`, new),
  the two Ottoman towers and Споменик на слободата modelled, refilling over the Брегалница. Кочанско Езеро (Гратче) is
  **not** on it: it lies at 41.96 N, 1.5 km north of the box, on Пробиштип's map.
- **On it:** Кочани and its rice fields, Облешево, Зрновци, Кочанско Езеро (Гратче) at the north edge.
- **Code:** open (phone code 033). `?city=kocani`.
- **Extent:** split off Штип by the owner on 2026-11-23: s 41.80 (Радовиш's n), n 41.945 (Пробиштип's s), w 22.32 (Штип's e),
  e 22.46 (Виница's w; Виница was split off the same day). About 190 km², 20 m cells. Кочани (41.92) is near the north
  edge.
- **Landmarks:** the rice fields (painted like Kavadarci's vineyards, `farmMask`), Кочани's clock tower, the Брегалница.

### 24. 032 Радовиш ✓ built (2026-12-04, on `develop`, not released)

- **On it:** Радовиш, Конче, Плачковица's south side, the hills east to Берово's map.
- **Code:** open (phone code 032). `?city=radovis`.
- **Extent:** split off Штип by the owner on 2026-11-23: s 41.60 (Струмица's n), n 41.80 (Кочани's and Виница's s), w 22.32
  (Штип's e), e 22.82 (Берово's w). **Cut corner** 41.778–41.80 N, 22.71–22.82 E (Делчево's). About 22 × 42 km,
  20 m cells.
- **Landmarks:** Радовиш's centre and clock tower, Св. Тројца, Плачковица.

### 25. Стоби (name open)

- **On it:** Стоби, Градско, Росоман, the Вардар from Градско to Кавадарци's map, the Црна's mouth.
- **Name / code:** open (working name Стоби).
- **Extent:** split off Велес by the owner on 2026-11-23: n 41.62 (Велес's s), s 41.41 (Прилеп's n, Демир Хисар's and
  Мариово's n), w 21.42 (Брод's and Демир Хисар's e), e 22.062 (Неготино's w). **Cut corner:** Кавадарци's north-west
  part (41.41–41.462 N, 21.85–22.062 E) is left out. About 1150 km², 20 m cells. No overlaps.
- **Landmarks:** Стоби's ruins (theatre, basilicas, mosaics: Хераклеа's theatre and canvases in `bitola.ts` can
  serve), Градско's Vardar bridge.

### 26. 031 Крива Паланка ✓ built (2026-11-28, branch `claude/city-krivapalanka-10d12c`, not released)

- **Built** unattended: `?city=krivapalanka`, the planned outline: the box 42.125–42.38 N, 22.25–22.60 E with the stepped n edge
  (five `cut` rectangles, as `SHAPES` in src/zones.ts), 20 m cells, 547–2241 m; badge 031 (shared with Кратово). Edge to edge with
  Кратово (its L's corner) and Каменица, no overlap (checked on the zones' outlines). Raw OSM from Geofabrik's Macedonian, Serbian
  and Bulgarian extracts (`pbf2overpass.py`): 3,537 buildings, 1,374 roads; OSM only (the town is mapped well). Refilling over the
  Крива Река (`waterLines`) east of the town and the reservoir below Деве Баир. Осоговски манастир's two churches hand-built
  (`byzChurch`, src/krivapalanka.ts) after descriptions. **Ранковце (42.17 N, 22.117 E) is not on this map:** it lies west of
  22.25, on Кратово's. Not done: the old bazaar's buildings as models, the monastery's konak and bell tower.


- **On it:** Крива Паланка, Осоговски манастир, Ранковце, the Крива Река up to the border at Деве Баир.
- **Code:** open (phone code 031). `?city=krivapalanka`.
- **Extent:** split off Кратово by the owner on 2026-11-23: s 42.125 (Каменица's n), n ~42.36 (the border: check in OSM),
  w 22.25 (Кратово's), e 22.71 (Делчево's w). About 990 km², 20 m cells. No overlaps.
  **Trimmed to the border** (2026-11-23): an outline with 90° corners about 2 km past the OSM border (Serbia and
  Bulgaria): n steps down from 42.38 (west) to 42.16, and east of 22.60 nothing is left above Каменица.
- **Landmarks:** Осоговски манастир above the town, the old bazaar, the Деве Баир crossing.

### 27. 046 Славна Дебарца ✓ built (2026-12-04, on `develop`, not released)

- **On it:** Дебарца: Белчишта, Слатино, Издеглавје, Белчишко Блато, the road from Пресека down toward Охрид;
  the mountains south-east to Ресен's map. Требеништа (20.79 E), in the municipality too, is just west of 20.815,
  on the Вевчани map.
- **Code:** open (phone code 046). `?city=debarca`.
- **Extent:** split off Кичево by the owner on 2026-11-23: n ~41.36 (Пресека), s 41.13 (Ресен's n), w 20.815 (Вевчани's e),
  e 21.12 (Демир Хисар's w). **Cut corner:** Охрид's north-east corner (41.13–41.205 N, 20.815–20.845 E, about
  8 × 2.5 km) is left out. About 630 km², 20 m cells. No overlaps.
- **Landmarks:** Белчишко Блато, the villages of the plain, Пресека.

### 28. 032 Пробиштип ✓ built (2026-11-28, branch `claude/city-probistip-e002cd`, not released)

- **Built** unattended: the box as planned, `?city=probistip`, 41.945–42.04 N (Кратово's s), 22.062–22.495 E, 20 m cells,
  388–1628 m; badge 032 (shared with Свети Николе and Радовиш). Raw OSM from Geofabrik's Macedonian extract
  (`pbf2overpass.py`; Overpass did not answer): 540 buildings, 893 roads. Overture has nothing beyond its copy of the same
  OSM outlines here (two releases checked), so the map is OSM only and Пробиштип's houses are thin. Refilling over
  Кочанско Езеро. Лесново's church hand-built (`byzChurch`, src/probistip.ts) after its description. Not done: Злетово's
  mine buildings beyond OSM, the other monasteries as models.


- **On it:** Пробиштип, Злетово, Лесновски манастир, the Злетовска Река; also Кочанско Езеро (Брана Гратче, 41.959–41.967 N,
  22.40–22.42 E), just north of Кочани's map (found while building Кочани, 2026-11-24).
- **Code:** open (phone code 032). `?city=probistip`.
- **Extent:** split off Кратово by the owner on 2026-11-23: s 41.945 (Штип's and Кочани's n), n ~42.04 (between the two
  towns: check in OSM), w 22.062 (Свети Николе's and Куманово's e), e 22.495 (Каменица's w). About 380 km², 20 m cells.
- **Landmarks:** Лесново monastery, Злетово's mines, Пробиштип's centre.

### 29. 034 Валандово ✓ built (2026-11-26, branch `city-valandovo`, not released; developer Филип Калковалиев)

- **Built:** the box as planned, `?city=valandovo`, badge 034 (shared with Дојран), 20 m cells, 54–1393 m. OSM 1,936 of 1,940
  buildings and 917 of 917 roads (count query); Overture adds 7,255 outlines (9,191 buildings, scene 2.3 MB). Refilling over
  the Вардар's water areas and Миравско Езеро. No hand-built models yet (Исар is its OSM outline only).

- **On it:** Валандово, Јосифово, Пиперево, the Анска Река, the Vardar at Удово.
- **Code:** open (phone code 034). `?city=valandovo`.
- **Extent:** split off Струмица by the owner on 2026-11-23: n 41.38 (Струмица's s), s 41.25 (Гевгелија's n), w 22.32
  (Демир Капија's e), e 22.66 (Ново Село's and Дојран's w). About 410 km², 20 m cells.
- **Landmarks:** Isar near Марвинци, the pomegranate and fig orchards.

### 30. 034 Гевгелија ✓ built (2026-11-28, branch `claude/city-gevgelija-bbf1a8`, not released)

- **Built** unattended: the box as planned, `?city=gevgelija`, UI name „Гевгелија, Богданци“, 41.10–41.25 N, 22.32–22.75 E with
  Дојран's map (41.15–41.25 N, 22.66–22.75 E) as a `cut`, 20 m cells, 39–1199 m; badge 034 (shared with Дојран, Валандово and
  Ново Село). Raw OSM from Overpass (maps.mail.ru): 7,425 buildings and 2,847 roads, against a count query of 8,227 − 804 in
  the cut. Overture adds 10,048 outlines (17,467 buildings, scene 4.28 MB). No height zone (a `mid` box made the centre a city
  of towers). Refilling over the Вардар. The 16 turbines of the Богданци wind farm hand-built at OSM's nodes (src/gevgelija.ts).
  Смоквица is on Валандово's map (41.259 N), not this one. Not done: Негорски Бањи's and the border crossing's buildings as
  models.

- **On it:** Гевгелија, Богданци, Негорци, Смоквица, the Vardar to the Greek border, the Богданци wind farm.
- **UI name:** Гевгелија, Богданци (the map's two towns, as Охрид, Струга; decided 2026-11-23): `name` in `CITIES`;
  the id stays `gevgelija`, the zone name Гевгелија.
- **Code:** open (phone code 034). `?city=gevgelija`.
- **Extent:** split off Струмица by the owner on 2026-11-23: n 41.25 (Валандово's s), s ~41.10 (the Greek border: check
  in OSM), w 22.32 (Демир Капија's e), e 22.66 (Дојран's w). About 470 km², 20 m cells.
  **Widened** (2026-11-23): e 22.75 below 41.15 (a strip south of Дојран's map the OSM border showed), with
  Дојран's map as a **cut corner**.
- **Landmarks:** the Vardar plain, Негорски Бањи, the wind farm, the border crossing at Богородица.

### 31. 043 Демир Капија ✓ built (2026-11-24, branch `demirkapija`, released in v32.0.0; NOTES.md item 48; developer Ристе Самарџиев)

- **On it:** Демир Капија and its gorge, Кожув, the Vardar from the gorge south toward Удово, Попова Кула winery.
- **Code:** open (phone code 043). `?city=demirkapija`.
- **Extent:** split off Неготино by the owner on 2026-11-23: n ~41.445 (Неготино's s), s ~41.10 (the Greek border: check
  in OSM), w 22.062 (Кавадарци's and Мариово's e), e 22.32 (Валандово's and Гевгелија's w). About 820 km², 20 m cells.
- **Landmarks:** the Демир Капија gorge (the Vardar between cliffs), Кожув, Попова Кула.

### 32. 033 Виница ✓ built (2026-11-28, branch `claude/city-vinica-3fcf8e`, not released)

- **Built:** the box as planned, `?city=vinica`, badge 033 (shared with Каменица and Берово), 20 m cells, 332–1704 m. OSM 1,517 of
  1,517 buildings and 828 of 828 roads (count query; raw file from the Geofabrik extract); Overture adds 7,547 outlines (9,062
  buildings, scene 2.24 MB). Refilling over the Брегалница (widened line) and Истибањско Езеро; rice paddies along the
  Брегалница. Виничко Кале modelled after its mk Wikipedia description (ruined walls, a tower, rooms, the small church;
  `src/vinica.ts`); the town centre is OSM and Overture outlines.

- **On it:** Виница, Виничко Кале (the terracotta icons), Блатец, Истибања, the hills toward Делчево.
- **Code:** open (phone code 033). `?city=vinica`.
- **Extent:** split off Кочани by the owner on 2026-11-23: w 22.46 (Кочани's e), e 22.71 (Делчево's w), s 41.80 (Радовиш's n),
  n 41.945 (Каменица's s). About 340 km², 20 m cells.
- **Landmarks:** Виничко Кале, the town centre.

### 33. Скопска Црна Гора (name open)

- **On it:** Скопска Црна Гора (Чучер, Бањане, Кучевиште), Блаце and the Лепенец at the Kosovo border, the strip
  above Тетово's map to the border.
- **Name / code:** open (working name Скопска Црна Гора).
- **Extent:** split off Матка by the owner on 2026-11-23: s 42.075 (Матка's and Тетово's n) and, above Скопје
  (21.33–21.525 E), 42.055 (Скопје's n: the strip right above Скопје is on this map, decided the same day), e 21.525
  (Куманово's w). Trimmed to the Kosovo border the same day, an outline with 90° corners (`shapes`) about 2 km
  past OSM's border (relation 53293): w 20.72 (Кораб's e), the n edge stepping from 42.10 (west) to 42.30 (east).
  Its rectangle would be 42.055–42.30 N, 20.72–21.525 E. Check the border crossing at Блаце when it is built.
- **Landmarks:** Св. Никола at Кучевиште, Скопска Црна Гора's villages, the Блаце crossing.

### 34. 047 Новаци ✓ built (2026-12-04, on `develop`, not released)

- **On it:** the Pelagonian plain south-east of Битола: Новаци, Бач, Добромири, Паралово, the Црна's lower plain
  before the gorge; Нидже's north slopes at the Greek border.
- **Name / code:** open (working name Новаци, phone code 047).
- **Extent:** split off Мариово by the owner on 2026-11-23: w 21.40 (Битола's and Демир Хисар's e; south of 40.955 N
  21.47, Меџитлија's e: that corner went to Меџитлија when it was built, 2026-11-24, `CUTS`),
  e 21.63 (Прилеп's e, Мариово's w), n 41.31 (Демир Хисар's and Прилеп's s), s ~40.85 (past the Greek border: check
  in OSM). About 970 km², 20 m cells.
- **Landmarks:** the plain's fields (`farmMask`, as Битола), the Црна, the Нице front's western end.

## Not placed yet

- Nothing: every part of the country is on a finished or planned map. Checked on 2026-11-23 against OSM's border of the country (relation 53293, from Nominatim, simplified to about
  200 m): a grid of points every 0.005° (about 500 m) found none outside the maps, and no two planned maps overlap
  (finished Брод and Батинци overlap a little, as built). The plan page's own outline (world-atlas 1:50m) is coarse. Edges drawn
  "to the border" are approximate and get checked in OSM when each map is built.

Other municipality seats (Лозово, Чашка, Ранковце, Василево, Босилово, Конче, …) are villages; all fall on one of
the maps above.
