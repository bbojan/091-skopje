class_name Walk
extends Node3D
## Walking as the city's person or the Шарпланинец, the other one following (src/walk.ts).

const SPEC := {"man": {"walk": 3.2, "run": 8.0, "eye": 2.106, "head": 2.210, "dist": 7.0}, "dog": {"walk": 4.0, "run": 12.0, "eye": 1.040, "head": 1.170, "dist": 5.0}}
var map: CityMap
var life: Life
var s: Surface
var cam: Camera3D
var rigs := {}
var parts := {}
var walker := "pejo"
var cabin: MeshInstance3D
var active := false
var who := "man"; var view := "third"
var pos := Vector3.ZERO; var yaw := 0.0; var cam_yaw := 0.0; var pitch := 0.35; var speed := 0.0
var run := false; var invert := false; var north := false
var move := Vector2.ZERO ## x right, y forward; set each frame
var look := Vector2.ZERO ## pixels since the last frame
var bark := 0.0
var oro: Variant = null
var ride := {}
var _phase := 0.0; var _wag := 0.0; var _cp := Vector3.ZERO; var _cy := 0.0; var _cph := 0.0; var _t := 0.0

func _init(m: CityMap, l: Life, surf: Surface, c: Camera3D) -> void:
	map = m; life = l; s = surf; cam = c
	var spec: Dictionary = Kit.app.cities[m.id]
	walker = spec.walker
	rigs = {"man": Kit.model("walker_" + walker), "dog": Kit.model("dog_dark" if spec.dark else "dog")}
	for k in rigs:
		var r: Node3D = rigs[k]; r.visible = false; add_child(r)
		var p := {"legs": [], "arms": []}
		for i in 4: var n := r.find_child("leg%d" % i, true, false); if n: p.legs.append(n)
		for i in 2: var n := r.find_child("arm%d" % i, true, false); if n: p.arms.append(n)
		for n in ["tail", "righead", "filmcam", "crank"]: p[n] = r.find_child(n, true, false)
		parts[k] = p
	var b := BoxMesh.new(); b.size = Vector3(2.6, 2.4, 2.6)
	cabin = Kit.inst(b, Kit.mat("plain", {"tint": Color.html("#d8322a")})); cabin.visible = false; add_child(cabin)

func label() -> String: return "char.dog" if who == "dog" else "char." + walker
func other() -> String: return "dog" if who == "man" else "man"

func start(at: Vector3, y: float) -> void:
	var x := at.x; var z := at.z; var r := 0.0
	while r < 200 and s.blocked(x, z): r += 4; x = at.x + cos(r) * r; z = at.z + sin(r) * r
	pos = Vector3(x, s.at(x, z), z)
	active = true; yaw = y; cam_yaw = y; speed = 0; ride = {}; oro = null; north = false
	pitch = 0.0 if view == "first" else 0.35
	_cp = Vector3(x - sin(y) * 2.5, 0, z + cos(y) * 2.5)
	update(0)
func stop() -> void:
	active = false; end_oro(); ride = {}; cabin.visible = false
	for k in rigs: rigs[k].visible = false
func end_oro() -> void:
	if oro != null: life.stop_oro(); oro = null
func swap() -> void:
	end_oro()
	var p := pos; var y := yaw
	pos = Vector3(_cp.x, s.at(_cp.x, _cp.z), _cp.z); yaw = _cy; _cp = p; _cy = y
	who = other()
func set_view(v: String) -> void: view = v; pitch = 0.0 if v == "first" else 0.35

func action() -> String:
	if ride: return ""
	if life.nearest_bus(pos.x, pos.z, 12): return "bus" if Kit.app.cities[map.id].buses else ""
	var sp: Array = map.base.planeSpot
	if Vector2(sp[0] - pos.x, sp[1] - pos.z).length() < 18: return "plane"
	if life.curve.size():
		var a := life.cable(0); var b := life.cable(1)
		var lo := a if a.y < b.y else b; var hi := b if a.y < b.y else a
		if Vector2(lo.x - pos.x, lo.z - pos.z).length() < 30: return "gondolaUp"
		if Vector2(hi.x - pos.x, hi.z - pos.z).length() < 30: return "gondolaDown"
	if who == "dog": return "bark"
	if walker == "manaki": return "filmStop" if oro != null else "film"
	return "oroStop" if oro != null else "oro"
func act(a: String) -> void:
	match a:
		"oro", "film":
			var f := Vector2(sin(yaw), -cos(yaw)) * (7 if a == "film" else 0)
			if life.start_oro(pos.x + f.x, pos.z + f.y): oro = pos
		"oroStop", "filmStop": end_oro()
		"bark": life.scatter(pos.x, pos.z, 30); life.startle(pos.x, pos.z); bark = 1.2; _wag = 2
		"gondolaUp", "gondolaDown":
			var up := a == "gondolaUp"; var first_low := life.cable(0).y < life.cable(1).y
			ride = {"t": 0.0 if up == first_low else 1.0, "dir": 1.0 if up == first_low else -1.0}; cabin.visible = true

func info() -> Dictionary:
	var best := {}; var bd := 1e9
	for e in map.base.spots:
		var d := Vector2(e.x - pos.x, e.z - pos.z).length()
		if d < e.r and d < bd: bd = d; best = e
	return best

func _anim(k: String, ph: float, v: float) -> void:
	var p: Dictionary = parts[k]; var sw := minf(1, v / 3) * 0.6 * sin(ph)
	var sg := [1, -1, -1, 1] if k == "dog" else [1, -1]
	for i in p.legs.size(): p.legs[i].rotation.z = sg[i] * sw
	for i in p.arms.size(): p.arms[i].rotation.z = (-1 if i == 0 else 1) * sw * 0.8
	if p.tail: p.tail.rotation.x = sin(_t * (22 if _wag > 0 else 6.2)) * (0.6 if _wag > 0 else 0.2)
	if k == "dog" and p.righead: p.righead.rotation.z = sin(bark * 18) * 0.15 if bark > 0 else 0.0
func _film(on: bool) -> void:
	var p: Dictionary = parts.man
	if not p.filmcam: return
	if on:
		p.filmcam.position = Vector3(0.62, 1.32, 0.05); p.filmcam.rotation = Vector3.ZERO
		p.crank.rotation.z = -_t * TAU * 2
		p.arms[1].rotation = Vector3(cos(_t * 2 * TAU) * 0.12, 0, 1.15 + sin(_t * 2 * TAU) * 0.12); p.arms[0].rotation.z = 0.15
	else:
		p.filmcam.position = Vector3(-0.02, 1.66, 0.2); p.filmcam.rotation = Vector3(0.15, 0, 1.15)
		p.arms[1].rotation = Vector3(0, 0, 2.6)
func _put(k: String, x: float, z: float, y: float, bob := 0.0) -> void:
	rigs[k].position = Vector3(x, s.at(x, z) + bob, z); rigs[k].rotation = Vector3(0, PI / 2 - y, 0)

func update(dt: float) -> void:
	dt = minf(dt, 0.05); _t += dt
	_wag = maxf(0, _wag - dt); bark = maxf(0, bark - dt)
	cam_yaw += look.x * 0.0028
	if look.x != 0: north = false
	if north:
		cam_yaw = wrapf(cam_yaw, -PI, PI) * exp(-dt * 9)
		if absf(cam_yaw) < 0.003: cam_yaw = 0; north = false
	pitch = clampf(pitch + look.y * 0.0028 * (-1 if invert else 1), -1.2 if view == "first" else -0.15, 1.25)
	look = Vector2.ZERO
	var spec: Dictionary = SPEC[who]
	if ride:
		ride.t = clampf(ride.t + ride.dir * dt / 30, 0, 1)
		var p := life.cable(ride.t)
		cabin.position = p - Vector3(0, 3.4, 0); pos = p - Vector3(0, 4.55, 0)
		rigs[who].position = pos; rigs[who].rotation.y = PI / 2 - yaw
		if ride.t == (1.0 if ride.dir > 0 else 0.0):
			pos = Vector3(p.x + 6, s.at(p.x + 6, p.z + 6), p.z + 6); ride = {}; cabin.visible = false
	else:
		var ln := minf(1, move.length()); var f := Vector2(sin(cam_yaw), -cos(cam_yaw))
		var d := f * move.y + Vector2(-f.y, f.x) * move.x
		speed += (ln * (spec.run if run else spec.walk) - speed) * minf(1, dt * 8)
		if ln > 0.05:
			yaw += wrapf(atan2(d.x, -d.y) - yaw, -PI, PI) * minf(1, dt * 10)
			d = d.normalized() * speed * dt
			var nx := pos.x + d.x; var nz := pos.z + d.y
			var bx := signf(nx - pos.x) * 0.9; var bz := signf(nz - pos.z) * 0.9 # the body stops before the wall, not in it
			if not s.blocked(nx + bx, nz + bz): pos.x = nx; pos.z = nz
			elif not s.blocked(nx + bx, pos.z): pos.x = nx
			elif not s.blocked(pos.x, nz + bz): pos.z = nz
		if view == "first": yaw = cam_yaw
		pos.x = clampf(pos.x, -s.hw + 10, s.hw - 10); pos.z = clampf(pos.z, -s.hh + 10, s.hh - 10)
		pos.y = s.at(pos.x, pos.z)
		_phase += speed * dt * (2.6 if who == "dog" else 2.2)
		var mk := walker == "manaki"
		if oro != null and Vector2(oro.x - pos.x, oro.z - pos.z).length() > (3 if mk else 14): end_oro()
		var dance: bool = oro != null and speed < 0.3 and not mk
		_put(who, pos.x, pos.z, yaw + (sin(_t * 3.3) * 0.6 if dance else 0.0), absf(sin(_t * 6.2)) * 0.15 if dance else 0.0)
		_anim(who, _t * 8.3 if dance else _phase, 3.0 if dance else speed)
	if walker == "manaki": _film(oro != null and speed < 0.3 and who == "man")
	# the companion, a couple of metres behind
	var o := other(); var b := Vector2(pos.x - sin(yaw) * 2.6 - _cp.x, pos.z + cos(yaw) * 2.6 - _cp.z); var cd := b.length()
	var cs := cd if cd > 25 else minf(cd * 2.2, SPEC[o].run) if cd > 0.6 else 0.0
	if cs > 0: b = b / cd * cs * dt; _cp += Vector3(b.x, 0, b.y); _cy = atan2(b.x, -b.y) if dt > 0 else _cy
	_cph += cs * dt * 2.4
	rigs[o].visible = active and ride.is_empty()
	_put(o, _cp.x, _cp.z, _cy); _anim(o, _cph, cs)
	rigs[who].visible = active and view == "third"
	var cp := cos(pitch); var dir := Vector3(sin(cam_yaw) * cp, -sin(pitch), -cos(cam_yaw) * cp)
	if view == "first":
		var e := pos + Vector3(0, spec.eye, 0)
		cam.look_at_from_position(e, e + dir, Vector3.UP)
	else:
		var t := pos + Vector3(0, spec.head, 0); var c: Vector3 = t - dir * spec.dist * (2.2 if ride else 1.0) + Vector3(0, 1, 0)
		c.y = maxf(c.y, s.t.at(c.x, c.z) + 0.6)
		cam.look_at_from_position(c, t, Vector3.UP)
