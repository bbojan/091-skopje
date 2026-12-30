class_name Water
extends Node3D
## The Air Tractor's water: the tank, the falling curtain, splash, steam and spray, the ring where it lands (src/water.ts).

const K := 0.16
const G := 11.5
const CAP := 2600
var terr: Terr
var tank := 1.0
var aim := {"t": 1.0, "p": Vector3.ZERO, "id": -1}
var mm := MultiMesh.new()
var mat: ShaderMaterial
var marker: MeshInstance3D
var time := 0.0
var blobs: Array = []
var _cur := 0; var _acc := 0.0; var _drip := 0.0; var _spray := 0.0

func _init(t: Terr) -> void:
	terr = t
	mm.transform_format = MultiMesh.TRANSFORM_3D; mm.use_custom_data = true; mm.mesh = Fire.quad(); mm.instance_count = CAP
	mat = Kit.mat("water")
	var i := MultiMeshInstance3D.new()
	i.multimesh = mm; i.material_override = mat; i.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	i.custom_aabb = AABB(Vector3.ONE * -1e6, Vector3.ONE * 2e6)
	add_child(i)
	var r := TorusMesh.new(); r.inner_radius = 10.5; r.outer_radius = 12.5; r.rings = 40; r.ring_segments = 4
	var m := StandardMaterial3D.new()
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED; m.no_depth_test = true; m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA; m.albedo_color = Color(1, 1, 1, 0.7)
	marker = Kit.inst(r, m, false); marker.scale.y = 0.05; marker.visible = false
	add_child(marker)

func emit(kind: int, p: Vector3, v: Vector3, life: float, size: float, delay := 0.0) -> void:
	mm.set_instance_transform(_cur, Transform3D(p, v, Vector3(kind, size, 0), Vector3.ZERO))
	mm.set_instance_custom_data(_cur, Color(time + delay, life, 0, 0))
	_cur = (_cur + 1) % CAP
func reset() -> void:
	tank = 1; time = 0; blobs.clear(); marker.visible = false
	for i in CAP: mm.set_instance_custom_data(i, Color(0, 0.0001, 0, 0))

func land(p: Vector3, v: Vector3, targets: Array) -> Dictionary:
	var q := p; var vt := -G / K
	for k in range(1, 121):
		var a := k * 0.07; var e := (1 - exp(-K * a)) / K
		q = Vector3(p.x + v.x * e, p.y + vt * a + (v.y - vt) * e, p.z + v.z * e)
		for t in targets:
			if q.y <= t.p.y + 1.5 and q.y > t.p.y - 14 and Vector2(q.x - t.p.x, q.z - t.p.z).length_squared() < t.r * t.r: return {"t": a, "p": q, "id": t.id}
		var g := terr.at(q.x, q.z)
		if q.y <= g: return {"t": a, "p": Vector3(q.x, g, q.z), "id": -1}
	return {"t": 8.4, "p": q, "id": -1}

func puffs(n: int, p: Vector3, spread: float, rise: float, life: float, size: float, wind := 0.0) -> void:
	for i in n:
		var a := randf() * TAU; var s := spread * (0.3 + randf() * 0.7); var d := Vector3(cos(a), 0, sin(a)) * s
		emit(1, p + d * 0.3 + Vector3(0, randf() * 1.5, 0), d + Vector3(wind, rise * (0.6 + randf() * 0.8), 0), life * (0.7 + randf() * 0.6), size * (0.7 + randf() * 0.6), randf() * 0.15)
func steam(p: Vector3, r: float) -> void:
	for i in 26:
		var a := randf() * TAU; var d := sqrt(randf()) * r
		puffs(1, p + Vector3(cos(a) * d, 0, sin(a) * d), 3, 13, 3.4, 4 + r * 0.22, 4)

static func _j(a: float, b: float) -> Vector3: return Vector3((randf() - 0.5) * a, (randf() - 0.5) * b, (randf() - 0.5) * a)

func update(dt: float, pos: Vector3, vel: Vector3, dropping: bool, targets: Array, on_hit: Callable, spill: float) -> void:
	time += dt; mat.set_shader_parameter("t", time)
	var a := pos - Vector3(0, 2.4, 0); var b := vel * 0.94 - Vector3(0, 5, 0); var rate := 1.0 if dropping else spill
	if rate > 0 and tank > 0:
		_acc += dt * rate
		while _acc >= 0.04 and tank > 0:
			_acc -= 0.04; tank = maxf(0, tank - 0.04 / 2.6)
			var h := land(a, b, targets); h.t += time; h.spill = not dropping; blobs.append(h)
			for i in 8 if dropping else 4: emit(0, a + _j(1.6, 0), b + _j(7, 5), (h.t - time) * (0.94 + randf() * 0.1), 0.8 + randf() * 0.6, randf() * 0.04)
	else: _acc = 0
	if not dropping and spill > 0 and tank > 0:
		_drip += dt
		while _drip >= 0.025: _drip -= 0.025; emit(0, a + _j(2.4, 0) + Vector3(0, 1.5, 0), b + _j(12, 6) + Vector3(0, 5, 0), maxf(0.6, aim.t) * (0.9 + randf() * 0.1), 1.5 + randf() * 1.1)
	for i in range(blobs.size() - 1, -1, -1):
		var h: Dictionary = blobs[i]
		if h.t > time: continue
		blobs.remove_at(i)
		puffs(2, h.p, 6, 4, 0.9, 2.4)
		if h.id >= 0: puffs(2, h.p, 3, 12, 2.4, 4.6, 3); on_hit.call(h.id)
	aim = land(a, b, targets)
	marker.visible = tank > 0 and (dropping or targets.any(func(t): return Vector2(t.p.x - pos.x, t.p.z - pos.z).length() < 650))
	marker.position = aim.p + Vector3(0, 1, 0)
	marker.material_override.albedo_color = Color(Color.html("#f7d83c" if aim.id >= 0 else "#ffffff"), 0.7)
	var ms: float = 1.15 + sin(time * 9) * 0.1 if aim.id >= 0 else 1.0
	marker.scale = Vector3(ms, 0.05, ms)

func scoop(dt: float, pos: Vector3, vel: Vector3) -> void:
	tank = minf(1, tank + dt / 2.4); _spray += dt
	var s := maxf(1, Vector2(vel.x, vel.z).length()); var o := Vector3(-vel.z, 0, vel.x) / s; var y := terr.at(pos.x, pos.z) + 0.6
	while _spray >= 0.03:
		_spray -= 0.03
		for k in [-1, 1]: emit(1, Vector3(pos.x, y, pos.z) + o * k * 2.7, Vector3(vel.x * 0.25, 6 + randf() * 5, vel.z * 0.25) + o * k * 5, 0.9 + randf() * 0.5, 1.5 + randf() * 0.9)
func falling() -> bool: return blobs.any(func(b): return not b.spill)
