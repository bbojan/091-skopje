shader_type spatial;
render_mode unshaded, blend_add, depth_draw_never, skip_vertex_transform, shadows_disabled, fog_disabled, cull_disabled;
#include "traffic.gdshaderinc"
// Headlights: a soft pool of light in front of every car.
void vertex() {
	vec2 dir;
	VERTEX = (VIEW_MATRIX * vec4(agent(MODEL_MATRIX, vec3(VERTEX.x * 11.0 + 7.5, 0.35, VERTEX.z * 5.5), INSTANCE_ID, dir), 1.0)).xyz;
}
void fragment() {
	float r = length(UV - 0.5) * 2.0, a = r < 0.35 ? mix(1.0, 0.45, r / 0.35) : mix(0.45, 0.0, clamp((r - 0.35) / 0.65, 0.0, 1.0));
	ALBEDO = vec3(1.0, 0.76, 0.39) * a * 0.7 * smoothstep(0.15, 0.9, g_night);
}
