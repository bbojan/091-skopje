class_name Eject
extends Node3D
## The F-15's pilot ejects: the seat, the parachute in the flag's gores, landing on foot (src/eject.ts).

var cam: Camera3D
var ground: Callable
var body: Node3D
var pilot: Node3D; var seat: Node3D; var chute: Node3D; var burner: Node3D
var active := false
var t := 0.0; var pos := Vector3.ZERO; var vel := Vector3.ZERO; var yaw := 0.0
var _sp := Vector3.ZERO; var _sv := Vector3.ZERO; var _cp := Vector3.ZERO; var _fell := false

func _init(c: Camera3D) -> void:
	cam = c
	body = Kit.model("eject")
	add_child(body)
	pilot = body.find_child("pilot", true, false); seat = body.find_child("seat", true, false)
	chute = body.find_child("chute", true, false); burner = body.find_child("burner", true, false)
	for n in [pilot, seat, chute]: n.rotation_order = EULER_ORDER_YXZ
	var im := ImmediateMesh.new(); var a: Array = Kit.shared.models.chute_lines
	im.surface_begin(Mesh.PRIMITIVE_LINES)
	for i in range(0, a.size(), 3): im.surface_add_vertex(Vector3(a[i], a[i + 1], a[i + 2]))
	im.surface_end()
	chute.add_child(Kit.inst(im, Kit.mat("unlit", {"colour": Kit.hexv("#4b3428")}), false))
	visible = false

func start(p: Vector3, v: Vector3, y: float) -> void:
	active = true; t = 0; pos = p + Vector3(0, 2, 0); vel = v * 0.12 + Vector3(0, 48, 0); yaw = y
	_sp = pos; _fell = false; visible = true; seat.visible = true; chute.visible = false
	if burner: burner.visible = true
	_cp = cam.position
func stop() -> void: active = false; visible = false
func agl() -> float: return pos.y - ground.call(pos.x, pos.z)

## true once landed
func update(dt: float, steer: Vector2) -> bool:
	dt = minf(dt, 0.05); t += dt
	var h := agl(); var open := t > 1.1; var f := Vector3(sin(yaw), 0, -cos(yaw))
	if not open:
		vel.y -= 9.8 * dt; vel *= exp(-dt * 0.6); _sp = pos
		if burner: burner.visible = t < 0.45
	else:
		vel.y += (-clampf(h / 6, 7, 60) - vel.y) * (1 - exp(-dt * 1.8))
		yaw += clampf(steer.x, -1, 1) * 0.7 * dt
		var drift := 4 + 6 * clampf(steer.y, 0, 1); var k := 1 - exp(-dt * 0.8)
		vel.x += (f.x * drift - vel.x) * k; vel.z += (f.z * drift - vel.z) * k
		if not _fell: _fell = true; _sv = vel + Vector3(1.5, 0, 0.5)
		if seat.visible:
			_sv.y -= 9.8 * dt; _sp += _sv * dt
			if _sp.y < ground.call(_sp.x, _sp.z): seat.visible = false
		chute.visible = true
		var e := 1 - pow(1 - minf(1, (t - 1.1) / 0.9), 3)
		chute.scale = Vector3(0.15 + 0.85 * e, 0.3 + 0.7 * e, 0.15 + 0.85 * e)
	pos += vel * dt
	var g: float = ground.call(pos.x, pos.z); var landed := open and pos.y <= g + 0.05
	if landed: pos.y = g
	var sway := sin((t - 1.1) * 1.7) * 0.12 * minf(1, h / 20) if open else 0.0
	pilot.position = pos; pilot.rotation = Vector3(sway, -yaw, 0.0 if open else sin(t * 9) * 0.3)
	var cs := chute.scale
	chute.position = pos; chute.rotation = Vector3(sway, -yaw, 0); chute.scale = cs
	seat.position = _sp; seat.rotation = Vector3(t * 2 if open else 0.0, -yaw, 0)
	var want := pos - f * 26 + Vector3(0, 8 if open else 4, 0)
	want.y = maxf(want.y, ground.call(want.x, want.z) + 3)
	_cp = _cp.lerp(want, 1 - exp(-dt * (2.5 if open else 5.0)))
	cam.look_at_from_position(_cp, pos + f * 6 + Vector3(0, 3 if open else 1, 0), Vector3.UP)
	return landed
