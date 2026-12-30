shader_type spatial;
render_mode diffuse_lambert, specular_disabled, ambient_light_disabled, fog_disabled;
#include "ground.gdshaderinc"
void vertex() { vWPos = VERTEX; vNy = NORMAL.y; COLOR.rgb = lin(COLOR.rgb); }
void fragment() {
	if (vWPos.x < bounds.x || vWPos.z < bounds.y || vWPos.x > bounds.z || vWPos.z > bounds.w) discard;
	ALBEDO = ground(COLOR.rgb, true);
	EMISSION = ALBEDO * hemi(vNy);
	ROUGHNESS = 1.0;
}
