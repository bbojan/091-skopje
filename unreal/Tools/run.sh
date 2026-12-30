#!/bin/bash
# runs the map: Tools/run.sh [-city=ohrid] [-time=night] [-weather=rain] … ; a test picture: -shot=/path/x.png
UE="${UE:-/Users/Shared/Epic Games/UE_5.9}"; D="$(cd "$(dirname "$0")/.." && pwd)"
exec "$UE/Engine/Binaries/Mac/UnrealEditor.app/Contents/MacOS/UnrealEditor" "$D/Skopje091.uproject" -game -windowed -ResX=${W:-1600} -ResY=${H:-1000} -nosplash "$@"
