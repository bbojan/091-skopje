class_name CityMap
extends Node3D
## One map: its base loads first (terrain heights, monuments, places), then every chunk from afar, then the detailed
## ground near the camera. All files load on background threads; at most a few chunks are added per frame.

signal ready_to_show
const TREES_HI := 1250.0
const TREES_LO := 3600.0
const GROUND := 4300.0

var id: String
var base: Dictionary
var terr: Terr
var hw: float
var hh: float
var chunks: Array = [] ## {k, box: Rect2, y, lo, hi…}
var by_k: Dictionary = {}
var ground_mat: ShaderMaterial
var ground_edge: ShaderMaterial
var facade_edge: ShaderMaterial
var far_params := {}
var plain_lin: ShaderMaterial
var glass: MeshInstance3D
var loaded := false ## the base is there
var complete := false ## every chunk is there from afar
var lite := false ## a neighbour while the F-15 flies: no detailed ground
var detail := 1.0 ## scales the detail distances (quality)
var _todo: Array = []
var _waiting: Dictionary = {}
var _n_lo := 0
var _lod_t := 0.0
var _hi_waiting: Dictionary = {}

func _init(city: String, lite_ := false) -> void:
	id = city; lite = lite_
	name = "Map_" + city

func dir() -> String: return "res://maps/%s/" % id
static func has(city: String) -> bool: return ResourceLoader.exists("res://maps/%s/base.res" % city)

func _ready() -> void:
	ResourceLoader.load_threaded_request(dir() + "base.res", "", false, ResourceLoader.CACHE_MODE_IGNORE)

func progress() -> float:
	if not loaded: return 0.05
	return 0.1 + 0.9 * _n_lo / maxf(1, chunks.size())

func _setup() -> void:
	base = (ResourceLoader.load_threaded_get(dir() + "base.res") as Baked).d
	terr = Terr.new(base.terrain)
	hw = base.meta.w / 2.0; hh = base.meta.h / 2.0
	var b := Vector4(-hw, -hh, hw, hh)
	var p := {"bounds": b, "vine_share": 0.0, "rice": Vector2.ZERO}
	if base.vine:
		p.vine_share = base.vineShare
		if base.rice != null: p.rice = Vector2(base.rice[0], base.rice[1])
	far_params = p
	ground_mat = Kit.mat("ground", p)
	ground_edge = Kit.mat("ground_edge", p)
	facade_edge = Kit.mat("facade_edge", {"bounds": b})
	plain_lin = Kit.mat("plain", {"linear_colour": true})
	add_child(Kit.inst(base.skirt, Kit.plain("plain"), false))
	if base.solid: add_child(Kit.inst(base.solid, Kit.plain("plain")))
	if base.glass:
		glass = Kit.inst(base.glass, Kit.mat("glass"), false)
		add_child(glass)
	for t in base.tex: add_child(Kit.inst(t.m, Kit.mat("textured", {"tex": Signs.landmark(t.key, t.m)})))
	for c in base.chunks:
		var r: Array = c.rect
		var o := {"k": int(c.k), "box": Rect2(r[0], r[1], r[2] - r[0], r[3] - r[1]), "y": c.y, "trees": []}
		o.edge = r[0] <= -hw + 1 or r[1] <= -hh + 1 or r[2] >= hw - 1 or r[3] >= hh - 1
		chunks.append(o)
		by_k[o.k] = o
	base.erase("skirt"); base.erase("solid"); base.erase("glass"); base.erase("tex")
	loaded = true
	_todo = chunks.duplicate()
	ready_to_show.emit()

func _dist(o: Dictionary, c: Vector3) -> float:
	var b: Rect2 = o.box
	var q := Vector2(clampf(c.x, b.position.x, b.end.x), clampf(c.z, b.position.y, b.end.y))
	return Vector3(c.x - q.x, c.y - o.y, c.z - q.y).length()

func _cam() -> Vector3:
	var c := get_viewport().get_camera_3d()
	return (c.global_position - global_position) if c else Vector3.ZERO

func _process(dt: float) -> void:
	if not loaded:
		if ResourceLoader.load_threaded_get_status(dir() + "base.res") == ResourceLoader.THREAD_LOAD_LOADED: _setup()
		return
	var cam := _cam()
	if not complete:
		if _waiting.is_empty() and _todo.size(): _todo.sort_custom(func(a, b): return _dist(a, cam) > _dist(b, cam))
		while _waiting.size() < (6 if lite else 16) and _todo.size():
			var o: Dictionary = _todo.pop_back()
			ResourceLoader.load_threaded_request("%slo_%d.res" % [dir(), o.k], "", false, ResourceLoader.CACHE_MODE_IGNORE)
			_waiting[o.k] = o
		var t0 := Time.get_ticks_usec()
		for k in _waiting.keys():
			var path := "%slo_%d.res" % [dir(), k]
			if ResourceLoader.load_threaded_get_status(path) != ResourceLoader.THREAD_LOAD_LOADED: continue
			_add_lo(_waiting[k], (ResourceLoader.load_threaded_get(path) as Baked).d)
			_waiting.erase(k)
			_n_lo += 1
			if Time.get_ticks_usec() - t0 > (2000 if lite else 12000): break
		if _n_lo == chunks.size(): complete = true
	_lod_t -= dt
	for k in _hi_waiting.keys():
		var path := "%shi_%d.res" % [dir(), k]
		if ResourceLoader.load_threaded_get_status(path) != ResourceLoader.THREAD_LOAD_LOADED: continue
		_add_hi(_hi_waiting[k], (ResourceLoader.load_threaded_get(path) as Baked).d)
		_hi_waiting.erase(k)
		break
	if _lod_t <= 0.0:
		_lod_t = 0.08
		lod(cam)

func _add_lo(o: Dictionary, d: Dictionary) -> void:
	var p := far_params.duplicate()
	p.tex = d.tex
	o.lo = Kit.inst(d.lo, Kit.mat("ground_far", p), false)
	add_child(o.lo)
	if d.build:
		o.build = Kit.inst(d.build, facade_edge if o.edge else Kit.plain("facade"))
		add_child(o.build)
	for kind in ["trees", "forest", "cyp"]:
		if not d.has(kind): continue
		var t: Dictionary = d[kind]
		var evergreen: bool = kind == "cyp"
		var lv := [Kit.geo("cyp_hi" if evergreen else "blob_hi" if kind == "trees" else "blob_mid"), Kit.geo("cyp_lo" if evergreen else "blob_lo"), Kit.geo("cyp_far" if evergreen else "blob_far")]
		var m := Kit.multi(lv[2], t.n, t.b, Kit.plain("foliage"))
		m.multimesh.visible_instance_count = t.far if t.far > 0 else -1
		add_child(m)
		o.trees.append({"m": m, "lv": lv, "far": t.far, "at": 2})

func _add_hi(o: Dictionary, d: Dictionary) -> void:
	var gm := ground_edge if o.edge else ground_mat
	o.hi = [Kit.inst(d.hi, gm, false)]
	if d.gr: o.hi.append(Kit.inst(d.gr, gm, false))
	for m in o.hi: add_child(m)
	if o.has("lo"): o.lo.visible = false
	if d.has("cars"):
		o.cars = Kit.multi(Kit.geo("car"), d.cars.n, d.cars.b, plain_lin, false)
		add_child(o.cars)

func lod(cam: Vector3) -> void:
	var want: Array = []
	for o in chunks:
		var d := _dist(o, cam) / detail
		var at := 0 if d < TREES_HI else 1 if d < TREES_LO else 2
		for t in o.trees:
			if t.at == at: continue
			t.at = at
			t.m.multimesh.mesh = t.lv[at]
			t.m.multimesh.visible_instance_count = t.far if at == 2 and t.far > 0 else -1
		if o.has("cars"): o.cars.visible = d < TREES_HI
		var has_hi: bool = o.has("hi")
		if d < GROUND and not lite:
			if not has_hi and not _hi_waiting.has(o.k): want.append([d, o])
		elif has_hi and d > GROUND * 1.25:
			for m in o.hi: m.queue_free()
			o.erase("hi")
			if o.has("cars"): o.cars.queue_free(); o.erase("cars")
			if o.has("lo"): o.lo.visible = true
	want.sort_custom(func(a, b): return a[0] < b[0])
	for w in want:
		if _hi_waiting.size() >= 6: break
		ResourceLoader.load_threaded_request("%shi_%d.res" % [dir(), w[1].k], "", false, ResourceLoader.CACHE_MODE_IGNORE)
		_hi_waiting[w[1].k] = w[1]

## nothing left to load for this view
func settled() -> bool: return complete and _hi_waiting.is_empty()

func _exit_tree() -> void:
	# finish what is being loaded, or the loader keeps it
	for k in _waiting: ResourceLoader.load_threaded_get("%slo_%d.res" % [dir(), k])
	for k in _hi_waiting: ResourceLoader.load_threaded_get("%shi_%d.res" % [dir(), k])
	if not loaded: ResourceLoader.load_threaded_get(dir() + "base.res")
