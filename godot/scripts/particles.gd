class_name Particles
extends MultiMeshInstance3D
## CPU billboards: position, speed, size and colour over life. Kept in flat arrays.

var cap: int
var p: Array = [] ## [pos, vel, age, life, s0, s1, c0, c1, a, fall, rise, drag]
var _buf: PackedFloat32Array

func _init(n: int, m: ShaderMaterial) -> void:
	cap = n
	var q := QuadMesh.new(); q.size = Vector2(2, 2)
	multimesh = MultiMesh.new()
	multimesh.transform_format = MultiMesh.TRANSFORM_3D
	multimesh.use_colors = true
	multimesh.mesh = q
	multimesh.instance_count = n
	multimesh.visible_instance_count = 0
	material_override = m
	custom_aabb = AABB(Vector3.ONE * -1e6, Vector3.ONE * 2e6)
	cast_shadow = SHADOW_CASTING_SETTING_OFF
	_buf.resize(n * 16)

func emit(pos: Vector3, vel: Vector3, life: float, s0: float, s1: float, c0: Color, c1: Color, a := 1.0, fall := 0.0, rise := 0.0, delay := 0.0) -> void:
	if p.size() >= cap: p.pop_front()
	p.append([pos, vel, -delay, life, s0, s1, c0, c1, a, fall, rise])

func step(dt: float) -> void:
	if p.is_empty() and multimesh.visible_instance_count == 0: return
	var n := 0; var k := 0
	var d_fall := exp(-dt * 0.6); var d_air := exp(-dt * 2.2)
	for e in p:
		e[2] += dt
		if e[2] >= e[3]: continue
		p[n] = e; n += 1
		if e[2] < 0.0: continue
		var v: Vector3 = e[1] * (d_fall if e[9] else d_air)
		v.y -= 30.0 * e[9] * dt
		e[1] = v
		e[0] += (v + Vector3(4, 2, 0) * e[10]) * dt
		var t: float = e[2] / e[3]; var s: float = e[4] + (e[5] - e[4]) * sqrt(t)
		var c: Color = e[6].lerp(e[7], minf(1.0, t * 1.6)); var o := k * 16
		_buf[o] = s; _buf[o + 5] = s; _buf[o + 10] = s
		_buf[o + 3] = e[0].x; _buf[o + 7] = e[0].y + s * 0.7 * e[10]; _buf[o + 11] = e[0].z
		_buf[o + 12] = c.r; _buf[o + 13] = c.g; _buf[o + 14] = c.b; _buf[o + 15] = e[8] * (1.0 - smoothstep(0.55, 1.0, t))
		k += 1
	p.resize(n)
	multimesh.visible_instance_count = k
	if k: multimesh.buffer = _buf

func clear() -> void:
	p.clear()
	multimesh.visible_instance_count = 0
