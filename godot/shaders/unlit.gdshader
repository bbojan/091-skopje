shader_type spatial;
render_mode unshaded, fog_disabled, shadows_disabled, cull_disabled;
uniform vec3 colour = vec3(1.0);
void fragment() { ALBEDO = colour; }
