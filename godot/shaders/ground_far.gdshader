shader_type spatial;
render_mode diffuse_lambert, specular_disabled, ambient_light_disabled, fog_disabled;
#include "ground.gdshaderinc"
uniform sampler2D tex : source_color, filter_linear_mipmap_anisotropic, repeat_disable;
void vertex() { vWPos = VERTEX; vNy = NORMAL.y; }
void fragment() {
	ALBEDO = ground(texture(tex, vec2(UV.x, 1.0 - UV.y)).rgb, false);
	EMISSION = ALBEDO * hemi(vNy);
	ROUGHNESS = 1.0;
}
