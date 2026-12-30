class_name Life
extends Node3D
## Everything that moves on a map by itself: cars, buses and people (on the GPU, see shaders/traffic.gdshaderinc),
## street lamps and headlights, clouds, birds, paragliders, the gondola, rain and snow.
## Ported from src/traffic.ts, src/atmos.ts, src/sky.ts, src/weather.ts, src/landmarks.ts.

const NC := 36
var map: CityMap
var look: Look
var live := true
var thin := false ## less traffic
var wt := 0.0 ## the traffic's own clock

# traffic
var _path: PackedFloat32Array
var _path_tex: Texture2D
var kinds: Dictionary = {} ## name → {n, b, mm, mat}
var _beams: Array = []
var _fled: Array = [] ## people running from a bark: [index, until]
var _held: Dictionary = {}
# оро
var oro := {}
var _dance: Array = []
# the rest
var _clouds: Array = []
var _cloud_mat: ShaderMaterial
var _cloud_u := PackedVector4Array()
var _lamps := Node3D.new()
var _head_mat: ShaderMaterial
var _pool_mat: ShaderMaterial
var _flocks: Array = []
var _birds: MultiMesh
var _gliders: Array = []
var _canopy: MultiMeshInstance3D
var _rig: MultiMeshInstance3D
var curve: PackedVector3Array ## the gondola's cable
var _cabins: Array = []
var _cable_len := 1.0
var _gt := 0.0
var _precip: MeshInstance3D
var _pm: ShaderMaterial
var sky_y := 0.0

func _init(m: CityMap, l: Look) -> void:
	map = m; look = l
	name = "Life"

func _ready() -> void:
	var b: Dictionary = map.base
	var img: Image = b.path.get_image()
	_path = img.get_data().to_float32_array()
	_path_tex = b.path
	var box := AABB(Vector3(-map.hw, -200, -map.hh), Vector3(map.hw * 2, 6000, map.hh * 2))
	for k in [["cars", "car"], ["single", "bus"], ["double", "bus2"], ["torso", "torso"], ["head", "head"], ["umbrella", "umbrella"]]:
		var t: Dictionary = b.traffic[k[0]]
		if t.n == 0: continue
		var foot: bool = k[0] in ["torso", "head", "umbrella"]
		var mt := Kit.mat("traffic", {"path": _path_tex, "bob": 0.12 if foot else 0.0, "umbrella": k[0] == "umbrella"})
		var mi := Kit.multi(Kit.geo(k[1]), t.n, t.b, mt, false, box)
		add_child(mi)
		kinds[k[0]] = {"n": t.n, "b": t.b, "mi": mi, "mat": mt}
		if not foot:
			var q := PlaneMesh.new()
			q.size = Vector2.ONE
			var bm := Kit.mat("beams", {"path": _path_tex})
			var bi := Kit.multi(q, t.n, t.b, bm, false, box)
			add_child(bi)
			_beams.append([bi, bm, k[0]])
	_make_clouds()
	_make_lamps(box)
	_make_birds(box)
	if Kit.app.cities[map.id].gliders and b.cross: _make_gliders(box)
	if b.gondola: _make_gondola()
	_make_precip()
	look.changed.connect(_on_look)
	_on_look()

# ---------------------------------------------------------------- traffic
## where agent i of a kind is now: [position, heading (tx, tz)]
func where(kind: String, i: int) -> Array:
	var b: PackedFloat32Array = kinds[kind].b
	var o := i * 16
	var ln := b[o + 8]; var d := fposmod(b[o + 1] + b[o + 5] * wt, 2.0 * ln)
	var back := d > ln
	var f := (2.0 * ln - d if back else d) / ln * (b[o + 4] - 1.0)
	var k := clampi(int(f), 0, int(b[o + 4]) - 2)
	var q := (int(b[o]) + k) * 4
	var a := Vector3(_path[q], _path[q + 1], _path[q + 2]); var c := Vector3(_path[q + 4], _path[q + 5], _path[q + 6])
	var t := Vector2(c.x - a.x, c.z - a.z).normalized() * (-1.0 if back else 1.0)
	return [a.lerp(c, f - k) + Vector3(-t.y, 0, t.x) * b[o + 9], t]

## change an agent's speed without a jump
func _speed(kind: String, i: int, v: float, flip := false) -> void:
	var b: PackedFloat32Array = kinds[kind].b
	var o := i * 16
	var d := fposmod(b[o + 1] + b[o + 5] * wt, 2.0 * b[o + 8])
	if flip: d = 2.0 * b[o + 8] - d
	b[o + 5] = v
	b[o + 1] = d - v * wt
	kinds[kind].b = b
	_push(kind, i)
func _push(kind: String, i: int) -> void:
	var b: PackedFloat32Array = kinds[kind].b
	var o := i * 16
	kinds[kind].mi.multimesh.set_instance_transform(i, Transform3D(Vector3(b[o], b[o + 4], b[o + 8]), Vector3(b[o + 1], b[o + 5], b[o + 9]), Vector3(b[o + 2], b[o + 6], b[o + 10]), Vector3.ZERO))

func _count(kind: String) -> int: return kinds[kind].n if not thin else ceili(kinds[kind].n * 0.35)

func nearest_bus(x: float, z: float, r: float) -> Dictionary:
	var best := {}
	for kind in ["single", "double"]:
		if not kinds.has(kind): continue
		for i in _count(kind):
			var w := where(kind, i)
			var d := Vector2(w[0].x - x, w[0].z - z).length()
			if d < r and (best.is_empty() or d < best.d): best = {"x": w[0].x, "z": w[0].z, "yaw": atan2(w[1].x, -w[1].y), "d": d}
	return best
## stop a random bus whose place passes `ok`: it is on fire
func hold_bus(ok: Callable) -> Dictionary:
	if not kinds.has("double"): return {}
	for t in 80:
		var kind: String = "double" if randf() < 0.5 else "single"
		var i := randi() % _count(kind)
		var w := where(kind, i); var key := "%s:%d" % [kind, i]
		if _held.has(key) or not ok.call(w[0].x, w[0].z): continue
		_speed(kind, i, 0.0); _held[key] = true
		return {"id": key, "x": w[0].x, "z": w[0].z, "double": kind == "double"}
	return {}
func release_bus(key: String) -> void:
	if not _held.erase(key): return
	var p := key.split(":")
	_speed(p[0], int(p[1]), 5.0)

func _people() -> int: return ceili(_count("torso") * clampf(1.0 - 0.6 * look.state.rain - 0.4 * look.state.snowfall, 0.3, 1.0)) if kinds.has("torso") else 0

## оро: up to 12 people nearby come and dance round (x, z)
func start_oro(x: float, z: float) -> int:
	stop_oro()
	var near := []
	for i in _people():
		var w := where("torso", i)
		var d := Vector2(w[0].x - x, w[0].z - z).length()
		if d < 120: near.append([d, i])
	near.sort_custom(func(a, b): return a[0] < b[0])
	near = near.slice(0, 12)
	if near.is_empty(): return 0
	oro = {"x": x, "z": z, "n": near.size(), "ids": near.map(func(e): return e[1])}
	for i in oro.ids:
		_hide(i, true)
		var g := Node3D.new()
		for part in [["torso", "torso"], ["head", "head"]]:
			var b: PackedFloat32Array = kinds[part[0]].b
			g.add_child(Kit.inst(Kit.geo(part[1]), Kit.mat("plain", {"tint": Color(b[i * 16 + 12], b[i * 16 + 13], b[i * 16 + 14])})))
		add_child(g)
		_dance.append(g)
	return near.size()
func stop_oro() -> void:
	if oro.is_empty(): return
	for i in oro.ids: _hide(i, false)
	for g in _dance: g.queue_free()
	_dance.clear(); oro = {}
func _hide(i: int, on: bool) -> void:
	for kind in ["torso", "head", "umbrella"]:
		var b: PackedFloat32Array = kinds[kind].b
		b[i * 16 + 6] = 1.0 if on else 0.0
		kinds[kind].b = b
		_push(kind, i)

## a bark: people within r metres run away for a few seconds, birds fly up
func scatter(x: float, z: float, r: float) -> void:
	for i in _people():
		var w := where("torso", i)
		if Vector2(w[0].x - x, w[0].z - z).length() > r: continue
		var b: PackedFloat32Array = kinds.torso.b
		var v := b[i * 16 + 5]
		var away: bool = w[1].x * (w[0].x - x) + w[1].y * (w[0].z - z) >= 0
		for kind in ["torso", "head", "umbrella"]: _speed(kind, i, maxf(v, 1.2) * 3.0, not away)
		_fled.append([i, maxf(v, 1.2), wt + 3.0])
func startle(x: float, z: float) -> void:
	for f in _flocks: if Vector2(f.x - x, f.z - z).length() < 500: f.scare = 1.0

# ---------------------------------------------------------------- building the rest
func _make_clouds() -> void:
	_cloud_mat = Kit.mat("glass")
	# clouds hang over the highest ground they can meet, 1080 m over the lowest at least
	sky_y = 1080.0
	for c in Kit.shared.clouds:
		var m := Kit.inst(Kit.geo(c.geo), _cloud_mat, false)
		var s := Vector3(c.s[0], c.s[1], c.s[2])
		m.position = Vector3(c.p[0] * map.hw, c.p[1] + sky_y, c.p[2] * map.hh)
		add_child(m)
		_clouds.append({"m": m, "s": s, "ry": c.ry, "speed": 0.7 + fmod(c.i * 0.377, 0.6)})
	_cloud_u.resize(NC)

func _make_lamps(box: AABB) -> void:
	var p: PackedVector3Array = map.base.lamps
	add_child(_lamps)
	if p.is_empty(): return
	var buf := func(dy: float, s: Vector3) -> PackedFloat32Array:
		var b := PackedFloat32Array(); b.resize(p.size() * 16)
		for i in p.size():
			var o := i * 16; var v := p[i]
			b[o] = s.x; b[o + 3] = v.x; b[o + 5] = s.y; b[o + 7] = v.y + dy; b[o + 10] = s.z; b[o + 11] = v.z
			b[o + 12] = 1; b[o + 13] = 1; b[o + 14] = 1; b[o + 15] = 0
		return b
	var q := PlaneMesh.new(); q.size = Vector2.ONE
	_pool_mat = Kit.mat("glow", {"colour": Kit.hexv("#ffb35c")})
	_head_mat = Kit.mat("unlit")
	_lamps.add_child(Kit.multi(q, p.size(), buf.call(1.25, Vector3(17, 1, 17)), _pool_mat, false, box))
	_lamps.add_child(Kit.multi(Kit.geo("lamp_head"), p.size(), buf.call(6.2, Vector3.ONE), _head_mat, false, box))
	_lamps.add_child(Kit.multi(Kit.geo("lamp_post"), p.size(), buf.call(0.0, Vector3.ONE), Kit.mat("plain", {"tint": Color.html("#4a4f5a")}), false, box))
	_lamps.visible = false

func _make_birds(box: AABB) -> void:
	var r := RandomNumberGenerator.new(); r.seed = 4711
	var n := 0
	for f in 14:
		var birds := []
		for b in 5 + r.randi() % 6: birds.append([Vector3(r.randf() - 0.5, (r.randf() - 0.5) * 0.27, r.randf() - 0.5) * 30, r.randf() * TAU]); n += 1
		_flocks.append({"cx": r.randf_range(-1, 1) * (map.hw - 1200), "cz": r.randf_range(-1, 1) * (map.hh - 900), "R": 140 + r.randf() * 260, "h": 90 + r.randf() * 120, "w": (0.06 + r.randf() * 0.06) * (1 if r.randf() < 0.5 else -1), "a": r.randf() * TAU, "birds": birds, "scare": 0.0, "x": 0.0, "z": 0.0})
	var mi := Kit.multi(Kit.geo("bird"), n, PackedFloat32Array(), Kit.mat("unlit", {"colour": Kit.hexv("#3b2f2a")}), false, box)
	_birds = mi.multimesh
	add_child(mi)

func _make_gliders(box: AABB) -> void:
	var r := RandomNumberGenerator.new(); r.seed = 1963
	var cols := ["#d8322a", "#f2c84b", "#2f6fb5", "#e98a3a", "#3e9b5f", "#8a4fa3", "#f6f3ee", "#e0457b"]
	_canopy = Kit.multi(Kit.geo("canopy"), 8, PackedFloat32Array(), Kit.plain("plain_two"), true, box)
	_rig = Kit.multi(Kit.geo("rig"), 8, PackedFloat32Array(), Kit.mat("plain", {"tint": Color.html("#2f2622")}), true, box)
	for i in 8:
		var c := Color.html(cols[i]); c.a = 0
		_canopy.multimesh.set_instance_color(i, c)
		_rig.multimesh.set_instance_color(i, Color(1, 1, 1, 0))
		var rad := 70 + r.randf() * 90
		_gliders.append({"cx": map.base.cross[0] - 1300 + r.randf() * 2700, "cz": map.base.cross[1] - 260 - r.randf() * 1150, "r": rad, "w": 10 / rad * (1 if r.randf() < 0.5 else -1), "a": r.randf() * TAU, "h": 110 + r.randf() * 210, "ph": r.randf() * TAU})
	add_child(_canopy); add_child(_rig)

func _make_gondola() -> void:
	for p in map.base.gondola: curve.append(Vector3(p[0], p[1], p[2]))
	for i in curve.size() - 1: _cable_len += curve[i].distance_to(curve[i + 1])
	for i in 10:
		var m := Kit.inst(Kit.geo("cabin"), Kit.mat("plain", {"tint": Color.html("#d8322a")}))
		add_child(m)
		_cabins.append(m)
## a point of the cable, t 0…1
func cable(t: float) -> Vector3:
	var f := clampf(t, 0, 1) * (curve.size() - 1)
	var i := mini(int(f), curve.size() - 2)
	return curve[i].lerp(curve[i + 1], f - i)

func _make_precip() -> void:
	const N := 24000
	var r := RandomNumberGenerator.new(); r.seed = 2611
	var v := PackedVector3Array(); var uv := PackedVector2Array(); var u2 := PackedVector2Array(); var ix := PackedInt32Array()
	for i in N:
		var p := Vector3(r.randf(), r.randf(), r.randf()); var w := Vector2(r.randf(), 0)
		for c in [Vector2(-1, 0), Vector2(1, 0), Vector2(1, 1), Vector2(-1, 1)]: v.append(p); uv.append(c); u2.append(w)
		for k in [0, 1, 2, 0, 2, 3]: ix.append(i * 4 + k)
	var a := []; a.resize(Mesh.ARRAY_MAX)
	a[Mesh.ARRAY_VERTEX] = v; a[Mesh.ARRAY_TEX_UV] = uv; a[Mesh.ARRAY_TEX_UV2] = u2; a[Mesh.ARRAY_INDEX] = ix
	var m := ArrayMesh.new(); m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a)
	_pm = Kit.mat("precip", {"half_size": Vector2(map.hw, map.hh)})
	_precip = Kit.inst(m, _pm, false)
	_precip.custom_aabb = AABB(Vector3.ONE * -1e6, Vector3.ONE * 2e6)
	_precip.visible = false
	add_child(_precip)

# ---------------------------------------------------------------- light and weather
func _on_look() -> void:
	var s := look.state
	var c := Color.WHITE.lerp(Kit.lin("#59608f"), s.night)
	var o: Color = s.overcast
	c = c.lerp(Color(o.r * 0.8, o.g * 0.8, o.b * 0.8), s.clouds * s.grey)
	c.a = 1
	var t := c.linear_to_srgb(); t.a = 0.68 + 0.2 * s.clouds
	_cloud_mat.set_shader_parameter("tint", t)
	_cloud_mat.set_shader_parameter("glow", Kit.vec(s.sky) * 0.35 * 0.25)
	for k in _clouds:
		k.m.basis = Basis(Vector3.UP, k.ry).scaled_local(k.s * (1.0 + 0.7 * s.clouds))
	_lamps.visible = s.night > 0.05
	if _pool_mat:
		_pool_mat.set_shader_parameter("strength", 0.6 * smoothstep(0.1, 0.9, s.night))
		_head_mat.set_shader_parameter("colour", Kit.hexv("#fff1c4") * (0.4 + 0.6 * s.night))
	for b in _beams: b[0].visible = s.night > 0.1 and live_shown
	if _canopy: _canopy.visible = s.night < 0.5 and s.rain + s.snowfall < 0.25; _rig.visible = _canopy.visible
	_precip.visible = s.rain + s.snowfall > 0.001
	_pm.set_shader_parameter("rain", s.rain); _pm.set_shader_parameter("snow", s.snowfall)
	_pm.set_shader_parameter("rain_col", Kit.vec(s.haze.lerp(Color.WHITE, 0.35)))
	_pm.set_shader_parameter("snow_col", Vector3.ONE * (1.0 - 0.55 * s.night))

var live_shown := true
func set_live(on: bool) -> void:
	live = on

var _pt := 0.0
## dist: the camera's distance to what it looks at
func update(dt: float, dist: float, eye: Vector3, at: Vector3, far := false) -> void:
	_pt += dt
	if _precip.visible:
		_pm.set_shader_parameter("t", _pt)
		_pm.set_shader_parameter("centre", eye.lerp(at, 0.35))
		_pm.set_shader_parameter("box", clampf(dist * 0.4, 50, 3000))
	if live: wt += dt
	var cs := clampf(dist / 1100.0, 1.0, 3.2); var ps := clampf(dist / 520.0, 1.25, 6.0)
	var np := _people()
	for k in kinds:
		var o: Dictionary = kinds[k]
		o.mat.set_shader_parameter("t", wt)
		var foot: bool = k in ["torso", "head", "umbrella"]
		o.mat.set_shader_parameter("size", ps if foot else cs)
		o.mi.visible = not foot or (dist < 9000 and (k != "umbrella" or look.state.rain > 0.02))
		o.mi.multimesh.visible_instance_count = np if foot else _count(k)
	for b in _beams:
		if not b[0].visible: continue
		b[1].set_shader_parameter("t", wt); b[1].set_shader_parameter("size", cs)
		b[0].multimesh.visible_instance_count = _count(b[2])
	while _fled.size() and _fled[0][2] < wt:
		var f: Array = _fled.pop_front()
		for kind in ["torso", "head", "umbrella"]: _speed(kind, f[0], f[1])
	if oro:
		var R: float = 3.2 + oro.n * 0.18
		for k in _dance.size():
			var ang: float = float(k) / oro.n * TAU + wt * 0.55
			var x: float = oro.x + cos(ang) * R; var z: float = oro.z + sin(ang) * R
			var tx := -sin(ang); var tz := cos(ang)
			_dance[k].transform = Transform3D(Basis(Vector3(tx, 0, tz) * ps, Vector3.UP * ps, Vector3(-tz, 0, tx) * ps), Vector3(x, map.terr.at(x, z) + 1.0 + absf(sin(wt * 7 + k)) * 0.3, z))
	# clouds drift from the west; their shadows are drawn by the ink pass
	for i in _clouds.size():
		var c: Dictionary = _clouds[i]; var p: Vector3 = c.m.position
		p.x += 9.0 * c.speed * dt; p.z += 2.5 * c.speed * dt
		if p.x > map.hw + 400: p.x = -map.hw - 400
		if p.z > map.hh + 400: p.z = -map.hh - 400
		c.m.position = p
		_cloud_u[i] = Vector4(p.x, p.z, c.s.x * 1.05 * (1.0 + 0.7 * look.state.clouds), p.y)
	look.ink.set_shader_parameter("clouds", _cloud_u)
	# birds
	var scale := clampf(dist / 700.0, 1.0, 5.0) if far else 1.0; var i := 0
	for f in _flocks:
		f.scare = maxf(0.0, f.scare - dt * 0.2)
		f.a += f.w * dt * (1.0 + 3.0 * f.scare)
		f.x = f.cx + cos(f.a) * f.R; f.z = f.cz + sin(f.a) * f.R
		var g: float = map.terr.at(f.x, f.z) + f.h + f.scare * 80; var sg := signf(f.w)
		var bs := Basis(Vector3.UP, atan2(sin(f.a) * sg, -cos(f.a) * sg))
		for b in f.birds:
			var flap := (0.35 + 0.65 * absf(sin(_pt * 7 + b[1]))) * 2 - 1
			_birds.set_instance_transform(i, Transform3D(bs.scaled_local(Vector3(1.6, 1.6 * flap, 1.6) * scale), Vector3(f.x + b[0].x, g + b[0].y + sin(_pt * 0.8 + b[1]) * 2, f.z + b[0].z)))
			i += 1
	if _canopy and _canopy.visible:
		for k in _gliders.size():
			var g: Dictionary = _gliders[k]
			g.a += g.w * dt
			var cx: float = g.cx + sin(_pt * 0.021 + g.ph) * 140; var cz: float = g.cz + cos(_pt * 0.017 + g.ph) * 90
			var x: float = cx + cos(g.a) * g.r; var z: float = cz + sin(g.a) * g.r; var sg := signf(g.w)
			var y := maxf(map.terr.at(cx, cz) + g.h + sin(_pt * 0.05 + g.ph) * 55, map.terr.at(x, z) + 45)
			var tr := Transform3D((Basis(Vector3.UP, atan2(sin(g.a) * sg, -cos(g.a) * sg)) * Basis(Vector3.BACK, -sg * 0.3)).scaled_local(Vector3.ONE * 1.5 * scale), Vector3(x, y, z))
			_canopy.multimesh.set_instance_transform(k, tr); _rig.multimesh.set_instance_transform(k, tr)
	if _cabins.size() and live: _gt += dt
	for k in _cabins.size():
		# up the mountain on one side, down on the other, at 5 m/s
		var t := fposmod(k / 10.0 + _gt * 5.0 / _cable_len, 1.0); var u := t * 2.0 if t < 0.5 else 2.0 - t * 2.0
		var tan := cable(minf(1.0, u + 0.004)) - cable(maxf(0.0, u - 0.004))
		_cabins[k].position = cable(u) + Vector3(-tan.z, 0, tan.x).normalized() * (2.2 if t < 0.5 else -2.2)
		_cabins[k].rotation.y = atan2(tan.x, tan.z)
