shader_type spatial;
render_mode diffuse_lambert, specular_disabled, ambient_light_disabled, fog_disabled;
#include "common.gdshaderinc"
// Rings: a plain colour with its own glow.
uniform vec4 tint : source_color = vec4(1.0);
uniform vec3 glow = vec3(0.0);
void vertex() { COLOR.rgb = lin(COLOR.rgb); }
void fragment() {
	ALBEDO = COLOR.rgb * tint.rgb;
	EMISSION = ALBEDO * hemi((INV_VIEW_MATRIX * vec4(NORMAL, 0.0)).y) + glow;

	ROUGHNESS = 1.0;
}
