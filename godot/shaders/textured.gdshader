shader_type spatial;
render_mode cull_disabled, diffuse_lambert, specular_disabled, ambient_light_disabled, fog_disabled;
#include "common.gdshaderinc"
// Flags, signs, the tow banner.
uniform sampler2D tex : source_color, filter_linear_mipmap_anisotropic;
void fragment() {
	vec4 t = texture(tex, UV);
	if (t.a < 0.3) discard;
	ALBEDO = t.rgb;
	EMISSION = ALBEDO * hemi((INV_VIEW_MATRIX * vec4(NORMAL, 0.0)).y);
	ROUGHNESS = 1.0;
}
