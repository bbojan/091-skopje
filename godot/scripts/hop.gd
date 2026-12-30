class_name Hop
extends Node3D
## The F-15 from map to map: the maps ahead load round the current one, and the plane flies into them without stopping
## (src/hop.ts, the layers in src/main.ts).

signal entered(map: CityMap, moved: Transform3D)
const NEAR := 16000.0
const FAR := 26000.0
const MAX := 2
var map: CityMap
var ground: CountryGround
var near: Dictionary = {} ## id → CityMap
var seen: Array = [] ## maps ahead, not begun
var next := "" ## straight ahead
var on := false
var _t := 0.0

func begin(m: CityMap) -> void:
	map = m; on = true; _t = 0
	if not ground: ground = CountryGround.new(); add_child(ground)
	ground.set_frame(m.id); ground.visible = true; _holes()
func end() -> void:
	if not on: return
	on = false; next = ""; seen = []
	ground.visible = false
	for id in near: near[id].queue_free()
	near.clear()
	for o in map.chunks: _show(o, true)
	map.lite = false

## the ground anywhere: this map's, a neighbour's, the country's
func height(x: float, z: float) -> float:
	if absf(x) <= map.hw and absf(z) <= map.hh: return map.terr.at(x, z)
	for id in near:
		var m: CityMap = near[id]
		if not m.loaded: continue
		var p := m.transform.affine_inverse() * Vector3(x, 0, z)
		if absf(p.x) <= m.hw and absf(p.z) <= m.hh: return m.terr.at(p.x, p.z) * m.scale.y + m.position.y
	return ground.height(x, z)
func open(x: float, z: float, yaw: float) -> bool:
	var l := Geo.lat_lon(map.base.meta, x, z)
	if not Geo.in_map(map.id, l.x, l.y): return Geo.map_at(l.x, l.y, map.id) != "" or not Geo.ahead(map.id, map.base.meta, x, z, yaw).is_empty()
	return not Geo.ahead(map.id, map.base.meta, x, z, yaw).is_empty()

static func _show(o: Dictionary, v: bool) -> void:
	for k in ["lo", "build", "cars"]: if o.has(k) and is_instance_valid(o[k]): o[k].visible = v
	if o.has("hi"):
		for m in o.hi: m.visible = v
		if o.has("lo"): o.lo.visible = false
	for t in o.trees: t.m.visible = v
	o.hidden = not v
func _holes() -> void:
	var h := [Rect2(-map.hw, -map.hh, map.hw * 2, map.hh * 2)]
	for id in near:
		var m: CityMap = near[id]
		if m.complete: h.append(Rect2(m.position.x - m.hw * m.scale.x, m.position.z - m.hh * m.scale.z, m.hw * 2 * m.scale.x, m.hh * 2 * m.scale.z))
	ground.holes = h; ground._at = Vector2.INF
## each piece of ground belongs to one map: where two overlap, the one whose outline holds it is drawn
func _claim(m: CityMap) -> void:
	for o in m.chunks:
		var c: Vector2 = o.box.get_center(); var l := Geo.lat_lon(m.base.meta, c.x, c.y)
		if Geo.in_map(m.id, l.x, l.y): continue
		var other := Geo.map_at(l.x, l.y, m.id)
		var there: bool = other == map.id or (near.has(other) and near[other].complete)
		if there != o.get("hidden", false): _show(o, not there)

func update(dt: float, p: Vector3, yaw: float) -> void:
	ground.update(p.x, p.z)
	_t -= dt
	var l := Geo.lat_lon(map.base.meta, p.x, p.z)
	var here := Geo.map_at(l.x, l.y, map.id)
	if here and near.has(here) and near[here].loaded and not Geo.in_map(map.id, l.x, l.y): _enter(here); return
	if _t > 0: return
	_t = 0.5
	seen = []; next = ""
	for a in [0.0, -PI / 4, PI / 4]:
		var e := Geo.ahead(map.id, map.base.meta, p.x, p.z, yaw + a)
		if e.is_empty(): continue
		if a == 0: next = e.id
		if near.has(e.id): near[e.id].set_meta("t", Time.get_ticks_msec())
		elif e.dist < NEAR and near.size() < MAX: _load(e.id)
		elif not e.id in seen: seen.append(e.id)
	for id in near.keys():
		var m: CityMap = near[id]
		if not m.loaded: continue
		var q := m.transform.affine_inverse() * p; var d := Vector2(maxf(0, absf(q.x) - m.hw), maxf(0, absf(q.z) - m.hh)).length()
		var stale: bool = Time.get_ticks_msec() - m.get_meta("t") > 9000
		if d > FAR or (stale and d > 7000) or (stale and near.size() >= MAX and seen.size() and d > 3000):
			near.erase(id); m.queue_free(); _holes()
	for id in near: if near[id].complete and not near[id].has_meta("done"): near[id].set_meta("done", true); _holes()
	for m in [map] + near.values(): if m.loaded: _claim(m)

func _load(id: String) -> void:
	var m := CityMap.new(id, true)
	m.transform = Geo.place(id, map.id); m.set_meta("t", Time.get_ticks_msec())
	near[id] = m; get_parent().add_child(m)
func _enter(id: String) -> void:
	var m: CityMap = near[id]; var moved := m.transform.affine_inverse(); var old := map
	near.erase(id)
	map = m; map.lite = false; map.transform = Transform3D.IDENTITY
	old.lite = true; old.set_meta("t", Time.get_ticks_msec()); near[old.id] = old
	for k in near: near[k].transform = Geo.place(k, id)
	ground.set_frame(id); ground.mesh = null; _holes(); _t = 0
	entered.emit(map, moved)

func state(id: String) -> String:
	if id == map.id: return "current"
	if near.has(id): return "ready" if near[id].complete else "downloading"
	return "waiting" if id in seen else "open"
func progress(id: String) -> float: return near[id].progress() if near.has(id) else 0.0
