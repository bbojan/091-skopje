class_name Drive
extends Node3D
## The drivable ЈСП double-decker (src/drive.ts).

var cam: Camera3D
var s: Surface
var bus: Node3D
var active := false
var pos := Vector3.ZERO; var yaw := 0.0; var speed := 0.0
var north := false
var steer := 0.0; var throttle := 0.0 ## set each frame by the app
var _cp := Vector3.ZERO

func _init(c: Camera3D, surf: Surface) -> void:
	cam = c; s = surf
	var vp := Signs.bus(); add_child(vp)
	bus = Kit.model("busbig", {"sign": vp.get_texture()})
	bus.visible = false; add_child(bus)

func start(at: Vector3, want: float) -> bool:
	var r := s.road(at.x, at.z, 900, true)
	if r.is_empty(): return false
	yaw = atan2(r.t.x, -r.t.y)
	if cos(yaw - want) < 0: yaw += PI
	active = true; speed = 0; north = false; bus.visible = true
	pos = Vector3(r.at.x, s.t.at(r.at.x, r.at.y) + 1, r.at.y)
	_cp = pos + Vector3(-sin(yaw) * 42, 16, cos(yaw) * 42)
	update(0)
	return true
func stop() -> void: active = false; bus.visible = false
func kmh() -> int: return roundi(absf(speed) * 3.6)

func update(dt: float) -> void:
	dt = minf(dt, 0.05)
	var st := clampf(steer, -1, 1); var th := clampf(throttle, -1, 1)
	if th > 0: speed += 4.5 * th * dt * (2 if speed < 0 else 1)
	elif th < 0: speed += (9.0 if speed > 0.2 else 2.7) * th * dt
	else: speed = move_toward(speed, 0, 0.6 * dt)
	speed = clampf(speed, -5, 19.5)
	if st != 0: north = false
	if north:
		yaw = wrapf(yaw, -PI, PI) * exp(-dt * 4)
		if absf(yaw) < 0.003: yaw = 0; north = false
	yaw += st * 0.75 * dt * minf(1, absf(speed) / 4) * (-1 if speed < 0 else 1)
	var f := Vector2(sin(yaw), -cos(yaw)); var was := Vector2(pos.x, pos.z); var p := was + f * speed * dt
	var r := s.road(p.x, p.y, 60)
	if r:
		var allowed := maxf(0.5, r.hw + 0.6 - 1.3)
		if r.dist > allowed:
			p = r.at + (p - r.at) * allowed / r.dist
			var ry := atan2(r.t.x, -r.t.y)
			if cos(ry - yaw) < 0: ry += PI
			yaw += wrapf(ry - yaw, -PI, PI) * minf(1, dt * 2.5)
			if dt > 0: var along := (p - was).dot(f) / dt; if absf(along) < absf(speed): speed = along
	p = p.clamp(Vector2(-s.hw + 20, -s.hh + 20), Vector2(s.hw - 20, s.hh - 20))
	pos = Vector3(p.x, s.t.at(p.x, p.y) + 1, p.y)
	f = Vector2(sin(yaw), -cos(yaw))
	var a := s.t.at(p.x + f.x * 4, p.y + f.y * 4); var b := s.t.at(p.x - f.x * 4, p.y - f.y * 4)
	bus.transform = Transform3D(Basis(Vector3.UP, PI / 2 - yaw) * Basis(Vector3.BACK, atan2(a - b, 8)), pos)
	var want := Vector3(p.x - f.x * 42, pos.y + 16, p.y - f.y * 42)
	want.y = maxf(want.y, s.t.at(want.x, want.z) + 8)
	_cp = want if dt == 0 else _cp.lerp(want, 1 - exp(-dt * 3))
	cam.look_at_from_position(_cp, pos + Vector3(f.x * 16, 2, f.y * 16), Vector3.UP)
