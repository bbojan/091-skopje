#!/bin/bash
# Unreal's editor tools write a section with a generated token into the config; it must not get into git
f="$(cd "$(dirname "$0")/.." && pwd)/Config/DefaultEngine.ini"
[ -f "$f" ] && grep -q AndroidFileServerEditor "$f" && perl -0pi -e 's/\n*\[\/Script\/AndroidFileServerEditor[^\[]*/\n\n/g; s/\n+\z/\n/' "$f"
exit 0
