class_name Fire
extends Node3D
## Firefighting: at most two fires (forest, roof, bus), flames and smoke on the GPU, the best count (src/fire.ts).

const KIND := {"forest": {"hp0": 0.35, "grow": 1 / 85.0, "tough": 0.8, "pad": 9.0, "w": 0.45}, "building": {"hp0": 0.4, "grow": 0.01, "tough": 0.55, "pad": 12.0, "w": 0.35}, "bus": {"hp0": 0.6, "grow": 1 / 220.0, "tough": 0.3, "pad": 12.0, "w": 0.2}}
var map: CityMap
var life: Life
var look: Look
var f: Dictionary
var water: Water
var slots: Array = []
var marks: Array = []
var on := false
var out := 0; var best := 0; var flash := ""; var scooping := false; var over_water := false
var time := 0.0
var _ft := 0.0; var _spawn := 0.0; var _mark := 0

static func quad() -> ArrayMesh:
	var a := []; a.resize(Mesh.ARRAY_MAX)
	a[Mesh.ARRAY_VERTEX] = PackedVector3Array([Vector3(-1, 0, 0), Vector3(1, 0, 0), Vector3(1, 1, 0), Vector3(-1, 1, 0)]); a[Mesh.ARRAY_INDEX] = PackedInt32Array([0, 1, 2, 0, 2, 3])
	var m := ArrayMesh.new(); m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a); return m
static func seeded(n: int, m: Material) -> MultiMeshInstance3D:
	var mm := MultiMesh.new(); mm.transform_format = MultiMesh.TRANSFORM_3D; mm.use_custom_data = true; mm.mesh = quad(); mm.instance_count = n
	for i in n: mm.set_instance_custom_data(i, Color(randf(), randf(), randf(), randf()))
	var i := MultiMeshInstance3D.new(); i.multimesh = mm; i.material_override = m; i.visible = false
	i.custom_aabb = AABB(Vector3.ONE * -1e6, Vector3.ONE * 2e6); i.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	return i

func _init(m: CityMap, l: Life, k: Look) -> void:
	map = m; life = l; look = k; f = m.base.fire; visible = false
	best = int(Prefs.num("bestFire"))
	for i in 5:
		var s := {"state": "", "fm": Kit.mat("fire"), "sm": Kit.mat("smoke"), "gm": Kit.mat("glow", {"colour": Kit.hexv("#ff8a2c")}), "mark": -1, "bus": ""}
		s.sm.render_priority = 5; s.fm.render_priority = 6
		s.flames = seeded(64, s.fm); s.smoke = seeded(52, s.sm)
		var p := PlaneMesh.new(); p.size = Vector2.ONE
		s.glow = Kit.inst(p, s.gm, false); s.glow.visible = false
		for n in [s.flames, s.smoke, s.glow]: add_child(n)
		slots.append(s)
	marks.resize(6); marks.fill(Vector4.ZERO)
	water = Water.new(m.terr); water.mat.render_priority = 7; add_child(water)

func _inside(x: float, z: float) -> bool: return absf(x) < map.hw - 750 and absf(z) < map.hh - 750
func is_water(x: float, z: float) -> bool:
	var i := int((x + map.hw) / f.cell); var j := int((z + map.hh) / f.cell)
	if i < 1 or j < 1 or i >= f.nx - 1 or j >= f.nz - 1: return false
	var k: int = j * f.nx + i
	for q in [0, -1, 1, -f.nx, f.nx]: if f.cls[k + q] == 2: return true
	return false
func burning() -> Array: return slots.filter(func(s): return s.state == "burn")
func _shape(s: Dictionary, g: float) -> Array:
	match s.kind:
		"forest": return [9 + 21 * g, 13 + 17 * g, 150 + 230 * g, 0.75 + 0.45 * g]
		"building": return [s.rad * (0.55 + 0.45 * g), 8 + 11 * g, 130 + 200 * g, 0.65 + 0.4 * g]
	return [3.4, 5 + 3.5 * g, 80 + 60 * g, 0.42]
func _off(s: Dictionary) -> void:
	s.state = ""
	for n in [s.flames, s.smoke, s.glow]: n.visible = false
	if s.bus: life.release_bus(s.bus); s.bus = ""

func ignite(kind: String, plane: Vector3, yaw: float, first := false) -> bool:
	var fw := Vector2(sin(yaw), -cos(yaw)); var others := burning()
	var ok := func(x: float, z: float) -> bool:
		if not _inside(x, z): return false
		var d := Vector2(x - plane.x, z - plane.z); var l := d.length()
		if (l < 1100 or l > 2600 or d.dot(fw) / l < 0.8) if first else (l < 900 or l > 5500): return false
		return others.all(func(o): return Vector2(o.p.x - x, o.p.z - z).length() > 1000)
	var x := 0.0; var z := 0.0; var top := 0.0; var rad := 10.0; var tall := 0.0; var id := ""; var found := false
	if kind == "bus":
		var b := life.hold_bus(ok)
		if b: x = b.x; z = b.z; id = b.id; tall = 5.4 if b.double else 4.0; found = true
	else:
		for k in 400:
			if kind == "forest":
				if f.woods.is_empty(): break
				var c: int = f.woods[randi() % f.woods.size()]
				x = -map.hw + (c % f.nx + 0.5) * f.cell; z = -map.hh + (c / f.nx + 0.5) * f.cell
			else:
				if f.roofs.is_empty(): break
				var o: int = randi() % (f.roofs.size() / 4) * 4
				x = f.roofs[o]; z = f.roofs[o + 1]; top = f.roofs[o + 2]; rad = f.roofs[o + 3]
			found = ok.call(x, z)
			if found: break
	if not found: return false
	var s: Variant = null
	for q in slots: if q.state == "": s = q; break
	if s == null: for q in slots: if q.state == "out" and (s == null or q.stop < s.stop): s = q
	if s == null: if id: life.release_bus(id); return false
	if s == null: return false
	_off(s)
	var g := map.terr.at(x, z); var forest := kind == "forest"
	s.state = "burn"; s.kind = kind; s.rad = rad; s.bus = id; s.hp = KIND[kind].hp0; s.show = 0.0; s.wet = 0.0; s.mark = -1 if kind == "building" else _new_mark(x, z)
	s.p = Vector3(x, g + 4 if forest else top - 0.6 if kind == "building" else g + tall - 1.6, z)
	s.top = g + 9 if forest else top if kind == "building" else g + tall
	var sl := Vector2(map.terr.at(x + 12, z) - map.terr.at(x - 12, z), map.terr.at(x, z + 12) - map.terr.at(x, z - 12)) / 24 if forest else Vector2.ZERO
	for m in [s.fm, s.sm]: m.set_shader_parameter("at", s.p); m.set_shader_parameter("slope", sl)
	s.sm.set_shader_parameter("t0", time); s.sm.set_shader_parameter("t1", 1e9)
	s.sm.set_shader_parameter("dark", Kit.hexv("#6b5f57" if forest else "#3a3330")); s.sm.set_shader_parameter("light", Kit.hexv("#e4ded6" if forest else "#a39b94" if kind == "building" else "#857e78"))
	s.up = Quaternion(Vector3.UP, Vector3(-sl.x, 1, -sl.y).normalized())
	s.glow.position = s.p + Vector3(0, 1.5 if forest else 0.9, 0)
	for n in [s.flames, s.smoke, s.glow]: n.visible = true
	flash = kind; _ft = 3
	return true
func _new_mark(x: float, z: float) -> int:
	for k in marks.size():
		var i := (_mark + k) % marks.size()
		if slots.any(func(s): return s.state == "burn" and s.mark == i): continue
		_mark = (i + 1) % marks.size(); marks[i] = Vector4(x, z, 1, 0); return i
	return -1
func spawn(plane: Vector3, yaw: float, first := false) -> void:
	var r := randf(); var order := ["forest", "building", "bus"]; var pick := "forest"
	for k in order: r -= KIND[k].w; if r <= 0: pick = k; break
	order.erase(pick); order.push_front(pick)
	for k in order: if ignite(k, plane, yaw, first): return
	if first: spawn(plane, yaw)
func hit(id: int) -> void:
	var s: Dictionary = slots[id]
	if s.state != "burn": return
	s.hp -= 0.03 / KIND[s.kind].tough; s.wet = 5.0
	if s.hp > 0.03: return
	s.state = "out"; s.hp = 0.0; s.stop = time; s.sm.set_shader_parameter("t1", time)
	water.steam(Vector3(s.p.x, s.top, s.p.z), _shape(s, s.show)[0])
	out += 1
	if out > best: best = out; Prefs.put("bestFire", best)
	flash = "out"; _ft = 3; _spawn = 5 + randf() * 5
	put_out.emit()
signal put_out

func start(plane: Vector3, yaw: float) -> void:
	stop(); on = true; out = 0; visible = true; water.reset(); spawn(plane, yaw, true); _spawn = 16
func stop() -> void:
	on = false; flash = ""; scooping = false; over_water = false; visible = false
	for s in slots: _off(s)
	marks.fill(Vector4.ZERO); _globals()
	RenderingServer.global_shader_parameter_set("g_burn_on", 0.0)
func _globals() -> void: for i in 6: RenderingServer.global_shader_parameter_set("g_burn%d" % i, marks[i])

func update(dt: float, plane: Vector3, vel: Vector3, yaw: float, dropping: bool, stunting: bool) -> void:
	if not on: return
	time += dt; var night: float = look.state.night
	if _ft > 0: _ft -= dt; if _ft <= 0: flash = ""
	if burning().size() < 2:
		_spawn -= dt
		if _spawn <= 0: spawn(plane, yaw); _spawn = 6 + randf() * 5
	var targets := []
	for id in slots.size():
		var s: Dictionary = slots[id]
		if s.state == "": continue
		if s.state == "burn":
			s.wet -= dt
			if s.wet <= 0: s.hp = minf(1, s.hp + dt * KIND[s.kind].grow * (1 - 0.6 * look.state.rain))
		elif time - s.stop > 26: _off(s); continue
		elif s.bus and time - s.stop > 6: life.release_bus(s.bus); s.bus = ""
		s.show += (s.hp - s.show) * (1 - exp(-dt * 2.5))
		var h := _shape(s, s.show); var alive := 1.0 if s.state == "burn" else maxf(0, 1 - (time - s.stop) / 0.8)
		s.fm.set_shader_parameter("t", time); s.fm.set_shader_parameter("r", h[0]); s.fm.set_shader_parameter("h", h[1] * alive); s.fm.set_shader_parameter("hot", 1 + 0.15 * night)
		s.sm.set_shader_parameter("t", time); s.sm.set_shader_parameter("r", h[0]); s.sm.set_shader_parameter("h", h[2]); s.sm.set_shader_parameter("scale", h[3]); s.sm.set_shader_parameter("night", night)
		s.flames.visible = alive > 0; s.glow.visible = alive > 0
		s.glow.basis = Basis(s.up).scaled(Vector3.ONE * (h[0] * 5 + 14))
		s.gm.set_shader_parameter("strength", (0.22 + 0.6 * night) * alive * (0.9 + 0.1 * sin(time * 11 + id)))
		if s.state == "burn":
			targets.append({"id": id, "p": Vector3(s.p.x, s.top, s.p.z), "r": h[0] + KIND[s.kind].pad})
			if s.mark >= 0: var m: Vector4 = marks[s.mark]; m.z = maxf(m.z, 7.0 if s.kind == "bus" else h[0] * 1.1); m.w = minf(1, m.w + dt / 10); marks[s.mark] = m
	_globals(); RenderingServer.global_shader_parameter_set("g_burn_on", 1.0)
	over_water = is_water(plane.x, plane.z)
	scooping = over_water and water.tank < 1 and plane.y - map.terr.at(plane.x, plane.z) < 17
	if scooping: water.scoop(dt, plane, vel)
	water.mat.set_shader_parameter("dim", 1 - 0.78 * night)
	water.update(dt, plane, vel, dropping, targets, hit, 0.1 if stunting else 0.0)
