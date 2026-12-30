#!/bin/bash
# Bakes maps for the Unreal project (the same bake as the Godot port's) into unreal/Maps: Tools/build-maps.sh [id …]; none = all that
# are missing. One at a time: a large map needs about 4 GB of memory for a few minutes. Each is packed at once
# (pack-maps.sh), to about a twentieth: 12 to 90 MB.
cd "$(dirname "$0")/../.." || exit 1
IDS=("$@"); [ $# = 0 ] && IDS=($(python3 -c "import json; print(*json.load(open('unreal/Data/app.json'))['order'])"))
mkdir -p unreal/Maps
[ -d unreal/Maps/shared ] || { [ -d godot/bake/shared ] || node godot/tools/bake.ts --shared || exit 1; cp -R godot/bake/shared unreal/Maps/shared; }
for id in "${IDS[@]}"; do
	[ $# = 0 ] && [ -f "unreal/Maps/$id/index.json" ] && continue
	keep=""; [ -d "godot/bake/$id" ] && keep=1
	[ -n "$keep" ] || node godot/tools/bake.ts "$id" 2>&1 | grep -vE "toNonIndexed|Unknown color" | tail -1
	[ -f "godot/bake/$id/index.json" ] || { echo "$id: FAILED"; continue; }
	rm -rf "unreal/Maps/.$id"; if [ -n "$keep" ]; then cp -R "godot/bake/$id" "unreal/Maps/.$id"; else mv "godot/bake/$id" "unreal/Maps/.$id"; fi
	rm -rf "unreal/Maps/$id"; mv "unreal/Maps/.$id" "unreal/Maps/$id"; unreal/Tools/pack-maps.sh "$id" | grep "^PACK" || echo "$id: works, but is not packed (compile first: Tools/build.sh)"
done
