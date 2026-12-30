# 091 in Unreal

The whole of 091 as an Unreal Engine 5.9 project (C++, macOS / Metal): every map, the Macedonia view, the F-15 flying from
map to map, the other modes and the interface in six languages. The web map's own code (`src/`) runs in Node and its geometry
is packed once, for this project and the [Godot port](../godot/README.md) alike.

## Running it

Needs Unreal Engine 5.9 with Xcode, Node ≥ 22.18, `npm install` in the repository and Git LFS (`git lfs install`).

```bash
unreal/Tools/build.sh                             # compiles the code
unreal/Tools/build-maps.sh skopje batinci matka   # or without names: all 43 maps, some hours, 1.5 GB in unreal/Maps
unreal/Tools/run.sh                               # runs the map
unreal/Tools/package.sh                           # a standalone Mac app: unreal/Build/091.app, 1.9 GB with all maps
```

`Maps/` is not in git. A map that is not built is faded in the Macedonia view and missing in the menu; one already built
in `godot/bake/` is found there too. After a change in `src/` or `public/`, build the map again by name.
`UE=/path/to/UE_5.9` before a command names another engine folder.

The app needs neither Unreal nor the repository. It is signed only for this Mac: on another one macOS blocks it until it is
allowed in System Settings → Privacy & Security (or it is signed with an Apple Developer ID).

## How it works

Everything in `Source/` thinks in the web map's space (metres, x east, y up, z south); `U()` in `SkData.h` converts.

| File | Role |
|---|---|
| `SkApp` | the shell: maps, modes, input, settings, automatic quality, test runs |
| `SkData`, `SkKit` | the baked files, meshes and textures made from them; models, instances, small helpers |
| `SkPack` | the maps' small form: rounded (places to 2 mm), compressed with Oodle, checked against the original (`Tools/pack-maps.sh`) |
| `SkMap` | one map: chunks loaded in the background round the camera, three levels of detail |
| `SkLook` | time of day, weather, seasons → the numbers every shader reads (`MPC_Look`) |
| `SkLife` | traffic (moved on the GPU), lamps, clouds, birds, paragliders, gondola, rain and snow, the оро |
| `SkOrbit`, `SkFlight`, `SkWalk` | the map's camera; the planes, rockets, ejecting; the bus, walking, the ground under them |
| `SkGames` | the ring race, the fires and the water |
| `SkHop` | the F-15 from map to map, the country's ground round a map, the Macedonia view |
| `SkUi`, `SkSound` | the interface (Slate), its radar and labels; every sound, synthesised |
| `Shaders/*.ush` | the look itself; `Out.ush` draws the ink lines, `Fx.ush` water, fire, smoke, rain |
| `Tools/make_materials.py` | makes `Content/Materials` (run `Tools/materials.sh` after a change; the C++ must compile first) |
| `Data/` | texts, settings, painted pictures, the Macedonia relief (`godot/tools/export-unreal.gd`) |

Nanite is off on purpose: with it Unreal keeps a culling structure that took half a second to rebuild when the F-15 changed maps.

## Test runs

With `-shot` nothing is saved to the settings; it takes a picture, prints frame times and quits:

```bash
unreal/Tools/run.sh -city=ohrid -view=center -time=night -weather=rain -season=winter -shot=/tmp/a.png
unreal/Tools/run.sh -mode=jet -yaw=180 -hold=boost -after=9 -shot=/tmp/b.png
```

`-mode`: fly, jet, race, fire, walk, bus, country, help or a menu's name; `-do=act@2,eject@4` presses buttons at those
seconds; `-auto` plays the race and the fires by itself; `-lang=en`; `-soundfile=/tmp/x.wav` writes every sound to a file.
