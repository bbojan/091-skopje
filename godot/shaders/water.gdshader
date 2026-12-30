shader_type spatial;
render_mode unshaded, blend_mix, depth_draw_never, shadows_disabled, fog_disabled, cull_disabled, skip_vertex_transform;
// The Air Tractor's falling water and mist. An instance: transform columns p0, v0, (kind, size, −) with start time and life in COLOR.rg.
uniform float t = 0.0;
uniform float dim = 1.0;
varying vec2 vC;
varying flat vec2 vK; // kind, progress
void vertex() {
	vec3 p0 = MODEL_MATRIX[0].xyz, v0 = MODEL_MATRIX[1].xyz; float kind = MODEL_MATRIX[2].x, size = MODEL_MATRIX[2].y, age = t - INSTANCE_CUSTOM.x, prog = age / max(INSTANCE_CUSTOM.y, 1e-3);
	vec2 c = vec2(VERTEX.x, VERTEX.y * 2.0 - 1.0); vec3 p;
	if (kind < 0.5) {
		vec3 vt = vec3(0.0, -71.875, 0.0); float e = exp(-0.16 * age);
		p = p0 + vt * age + (v0 - vt) * (1.0 - e) / 0.16;
		vec3 dir = normalize(vt + (v0 - vt) * e), to = CAMERA_POSITION_WORLD - p, side = normalize(cross(dir, to)); float d = length(to);
		p += side * c.x * max(mix(0.3, 1.7, prog) * size, d * 0.0011) + dir * c.y * max(mix(5.5, 2.6, prog) * size, d * 0.006) * 0.5;
	} else {
		p = p0 + v0 * (1.0 - exp(-1.6 * age)) / 1.6;
		p += (INV_VIEW_MATRIX[0].xyz * c.x + INV_VIEW_MATRIX[1].xyz * c.y) * size * (0.45 + 1.7 * sqrt(max(prog, 0.0)));
	}
	vC = c; vK = vec2(kind, prog);
	VERTEX = age >= 0.0 && prog < 1.0 ? (VIEW_MATRIX * vec4(p, 1.0)).xyz : vec3(0.0, 0.0, 1e6);
}
void fragment() {
	vec3 drop = vec3(0.397, 0.672, 0.888);
	if (vK.x < 0.5) { ALPHA = (1.0 - abs(vC.x)) * (1.0 - vC.y * vC.y) * mix(0.9, 0.4, vK.y); ALBEDO = mix(drop, vec3(1.0), 1.0 - abs(vC.x)) * dim; }
	else { ALPHA = (1.0 - smoothstep(0.55, 1.0, length(vC))) * pow(max(1.0 - vK.y, 0.0), 1.3) * 0.62; ALBEDO = vec3(dim); }
}
