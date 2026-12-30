extends SceneTree
## Compares a packed map with the baked data it came from, array by array:
## godot --headless --path godot --script res://tools/check-map.gd -- <id>   (needs bake/<id>/)

var raw: FileAccess
var worst := {}
var bad := 0
func _init() -> void:
	for id in OS.get_cmdline_user_args():
		worst = {}; bad = 0
		if not MapFile.has(id): print(id, ": no packed map"); quit(1); return
		raw = FileAccess.open("res://bake/%s/raw.bin" % id, FileAccess.READ)
		var x: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("res://bake/%s/index.json" % id))
		var m := MapFile.new(id)
		m.ask("base", {}); var b := m.take("base")
		var spent := 0; var n := 0; var slow := 0
		if b.chunks.size() != x.chunks.size(): bad += 1
		for i in range(x.chunks.size()):
			var c: Dictionary = x.chunks[i]
			for w in ["lo_", "hi_"]:
				var t := Time.get_ticks_usec()
				m.ask(w + str(i), b.chunks[i]); var d := m.take(w + str(i))
				t = Time.get_ticks_usec() - t; spent += t; slow = maxi(slow, t); n += 1
				for k in d:
					if k in ["lo", "build", "hi", "gr"]: _mesh(k, c.get(k), d[k])
					elif k == "tex": pass
					else:
						var want := _b(c[k].b).to_float32_array(); var got: PackedFloat32Array = d[k].b
						if want.size() != got.size(): bad += 1; continue
						for q in want.size(): _w("trees and cars: " + ("place" if q % 16 in [3, 7, 11] else "turn, size, colour"), absf(want[q] - got[q]))
		for k in ["solid", "glass"]: _mesh("monuments", x.landmarks[k], b[k])
		_mesh("skirt", x.skirt, b.skirt)
		if b.terrain.d != _b(x.terrain.d): bad += 1
		if b.walk.segs.d != _b(x.walk.segs.d).to_float32_array() or b.walk.walls.p != _b(x.walk.walls.p).to_vector2_array() or b.walk.areas.grid.i != _b(x.walk.areas.grid.i).to_int32_array(): bad += 1
		if b.fire.cls != _b(x.fire.cls) or b.traffic.cars.b != _b(x.traffic.cars.b).to_float32_array(): bad += 1
		var pw := _b(x.path.d).to_float32_array(); var pg: PackedFloat32Array = b.path.get_image().get_data().to_float32_array()
		for q in pw.size(): _w("paths", absf(pw[q] - pg[q]))
		print("%s: %d blocks, %d arrays wrong, unpacking %.2f s on one thread, %.1f ms the slowest" % [id, n, bad, spent / 1e6, slow / 1e3])
		for k in worst: print("   %s: off by at most %.4f" % [k, worst[k]])
	quit(1 if bad else 0)

func _b(r: Array) -> PackedByteArray: raw.seek(int(r[0])); return raw.get_buffer(int(r[1]))
func _w(k: String, d: float) -> void: if d > worst.get(k, 0.0): worst[k] = d
func _mesh(name_: String, m: Variant, got: ArrayMesh) -> void:
	if m == null or not m.v:
		if got: bad += 1
		return
	var a := got.surface_get_arrays(0)
	var p := _b(m.p).to_vector3_array(); var n := _b(m.n).to_vector3_array()
	if a[0].size() != p.size() or a[Mesh.ARRAY_INDEX] != _b(m.x).to_int32_array(): bad += 1; return
	var gp: PackedVector3Array = a[0]; var gn: PackedVector3Array = a[1]; var box := got.get_aabb().grow(0.01); var d := 0.0; var e := 0.0
	for i in range(0, p.size()):
		var q := (p[i] - gp[i]).abs(); d = maxf(d, maxf(q.x, maxf(q.y, q.z)))
		if n[i] != Vector3.ZERO: e = maxf(e, 1.0 - n[i].normalized().dot(gn[i]))
	if not box.has_point(gp[0]) or not box.has_point(gp[-1]): bad += 1
	_w("places (m)", d); _w("normals (degrees)", rad_to_deg(acos(1.0 - e)))
	if m.has("c"):
		var c := _b(m.c); var g: PackedColorArray = a[Mesh.ARRAY_COLOR]
		for i in range(0, g.size(), 7): if g[i].to_abgr32() != c.decode_u32(i * 4): bad += 1; break
	if m.has("u") and a[Mesh.ARRAY_TEX_UV] != _b(m.u).to_vector2_array(): bad += 1
	if m.has("f") and a[Mesh.ARRAY_CUSTOM0] != _b(m.f).to_float32_array(): bad += 1
