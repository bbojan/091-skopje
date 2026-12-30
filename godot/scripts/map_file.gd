class_name MapFile
extends RefCounted
## A packed map, maps/<id>.map (written by tools/pack.ts): its base and its chunks are read and unpacked on background threads.

const Q := 1.0 / 256.0
const QI := 1.0 / 1024.0
var path: String
var head: Dictionary
var _from := 0
var _jobs := {} ## name → {id, d}

func _init(id: String) -> void: path = at(id)
static func at(id: String) -> String: return "res://maps/%s.map" % id
static func has(id: String) -> bool: return FileAccess.file_exists(at(id))

## start reading "base", "lo_<k>" or "hi_<k>"
func ask(what: String, at_: Dictionary, urgent := true) -> void:
	var job := {"d": {}}
	job.id = WorkerThreadPool.add_task(_read.bind(what, at_, job), urgent, what)
	_jobs[what] = job
func ready(what: String) -> bool: return WorkerThreadPool.is_task_completed(_jobs[what].id)
## what was read (waits for it if need be)
func take(what: String) -> Dictionary:
	var job: Dictionary = _jobs[what]
	WorkerThreadPool.wait_for_task_completion(job.id)
	_jobs.erase(what)
	return job.d
func finish() -> void:
	for k in _jobs.keys(): take(k)

func _read(what: String, c: Dictionary, job: Dictionary) -> void:
	var f := FileAccess.open(path, FileAccess.READ)
	if what == "base":
		f.seek(4); var n := f.get_32(); var r := f.get_32()
		head = JSON.parse_string(f.get_buffer(n).decompress(r, FileAccess.COMPRESSION_ZSTD).get_string_from_utf8())
		_from = 12 + n
		job.d = _base(head.base, _block(f, head.at)); job.d.chunks = head.chunks
		return
	var far := what.begins_with("lo")
	var b := _block(f, c.lo_at if far else c.hi_at)
	var o := {}
	if far:
		o.lo = mesh(c.lo.lo, b); o.build = mesh(c.lo.build, b)
		o.tex = ImageTexture.create_from_image(Image.create_from_data(int(c.lo.res), int(c.lo.res), true, Image.FORMAT_DXT1, _cut(b, c.lo.tex)))
		for kind in ["trees", "forest", "cyp"]: if c.lo.has(kind): o[kind] = _inst(c.lo[kind], b)
	else:
		o.hi = mesh(c.hi.hi, b); o.gr = mesh(c.hi.gr, b)
		if c.hi.has("cars"): o.cars = _inst(c.hi.cars, b)
	job.d = o

func _block(f: FileAccess, r: Array) -> PackedByteArray:
	f.seek(_from + int(r[0]))
	return f.get_buffer(int(r[1])).decompress(int(r[2]), FileAccess.COMPRESSION_ZSTD)
static func _cut(b: PackedByteArray, r: Array) -> PackedByteArray: return b.slice(int(r[0]), int(r[0]) + int(r[1]))

static func _places(b: PackedByteArray, n: int) -> PackedVector3Array:
	var v := b.to_int32_array(); var o := PackedVector3Array(); o.resize(n)
	var x := 0; var y := 0; var z := 0; var n2 := n * 2
	for i in n:
		x += v[i]; y += v[n + i]; z += v[n2 + i]
		o[i] = Vector3(x * Q, y * Q, z * Q)
	return o

## the same from three bytes a number: all low ones, all middle ones, all high ones; a column after the other
static func _corners(b: PackedByteArray, n: int) -> PackedVector3Array:
	var o := PackedVector3Array(); o.resize(n)
	var x := 0; var y := 0; var z := 0
	var n2 := n * 2; var n3 := n * 3; var n4 := n * 4; var n5 := n * 5; var n6 := n * 6; var n7 := n * 7; var n8 := n * 8
	for i in n:
		var a := b[i] | b[n + i] << 8 | b[n2 + i] << 16; x += (a >> 1) ^ -(a & 1)
		a = b[n3 + i] | b[n4 + i] << 8 | b[n5 + i] << 16; y += (a >> 1) ^ -(a & 1)
		a = b[n6 + i] | b[n7 + i] << 8 | b[n8 + i] << 16; z += (a >> 1) ^ -(a & 1)
		o[i] = Vector3(x * Q, y * Q, z * Q)
	return o

static func mesh(m: Variant, b: PackedByteArray) -> ArrayMesh:
	if m == null: return null
	var n := int(m.v); var ni := int(m.i)
	var v := (_places(_cut(b, m.p32), n) if m.has("p32") else _corners(_cut(b, m.p), n)).to_byte_array()
	v.append_array(_cut(b, m.n))
	var d := _cut(b, m.x).to_int32_array(); var ix: PackedByteArray; var a := 0
	if n <= 65536: # two 16-bit numbers at a time
		var o := PackedInt32Array(); o.resize((ni + 1) >> 1); var i := 0
		for j in (ni + 1) >> 1:
			var p := a + d[i]; a = p + d[i + 1]; i += 2
			o[j] = p | a << 16
		ix = o.to_byte_array()
		if ni & 1: ix.resize(ni * 2)
	else:
		d.resize(ni)
		for i in ni: a += d[i]; d[i] = a
		ix = d.to_byte_array()
	var has_ := int(m.has); var x: Array = m.box
	var fmt := Mesh.ARRAY_FORMAT_VERTEX | Mesh.ARRAY_FORMAT_NORMAL | Mesh.ARRAY_FORMAT_INDEX | (RenderingServer.ARRAY_FLAG_FORMAT_CURRENT_VERSION as int)
	if has_ & 1: fmt |= Mesh.ARRAY_FORMAT_COLOR
	if has_ & 2: fmt |= Mesh.ARRAY_FORMAT_TEX_UV
	if has_ & 4: fmt |= Mesh.ARRAY_FORMAT_CUSTOM0 | Mesh.ARRAY_CUSTOM_RGBA_FLOAT << Mesh.ARRAY_FORMAT_CUSTOM0_SHIFT
	var s := {"format": fmt, "primitive": Mesh.PRIMITIVE_TRIANGLES, "vertex_data": v, "vertex_count": n, "index_data": ix, "index_count": ni,
		"aabb": AABB(Vector3(x[0], x[1], x[2]), Vector3(x[3], x[4], x[5])), "uv_scale": Vector4.ZERO}
	if has_: s.attribute_data = _cut(b, m.a)
	var out := ArrayMesh.new()
	out.set("_surfaces", [s])
	return out

static func _inst(t: Dictionary, b: PackedByteArray) -> Dictionary:
	var n := int(t.n); var o := PackedFloat32Array(); o.resize(n * 16)
	for k in 16:
		var c: Array = t.cols[k]; var j := k
		match c[0]:
			"=":
				var v: float = c[1]
				if v != 0.0: for i in n: o[j] = v; j += 16
			"@":
				var s: float = c[2]; var d := int(c[1]) - k
				for i in n: o[j] = o[j + d] * s; j += 16
			"+":
				var v := _cut(b, c[1]); var a := 0
				for i in n: var e := v[i] | v[n + i] << 8 | v[n * 2 + i] << 16; a += (e >> 1) ^ -(e & 1); o[j] = a * Q; j += 16
			"*":
				var v := _cut(b, c[1]).to_int32_array(); var a := 0
				for e in v: a += e; o[j] = a * Q; j += 16
			".":
				var v := _cut(b, c[1]).to_int32_array()
				for e in v: o[j] = e * QI; j += 16
	return {"n": n, "far": int(t.far), "b": o}

static func _grid(g: Dictionary, b: PackedByteArray) -> Dictionary: return {"s": _cut(b, g.s).to_int32_array(), "i": _cut(b, g.i).to_int32_array()}
static func _rings(g: Dictionary, b: PackedByteArray) -> Dictionary: return {"s": _cut(b, g.s).to_int32_array(), "p": _cut(b, g.p).to_vector2_array(), "grid": _grid(g.grid, b)}

static func _base(x: Dictionary, b: PackedByteArray) -> Dictionary:
	var o := x.duplicate()
	for k in ["skirt", "solid", "glass"]: o[k] = mesh(x[k], b)
	o.tex = x.tex.map(func(t): return {"key": t.key, "two": t.two, "m": mesh(t.m, b)})
	o.terrain = x.terrain.duplicate(); o.terrain.d = _cut(b, x.terrain.d)
	# the paths of cars and people: a picture of numbers, read by the shaders
	const W := 2048
	var n := int(x.path.n); var v := _cut(b, x.path.d).to_int32_array(); var h := maxi(1, ceili(float(n) / W))
	var p := PackedFloat32Array(); p.resize(W * h * 4)
	for k in 4:
		var j := k; var a := 0
		for i in range(n * k, n * (k + 1)): a += v[i]; p[j] = a * Q; j += 4
	o.path = ImageTexture.create_from_image(Image.create_from_data(W, h, false, Image.FORMAT_RGBAF, p.to_byte_array()))
	o.lamps = _places(_cut(b, x.lamps.d), int(x.lamps.n))
	o.traffic = {}
	for k in x.traffic: o.traffic[k] = {"n": int(x.traffic[k].n), "b": _cut(b, x.traffic[k].b).to_float32_array()}
	var w: Dictionary = x.walk
	o.walk = {"cell": w.cell, "gx": int(w.gx), "gz": int(w.gz), "walls": _rings(w.walls, b),
		"segs": {"d": _cut(b, w.segs.d).to_float32_array(), "grid": _grid(w.segs.grid, b)}, "areas": _rings(w.areas, b),
		"patches": w.patches.map(func(q): return {"xy": _cut(b, q.xy).to_vector2_array(), "h": _cut(b, q.h).to_float32_array()})}
	o.walk.areas.lift = _cut(b, w.areas.lift).to_float32_array()
	var f: Dictionary = x.fire
	o.fire = {"cell": f.cell, "nx": int(f.nx), "nz": int(f.nz), "cls": _cut(b, f.cls), "woods": _cut(b, f.woods).to_int32_array(), "roofs": _cut(b, f.roofs).to_float32_array()}
	return o
