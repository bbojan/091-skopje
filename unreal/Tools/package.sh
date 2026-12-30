#!/bin/bash
# makes a standalone app: unreal/Build/091.app with every map in unreal/Maps inside (they should be packed first: pack-maps.sh)
UE="${UE:-/Users/Shared/Epic Games/UE_5.9}"; D="$(cd "$(dirname "$0")/.." && pwd)"; A="$D/Build/091.app"; mkdir -p "$D/Build"
"$UE/Engine/Build/BatchFiles/RunUAT.sh" BuildCookRun -project="$D/Skopje091.uproject" -noP4 -platform=Mac -clientconfig=Shipping -build -cook -stage -pak -iostore -compressed -nodebuginfo -utf8output -unattended -IgnoreCookErrors > "$D/Build/package.log" 2>&1
r=$?; "$D/Tools/clean-config.sh"
# without the particle plugin the cook complains about its two settings; any other error counts
X=$(grep -E "^Log[A-Za-z]+: Error:" "$D/Build/package.log" | grep -v "fx.GPUSimulationTextureSize"); [ -z "$X" ] || { echo "$X" | head -20; r=1; }
P="$D/Saved/StagedBuilds/Mac/Skopje091-Mac-Shipping.app" # the archive step copies only the empty shell
[ $r = 0 ] && [ -d "$P/Contents/UE/Skopje091/Content/Paks" ] || { grep -E "rror" "$D/Build/package.log" | head -20; echo "packaging failed: Build/package.log"; exit 1; }
rm -rf "$A"; cp -cR "$P" "$A"
R="$A/Contents/UE/Skopje091"; mkdir -p "$R"; cp -R "$D/Data" "$R/"; cp -cR "$D/Maps" "$R/" 2>/dev/null || cp -R "$D/Maps" "$R/"
codesign --force --deep --sign - "$A" 2>&1 | grep -v "replacing existing"
du -sh "$A"
