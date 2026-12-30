#!/bin/bash
# makes the maps of unreal/Maps small (SkPack.h); without names: all that are not yet
UE="${UE:-/Users/Shared/Epic Games/UE_5.9}"; D="$(cd "$(dirname "$0")/.." && pwd)"
IDS=("$@"); [ $# = 0 ] && for d in "$D"/Maps/*/; do n=$(basename "$d"); [ "$n" != shared ] && IDS+=("$n"); done
"$UE/Engine/Binaries/Mac/UnrealEditor-Cmd" "$D/Skopje091.uproject" -run=SkPack "${IDS[@]}" -nullrhi -unattended -nosplash -stdout -FullStdOutLogOutput 2>&1 | grep -E "LogSkPack|Fatal|Assert" | sed 's/^.*LogSkPack: //; s/^Display: //'
"$D/Tools/clean-config.sh"
