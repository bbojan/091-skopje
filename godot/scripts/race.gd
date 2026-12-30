class_name Race
extends Node3D
## The ring race over the landmarks with the 091 balloons (src/game.ts).

const R := 26.0
var map: CityMap
var rings: Array = []
var balloons: Array = []
var beam: MeshInstance3D
var next := 0; var time := 0.0; var running := false; var finished := false; var new_best := false; var popped := 0; var flash := ""
var best := 0.0
var _clock := 0.0; var _ft := 0.0
var _done: ShaderMaterial

func _init(m: CityMap) -> void:
	map = m; visible = false
	best = Prefs.num("bestRace." + m.id, 0.0)
	var route: Array = m.base.route
	_done = Kit.mat("glass", {"tint": Color(Color.html("#b9b2a8"), 0.35)})
	var pts := route.map(func(r): return Vector3(r.p[0], r.p[1], r.p[2]))
	for i in route.size():
		var n := Kit.inst(Kit.geo("ring"), Kit.mat("glass_solid", {"tint": Color.html("#d8322a" if i % 2 else "#f7d83c"), "glow": Kit.hexv("#5a0d08" if i % 2 else "#7a5d00")}))
		var d: Vector3 = pts[mini(i + 1, pts.size() - 1)] - pts[maxi(i - 1, 0)]; d.y = 0
		n.position = pts[i]
		if d.length() > 0.1: n.basis = Basis.looking_at(d.normalized())
		add_child(n)
		rings.append({"name": route[i].name, "final": route[i].final, "p": pts[i], "n": n, "mat": n.material_override})
	var c := CylinderMesh.new(); c.top_radius = R * 0.55; c.bottom_radius = R * 0.9; c.height = 1; c.cap_top = false; c.cap_bottom = false; c.radial_segments = 24
	beam = Kit.inst(c, Kit.mat("beam", {"colour": Kit.hexv("#ffe27a") * 0.22}), false)
	add_child(beam)
	var vp := Signs.balloon(); add_child(vp)
	var bm := Kit.mat("textured", {"tex": vp.get_texture()})
	var r := RandomNumberGenerator.new(); r.seed = 91
	for i in 30:
		var k := i % (pts.size() - 1)
		var p: Vector3 = pts[k].lerp(pts[k + 1], 0.2 + r.randf() * 0.6) + Vector3((r.randf() - 0.5) * 260, (r.randf() - 0.3) * 60, (r.randf() - 0.5) * 260)
		p.y = maxf(p.y, m.terr.at(p.x, p.z) + 45)
		var g := Node3D.new()
		g.add_child(Kit.inst(Kit.geo("balloon"), bm))
		g.add_child(Kit.inst(Kit.geo("balloon_knot"), Kit.mat("plain", {"tint": Color.html("#d8322a")})))
		g.add_child(Kit.inst(Kit.geo("balloon_string"), Kit.mat("plain", {"tint": Color.html("#4b3428")}), false))
		g.position = p; add_child(g)
		balloons.append({"n": g, "home": p, "ph": r.randf() * TAU, "pop": -1.0})

func reset() -> void:
	next = 0; time = 0; running = false; finished = false; new_best = false; popped = 0; flash = ""
	for r in rings: r.n.material_override = r.mat; r.n.scale = Vector3.ONE
	for b in balloons: b.pop = -1.0; b.n.visible = true; b.n.scale = Vector3.ONE

func update(dt: float, plane: Vector3) -> void:
	_clock += dt
	if running: time += dt
	if _ft > 0: _ft -= dt; if _ft <= 0: flash = ""
	if not finished:
		var r: Dictionary = rings[next]; var g := map.terr.at(r.p.x, r.p.z)
		r.n.scale = Vector3.ONE * (1 + sin(_clock * 4) * 0.06)
		beam.visible = true
		beam.position = Vector3(r.p.x, (g + r.p.y + 900) / 2, r.p.z); beam.scale = Vector3(1, r.p.y + 900 - g, 1)
		if plane.distance_to(r.p) < R * 1.15:
			r.n.scale = Vector3.ONE; r.n.material_override = _done
			if next == 0: running = true
			next += 1
			flash = "" if next >= rings.size() else "✓ " + r.name; _ft = 2
			if next >= rings.size():
				finished = true; running = false; beam.visible = false
				new_best = best == 0 or time < best
				if new_best: best = time; Prefs.put("bestRace." + map.id, best)
	for b in balloons:
		if b.pop >= 0:
			if b.pop < 1:
				b.pop = minf(1, b.pop + dt * 5); b.n.scale = Vector3.ONE * (1 + b.pop * 0.8)
				if b.pop >= 1: b.n.visible = false
			continue
		b.n.position.y = b.home.y + sin(_clock * 1.2 + b.ph) * 2.5
		b.n.rotation.y += dt * 0.4
		if plane.distance_to(b.n.position) < 20: b.pop = 0.0; popped += 1; flash = "🎈 091!"; _ft = 1.2

static func fmt(t: float) -> String: return "%d:%04.1f" % [int(t / 60), fmod(t, 60)] if t > 0 else "–"
