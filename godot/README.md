# 091 во Godot

The whole of 091 as a Godot 4.8 project: every map, the Macedonia view and the F-15 flying from map to map.
The maps are not rebuilt by hand: the web map's own code (`src/`) runs in Node and its geometry is packed for Godot.

## Running it

Needs Godot 4.8, Node ≥ 22.18, `npm install` in the repository and Git LFS (`git lfs install`; the binary files of this folder).

```bash
godot/tools/build-maps.sh skopje batinci matka   # or: all (43 maps, about a quarter of a minute each)
godot --headless --path godot --import           # once, after cloning
godot --path godot
```

`maps/` and `bake/` are not in git. A map that is not built is faded in the Macedonia view and missing in the menu.
After a change in `src/` or `public/`, delete `maps/<id>.map` and build it again; `node godot/tools/bake.ts --shared skopje`
followed by `godot --headless --path godot --script res://tools/import.gd -- shared` renews the vehicles, texts and settings,
`… -- country` the Macedonia relief.

## How it works

| File | Role |
|---|---|
| `tools/bake.ts` | runs the web map's builder without a browser (`dom-stub.ts`) → `bake/<id>/` |
| `tools/import.gd` | the ground pictures as BC1 (`tex:<id>`), the shared models, the Macedonia relief |
| `tools/pack.ts` | packs a map into one file, `maps/<id>.map`: rounded to 1/256 m, stored as differences, Zstandard; by 1 km chunk `lo` (far) and `hi` (ground in detail, parked cars), and the base |
| `tools/check-map.gd` | compares a packed map with its baked data, array by array (needs `bake/<id>/`) |
| `scripts/map_file.gd` | reads a packed map on background threads; maps in the older form (`maps/<id>/*.res`) still load |
| `tools/check.gd` | compiles every script (a type check) |
| `scripts/app.gd` | the shell: maps, modes, input, settings, automatic quality |
| `scripts/city_map.gd` | one map: chunks loaded in the background round the camera |
| `scripts/look.gd`, `shaders/ink.gdshader` | time of day, weather, seasons; the ink lines and shading |
| `scripts/life.gd` | traffic (moved on the GPU), lamps, clouds, birds, paragliders, gondola, rain and snow |
| `scripts/flight.gd`, `race.gd`, `fire.gd`, `water.gd`, `rockets.gd`, `eject.gd` | the planes and their games |
| `scripts/hop.gd`, `country_ground.gd`, `radar.gd` | the F-15 from map to map |
| `scripts/country.gd` | the Macedonia view |
| `scripts/drive.gd`, `walk.gd`, `surface.gd` | the bus, walking, the ground under them |
| `scripts/ui.gd` | the interface, in the web map's six languages |
| `data/textures/` | the monuments' painted pictures, exported from the web map's canvases |

GDScript traps met here: everything after `;` belongs to a one-line `if`, `for` or lambda; packed arrays are copied when passed.

## Test runs

Everything after `--` is a test run; with `--shot` it saves nothing to the settings, takes a picture, prints frame times and quits:

```bash
godot --path godot --resolution 1600x1000 -- --city ohrid --view center --time night --weather rain --shot /tmp/a.png
godot --path godot -- --mode jet --yaw 180 --hold boost --after 9 --shot /tmp/b.png
```

`--mode`: fly, jet, race, fire, walk, bus, country, help or a menu's name; `--do act@2,eject@4` presses buttons at those seconds;
`--auto 1` plays the race and the fires by itself.
