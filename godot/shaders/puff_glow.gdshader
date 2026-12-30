shader_type spatial;
render_mode unshaded, blend_add, depth_draw_never, shadows_disabled, fog_disabled, cull_disabled, skip_vertex_transform;
varying vec2 vC;
void vertex() {
	vC = VERTEX.xy;
	VERTEX = (VIEW_MATRIX * vec4(MODEL_MATRIX[3].xyz, 1.0)).xyz + vec3(vC * length(MODEL_MATRIX[0].xyz), 0.0);
}
void fragment() { ALBEDO = COLOR.rgb * pow(max(1.0 - length(vC), 0.0), 1.6) * COLOR.a; }
