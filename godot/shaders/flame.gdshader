shader_type spatial;
render_mode unshaded, blend_add, depth_draw_never, shadows_disabled, fog_disabled, cull_disabled;
// The F-15's afterburner flames.
uniform float strength = 1.0;
void fragment() { ALBEDO = pow(COLOR.rgb, vec3(2.2)) * strength; }
