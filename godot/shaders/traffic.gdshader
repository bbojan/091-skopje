shader_type spatial;
render_mode skip_vertex_transform, diffuse_lambert, specular_disabled, ambient_light_disabled, fog_disabled;
#include "traffic.gdshaderinc"
varying float vNy;
void vertex() {
	vec2 dir;
	vec3 p = agent(MODEL_MATRIX, VERTEX, INSTANCE_ID, dir);
	vec3 n = vec3(dir.x * NORMAL.x - dir.y * NORMAL.z, NORMAL.y, dir.y * NORMAL.x + dir.x * NORMAL.z);
	vNy = n.y;
	COLOR.rgb = lin(COLOR.rgb);
	VERTEX = (VIEW_MATRIX * vec4(p, 1.0)).xyz;
	NORMAL = normalize((VIEW_MATRIX * vec4(n, 0.0)).xyz);
}
void fragment() { ALBEDO = COLOR.rgb; EMISSION = ALBEDO * hemi(vNy); ROUGHNESS = 1.0; }
