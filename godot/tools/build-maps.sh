#!/bin/bash
# Bakes and packs maps for the Godot port: tools/build-maps.sh <id>… (or `all`); maps already packed are skipped.
# The raw files in bake/ (half a gigabyte a map) are removed once packed.
cd "$(dirname "$0")/.." || exit 1
[ "$1" = all ] && set -- $(node -e 'console.log(JSON.parse(require("fs").readFileSync("data/app.json","utf8")).order.join(" "))')
for id in "$@"; do
	[ -f "maps/$id.map" ] && { echo "$id: there already"; continue; }
	node tools/bake.ts "$id" 2>&1 | grep -v 'toNonIndexed\|Unknown color' &&
		godot --headless --path . --script res://tools/import.gd -- "tex:$id" 2>&1 | grep "packed\|ERROR" &&
		node tools/pack.ts "$id" && rm -f "bake/$id/"{raw.bin,index.json,tex.bin,tex.json} && rmdir "bake/$id"
done
