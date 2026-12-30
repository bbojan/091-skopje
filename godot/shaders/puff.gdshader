shader_type spatial;
render_mode unshaded, blend_mix, depth_draw_never, shadows_disabled, fog_disabled, cull_disabled, skip_vertex_transform;
// Rocket smoke, blasts, contrails: round billboards in the fire's drawn style (src/rockets.ts). An instance: origin, scale x.
// kind 0 a bumpy puff in two flat tones, 1 a soft puff with no edge
uniform int kind = 0;
varying vec2 vC;
varying flat float vSeed;
varying flat float vNear;
void vertex() {
	vC = VERTEX.xy; vSeed = fract(float(INSTANCE_ID) * 0.618);
	vec3 c = MODEL_MATRIX[3].xyz; float s = length(MODEL_MATRIX[0].xyz);
	vNear = kind == 0 ? smoothstep(90.0, 420.0, distance(c, CAMERA_POSITION_WORLD)) : 1.0; // the plane flies through its own rockets' smoke: it stays in sight
	VERTEX = (VIEW_MATRIX * vec4(c, 1.0)).xyz + vec3(vC * s, 0.0);
}
void fragment() {
	if (kind == 0) {
		float ang = atan(vC.y, vC.x);
		float r = length(vC) + 0.07 * sin(ang * 5.0 + vSeed * 40.0) + 0.04 * sin(ang * 9.0 - vSeed * 26.0);
		ALPHA = (1.0 - smoothstep(0.78, 0.9, r)) * COLOR.a * vNear;
		ALBEDO = COLOR.rgb * mix(0.82, 1.06, step(0.0, dot(vC, vec2(-0.6, 0.8)) + 0.15));
	} else {
		ALPHA = (1.0 - smoothstep(0.2, 1.0, length(vC))) * COLOR.a;
		ALBEDO = COLOR.rgb;
	}
}
