"""One-time help: turns the Godot port's GLSL-like shader bodies into HLSL include files."""
import re, sys, pathlib
G = pathlib.Path(__file__).resolve().parents[2] / 'godot/shaders'
def tr(s):
    for a, b in (('vec2', 'float2'), ('vec3', 'float3'), ('vec4', 'float4')): s = re.sub(rf'\b{a}\b', b, s)
    s = re.sub(r'\bfract\(', 'frac(', s); s = re.sub(r'\bmix\(', 'lerp(', s)
    s = re.sub(r'\bfloat([234])\((-?[\d.e-]+)\)', r'((float\1)\2)', s)      # one number for every component
    s = re.sub(r'\bconst float', 'static const float', s)
    return s
g = (G / 'ground.gdshaderinc').read_text()
g = g[g.index('const vec3 WATER'):]
g = re.sub(r'varying .*\n', '', g).replace('const vec3 ROADS[7] = {', 'const vec3 ROADS[7] = {')
g = g.replace('vec3 ground(vec3 raw, bool water) {', 'vec3 ground(vec3 raw, bool water, vec3 vWPos, float vNy, float vine_share, vec2 rice) {')
f = (G / 'facade.gdshader').read_text()
f = f[f.index('float h21'):]
f = re.sub(r'void vertex\(\).*\n', '', f)
f = f.replace('void fragment() {\n\tvec3 col0 = COLOR.rgb;', 'vec3 facade(vec3 col0, vec4 vFacade, float vSnowY, float vSnowN, out vec3 glow) {')
f = f.replace('float line = ', 'float crs = ').replace('(line * 0.22', '(crs * 0.22')  # `line` is an HLSL word
f = f[:f.index('\tALBEDO = col0;')] + '\tglow = gWinCol * gWin * g_night;\n\treturn col0;\n}\n'
t = (G / 'foliage.gdshader').read_text()
t = t[t.index('void fragment()'):]
t = t.replace('void fragment() {\n\tvec3 col0 = vCol;', 'vec3 foliage(vec3 col0, float vEvergreen, vec3 vW, float vSnowN, vec3 wn) {\n\tfloat vSnowY = vW.y; vec2 vBurnXZ = vW.xz;')
t = re.sub(r'\tvec3 wn = .*\n', '', t)
t = t.replace('ALBEDO = col0', 'return col0'); t = t[:t.index('\tEMISSION')] + '}\n'
out = pathlib.Path(__file__).resolve().parents[1] / 'Shaders'
for n, s in (('Ground', g), ('Facade', f), ('Foliage', t)):
    (out / f'{n}.ush').write_text('#pragma once\n#include "/Project/Common.ush"\n' + tr(s))
