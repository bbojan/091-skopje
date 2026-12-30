class_name Orbit
extends Node3D
## The map camera: a point on the ground looked at from a distance, tilt and heading (three.js MapControls).

var cam := Camera3D.new()
var target := Vector3.ZERO
var d := 620.0
var polar := 0.74
var az := 0.08
var goal := {} ## a view being flown to
var active := true
var map: CityMap
var invert := false
var far_extra := 20000.0
const D0 := 60.0
const D1 := 26000.0

func _ready() -> void:
	cam.fov = 28
	cam.keep_aspect = Camera3D.KEEP_HEIGHT
	add_child(cam)
	place()

static func arm(p: float, a: float) -> Vector3: return Vector3(sin(p) * sin(a), cos(p), sin(p) * cos(a))

func place() -> void:
	cam.look_at_from_position(target + arm(polar, az) * d, target, Vector3.UP)
	near_far(d)
func near_far(dist: float) -> void:
	cam.near = clampf(dist / 45.0, 0.3 if dist < 40 else 4.0, 400.0)
	cam.far = dist * 6.0 + far_extra

func go(v: Dictionary, instant := false) -> void:
	var t: Array = v.t
	var to := {"target": Vector3(t[0], t[1], t[2]), "d": v.d, "polar": v.polar, "az": v.az}
	if instant:
		target = to.target; d = to.d; polar = to.polar; az = to.az; goal = {}
		place()
		return
	to.from = {"target": target, "d": d, "polar": polar, "az": az}
	to.az = az + wrapf(to.az - az, -PI, PI)
	to.k = 0.0
	to.time = clampf(0.9 + target.distance_to(to.target) / 9000.0 + absf(log(to.d / d)) * 0.25, 1.0, 2.6)
	goal = to

func clamp_target() -> void:
	if not map or not map.loaded: return
	target.x = clampf(target.x, -map.hw, map.hw); target.z = clampf(target.z, -map.hh, map.hh)

func update(dt: float) -> void:
	if goal:
		goal.k = minf(1.0, goal.k + dt / goal.time)
		var e: float = smoothstep(0.0, 1.0, goal.k); var f: Dictionary = goal.from
		target = f.target.lerp(goal.target, e); d = exp(lerpf(log(f.d), log(goal.d), e))
		polar = lerpf(f.polar, goal.polar, e); az = lerpf(f.az, goal.az, e)
		if goal.k >= 1.0: goal = {}
	elif map and map.loaded:
		clamp_target()
		target.y = lerpf(target.y, map.terr.at(target.x, target.z), minf(1.0, dt * 6.0))
	var g := -1e9
	if map and map.loaded:
		var p := target + arm(polar, az) * d
		g = map.terr.at(p.x, p.z) + 3.0
		if p.y < g: polar = maxf(0.05, polar - minf(0.05, (g - p.y) / d))
	place()

## the ground point under a screen position
func ground_at(pos: Vector2) -> Variant:
	var o := cam.project_ray_origin(pos); var n := cam.project_ray_normal(pos)
	return Plane(Vector3.UP, target.y).intersects_ray(o, n)

func pan(rel: Vector2) -> void:
	goal = {}
	var k := 2.0 * d * tan(deg_to_rad(cam.fov) / 2.0) / get_viewport().get_visible_rect().size.y
	target += Vector3(cos(az), 0, -sin(az)) * -rel.x * k + Vector3(sin(az), 0, cos(az)) * -rel.y * k
	clamp_target()
func turn(rel: Vector2) -> void:
	goal = {}
	az = wrapf(az - rel.x * 0.005, -PI, PI)
	polar = clampf(polar - rel.y * 0.004 * (-1.0 if invert else 1.0), 0.02, 1.48)
func zoom(f: float, at: Variant = null) -> void:
	goal = {}
	var nd := clampf(d * f, D0, D1)
	if at != null:
		var p: Variant = ground_at(at)
		if p != null and p.distance_to(target) < d * 4.0: target = p.lerp(target, nd / d) if nd < d else target.lerp(p, 1.0 - nd / d)
	d = nd
	clamp_target()
