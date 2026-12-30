shader_type spatial;
render_mode blend_mix, depth_draw_never, diffuse_lambert, specular_disabled, ambient_light_disabled, fog_disabled;
#include "common.gdshaderinc"
// See-through things (water jets, a propeller's disc, clouds): vertex colours, alpha = opacity; no ink lines.
uniform vec4 tint : source_color = vec4(1.0);
uniform float own_alpha = 1.0;
uniform vec3 glow = vec3(0.0);
void vertex() { COLOR.rgb = lin(COLOR.rgb); }
void fragment() {
	ALBEDO = COLOR.rgb * tint.rgb;
	EMISSION = ALBEDO * hemi((INV_VIEW_MATRIX * vec4(NORMAL, 0.0)).y) + glow;
	ALPHA = mix(1.0, COLOR.a, own_alpha) * tint.a;
	ROUGHNESS = 1.0;
}
