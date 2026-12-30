shader_type spatial;
render_mode diffuse_lambert, specular_disabled, ambient_light_disabled, fog_disabled;
#include "common.gdshaderinc"
// The Macedonia view's relief: land cover colours, the maps' zones and the border on top, the one under the mouse lit.
uniform sampler2D overlay : source_color, filter_linear_mipmap_anisotropic, repeat_disable;
uniform sampler2D zone : filter_nearest, repeat_disable;
uniform float hover = 0.0;
uniform vec4 box;
varying vec2 vU;
void vertex() { COLOR.rgb = lin(COLOR.rgb); vU = (VERTEX.xz - box.xy) / box.zw; }
void fragment() {
	vec3 c = COLOR.rgb;
	if (hover > 0.0 && abs(floor(texture(zone, vU).r * 255.0 + 0.5) - hover) < 0.5) c = mix(c, vec3(1.0, 0.85, 0.52), 0.45);
	vec4 o = texture(overlay, vU);
	c = mix(c, o.rgb, o.a);
	ALBEDO = c;
	EMISSION = c * hemi((INV_VIEW_MATRIX * vec4(NORMAL, 0.0)).y);
	ROUGHNESS = 1.0;
}
