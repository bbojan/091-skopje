#!/bin/bash
# compiles the C++ code for the editor, which also runs the map (Tools/run.sh)
UE="${UE:-/Users/Shared/Epic Games/UE_5.9}"; D="$(cd "$(dirname "$0")/.." && pwd)"
"$UE/Engine/Build/BatchFiles/Mac/Build.sh" Skopje091Editor Mac Development -project="$D/Skopje091.uproject" -waitmutex 2>&1 | grep -vE "^(Using|Log file|Determining|Building |Creating|Parsing)" | grep -E "error|Error|warning:|note:|Result|Total" | head -${LINES_MAX:-40}
