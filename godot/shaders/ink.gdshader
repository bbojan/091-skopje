shader_type spatial;
render_mode unshaded, depth_test_disabled, depth_draw_never, cull_disabled, fog_disabled, shadows_disabled, skip_vertex_transform;
// The illustrated look, drawn over the finished 3D picture (src/post.ts): ambient occlusion, drifting cloud shadows,
// ink lines from depth and normals, colour grade, haze, the paper behind the map.
uniform sampler2D screen : hint_screen_texture, filter_nearest, repeat_disable;
uniform sampler2D depth : hint_depth_texture, filter_nearest, repeat_disable;
uniform sampler2D normals : hint_normal_roughness_texture, filter_nearest, repeat_disable;
uniform float px = 1.0;
uniform float ink_on = 1.0;
uniform float ao_on = 1.0;
uniform float cloud_shade = 0.6;
uniform float sat = 1.12;
uniform float haze_amt = 0.3;
uniform float seed = 0.0;
uniform vec3 ink_colour;
uniform vec3 paper;
uniform vec3 haze;
uniform vec3 grade = vec3(1.03, 1.0, 0.96);
uniform vec3 sun_dir = vec3(-0.6, 0.75, 0.27);
uniform vec2 haze_range = vec2(4000.0, 26000.0);
uniform vec4 clouds[36];
// 1/z is a straight line of the depth: z = P32 / (d + P22)
varying flat vec2 zk;
void vertex() { POSITION = vec4(VERTEX.xy, 1.0, 1.0); zk = vec2(PROJECTION_MATRIX[2][2], 1.0 / PROJECTION_MATRIX[3][2]); }
float inv(vec2 uv) { float d = textureLod(depth, uv, 0.0).x; return d <= 0.0 ? 0.0 : (d + zk.x) * zk.y; }
vec3 nrm(vec2 uv) { return normalize(textureLod(normals, uv, 0.0).xyz * 2.0 - 1.0); }
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void fragment() {
	vec2 uv = SCREEN_UV, texel = 1.0 / VIEWPORT_SIZE;
	float dc = textureLod(depth, uv, 0.0).x;
	float c = inv(uv);
	if (dc <= 0.0) ALBEDO = paper;
	else {
		vec3 col = textureLod(screen, uv, 0.0).rgb;
		float dist = 1.0 / max(c, 1e-7);
		if (ao_on > 0.5) {
			float ao = 0.0;
			float rpx = clamp(3.2 * PROJECTION_MATRIX[1][1] * VIEWPORT_SIZE.y * 0.5 / dist, 2.0, 28.0);
			float rot = hash(FRAGCOORD.xy + seed) * 6.2831;
			for (int k = 0; k < 4; k++) {
				float a = rot + float(k) * 0.7854;
				float rr = rpx * (0.45 + 0.55 * fract(float(k) * 0.618 + rot));
				vec2 o = vec2(cos(a), sin(a)) * rr * texel;
				float ia = inv(uv + o), ib = inv(uv - o);
				if (ia <= 0.0 || ib <= 0.0) continue;
				float dz = dist - 2.0 / (ia + ib);
				ao += smoothstep(0.15, 1.6, dz) * (1.0 - smoothstep(10.0, 35.0, dz));
			}
			col = mix(col, col * vec3(0.70, 0.70, 0.86), ao * 0.25 * 0.75);
		}
		if (cloud_shade > 0.001) {
			vec4 v = INV_PROJECTION_MATRIX * vec4(uv * 2.0 - 1.0, dc, 1.0);
			vec3 wp = (INV_VIEW_MATRIX * vec4(v.xyz / v.w, 1.0)).xyz;
			vec2 q0 = wp.xz, qs = sun_dir.xz / max(sun_dir.y, 0.15);
			float sh = 0.0;
			for (int i = 0; i < 36; i++) {
				vec4 cl = clouds[i];
				sh = max(sh, 1.0 - smoothstep(0.45, 1.0, length((q0 + qs * (cl.w - wp.y) - cl.xy) / vec2(cl.z, cl.z * 0.8))));
			}
			col = mix(col, col * vec3(0.72, 0.74, 0.88), sh * cloud_shade);
		}
		vec2 o1 = texel * px, od = o1 * 1.3;
		float l = inv(uv - vec2(od.x, 0.0)), r = inv(uv + vec2(od.x, 0.0)), d = inv(uv - vec2(0.0, od.y)), u = inv(uv + vec2(0.0, od.y));
		float de = smoothstep(0.012, 0.03, (abs(l + r - 2.0 * c) + abs(u + d - 2.0 * c)) / max(max(max(c, l), max(r, max(d, u))), 1e-7));
		vec3 nc = nrm(uv);
		float nd = max(max(1.0 - dot(nc, nrm(uv - vec2(o1.x, 0.0))), 1.0 - dot(nc, nrm(uv + vec2(o1.x, 0.0)))), max(1.0 - dot(nc, nrm(uv - vec2(0.0, o1.y))), 1.0 - dot(nc, nrm(uv + vec2(0.0, o1.y)))));
		float edge = max(de, smoothstep(0.16, 0.42, nd) * 0.8) * mix(0.9, 0.35, smoothstep(1200.0, 7000.0, dist)) * ink_on;
		float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
		col = mix(vec3(lum), col, sat);
		col = col * grade + vec3(0.012, 0.008, 0.02) * grade.r;
		col = mix(col, mix(ink_colour * 0.5, col * 0.28, 0.45), edge);
		col = mix(col, haze, smoothstep(haze_range.x, haze_range.y, dist) * haze_amt);
		ALBEDO = max(col, vec3(0.0));
	}
}
