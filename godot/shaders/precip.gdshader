shader_type spatial;
render_mode unshaded, blend_mix, depth_draw_never, skip_vertex_transform, shadows_disabled, fog_disabled, cull_disabled;
// Rain and snow: quads in a box that follows the camera, anchored in the world (src/weather.ts).
// VERTEX = the drop's random place 0…1, UV = quad corner, UV2.x = its random number
uniform float t;
uniform float box = 100.0;
uniform float rain;
uniform float snow;
uniform vec3 centre;
uniform vec3 rain_col;
uniform vec3 snow_col;
uniform vec2 half_size = vec2(1e9);
varying vec3 vW;
varying vec2 vC;
varying float vSnow;
void vertex() {
	float w = UV2.x, total = rain + snow, isSnow = step(fract(w * 7.31), snow / max(total, 1e-5));
	float scale = box / 120.0, speed = mix(11.0, 1.3, isSnow) * scale, slant = mix(0.12, 0.3, isSnow);
	vec3 p = VERTEX * (2.0 * box);
	p.y -= t * speed;
	p.x += t * speed * slant + isSnow * sin(t * 0.9 + w * 40.0) * 1.5 * scale;
	vec3 wp = mod(p - centre + box, 2.0 * box) + centre - box;
	float d = length(wp - CAMERA_POSITION_WORLD);
	vec3 right = INV_VIEW_MATRIX[0].xyz, up = INV_VIEW_MATRIX[1].xyz;
	vec3 off = isSnow > 0.5 ? (right * UV.x + up * (UV.y * 2.0 - 1.0)) * max(0.2 * scale, d * 0.0028)
		: right * UV.x * max(0.03 * scale, d * 0.0011) + normalize(vec3(-slant, 1.0, 0.0)) * UV.y * max(1.1 * scale, d * 0.022);
	vC = vec2(UV.x, UV.y * 2.0 - 1.0); vW = wp; vSnow = isSnow;
	VERTEX = (VIEW_MATRIX * vec4(wp + off * step(w, total), 1.0)).xyz;
}
void fragment() {
	if (abs(vW.x) > half_size.x || abs(vW.z) > half_size.y) discard;
	ALPHA = vSnow > 0.5 ? (1.0 - smoothstep(0.35, 1.0, length(vC))) * 0.95 : (1.0 - abs(vC.x)) * smoothstep(-1.0, 0.4, vC.y) * 0.45;
	ALBEDO = vSnow > 0.5 ? snow_col : rain_col;
}
