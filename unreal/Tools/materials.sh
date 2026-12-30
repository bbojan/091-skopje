#!/bin/bash
# makes Content/Materials from make_materials.py
UE="${UE:-/Users/Shared/Epic Games/UE_5.9}"; D="$(cd "$(dirname "$0")/.." && pwd)"
"$UE/Engine/Binaries/Mac/UnrealEditor-Cmd" "$D/Skopje091.uproject" -run=pythonscript -script="$D/Tools/make_materials.py" -unattended -nosplash -AllowCommandletRendering -stdout -FullStdOutLogOutput 2>&1 | grep -vE "Summary|Unique" | grep -E "Error|error|Warning: .*[Mm]aterial|091 materials" | head -${LINES_MAX:-40}

"$(cd "$(dirname "$0")" && pwd)/clean-config.sh"
