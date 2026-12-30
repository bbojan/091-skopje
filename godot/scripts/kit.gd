class_name Kit
extends RefCounted
## Shared data and small helpers: the baked models, texts, colours, materials.

static var shared: Dictionary = {}
static var app: Dictionary = {}
static var _mats: Dictionary = {}

static func setup() -> void:
	if app: return
	app = JSON.parse_string(FileAccess.get_file_as_string("res://data/app.json"))
	shared = (load("res://data/shared.res") as Baked).d

static func geo(name: String) -> Mesh: return shared.geos[name]

static func shader(name: String) -> Shader: return load("res://shaders/%s.gdshader" % name)

static func mat(name: String, params := {}) -> ShaderMaterial:
	var m := ShaderMaterial.new()
	m.shader = shader(name)
	for k in params: m.set_shader_parameter(k, params[k])
	return m

## a material without parameters, one for everybody
static func plain(name: String) -> ShaderMaterial:
	if not _mats.has(name): _mats[name] = mat(name)
	return _mats[name]

## a colour as linear light (three.js colours are linear)
static func lin(hex: String) -> Color: return Color.html(hex).srgb_to_linear()
static func vec(c: Color) -> Vector3: return Vector3(c.r, c.g, c.b)
static func hexv(hex: String) -> Vector3: return vec(lin(hex))

static func inst(mesh: Mesh, m: Material, shadow := true) -> MeshInstance3D:
	var i := MeshInstance3D.new()
	i.mesh = mesh
	i.material_override = m
	i.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON if shadow else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	return i

static func multi(mesh: Mesh, n: int, buf: PackedFloat32Array, m: Material, shadow := true, aabb := AABB()) -> MultiMeshInstance3D:
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_colors = true
	mm.mesh = mesh
	mm.instance_count = n
	if buf.size(): mm.buffer = buf
	var i := MultiMeshInstance3D.new()
	i.multimesh = mm
	i.material_override = m
	if aabb.size != Vector3.ZERO: i.custom_aabb = aabb
	i.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON if shadow else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	return i

## a model baked as a node tree; named parts can be found with find_child
static func model(name: String, signs := {}) -> Node3D:
	var nodes: Array = shared.models[name]
	var made: Array[Node3D] = []
	for n in nodes:
		var a: Array = n.m
		var o: Node3D
		if n.has("geo"):
			var look: String = n.look
			var mt: Material
			if look == "flag" or look == "roundel": mt = mat("textured", {"tex": flag() if look == "flag" else roundel()})
			elif look == "sign": mt = mat("textured", {"tex": signs.get("sign", flag())})
			elif look == "two": mt = plain("plain_two")
			elif look == "glass" or look == "vapour": mt = mat("glass_two" if name == "eject" else "glass", {"own_alpha": 0.0, "tint": Color(1, 1, 1, 0.8 if name == "eject" else 0.35 if look == "vapour" else 0.45)})
			elif look == "glow": mt = mat("flame")
			else: mt = plain("plain")
			o = inst(geo(n.geo), mt, look in ["solid", "two", "flag"])
			o.set_meta("look", look)
		else: o = Node3D.new()
		o.transform = Transform3D(Basis(Vector3(a[0], a[1], a[2]), Vector3(a[4], a[5], a[6]), Vector3(a[8], a[9], a[10])), Vector3(a[12], a[13], a[14]))
		if n.name: o.name = n.name
		made.append(o)
		if int(n.parent) >= 0: made[int(n.parent)].add_child(o)
	return made[0]

static var _flag: Texture2D
static var _roundel: Texture2D
## the flag of Macedonia: a golden sun with eight widening rays on red
static func flag() -> Texture2D:
	if _flag: return _flag
	var W := 512; var H := 256
	var img := Image.create(W, H, false, Image.FORMAT_RGB8)
	var red := Color.html("#d2202c"); var gold := Color.html("#ffe600")
	for y in H:
		for x in W:
			var u := (x + 0.5) / W * 2.0 - 1.0; var w := (y + 0.5) / H * 2.0 - 1.0
			var r := Vector2(u * 2.0, w).length()
			var ray := false
			# rays widen toward the edges: four to the corners, two up and down, two to the sides
			if absf(w) < absf(u) * 0.2 or absf(u) < absf(w) * 0.1: ray = true
			var k := absf(u) / maxf(absf(w), 1e-4)
			if k > 0.72 and k < 1.0 / 0.72 : ray = true
			img.set_pixel(x, y, gold if r < 0.29 or (ray and r > 0.34) else red)
	img.generate_mipmaps()
	_flag = ImageTexture.create_from_image(img)
	return _flag
static func roundel() -> Texture2D:
	if _roundel: return _roundel
	var f := flag().get_image()
	var img := Image.create(256, 256, false, Image.FORMAT_RGBA8)
	for y in 256:
		for x in 256:
			var d := Vector2(x - 127.5, y - 127.5).length()
			img.set_pixel(x, y, Color(0, 0, 0, 0) if d > 127 else Color.WHITE if d > 116 else f.get_pixel(128 + x, y))
	img.generate_mipmaps()
	_roundel = ImageTexture.create_from_image(img)
	return _roundel
