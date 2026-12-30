#include "common.gdshaderinc"
// Cars, buses and people move along their ways on the GPU. An instance's transform carries the way, not a pose:
// columns (first point, points, length), (start 0…2·len, speed, sideways), (1 = no umbrella, 1 = hidden).
uniform sampler2D path : filter_nearest, repeat_disable;
uniform float t = 0.0;
uniform float size = 1.0;
uniform float bob = 0.0;
uniform bool umbrella = false;
vec3 pathAt(int i) { return texelFetch(path, ivec2(i & 2047, i >> 11), 0).xyz; }
/** world position; dir: the heading; false = not drawn */
vec3 agent(mat4 m, vec3 v, int id, out vec2 dir) {
	float len = m[0].z, d = mod(m[1].x + m[1].y * t, 2.0 * len);
	bool back = d > len;
	float f = (back ? 2.0 * len - d : d) / len * (m[0].y - 1.0);
	int i = int(m[0].x + 0.5), n = int(m[0].y + 0.5), k = clamp(int(f), 0, n - 2);
	vec3 a = pathAt(i + k), b = pathAt(i + k + 1);
	dir = normalize(b.xz - a.xz + vec2(1e-6, 0.0)) * (back ? -1.0 : 1.0);
	vec3 p = mix(a, b, f - float(k)) + vec3(-dir.y, 0.0, dir.x) * m[1].z;
	p.y += 1.0 + (m[1].y > 0.0 ? abs(sin(t * 7.0 + float(id) * 1.7)) * bob : 0.0);
	float s = (umbrella && m[2].x > 0.5) || m[2].y > 0.5 ? 0.0 : size;
	return p + vec3(dir.x * v.x - dir.y * v.z, v.y, dir.y * v.x + dir.x * v.z) * s;
}
