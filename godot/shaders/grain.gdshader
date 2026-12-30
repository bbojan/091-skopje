shader_type canvas_item;
// The last pass over the 3D picture: the F-15's exhaust shimmer and the paper's grain.
uniform sampler2D screen : hint_screen_texture, filter_linear, repeat_disable;
uniform float heat = 0.0;
uniform float heat_t = 0.0;
uniform float heat_r = 0.02;
uniform vec2 heat_a;
uniform vec2 heat_b;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void fragment() {
	vec2 uv = SCREEN_UV;
	if (heat > 0.0) {
		vec2 asp = vec2(SCREEN_PIXEL_SIZE.y / SCREEN_PIXEL_SIZE.x, 1.0), p = uv * asp, a = heat_a * asp, ab = heat_b * asp - a;
		float h = clamp(dot(p - a, ab) / max(dot(ab, ab), 1e-8), 0.0, 1.0);
		float d = length(p - a - ab * h), r = heat_r * (0.7 + 1.3 * h);
		float k = heat * smoothstep(r, 0.0, d) * (1.0 - 0.75 * h) * smoothstep(0.0, 0.06, h);
		uv += vec2(sin(p.y * 260.0 - heat_t * 33.0 + p.x * 80.0) + 0.5 * sin(p.x * 410.0 + heat_t * 47.0), cos(p.x * 230.0 + heat_t * 29.0 - p.y * 90.0) + 0.5 * cos(p.y * 380.0 - heat_t * 41.0)) * k * heat_r * 0.03;
	}
	COLOR = vec4(textureLod(screen, uv, 0.0).rgb + (hash(floor(FRAGCOORD.xy * 0.5)) - 0.5) * 0.012, 1.0);
}
