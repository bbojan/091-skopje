class_name Signs
extends RefCounted
## The canvas-drawn pictures of the web map (they are not baked: Node has no canvas), and the UI's fonts.

static var _serif: Font
static var _bold: Font
static var _badge: Font
static func serif(bold := false) -> Font:
	if not _serif:
		for w in [400, 700]:
			var f := SystemFont.new()
			f.font_names = PackedStringArray(["Lora", "Georgia", "PT Serif", "Times New Roman", "Noto Serif", "serif"])
			f.font_weight = w
			f.generate_mipmaps = true
			if w == 400: _serif = f
			else: _bold = f
	return _bold if bold else _serif
static func badge() -> Font:
	if not _badge:
		var f := SystemFont.new()
		f.font_names = PackedStringArray(["Rubik Mono One", "Arial Black", "Helvetica Neue", "sans-serif"])
		f.font_weight = 900
		_badge = f
	return _badge

static func _painted(size: Vector2i, draw: Callable) -> SubViewport:
	var vp := SubViewport.new()
	vp.size = size
	vp.disable_3d = true
	vp.transparent_bg = false
	vp.render_target_update_mode = SubViewport.UPDATE_ONCE
	var c := Control.new()
	c.size = size
	c.draw.connect(func(): draw.call(c))
	vp.add_child(c)
	return vp

static func _centred(c: Control, f: Font, text: String, at: Vector2, size: int, col: Color) -> void:
	var w := f.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, size)
	c.draw_string(f, at + Vector2(-w.x / 2, f.get_ascent(size) / 2 - f.get_descent(size) / 2), text, HORIZONTAL_ALIGNMENT_LEFT, -1, size, col)

## linen with cross-stitch bands, the text in indigo, the city's code as a badge
static func banner(text: String, code: String) -> SubViewport:
	return _painted(Vector2i(2048, 276), func(c: Control):
		var W := 2048.0; var H := 276.0
		c.draw_rect(Rect2(0, 0, W, H), Color.html("#f4ede0"))
		for y in [22.0, H - 22]:
			var k := 0; var x := 20.0
			while x < W - 10:
				var col := Color.html("#1f2a44" if k % 3 == 2 else "#7a1f1a")
				c.draw_line(Vector2(x - 8, y - 8), Vector2(x + 8, y + 8), col, 5, true)
				c.draw_line(Vector2(x + 8, y - 8), Vector2(x - 8, y + 8), col, 5, true)
				x += 30; k += 1
		c.draw_rect(Rect2(W - 250, 70, 200, H - 140), Color.html("#7a1f1a"))
		_centred(c, badge(), code, Vector2(W - 150, H / 2), 76, Color.html("#f4ede0"))
		var s := 150
		while serif(true).get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, s).x > W - 360 and s > 60: s -= 4
		_centred(c, serif(true), text, Vector2((W - 250) / 2 + 10, H / 2), s, Color.html("#1f2a44")))

static func bus() -> SubViewport:
	return _painted(Vector2i(512, 64), func(c: Control):
		c.draw_rect(Rect2(0, 0, 512, 64), Color.html("#1c1c1c"))
		_centred(c, badge(), "ЈСП  СКОПЈЕ", Vector2(256, 32), 40, Color.html("#ffd34d")))

static func balloon() -> SubViewport:
	return _painted(Vector2i(512, 256), func(c: Control):
		c.draw_rect(Rect2(0, 0, 512, 256), Color.html("#d8322a"))
		c.draw_set_transform(Vector2(512, 0), 0, Vector2(-1, 1)) # the globe shows its texture mirrored
		for x in [128, 384]: _centred(c, badge(), "091", Vector2(x, 128), 74, Color.html("#fff8ec")))

## the monuments' painted pictures (mosaics, murals, lettering), exported from the web map's canvases
static func landmark(key: String, _m: Mesh) -> Texture2D:
	var p := "res://data/textures/%s.png" % key
	return load(p) if ResourceLoader.exists(p) else Kit.flag()
