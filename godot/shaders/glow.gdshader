shader_type spatial;
render_mode unshaded, blend_add, depth_draw_never, shadows_disabled, fog_disabled, cull_disabled;
// A soft additive pool of light (street lamps, a fire's glow).
uniform vec3 colour = vec3(1.0, 0.45, 0.1);
uniform float strength = 0.5;
void fragment() {
	float r = length(UV - 0.5) * 2.0, a = r < 0.35 ? mix(1.0, 0.45, r / 0.35) : mix(0.45, 0.0, clamp((r - 0.35) / 0.65, 0.0, 1.0));
	ALBEDO = colour * a * strength;
}
