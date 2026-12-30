shader_type spatial;
render_mode cull_disabled, diffuse_lambert, specular_disabled, ambient_light_disabled, fog_disabled;
#include "common.gdshaderinc"
// The tow banner: its words read from both sides.
uniform sampler2D tex : source_color, filter_linear_mipmap_anisotropic;
void fragment() {
	vec4 t = texture(tex, vec2(FRONT_FACING ? UV.x : 1.0 - UV.x, UV.y));
	if (t.a < 0.3) discard;
	ALBEDO = t.rgb;
	EMISSION = ALBEDO * hemi((INV_VIEW_MATRIX * vec4(NORMAL, 0.0)).y);
	ROUGHNESS = 1.0;
}
