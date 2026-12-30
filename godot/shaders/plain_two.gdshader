shader_type spatial;
render_mode cull_disabled, diffuse_lambert, specular_disabled, ambient_light_disabled, fog_disabled;
#include "common.gdshaderinc"
// Plain vertex colours (monuments, vehicles); their alpha: how much they glow at night.
uniform vec4 tint : source_color = vec4(1.0);
uniform bool linear_colour = false;
uniform vec4 bounds = vec4(-1e9, -1e9, 1e9, 1e9);
varying vec3 vN;
varying vec3 vW;
void vertex() {
	if (!linear_colour) COLOR.rgb = lin(COLOR.rgb);
	vW = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
}
void fragment() {
	if (vW.x < bounds.x || vW.z < bounds.y || vW.x > bounds.z || vW.z > bounds.w) discard;
	ALBEDO = COLOR.rgb * tint.rgb;
	EMISSION = ALBEDO * hemi((INV_VIEW_MATRIX * vec4(NORMAL, 0.0)).y) + (linear_colour ? 0.0 : COLOR.a) * g_night * vec3(1.0, 0.62, 0.19);
	ROUGHNESS = 1.0;
}
