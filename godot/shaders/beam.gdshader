shader_type spatial;
render_mode unshaded, blend_add, depth_draw_never, shadows_disabled, fog_disabled, cull_disabled;
uniform vec3 colour = vec3(0.2);
void fragment() { ALBEDO = colour; }
