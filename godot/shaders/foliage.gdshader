shader_type spatial;
render_mode diffuse_lambert, specular_disabled, ambient_light_disabled, fog_disabled;
#include "common.gdshaderinc"
// Trees: a two-tone cartoon ramp, autumn colours, bare in winter, blossom in spring, snow, charred by fires (src/city.ts).
varying float vEvergreen;
varying float vSnowY;
varying float vSnowN;
varying vec2 vBurnXZ;
varying flat vec3 vCol;
void vertex() {
	// walking and driving: a tree the camera stands in is left out (it would fill the picture)
	if (g_near > 0.0 && distance(MODEL_MATRIX[3].xyz, CAMERA_POSITION_WORLD) < g_near) VERTEX = vec3(0.0);
	vec3 wp = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	vSnowY = wp.y; vBurnXZ = wp.xz; vSnowN = NORMAL.y; vEvergreen = COLOR.a; vCol = COLOR.rgb;
}
void fragment() {
	vec3 col0 = vCol;
	if ((g_autumn > 0.0 || g_winter > 0.0 || g_spring > 0.0) && vEvergreen < 0.5) {
          // each tree picks its own shade from its (random) instance colour
          vec3 leaf = col0;
          float h = fract(sin(dot(leaf, vec3(12.9898, 78.233, 37.719)) * 97.0) * 43758.5453);
          vec3 autumn = h < 0.3 ? vec3(0.78, 0.50, 0.08) : h < 0.55 ? vec3(0.74, 0.27, 0.05) : h < 0.72 ? vec3(0.52, 0.09, 0.04) : vec3(0.40, 0.23, 0.09);
          vec3 bare = mix(vec3(0.24, 0.20, 0.17), vec3(0.36, 0.31, 0.27), fract(h * 7.3));
          col0 = mix(leaf, autumn, g_autumn * (1.0 - step(0.86, h)));   // a few stay green
          col0 = mix(col0, bare, g_winter * (1.0 - step(0.8, h))); // pines and other evergreens
          // spring: about a third of the trees in blossom (pink or white), the rest fresh light green
          vec3 blossom = fract(h * 3.7) < 0.5 ? vec3(0.92, 0.52, 0.62) : vec3(0.95, 0.90, 0.92);
          vec3 fresh = leaf * vec3(1.12, 1.25, 0.72) + vec3(0.03, 0.05, 0.0);
          col0 = mix(col0, h < 0.3 ? blossom : fresh, g_spring);
        }
        if (g_burn_on > 0.0) {
          // charred trees where a fire burned: black to scorched brown, tree by tree
          float burn = burnAt(vBurnXZ, 0.8);
          float hb = fract(sin(dot(col0, vec3(12.9898, 78.233, 37.719)) * 97.0) * 43758.5453);
          col0 = mix(col0, mix(vec3(0.05, 0.043, 0.04), vec3(0.2, 0.125, 0.075), hb * hb), burn * 0.94);
        }
        if (g_snow > 0.0) {
          float sAlt = smoothstep(g_snow_line - 30.0, g_snow_line + 30.0, vSnowY);
          col0 = mix(col0, vec3(0.93, 0.95, 0.99), g_snow * sAlt * smoothstep(0.2, 0.75, vSnowN) * 0.85);
        }
	vec3 wn = (INV_VIEW_MATRIX * vec4(NORMAL, 0.0)).xyz;
	ALBEDO = col0 * mix(vec3(0.80, 0.92, 1.08), vec3(1.10, 1.08, 0.84), smoothstep(-0.2, 0.55, dot(normalize(wn), g_sun_dir)));
	EMISSION = ALBEDO * hemi(wn.y);
	ROUGHNESS = 1.0;
}
