shader_type spatial;
render_mode unshaded, blend_mix, depth_draw_never, shadows_disabled, fog_disabled, cull_disabled, skip_vertex_transform;
// Flames (upright quads round the foot) and embers. A quad: VERTEX.xy −1…1, 0…1; its random numbers in INSTANCE_CUSTOM.
uniform float t = 0.0;
uniform float r = 10.0;
uniform float h = 0.0;
uniform vec3 at;
uniform vec2 slope;
uniform float hot = 1.0;
varying vec2 vC;
varying flat vec3 vS; // seed, ember, life
void vertex() {
	vec4 s = INSTANCE_CUSTOM; float ang = s.x * 6.2832; vec2 off = vec2(cos(ang), sin(ang)) * sqrt(s.y) * r;
	vec3 base = at + vec3(off.x, dot(slope, off), off.y), right = INV_VIEW_MATRIX[0].xyz, up = INV_VIEW_MATRIX[1].xyz, p;
	float ember = step(0.8, s.w), life = 0.0;
	if (ember > 0.5) {
		float ph = fract(t * (0.22 + 0.3 * s.z) + s.x * 9.0);
		vec3 c = base + vec3(sin(ph * 9.0 + s.y * 30.0) * 0.2 * h + ph * h * 1.1, ph * h * 3.0, cos(ph * 7.0 + s.x * 30.0) * 0.2 * h);
		p = c + (right * VERTEX.x + up * (VERTEX.y * 2.0 - 1.0)) * max((0.3 + 0.4 * s.y) * (1.0 - ph), length(CAMERA_POSITION_WORLD - c) * 0.0014) * step(0.05, h);
		life = ph;
	} else {
		float k = h * (0.45 + 0.75 * s.z) * (1.0 - 0.5 * s.y);
		p = base + right * VERTEX.x * k * 0.36 + vec3(0.0, VERTEX.y * k, 0.0);
	}
	vC = VERTEX.xy; vS = vec3(s.w * 37.0 + s.x * 11.0, ember, life);
	VERTEX = (VIEW_MATRIX * vec4(p, 1.0)).xyz;
}
void fragment() {
	vec3 core = vec3(0.991, 0.871, 0.392), mid = vec3(0.982, 0.527, 0.03), rim = vec3(0.871, 0.162, 0.014), tip = vec3(0.578, 0.032, 0.012), col; float a;
	if (vS.y > 0.5) { a = (1.0 - smoothstep(0.45, 1.0, length(vec2(vC.x, vC.y * 2.0 - 1.0)))) * (1.0 - vS.z); col = mix(mid, rim, vS.z); }
	else {
		float y = vC.y, q = t * (2.2 + fract(vS.x) * 1.3), x = vC.x + (sin(y * 5.0 - q * 2.3 + vS.x) * 0.24 + sin(y * 11.0 - q * 3.7 + vS.x * 1.7) * 0.1) * y;
		float yy = y / (0.8 + 0.2 * sin(q * 1.9 + vS.x * 3.0)), w = pow(max(1.0 - yy, 0.0), 0.65) * (0.32 + 0.68 * smoothstep(0.0, 0.2, yy)), d = abs(x) / max(w, 1e-3);
		a = step(yy, 1.0) * (1.0 - smoothstep(0.84, 1.0, d));
		float heat = (1.0 - d) * (1.0 - yy * 0.85);
		col = heat > 0.5 ? core : heat > 0.25 ? mid : heat > 0.09 ? rim : tip;
	}
	ALBEDO = col * hot; ALPHA = a;
}
