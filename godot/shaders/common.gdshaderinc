// shared by every surface of the map: time, weather and season uniforms, three.js's hemisphere light, noise
global uniform float g_time;
global uniform float g_night;
global uniform float g_wet;
global uniform float g_snow;
global uniform float g_snow_line;
global uniform vec3 g_puddle;
global uniform float g_autumn;
global uniform float g_winter;
global uniform float g_spring;
global uniform float g_burn_on;
global uniform float g_near;
global uniform vec3 g_sky;
global uniform vec3 g_gnd;
global uniform vec3 g_sun_dir;
global uniform vec4 g_burn0;
global uniform vec4 g_burn1;
global uniform vec4 g_burn2;
global uniform vec4 g_burn3;
global uniform vec4 g_burn4;
global uniform vec4 g_burn5;

vec3 lin(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), c)); }
/** light from the sky above and the ground below (three.js HemisphereLight) */
vec3 hemi(float ny) { return mix(g_gnd, g_sky, 0.5 * ny + 0.5); }
float wxHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float wxNoise(vec2 p) {
	vec2 i = floor(p), f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(wxHash(i), wxHash(i + vec2(1.0, 0.0)), f.x), mix(wxHash(i + vec2(0.0, 1.0)), wxHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float burnOne(vec4 b, vec2 p, float edge) { return b.w * (1.0 - smoothstep(b.z * edge, max(b.z, 0.001), distance(p, b.xy))); }
/** how strongly a point is burnt by the fires, 0…1 */
float burnAt(vec2 p, float edge) {
	return max(max(max(burnOne(g_burn0, p, edge), burnOne(g_burn1, p, edge)), max(burnOne(g_burn2, p, edge), burnOne(g_burn3, p, edge))), max(burnOne(g_burn4, p, edge), burnOne(g_burn5, p, edge)));
}
