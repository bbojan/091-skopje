class_name Rockets
extends Node3D
## The F-15's rockets: a pair under the wings while held, smoke trails, blasts on the ground, contrails (src/rockets.ts).

const RATE := 0.32
const MAX := 10
var ground: Callable
var puffs := Particles.new(1600, Kit.mat("puff"))
var glows := Particles.new(240, Kit.mat("puff_glow"))
var softs := Particles.new(1400, Kit.mat("puff", {"kind": 1}))
var list: Array = [] ## {n, v, age, trail}
var cool := 0.0
var launched := 0
var booms: Array = []
var _left := {}
var W := Kit.lin("#efe9df"); var G := Kit.lin("#b9b2aa"); var D := Kit.lin("#6f6a66"); var SOOT := Kit.lin("#4b4440")
var FY := Kit.lin("#fff1b0"); var FO := Kit.lin("#ffa53a"); var FR := Kit.lin("#d8462a"); var GO := Kit.lin("#ffb45a"); var GW := Kit.lin("#fff4d8")

func _ready() -> void:
	for m in [puffs, softs, glows]: add_child(m)

func launch(pos: Vector3, fwd: Vector3, right: Vector3, speed: float) -> void:
	for s in [-1, 1]:
		if list.size() >= MAX: list.pop_front().n.queue_free()
		var n := Node3D.new()
		n.add_child(Kit.inst(Kit.geo("rocket"), Kit.mat("plain", {"tint": Color.html("#f1ece4")})))
		n.add_child(Kit.inst(Kit.geo("rocket_nose"), Kit.mat("plain", {"tint": Color.html("#d8322a")})))
		add_child(n)
		n.position = pos + right * s * 4.2 + Vector3(0, -1.2, 0) - fwd
		list.append({"n": n, "v": fwd * (speed + 420.0 * randf_range(0.97, 1.03)), "age": 0.0, "trail": 0.0})
		puffs.emit(n.position, Vector3.ZERO, 0.9, 2, 7, W, G, 0.8)
	launched += 1

func explode(at: Vector3) -> void:
	booms.append(at)
	glows.emit(at + Vector3(0, 6, 0), Vector3.ZERO, 0.35, 20, 70, GW, GO)
	glows.emit(at + Vector3(0, 8, 0), Vector3.ZERO, 0.6, 26, 34, GO, FR, 0.4)
	for i in 18:
		var a := randf() * TAU; var up := 0.3 + randf() * 0.9; var sp := 18 + randf() * 30; var h := sp * (1 - up * 0.5)
		puffs.emit(at + Vector3(0, 2, 0), Vector3(cos(a) * h, sp * up, sin(a) * h), 0.6 + randf() * 0.5, 4 + randf() * 3, 9 + randf() * 5, FY if randf() < 0.4 else FO, FR if randf() < 0.5 else SOOT, 1, 0, 0.3)
	for i in 16:
		var a := randf() * TAU; var sp := (25 + randf() * 45) * 0.5
		puffs.emit(at + Vector3(0, 2, 0), Vector3(cos(a) * sp, 40 + randf() * 50, sin(a) * sp), 1.4 + randf() * 0.8, 1.4, 0.8, FO, SOOT, 1, 1)
	for i in 16:
		var a := randf() * TAU; var r := 5 + randf() * 16
		puffs.emit(at + Vector3(cos(a) * r, 3 + randf() * 16, sin(a) * r), Vector3(cos(a) * 4, 7 + randf() * 9, sin(a) * 4), 4 + randf() * 3, 5 + randf() * 4, 15 + randf() * 10, D, G, 0.85, 0, 1)

func blast(at: Vector3) -> void:
	explode(at); explode(at + Vector3(8, 0, -6)); explode(at + Vector3(-7, 2, 7))

func contrail(key: int, a: Vector3, b: Vector3) -> void:
	var ln := a.distance_to(b); var left: float = _left.get(key, 0.0) + ln
	while left > 7.0:
		softs.emit(a.lerp(b, 1.0 - (left - 7.0) / maxf(ln, 1e-3)), Vector3.ZERO, 2.6 + randf() * 0.6, 0.7, 3.2, Color.WHITE, Color.WHITE, 0.55)
		left -= 7.0
	_left[key] = left

func update(dt: float, fire := false, pos := Vector3.ZERO, fwd := Vector3.FORWARD, right := Vector3.RIGHT, speed := 0.0) -> void:
	launched = 0; booms.clear()
	cool -= dt
	if fire and cool <= 0: launch(pos, fwd, right, speed); cool = RATE
	for i in range(list.size() - 1, -1, -1):
		var r: Dictionary = list[i]
		r.age += dt; r.v.y -= 4.9 * dt
		var ln: float = r.v.length() * dt; var d: Vector3 = r.v.normalized(); var p: Vector3 = r.n.position
		r.trail += ln
		while r.trail > 16.0:
			r.trail -= 16.0
			puffs.emit(p - d * r.trail + Vector3(randf() - 0.5, 0, randf() - 0.5), Vector3.ZERO, 1.1 + randf() * 0.5, 1.6, 6 + randf() * 3, W, G, 0.75, 0, 0.3)
		p += r.v * dt
		r.n.position = p
		r.n.basis = Basis(Quaternion(Vector3.FORWARD, d))
		var g: float = ground.call(p.x, p.z)
		if p.y <= g: explode(Vector3(p.x, g, p.z))
		if p.y <= g or r.age > 7.0:
			r.n.queue_free(); list.remove_at(i)
			continue
		glows.emit(p - d * 2, Vector3.ZERO, 0.05, 3.2, 2.6, GW, GO)
	for m in [puffs, glows, softs]: m.step(dt)

func busy() -> bool: return list.size() + puffs.p.size() + glows.p.size() + softs.p.size() > 0
func clear() -> void:
	for r in list: r.n.queue_free()
	list.clear(); cool = 0; _left.clear()
	for m in [puffs, glows, softs]: m.clear()
