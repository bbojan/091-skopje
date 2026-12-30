shader_type spatial;
render_mode unshaded, blend_mix, depth_draw_never, shadows_disabled, fog_disabled, cull_disabled, skip_vertex_transform;
// A fire's column of smoke, blown east.
uniform float t = 0.0;
uniform float r = 10.0;
uniform float h = 100.0;
uniform float scale = 1.0;
uniform float t0 = 0.0;
uniform float t1 = 1e9;
uniform vec3 at;
uniform vec2 slope;
uniform vec3 dark;
uniform vec3 light;
uniform float night = 0.0;
varying vec2 vC;
varying flat vec3 vS; // phase, seed, opacity
void vertex() {
	vec4 s = INSTANCE_CUSTOM; float life = 15.0 + 9.0 * s.z, ph = fract(t / life + s.w), born = t - ph * life, ang = s.x * 6.2832;
	vec2 off = vec2(cos(ang), sin(ang)) * sqrt(s.y) * r * 0.7; float y = (1.0 - pow(1.0 - ph, 1.7)) * h;
	vec3 c = at + vec3(off.x + y * 0.5 + ph * ph * h * 0.55, dot(slope, off) + y, off.y + (s.x - 0.5) * y * 0.25);
	c.xz += vec2(sin(t * 0.31 + s.w * 40.0), cos(t * 0.27 + s.y * 40.0)) * (1.5 + ph * 9.0) * scale;
	vC = vec2(VERTEX.x, VERTEX.y * 2.0 - 1.0);
	float shown = step(t0, born) * step(born, t1);
	vS = vec3(ph, s.w * 23.0 + s.y * 7.0, smoothstep(0.0, 0.05, ph) * (1.0 - smoothstep(0.62, 1.0, ph)));
	VERTEX = (VIEW_MATRIX * vec4(c, 1.0)).xyz + vec3(vC * (4.5 + 36.0 * pow(ph, 0.75)) * (0.7 + 0.6 * s.z) * scale * shown, 0.0);
}
void fragment() {
	float ang = atan(vC.y, vC.x), d = length(vC) + 0.07 * sin(ang * 5.0 + vS.y * 20.0) + 0.04 * sin(ang * 9.0 - vS.y * 13.0);
	float lit = step(0.0, dot(vC, vec2(-0.55, 0.83)) + 0.22 * sin(ang * 3.0 + vS.y * 7.0) - 0.1);
	vec3 col = mix(dark, light, smoothstep(0.0, 0.55, vS.x)) * mix(0.8, 1.07, lit);
	ALBEDO = col * (vec3(1.0) - vec3(0.93, 0.92, 0.86) * night) + vec3(1.0, 0.195, 0.012) * night * 0.4 * pow(1.0 - vS.x, 11.0);
	ALPHA = (1.0 - smoothstep(0.76, 0.88, d)) * vS.z * mix(0.9, 0.6, vS.x);
}
