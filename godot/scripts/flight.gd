class_name Flight
extends Node3D
## The arcade planes: the usual one in the flag's colours, the F-15, the yellow Air Tractor (src/flight.ts).

const PROP := {"speed": 55.0, "boost": 140.0, "turn": 0.75, "floor": 38.0, "max": 1500.0, "start": 230.0, "back": 62.0, "up": 20.0}
const JET := {"speed": 368.0, "boost": 736.0, "turn": 0.75, "floor": 150.0, "max": 5200.0, "start": 420.0, "back": 58.0, "up": 14.0}
const MACH := 343.0
var cam: Camera3D
var ground: Callable
var hw: float
var hh: float
var edge_open: Callable
var plane := Node3D.new()
var cessna: Node3D
var tractor: Node3D
var eagle: Node3D
var banner: Banner
var flames: Array = []
var cone: Node3D
var active := false
var jet := false
var fire := false
var invert := true
var craft := PROP
var pos := Vector3.ZERO
var yaw := 0.0
var pitch := 0.0
var bank := 0.0
var speed := 55.0
var warn := ""
var cur_floor := 38.0
var floor_want := 38.0
var stunt := {}
var boosting := false
var slow := false
var sonic_t := 0.0
var sonic_new := false
var kick_t := 0.0
var kick_new := false
var dropping := false
var shooting := false
## set each frame by the app: turn, climb (−1…1), boost, slow, drop, shoot
var inp := {"turn": 0.0, "climb": 0.0, "boost": false, "slow": false, "drop": false, "shoot": false}
var aim := false; var falling := false; var aim_y := 0.0
var _aim := 0.0; var _drop := 0.0; var _side := 0.0; var _swing := 0.0
var _low := 0.0; var _clock := 0.0; var _was := false
var _cp := Vector3.ZERO

func _init(c: Camera3D, texts: Dictionary, code: String) -> void:
	cam = c
	cessna = Kit.model("plane"); tractor = Kit.model("tractor"); eagle = Kit.model("jet")
	for p in [cessna, tractor, eagle]: plane.add_child(p); p.visible = p == cessna
	for i in 4:
		var f := eagle.find_child("flame%d" % i, true, false)
		if f: flames.append(f); f.visible = false
	cone = eagle.find_child("cone", true, false)
	if cone: cone.visible = false
	plane.visible = false
	plane.rotation_order = EULER_ORDER_YXZ
	add_child(plane)
	banner = Banner.new(texts, code)
	add_child(banner)

func fwd() -> Vector3:
	var cp := cos(pitch)
	return Vector3(sin(yaw) * cp, sin(pitch), -cos(yaw) * cp)
func right() -> Vector3: return Vector3(cos(yaw), 0, sin(yaw))
func agl() -> float: return pos.y - ground.call(pos.x, pos.z)
func kmh() -> int: return roundi(speed * 3.6)

func start(at: Vector3, y: float, carry := {}) -> void:
	active = true
	yaw = y; pitch = carry.get("pitch", 0.0); bank = 0; speed = carry.get("speed", craft.speed)
	cur_floor = craft.floor; floor_want = cur_floor
	stunt = {}; _low = 0; _aim = 0; _drop = 0; _side = 0; _swing = 0; aim = false; falling = false
	banner.stop()
	var g: float = ground.call(at.x, at.z)
	pos = Vector3(at.x, g + carry.agl if carry.has("agl") else maxf(at.y, g) + craft.start, at.z)
	plane.visible = true
	_cp = pos - fwd() * (craft.back + 8) + Vector3(0, craft.up + 2, 0)
	update(0)
func stop() -> void:
	active = false; plane.visible = false; stunt = {}; banner.stop()

func set_jet(on: bool) -> void:
	if on and fire: return
	jet = on; craft = JET if on else PROP
	_show()
	for f in flames: f.visible = false
	if cone: cone.visible = false
	floor_want = craft.floor
	if active: cur_floor = maxf(cur_floor, minf(floor_want, agl()))
func set_fire(on: bool) -> void:
	fire = on
	if on: jet = false; craft = PROP
	_show()
	if not on: aim = false; falling = false; floor_want = craft.floor; banner.stop()
func _show() -> void: eagle.visible = jet; tractor.visible = fire; cessna.visible = not jet and not fire

func do_stunt(kind: String, dir: int) -> bool:
	if not active or stunt: return false
	if kind == "loop" and dir < 0 and agl() - cur_floor - 25 < 2 * speed / 1.7 + 10: _low = 1.5; return false
	stunt = {"kind": kind, "dir": dir, "a": 0.0}
	return true
func celebrate() -> void:
	banner.show_text(9, pos - fwd() * 7.5, fwd()); _swing = 4.5

func update(dt: float) -> void:
	if not active: return
	dt = minf(dt, 0.05)
	var turn := clampf(inp.turn, -1, 1); var climb := clampf(inp.climb, -1, 1) * (-1.0 if invert else 1.0)
	slow = inp.slow; boosting = inp.boost and not slow
	dropping = fire and inp.drop; shooting = jet and inp.shoot
	warn = ""
	# keep inside the map, unless a neighbouring map lies ahead of the F-15
	var m := minf(1.5 * speed / craft.turn, 0.35 * minf(hw, hh)) if jet else 450.0
	var open: bool = jet and edge_open.is_valid() and (absf(pos.x) > hw - m or absf(pos.z) > hh - m) and edge_open.call(pos.x, pos.z)
	if not open and (absf(pos.x) > hw - m or absf(pos.z) > hh - m):
		turn = clampf(wrapf(atan2(-pos.x, pos.z) - yaw, -PI, PI) * 2, -1, 1); warn = "edge"
	cur_floor += clampf(floor_want - cur_floor, -40 * dt, 14 * dt)
	var soft := 120.0 if jet else 8 + 17 * clampf((cur_floor - 8) / 30, 0, 1)
	var under: float = ground.call(pos.x, pos.z); var g := under
	if jet: for s in [0.5, 1.0, 1.8]: g = maxf(g, ground.call(pos.x + sin(yaw) * speed * s, pos.z - cos(yaw) * speed * s) - 25 * s)
	var a := pos.y - g
	if a < cur_floor + soft:
		climb = maxf(climb, (cur_floor + soft - a) / soft)
		if pos.y - under < cur_floor + 5: warn = "low"
	if pos.y > craft.max: climb = minf(climb, -0.5)
	if _low > 0: _low -= dt; if warn == "": warn = "low"
	# stunts
	var looping: bool = stunt and stunt.kind == "loop"; var roll := 0.0; var stunted := false
	if stunt:
		var st := dt * (1.7 / TAU if looping else 1 / 1.1); var left: float = 1 - stunt.a
		if looping: pitch += stunt.dir * minf(st, left) * TAU
		stunt.a += st
		if stunt.a >= 1:
			if looping: pitch -= stunt.dir * TAU
			stunted = fire; stunt = {}
		elif not looping: roll = -stunt.dir * TAU * stunt.a * stunt.a * (3 - 2 * stunt.a)
	if looping: turn = 0
	var ds: float = ((craft.boost * 0.25 if slow else craft.boost if boosting else craft.speed) - speed) * (1 - exp(-dt * 1.6))
	speed += ds
	yaw = wrapf(yaw + turn * craft.turn * dt * (0.8 + 0.2 * minf(2, craft.speed / speed)), -PI, PI)
	bank += (-turn * 0.65 - bank) * (1 - exp(-dt * 3))
	if not looping: pitch += (climb * 0.32 - pitch) * (1 - exp(-dt * 2.2))
	var f := fwd()
	pos += f * speed * dt
	if not open: pos.x = clampf(pos.x, -hw + 60, hw - 60); pos.z = clampf(pos.z, -hh + 60, hh - 60)
	pos.y = maxf(pos.y, ground.call(pos.x, pos.z) + cur_floor * (0.5 if jet else 1.0))
	plane.position = pos
	plane.rotation = Vector3(pitch, -yaw, bank + roll)
	for p in [cessna, tractor]:
		var pr: Node3D = p.find_child("prop", true, false)
		if pr: pr.rotate_z(dt * (60 if boosting else 35))
	if jet: _jet(dt, ds)
	if stunted and not (banner.visible and banner.text == 0):
		banner.show_text(6, pos - f * 7.5, f, 1); _swing = 3
	banner.update(dt, pos - f * 7.5, f)
	# chase camera
	_swing = maxf(0, _swing - dt)
	var ease := 1.0 if dt == 0 else 1 - exp(-dt * 1.7)
	_side += ((1.0 if _swing > 0 and banner.visible else 0.0) - _side) * ease
	_aim += ((1.0 if fire and (aim or falling) and _side < 0.05 else 0.0) - _aim) * ease
	_drop += ((1.0 if falling else 0.0) - _drop) * ease
	var ahead := _aim * (1 - _drop); var below := _aim * _drop; var h := clampf(pos.y - aim_y, 20, 190)
	var far := _aim * maxf(1, h / 75)
	var back: float = craft.back + maxf(0, speed - craft.speed) * (0.03 if jet else 0.12) + 46 * _side + 88 * far
	var cy := yaw - 0.62 * _side; var flat := Vector3(sin(cy), 0, -cos(cy))
	var cpitch := sin(pitch) * 0.32 if looping else pitch
	var want := pos - flat * back + Vector3(0, craft.up + 90 * far - cpitch * 30, 0)
	want.y = maxf(want.y, ground.call(want.x, want.z) + 12)
	_cp = want if dt == 0 else _cp.lerp(want, 1 - exp(-dt * 3.5))
	var look := pos + (flat if looping else f) * ((45 if jet else 30) + 100 * maxf(1, h / 75) * ahead - 12 * below - 72 * _side)
	look.y -= 0.42 * h * ahead + (0.5 * h + 16) * below
	cam.look_at_from_position(_cp, look, Vector3.UP)
	if jet and kick_t > 0:
		var k := 0.9 * kick_t * kick_t
		cam.position += Vector3(randf() - 0.5, randf() - 0.5, randf() - 0.5) * k
		cam.rotate_object_local(Vector3.BACK, (randf() - 0.5) * 0.012 * kick_t)
	_was = boosting

func _jet(dt: float, ds: float) -> void:
	if boosting and not _was: kick_t = 1; kick_new = true
	kick_t = maxf(0, kick_t - dt * 1.1)
	var before := speed - ds
	for k in [1, 2]: if before < k * MACH and speed >= k * MACH: sonic_t = 0.001; sonic_new = true
	if sonic_t > 0:
		sonic_t += dt
		var f := maxf(0, 1 - sonic_t / 0.9)
		if cone:
			cone.visible = f > 0
			cone.material_override.set_shader_parameter("tint", Color(1, 1, 1, 0.85 * f))
			cone.scale = Vector3(1 + 0.4 * (1 - f), 1 + 0.4 * (1 - f), 1 + 0.8 * (1 - f))
		if f <= 0: sonic_t = 0
	var burn := clampf((speed - craft.speed) / (craft.boost - craft.speed), 0, 1); var kick := kick_t * kick_t
	_clock += dt
	for i in flames.size():
		flames[i].visible = burn > 0.05 or kick > 0.02
		var w := 1 + 0.35 * kick
		flames[i].scale = Vector3(w, w, maxf(0.01, maxf(burn, kick) * (1 + 1.1 * kick) * (0.85 + 0.15 * sin(_clock * 40 + i))))
func sonic() -> float: return maxf(0, 1 - sonic_t / 0.9) if sonic_t > 0 else 0.0
func burner() -> float: return clampf((speed - craft.speed) / (craft.boost - craft.speed), 0, 1)
