extends SceneTree
## What this project draws or builds from the data by itself, for the Unreal port (unreal/Data): the country's relief and
## pictures, the flag, the banners, the painted signs. godot --path godot --script res://tools/export-unreal.gd

var out := ProjectSettings.globalize_path("res://").path_join("../unreal/Data")
var raw := PackedByteArray()

func _initialize() -> void: _run.call_deferred()
func put(b: PackedByteArray) -> Array:
	var o := raw.size(); raw.append_array(b)
	while raw.size() % 4: raw.append(0)
	return [o, b.size()]
func mesh(m: Mesh) -> Dictionary:
	var a := m.surface_get_arrays(0); var v: PackedVector3Array = a[Mesh.ARRAY_VERTEX]; var n: PackedVector3Array = a[Mesh.ARRAY_NORMAL]; var c: PackedColorArray = a[Mesh.ARRAY_COLOR]
	var x: PackedInt32Array = a[Mesh.ARRAY_INDEX] if a[Mesh.ARRAY_INDEX] else PackedInt32Array(range(v.size()))
	var cb := PackedByteArray(); cb.resize(c.size() * 4)
	for i in c.size(): cb[i * 4] = c[i].r8; cb[i * 4 + 1] = c[i].g8; cb[i * 4 + 2] = c[i].b8; cb[i * 4 + 3] = c[i].a8
	return {"v": v.size(), "i": x.size(), "p": put(v.to_byte_array()), "n": put(n.to_byte_array()), "c": put(cb), "x": put(x.to_byte_array())}
func shot(vp: SubViewport, file: String) -> void:
	root.add_child(vp)
	for i in 3: await process_frame
	await RenderingServer.frame_post_draw
	vp.get_texture().get_image().save_png(out.path_join(file)); vp.queue_free()
func _run() -> void:
	Kit.setup()
	for d in ["country", "Textures"]: DirAccess.make_dir_recursive_absolute(out.path_join(d))
	var c := Geo.country()
	var x := {"meta": c.meta, "h": put(c.h), "cover": put(c.cover), "zone": put(c.zone), "zw": c.zw, "zh": c.zh, "land": mesh(c.land), "sides": mesh(c.sides), "pal": c.pal.map(func(p): return [p.r, p.g, p.b])}
	FileAccess.open(out.path_join("country/raw.bin"), FileAccess.WRITE).store_buffer(raw)
	c.radar.get_image().save_png(out.path_join("Textures/radar.png"))
	var k := Country.new(func(_z): return Control.new())
	root.add_child(k)
	for i in 4: await process_frame
	await RenderingServer.frame_post_draw
	k.mat.get_shader_parameter("overlay").get_image().save_png(out.path_join("Textures/zones.png")); k.queue_free()
	Kit.flag().get_image().save_png(out.path_join("Textures/flag.png")); Kit.roundel().get_image().save_png(out.path_join("Textures/roundel.png"))
	await shot(Signs.bus(), "Textures/bus.png"); await shot(Signs.balloon(), "Textures/balloon.png")
	var made := {}; var of := {}
	for id in Kit.app.cities:
		var e: Dictionary = Kit.app.cities[id]; var l := []
		for t in [e.banners.fire, e.banners.roll]:
			var key: String = t + "|" + e.code
			if not made.has(key): made[key] = "banner%d.png" % made.size(); await shot(Signs.banner(t, e.code), "Textures/" + made[key])
			l.append(made[key])
		of[id] = l
	x.banners = of
	FileAccess.open(out.path_join("country/index.json"), FileAccess.WRITE).store_string(JSON.stringify(x))
	for f in DirAccess.get_files_at("res://data/textures"):
		if f.ends_with(".png"): DirAccess.copy_absolute(ProjectSettings.globalize_path("res://data/textures/" + f), out.path_join("Textures/" + f))
	print("exported ", made.size(), " banners"); quit()
