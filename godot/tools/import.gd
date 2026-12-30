extends SceneTree
## Packs what tools/bake.ts wrote (bake/<id>/) into Godot resources (maps/<id>/), which load fast and in the background:
##   base.res     the terrain heights, traffic, landmarks, places, what blocks walking …
##   lo_<k>.res   a 1 km chunk from afar: its ground as a texture, buildings, trees
##   hi_<k>.res   the chunk's detailed ground and parked cars, loaded near the camera
## godot --headless --path godot --script res://tools/import.gd -- shared skopje …

var raw: FileAccess

func _init() -> void:
	for id in OS.get_cmdline_user_args():
		var t := Time.get_ticks_msec()
		if id == "shared": shared()
		elif id == "country": country()
		elif id.begins_with("tex:"): pictures(id.trim_prefix("tex:"))
		else: city(id)
		print("%s: packed in %.1f s" % [id, (Time.get_ticks_msec() - t) / 1000.0])
	quit()

func read(id: String) -> Dictionary:
	raw = FileAccess.open("res://bake/%s/raw.bin" % id, FileAccess.READ)
	return JSON.parse_string(FileAccess.get_file_as_string("res://bake/%s/index.json" % id))

func bytes(r: Array) -> PackedByteArray:
	raw.seek(int(r[0]))
	return raw.get_buffer(int(r[1]))

func mesh(m: Variant) -> ArrayMesh:
	if m == null: return null
	var a := []
	a.resize(Mesh.ARRAY_MAX)
	a[Mesh.ARRAY_VERTEX] = bytes(m.p).to_vector3_array()
	a[Mesh.ARRAY_NORMAL] = bytes(m.n).to_vector3_array()
	var fmt := 0
	if m.has("c"):
		var cb := bytes(m.c)
		var cols := PackedColorArray()
		cols.resize(int(m.v))
		for i in int(m.v):
			cols[i] = Color8(cb[i * 4], cb[i * 4 + 1], cb[i * 4 + 2], cb[i * 4 + 3])
		a[Mesh.ARRAY_COLOR] = cols
	if m.has("u"): a[Mesh.ARRAY_TEX_UV] = bytes(m.u).to_vector2_array()
	if m.has("f"):
		a[Mesh.ARRAY_CUSTOM0] = bytes(m.f).to_float32_array()
		fmt |= Mesh.ARRAY_CUSTOM_RGBA_FLOAT << Mesh.ARRAY_FORMAT_CUSTOM0_SHIFT
	a[Mesh.ARRAY_INDEX] = bytes(m.x).to_int32_array()
	var out := ArrayMesh.new()
	out.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a, [], {}, fmt)
	return out

func save(d: Dictionary, path: String) -> void:
	var r := Baked.new()
	r.d = d
	var e := ResourceSaver.save(r, path, ResourceSaver.FLAG_COMPRESS)
	if e != OK: push_error("%s: %s" % [path, error_string(e)])

func grid(g: Dictionary) -> Dictionary:
	return {"s": bytes(g.s).to_int32_array(), "i": bytes(g.i).to_int32_array()}

func rings(g: Dictionary) -> Dictionary:
	return {"s": bytes(g.s).to_int32_array(), "p": bytes(g.p).to_vector2_array(), "grid": grid(g.grid)}

## a map's ground pictures as the graphics card reads them (BC1 with its smaller copies), for tools/pack.ts
func pictures(id: String) -> void:
	var x := read(id); var at := []; var n := 0
	var f := FileAccess.open("res://bake/%s/tex.bin" % id, FileAccess.WRITE)
	for c in x.chunks:
		var img := Image.create_from_data(int(c.tex.res), int(c.tex.res), false, Image.FORMAT_RGB8, bytes(c.tex.d))
		img.generate_mipmaps(); img.compress(Image.COMPRESS_S3TC, Image.COMPRESS_SOURCE_SRGB)
		if img.get_format() != Image.FORMAT_DXT1: push_error("not BC1"); return
		var b := img.get_data()
		f.store_buffer(b); at.append([n, b.size()]); n += b.size()
	f.close()
	FileAccess.open("res://bake/%s/tex.json" % id, FileAccess.WRITE).store_string(JSON.stringify(at))

func shared() -> void:
	var x := read("shared")
	DirAccess.make_dir_recursive_absolute("res://data")
	var geos := {}
	for k in x.geos: geos[k] = mesh(x.geos[k])
	save({"geos": geos, "models": x.models, "clouds": x.clouds}, "res://data/shared.res")

func city(id: String) -> void:
	var x := read(id)
	var dir := "res://maps/" + id
	DirAccess.make_dir_recursive_absolute(dir)
	var list := []
	for c in x.chunks:
		var k := int(c.k)
		var lo := {"lo": mesh(c.lo), "build": mesh(c.get("build"))}
		var res := int(c.tex.res)
		var img := Image.create_from_data(res, res, false, Image.FORMAT_RGB8, bytes(c.tex.d))
		img.generate_mipmaps()
		img.compress(Image.COMPRESS_S3TC if OS.get_environment("S3TC") else Image.COMPRESS_BPTC, Image.COMPRESS_SOURCE_SRGB)
		lo.tex = ImageTexture.create_from_image(img)
		for kind in ["trees", "forest", "cyp"]:
			if c.has(kind): lo[kind] = {"n": int(c[kind].n), "far": int(c[kind].far), "b": bytes(c[kind].b).to_float32_array()}
		var hi := {"hi": mesh(c.hi), "gr": mesh(c.get("gr"))}
		if c.has("cars"): hi.cars = {"n": int(c.cars.n), "b": bytes(c.cars.b).to_float32_array()}
		save(lo, "%s/lo_%d.res" % [dir, k])
		save(hi, "%s/hi_%d.res" % [dir, k])
		list.append({"k": k, "rect": c.rect, "y": c.y})
	var base := {"skirt": mesh(x.skirt), "solid": mesh(x.landmarks.solid), "glass": mesh(x.landmarks.glass), "tex": []}
	for t in x.landmarks.tex: base.tex.append({"key": t.key, "two": t.two, "m": mesh(t.m)})
	var tr: Dictionary = x.terrain
	tr.d = bytes(tr.d)
	var W := 2048
	var pd := bytes(x.path.d)
	var ph := maxi(1, ceili(float(x.path.n) / W))
	pd.resize(W * ph * 16)
	base.path = ImageTexture.create_from_image(Image.create_from_data(W, ph, false, Image.FORMAT_RGBAF, pd))
	base.traffic = {}
	for k in x.traffic: base.traffic[k] = {"n": int(x.traffic[k].n), "b": bytes(x.traffic[k].b).to_float32_array()}
	base.lamps = bytes(x.lamps.d).to_vector3_array()
	var w: Dictionary = x.walk
	base.walk = {"cell": w.cell, "gx": int(w.gx), "gz": int(w.gz), "walls": rings(w.walls),
		"segs": {"d": bytes(w.segs.d).to_float32_array(), "grid": grid(w.segs.grid)},
		"areas": rings(w.areas), "patches": []}
	base.walk.areas.lift = bytes(w.areas.lift).to_float32_array()
	for p in w.patches: base.walk.patches.append({"xy": bytes(p.xy).to_vector2_array(), "h": bytes(p.h).to_float32_array()})
	var f: Dictionary = x.fire
	base.fire = {"cell": f.cell, "nx": int(f.nx), "nz": int(f.nz), "cls": bytes(f.cls), "woods": bytes(f.woods).to_int32_array(), "roofs": bytes(f.roofs).to_float32_array()}
	for k in ["id", "name", "code", "meta", "vine", "vineShare", "rice", "stats", "gondola", "labels", "views", "route", "spots", "cross", "planeSpot"]: base[k] = x[k]
	base.terrain = tr
	base.chunks = list
	save(base, dir + "/base.res")

## the whole country at 100 m (public/country.png): the relief of the Macedonia view with its colours, the zone under
## every point, the radar's picture, the height and cover grids for the F-15's ground
func country() -> void:
	var web := ProjectSettings.globalize_path("res://").path_join("../public")
	var m: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(web + "/country.json"))
	var zones: Array = JSON.parse_string(FileAccess.get_file_as_string("res://data/app.json")).zones
	var img := Image.load_from_file(web + "/country.png")
	img.convert(Image.FORMAT_RGB8)
	var px := img.get_data()
	var nx := int(m.nx); var nz := int(m.nz); var n := nx * nz
	var h := PackedFloat32Array(); h.resize(n)
	var cv := PackedByteArray(); cv.resize(n)
	for k in n: h[k] = m.min + px[k * 3] * 256 + px[k * 3 + 1]; cv[k] = px[k * 3 + 2]
	var pal: Array = ["#d3d49c", "#b4cf72", "#dccf8e", "#5aa53e", "#86c4d4", "#e9c9b0", "#d9cdb8", "#b9c16a"].map(func(c): return Color.html(c).srgb_to_linear())
	var paper := Color.html("#f2e8d8").srgb_to_linear(); var snowy := Color.html("#efe9e0").srgb_to_linear()
	var colour := func(k: int, pale: float) -> Color:
		var c: int = cv[k] & 127; var o: Color = pal[c if c < 8 else 0]
		if c != 4: o = o.lerp(snowy, smoothstep(1900.0, 2500.0, h[k]) * 0.7)
		return o if cv[k] >> 7 else o.lerp(paper, pale)
	# the relief: every third cell, 1:20, heights ×2.6
	const ST := 3
	var gw := (nx - 1) / ST + 1; var gh := (nz - 1) / ST + 1; var S: float = m.cell / 20.0
	var X0 := -(nx - 1) * S / 2; var Z0 := -(nz - 1) * S / 2; var ex := 2.6 / 20.0
	var v := PackedVector3Array(); var nn := PackedVector3Array(); var col := PackedColorArray(); var ix := PackedInt32Array()
	v.resize(gw * gh); nn.resize(gw * gh); col.resize(gw * gh)
	for gj in gh:
		for gi in gw:
			var i := gi * ST; var j := gj * ST; var k := j * nx + i; var q := gj * gw + gi
			v[q] = Vector3(X0 + i * S, (h[k] - m.min) * ex, Z0 + j * S)
			var x0 := maxi(i - ST, 0); var x1 := mini(i + ST, nx - 1); var z0 := maxi(j - ST, 0); var z1 := mini(j + ST, nz - 1)
			nn[q] = Vector3((h[j * nx + x0] - h[j * nx + x1]) * ex / ((x1 - x0) * S), 1, (h[z0 * nx + i] - h[z1 * nx + i]) * ex / ((z1 - z0) * S)).normalized()
			var c := Color(0, 0, 0, 0)
			for d in [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]: c += colour.call(clampi(j + d[1], 0, nz - 1) * nx + clampi(i + d[0], 0, nx - 1), 0.62)
			col[q] = (c / 5.0).linear_to_srgb()
			if gi < gw - 1 and gj < gh - 1: for t in [0, 1, gw, 1, gw + 1, gw]: ix.append(q + t)
	var a := []; a.resize(Mesh.ARRAY_MAX)
	a[Mesh.ARRAY_VERTEX] = v; a[Mesh.ARRAY_NORMAL] = nn; a[Mesh.ARRAY_COLOR] = col; a[Mesh.ARRAY_INDEX] = ix
	var land := ArrayMesh.new(); land.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a)
	# its sides, down to a base
	var st := SurfaceTool.new(); st.begin(Mesh.PRIMITIVE_TRIANGLES)
	for e in [[0, gh - 1, 1, 0, gw - 1, Vector3.BACK, "#c7a983"], [gw - 1, 0, 0, 1, gh - 1, Vector3.RIGHT, "#a98d6c"], [0, 0, 1, 0, gw - 1, Vector3.FORWARD, "#a98d6c"], [0, 0, 0, 1, gh - 1, Vector3.LEFT, "#c7a983"]]:
		for k in e[4]:
			var p: Vector3 = v[(e[1] + e[3] * k) * gw + e[0] + e[2] * k]; var q: Vector3 = v[(e[1] + e[3] * (k + 1)) * gw + e[0] + e[2] * (k + 1)]
			for w in [p, q, Vector3(p.x, -40, p.z), q, Vector3(q.x, -40, q.z), Vector3(p.x, -40, p.z)]:
				st.set_normal(e[5]); st.set_color(Color(Color.html(e[6]), 0)); st.add_vertex(w)
	# which zone lies under a point: 1 + its number
	var ZW := 1024; var ZH := roundi(ZW * (nz - 1.0) / (nx - 1)); var id := PackedByteArray(); id.resize(ZW * ZH)
	for z in zones.size():
		var ring := PackedVector2Array()
		for p in zones[z].ring: ring.append(Vector2((p[0] - m.box.w) * m.kx / m.cell / (nx - 1) * ZW, (m.box.n - p[1]) * m.ky / m.cell / (nz - 1) * ZH))
		var r := Rect2(ring[0], Vector2.ZERO)
		for p in ring: r = r.expand(p)
		for y in range(maxi(0, int(r.position.y)), mini(ZH, ceili(r.end.y))):
			for x in range(maxi(0, int(r.position.x)), mini(ZW, ceili(r.end.x))):
				if Geometry2D.is_point_in_polygon(Vector2(x + 0.5, y + 0.5), ring): id[y * ZW + x] = z + 1
	# the border, as line pieces on the grid
	var border := PackedVector2Array()
	for j in nz - 1:
		for i in nx - 1:
			var k := j * nx + i; var o := cv[k] >> 7
			if o != cv[k + 1] >> 7: border.append(Vector2(i + 0.5, j - 0.5)); border.append(Vector2(i + 0.5, j + 0.5))
			if o != cv[k + nx] >> 7: border.append(Vector2(i - 0.5, j + 0.5)); border.append(Vector2(i + 0.5, j + 0.5))
	# the radar's picture, half the grid: hill shade, what no map covers greyed
	var rw := nx / 2; var rh := nz / 2; var rd := PackedByteArray(); rd.resize(rw * rh * 3)
	for y in rh:
		for x in rw:
			var i := x * 2; var j := y * 2; var k := j * nx + i
			var sh := clampf((h[maxi(j - 2, 0) * nx + maxi(i - 2, 0)] - h[mini(j + 2, nz - 1) * nx + mini(i + 2, nx - 1)]) / 400.0 * 2.2, -0.35, 0.35)
			var c: Color = pal[(cv[k] & 127) % 8].linear_to_srgb() * ((1 + sh) * (1.0 if cv[k] >> 7 else 0.82))
			if id[mini(ZH - 1, y * ZH / rh) * ZW + mini(ZW - 1, x * ZW / rw)] == 0: c = c.lerp(Color(0.275, 0.282, 0.314), 0.78)
			var o := (y * rw + x) * 3
			rd[o] = clampi(int(c.r * 255), 0, 255); rd[o + 1] = clampi(int(c.g * 255), 0, 255); rd[o + 2] = clampi(int(c.b * 255), 0, 255)
	var ri := Image.create_from_data(rw, rh, false, Image.FORMAT_RGB8, rd); ri.generate_mipmaps()
	var hb := PackedByteArray(); hb.resize(n * 2)
	for k in n: hb.encode_s16(k * 2, roundi(h[k]))
	save({"meta": m, "h": hb, "cover": cv, "land": land, "sides": st.commit(), "zone": id, "zw": ZW, "zh": ZH, "border": border, "radar": ImageTexture.create_from_image(ri), "pal": pal}, "res://data/country.res")
