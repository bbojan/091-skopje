class_name UI
extends CanvasLayer
## The interface in the folk-embroidery style: linen, indigo and wine, cross-stitch bands (index.html). Built in code;
## it only shows things and tells the app what was pressed.

signal pressed(what: String)
signal held(what: String, on: bool)
const LINEN := Color("#f4ede0")
const HI := Color("#fbf6ee")
const INDIGO := Color("#1f2a44")
const WINE := Color("#7a1f1a")
const INK := Color("#4b3428")
## the maps' developers: text key, code, profile, their maps (everything else is the first one's)
const DEVS := [["me", "091", "bojanb", []], ["me.riste", "043", "ristes", ["kavadarci", "negotino", "demirkapija"]], ["me.branko", "031", "slavkovbranko", ["kratovo"]],
	["me.kalina", "092", "kalina-jovanovska-468281304", ["stip", "strumica"]], ["me.filip", "034", "filip-kalkovaliev-26a189109", ["valandovo"]]]
static func dev(city: String) -> int:
	for i in DEVS.size():
		if city in DEVS[i][3]: return i
	return 0
static var lang := "mk"
static var _stitch: Texture2D
var root := Control.new()
var btn := {} ## name → Button
var menus := {} ## name → PanelContainer
var chips := {} ## name → Label
var huds := {}
var _tr: Array = [] ## [control, key]
var labels := Control.new()
var bar: PanelContainer
var bar_wake := 6.0
var badge: Array = []
var help_box: PanelContainer
var help_text: RichTextLabel
var loader: Control
var load_bar: ProgressBar
var load_text: Label
var load_badge: Array = []
var radar_at := Control.new()
var arrow: Control
var compass: Control
var top_right: HBoxContainer
var heading := 0.0
var nav_angle := 0.0
var tank := 1.0
var _bus_angle := 0.0
var _bus_arrow: Control

static func t(key: String, args := {}) -> String:
	var s: Dictionary = Kit.app.str
	var v: String = s[lang].get(key, s.en.get(key, key))
	for k in args: v = v.replace("{%s}" % k, str(args[k]))
	return v

static func box(bg: Color, line := INDIGO, r := 6, w := 1.5, pad := Vector2(12, 5), shadow := 0) -> StyleBoxFlat:
	var s := StyleBoxFlat.new()
	s.bg_color = bg; s.border_color = line; s.set_border_width_all(roundi(w)); s.set_corner_radius_all(r)
	s.content_margin_left = pad.x; s.content_margin_right = pad.x; s.content_margin_top = pad.y; s.content_margin_bottom = pad.y
	if shadow: s.shadow_color = Color(0.29, 0.2, 0.157, 0.35); s.shadow_offset = Vector2(shadow, shadow); s.shadow_size = 1
	return s
## a row of crosses, two wine and one indigo
static func stitch() -> Texture2D:
	if _stitch: return _stitch
	var i := Image.create(54, 16, false, Image.FORMAT_RGBA8)
	for k in 3:
		for a in range(-5, 6):
			for w in 3:
				for s in [-1, 1]: i.set_pixel(clampi(9 + k * 18 + a + w - 1, 0, 53), 8 + a * s, INDIGO if k == 2 else WINE)
	_stitch = ImageTexture.create_from_image(i)
	return _stitch
static func band() -> TextureRect:
	var r := TextureRect.new(); r.texture = stitch(); r.stretch_mode = TextureRect.STRETCH_TILE; r.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	r.custom_minimum_size = Vector2(0, 16); r.scale = Vector2(0.5, 0.5); r.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return r
## a linen card with a stitched band above its content
static func card(r := 12) -> Array:
	var p := PanelContainer.new(); p.add_theme_stylebox_override("panel", box(LINEN, INDIGO, r, 1.5, Vector2(9, 5), 3))
	var v := VBoxContainer.new(); v.add_theme_constant_override("separation", 5); p.add_child(v)
	for i in 2:
		var h := Control.new(); h.custom_minimum_size = Vector2(0, 8); h.clip_contents = true; h.mouse_filter = Control.MOUSE_FILTER_IGNORE
		var b := band(); h.add_child(b); h.resized.connect(func(): b.size = Vector2(h.size.x * 2, 16))
		v.add_child(h)
	return [p, v]
static func into(v: VBoxContainer, c: Control) -> void: v.add_child(c); v.move_child(c, v.get_child_count() - 2)

static func text(s: String, size := 13, col := INDIGO, bold := false) -> Label:
	var l := Label.new(); l.text = s; l.add_theme_font_override("font", Signs.serif(bold)); l.add_theme_font_size_override("font_size", size); l.add_theme_color_override("font_color", col)
	return l
static func style(b: Button, bg := HI, fg := INDIGO, line := INDIGO, r := 6, pad := Vector2(12, 5), shadow := 0) -> Button:
	b.add_theme_font_override("font", Signs.serif(shadow > 0)); b.focus_mode = Control.FOCUS_NONE; b.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
	b.add_theme_stylebox_override("normal", box(bg, line, r, 1.5, pad, shadow))
	b.add_theme_stylebox_override("hover", box(Color.WHITE if bg == HI else bg.lightened(0.08), line, r, 1.5, pad, shadow))
	b.add_theme_stylebox_override("pressed", box(bg.darkened(0.06), line, r, 1.5, pad, maxi(0, shadow - 1)))
	for c in ["font_color", "font_hover_color", "font_pressed_color"]: b.add_theme_color_override(c, fg)
	return b
func button(what: String, key := "", bg := HI, fg := INDIGO, size := 13) -> Button:
	var b := Button.new(); b.add_theme_font_size_override("font_size", size); style(b, bg, fg, INDIGO if bg == HI else bg)
	if key: tr_(b, key)
	b.pressed.connect(func(): bar_wake = 5.0; pressed.emit(what))
	btn[what] = b
	return b
func tr_(c: Control, key: String) -> void: _tr.append([c, key]); c.text = t(key)
func set_lang(l: String) -> void:
	lang = l
	for e in _tr: e[0].text = t(e[1])
	fill_help()

func code_tag(code: String, size: int) -> PanelContainer:
	var p := PanelContainer.new(); p.add_theme_stylebox_override("panel", box(Color("#e8703a"), INK, size / 3 + 1, 1.5, Vector2(size * 0.4, size * 0.12), 2)); p.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var l := text(code, size, HI); l.add_theme_font_override("font", Signs.badge()); p.add_child(l); p.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	return p

func _ready() -> void:
	root.set_anchors_preset(Control.PRESET_FULL_RECT); root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	labels.set_anchors_preset(Control.PRESET_FULL_RECT); labels.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(root); root.add_child(labels)
	_badge(); _bar(); _fly_hud(); _walk_hud(); _top_right(); _help(); _loader()
	var a := chip("attr", root, "", 11); a.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_RIGHT, Control.PRESET_MODE_MINSIZE, 10); a.grow_horizontal = Control.GROW_DIRECTION_BEGIN; a.grow_vertical = Control.GROW_DIRECTION_BEGIN
	a.add_theme_stylebox_override("normal", box(Color(HI, 0.85), Color.TRANSPARENT, 6, 0, Vector2(8, 2))); tr_(a, "attr")

func chip(name_: String, parent: Control, s := "", size := 15) -> Label:
	var l := text(s, size, INK, true); l.add_theme_stylebox_override("normal", box(HI, INK, 9, 1.5, Vector2(12, 4), 2)); l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	parent.add_child(l); chips[name_] = l
	return l
func say(name_: String, s: String) -> void:
	var l: Label = chips[name_]
	if l.text != s: l.text = s
	l.visible = s != ""

# ------------------------------------------------------------- the badge and the city menu
func _badge() -> void:
	var h := HBoxContainer.new(); h.position = Vector2(22, 18); h.add_theme_constant_override("separation", 10); root.add_child(h); huds.badge = h
	var b := Button.new(); style(b, Color(HI, 0.92), INK, INK, 14, Vector2(14, 7), 3); h.add_child(b); btn.city = b
	b.pressed.connect(func(): toggle("city"))
	var r := HBoxContainer.new(); r.mouse_filter = Control.MOUSE_FILTER_IGNORE; r.add_theme_constant_override("separation", 12); r.set_anchors_and_offsets_preset(Control.PRESET_CENTER); b.add_child(r)
	r.grow_horizontal = Control.GROW_DIRECTION_BOTH; r.grow_vertical = Control.GROW_DIRECTION_BOTH
	var ct := code_tag("091", 19); r.add_child(ct); var n := text("Скопје", 28, INK, true); r.add_child(n); r.add_child(text("▼", 12, INK))
	badge = [ct.get_child(0), n]
	r.resized.connect(func(): b.custom_minimum_size = r.size + Vector2(30, 14))
	var q := Button.new(); q.text = "?"; q.custom_minimum_size = Vector2(34, 34); q.size_flags_vertical = Control.SIZE_SHRINK_CENTER; q.add_theme_font_size_override("font_size", 17); style(q, INK, HI, HI, 17, Vector2(4, 2), 2); h.add_child(q)
	q.pressed.connect(func(): pressed.emit("help"))
	var c := card(); var p: PanelContainer = c[0]; p.position = Vector2(20, 88); p.visible = false; root.add_child(p); menus.city = p
	var row := HBoxContainer.new(); into(c[1], row)
	var mk := button("country", "country.title", INDIGO, HI, 19); mk.custom_minimum_size = Vector2(190, 92); mk.size_flags_horizontal = Control.SIZE_EXPAND_FILL; row.add_child(mk)
	var f := button("f15", "", INDIGO, HI, 16); f.text = "✈\nF-15"; f.custom_minimum_size = Vector2(84, 92); row.add_child(f)
	var s := ScrollContainer.new(); s.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED; s.custom_minimum_size = Vector2(290, 420); into(c[1], s)
	var v := VBoxContainer.new(); v.size_flags_horizontal = Control.SIZE_EXPAND_FILL; v.add_theme_constant_override("separation", 5); s.add_child(v)
	for id in Kit.app.order:
		if not CityMap.has(id): continue
		var e: Dictionary = Kit.app.cities[id]; var o := button("city:" + id, "", HI, INDIGO, 16); o.custom_minimum_size = Vector2(0, 34); o.alignment = HORIZONTAL_ALIGNMENT_LEFT
		o.text = "            " + e.name; var tag := code_tag(e.code, 11); tag.position = Vector2(8, 7); o.add_child(tag); v.add_child(o)
func set_city(id: String) -> void:
	var c: Dictionary = Kit.app.cities[id]; badge[0].text = c.code; badge[1].text = c.name; load_badge[0].text = c.code; load_badge[1].text = c.name
	for k in Kit.app.order:
		if btn.has("city:" + k): style(btn["city:" + k], INDIGO if k == id else HI, HI if k == id else INDIGO)
	var v: VBoxContainer = menus.places.get_child(0)
	for n in v.get_children():
		if n is Button:
			n.queue_free()
			_tr = _tr.filter(func(e): return e[0] != n)
	for k in c.views: into(v, button("view:" + k, "v." + k))
	for e in _tr:
		if e[0] == btn.me: e[1] = DEVS[dev(id)][0]; btn.me.text = t(e[1])
	fill_help()

# ------------------------------------------------------------- the bar
func _bar() -> void:
	var p := PanelContainer.new(); root.add_child(p); bar = p
	p.add_theme_stylebox_override("panel", box(LINEN, INDIGO, 12, 1.5, Vector2(10, 9), 3)); p.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_LEFT, Control.PRESET_MODE_MINSIZE, 18); p.grow_vertical = Control.GROW_DIRECTION_BEGIN
	var h := HBoxContainer.new(); h.add_theme_constant_override("separation", 6); p.add_child(h)
	for k in [["places", "bar.places"], ["view:overview", "v.overview"], ["fly", "bar.fly"], ["walk", "bar.walk"], ["bus", "bar.bus"], ["time", ""], ["weather", ""], ["season", ""], ["tools", "bar.tools"], ["lang", ""]]:
		var b := button(k[0], k[1], WINE if k[0] == "fly" else HI, HI if k[0] == "fly" else INDIGO); h.add_child(b)
		if k[0] in ["places", "tools", "lang"]: b.pressed.connect(toggle.bind(k[0]))
	_menu("places", [])
	_menu("tools", [["share", "share"], ["shot", "bar.shot"], ["live", "bar.live", 1], ["names", "bar.names", 1], ["sound", "bar.sound", 1], ["fps", "bar.fps", 1], ["gfx>", "bar.gfx"], ["ctl>", "bar.controls"]])
	_menu("gfx", [["tools>", "bar.back"], ["ink", "bar.ink", 1], ["quality", ""], ["smooth", "bar.smooth", 1], ["stream", "bar.stream", 1], ["traffic", "bar.traffic", 1]])
	_menu("ctl", [["tools>", "bar.back"], ["invert", "bar.invert", 1], ["invertPlane", "bar.invertPlane", 1]])
	_menu("lang", [])
	for l in Kit.app.langs: var b := button("lang:" + l[0]); b.text = l[1]; into(menus.lang.get_child(0), b)
func _menu(n: String, items: Array) -> void:
	var c := card(); var p: PanelContainer = c[0]; p.visible = false; root.add_child(p); menus[n] = p
	for i in items:
		var b := button(i[0], i[1])
		if i[0].ends_with(">"): b.pressed.connect(func(): close(); toggle(i[0].trim_suffix(">")))
		b.alignment = HORIZONTAL_ALIGNMENT_LEFT; into(c[1], b)
		if i.size() > 2: # a switch
			b.custom_minimum_size = Vector2(250, 0); var s := Control.new(); s.name = "sw"; s.set_anchors_and_offsets_preset(Control.PRESET_CENTER_RIGHT); s.mouse_filter = Control.MOUSE_FILTER_IGNORE; b.add_child(s)
			s.draw.connect(func():
				var on: bool = b.get_meta("on", false)
				s.draw_style_box(box(INDIGO if on else LINEN, INDIGO, 9, 1.5, Vector2.ZERO), Rect2(-42, -9, 32, 18)); s.draw_circle(Vector2(-19 if on else -33, 0), 5, HI if on else INDIGO, true, -1, true))
func turn(n: String, on: bool) -> void: btn[n].set_meta("on", on); btn[n].get_node("sw").queue_redraw()
func toggle(n: String) -> void:
	var was: bool = menus[n].visible; close()
	if was: return
	var m: PanelContainer = menus[n]; m.reset_size(); m.visible = true
	if n == "devs": m.position = Vector2(root.size.x - m.size.x - 20, 76)
	elif n != "city":
		var b: Button = btn.get(n, btn.tools); var g := b.get_global_rect(); var full := root.size
		m.position = Vector2(clampf(g.position.x, 8, full.x - m.size.x - 8), bar.position.y - m.size.y - 8)
		(func(): m.position.y = bar.position.y - m.size.y - 8).call_deferred()
func close() -> void:
	for k in menus: menus[k].visible = false
func open_menu() -> bool:
	for k in menus:
		if menus[k].visible: return true
	return false

# ------------------------------------------------------------- flying, driving, walking
func fly_button(what: String, s: String, size: Vector2, bg := HI, fs := 22) -> Button:
	var b := Button.new(); b.text = s; b.custom_minimum_size = size; b.add_theme_font_size_override("font_size", fs); style(b, bg, INK, INK, int(minf(size.x, size.y) / 2) if size.x == size.y else 9, Vector2(12, 4), 3); btn[what] = b
	return b
func _hold(b: Button, what: String) -> void: b.button_down.connect(func(): held.emit(what, true)); b.button_up.connect(func(): held.emit(what, false))
func _hud(n: String) -> Array:
	var c := Control.new(); c.set_anchors_preset(Control.PRESET_FULL_RECT); c.mouse_filter = Control.MOUSE_FILTER_IGNORE; c.visible = false; root.add_child(c); huds[n] = c
	var top := VBoxContainer.new(); top.set_anchors_and_offsets_preset(Control.PRESET_CENTER_TOP); top.offset_top = 16; top.grow_horizontal = Control.GROW_DIRECTION_BOTH; top.mouse_filter = Control.MOUSE_FILTER_IGNORE; top.add_theme_constant_override("separation", 8); c.add_child(top)
	var row := HBoxContainer.new(); row.alignment = BoxContainer.ALIGNMENT_CENTER; row.add_theme_constant_override("separation", 8); row.mouse_filter = Control.MOUSE_FILTER_IGNORE; top.add_child(row)
	return [c, top, row]
func _top_btn(what: String, key: String, row: Control) -> Button:
	var b := fly_button(what, "", Vector2(0, 0), HI, 14); if key: tr_(b, key)
	b.pressed.connect(func(): pressed.emit(what)); row.add_child(b); return b
func _keys(n: String, c: Control) -> void:
	var l := chip(n, c, "", 13); l.set_anchors_and_offsets_preset(Control.PRESET_CENTER_BOTTOM); l.offset_top = -52; l.offset_bottom = -26; l.grow_horizontal = Control.GROW_DIRECTION_BOTH
func _fly_hud() -> void:
	var a := _hud("fly"); var c: Control = a[0]; var row: Control = a[2]
	chip("stats", row); chip("game", row); chip("warn", row).add_theme_color_override("font_color", Color("#b3261e")); chip("next", row)
	_top_btn("race", "race", row); _top_btn("fire", "fire", row); _top_btn("jet", "jet", row); _top_btn("eject", "fly.eject", row); _top_btn("exit", "fly.exit", row)
	var nav := VBoxContainer.new(); nav.alignment = BoxContainer.ALIGNMENT_CENTER; nav.mouse_filter = Control.MOUSE_FILTER_IGNORE; a[1].add_child(nav); huds.nav = nav
	arrow = Control.new(); arrow.custom_minimum_size = Vector2(52, 52); arrow.size_flags_horizontal = Control.SIZE_SHRINK_CENTER; arrow.mouse_filter = Control.MOUSE_FILTER_IGNORE; nav.add_child(arrow)
	arrow.draw.connect(func():
		var m := Vector2(26, 26)
		arrow.draw_circle(m, 25, INK, true, -1, true); arrow.draw_circle(m, 23, Color("#f7d83c"), true, -1, true)
		var p := PackedVector2Array()
		for v in [Vector2(0, -17), Vector2(12, 12), Vector2(0, 5), Vector2(-12, 12)]: p.append(m + v.rotated(nav_angle))
		arrow.draw_colored_polygon(p, Color("#d8322a")))
	chip("dist", nav).size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	var f := text("", 27, HI, true); f.add_theme_color_override("font_outline_color", INK); f.add_theme_constant_override("outline_size", 10); c.add_child(f); f.set_anchors_and_offsets_preset(Control.PRESET_CENTER_TOP); f.anchor_top = 0.34; f.anchor_bottom = 0.34; f.grow_horizontal = Control.GROW_DIRECTION_BOTH; chips.flash = f
	var bs := [["left", "◀", Vector2(-1, 1), 26], ["right", "▶", Vector2(-1, 1), 158], ["up", "▲", Vector2(-1, 1), 92], ["down", "▼", Vector2(-1, 1), 92]]
	for k in bs:
		var b := fly_button("k:" + k[0], k[1], Vector2(60, 60), Color(HI, 0.92)); c.add_child(b); _hold(b, k[0]); b.set_anchors_preset(Control.PRESET_BOTTOM_LEFT)
		b.position = Vector2(k[3], -158 if k[0] == "up" else -92)
	for k in [["boost", Color("#f2c84b"), 26, 15], ["drop", Color("#a9d6f2"), 134, 34], ["shoot", Color("#ecc6a2"), 134, 34]]:
		var b := fly_button("k:" + k[0], "💧" if k[0] == "drop" else "🚀", Vector2(96, 96), k[1], k[3]); c.add_child(b); _hold(b, k[0]); b.set_anchors_preset(Control.PRESET_BOTTOM_RIGHT); b.position = Vector2(-130, -k[2] - 96)
	tr_(btn["k:boost"], "fly.boost")
	_keys("keys", c)
	radar_at.position = Vector2(22, 100); c.add_child(radar_at)
	var r := card(); var p: PanelContainer = r[0]; c.add_child(p); p.set_anchors_and_offsets_preset(Control.PRESET_CENTER); p.grow_horizontal = Control.GROW_DIRECTION_BOTH; p.grow_vertical = Control.GROW_DIRECTION_BOTH; p.visible = false; huds.result = p
	var h := text("", 22, WINE, true); tr_(h, "r.title"); h.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER; into(r[1], h)
	var l := text("", 16); l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER; into(r[1], l); chips.result = l
	var o := HBoxContainer.new(); o.alignment = BoxContainer.ALIGNMENT_CENTER; into(r[1], o); o.add_child(button("again", "r.again", WINE, HI, 15)); o.add_child(button("free", "r.free", HI, INDIGO, 15))
func _walk_hud() -> void:
	var a := _hud("walk"); var c: Control = a[0]; var row: Control = a[2]
	chip("who", row); var bh := HBoxContainer.new(); row.add_child(bh); chip("busdist", bh); huds.busdist = bh
	_bus_arrow = Control.new(); _bus_arrow.custom_minimum_size = Vector2(26, 26); bh.add_child(_bus_arrow); _bus_arrow.draw.connect(func():
		var p := PackedVector2Array()
		for v in [Vector2(0, -11), Vector2(8, 9), Vector2(0, 4), Vector2(-8, 9)]: p.append(Vector2(13, 14) + v.rotated(_bus_angle))
		_bus_arrow.draw_colored_polygon(p, Color("#d8322a")))
	for k in ["wview", "wchar", "wrun"]: _top_btn(k, "", row)
	btn.wrun.text = "🏃"; _top_btn("exit2", "fly.exit", row)
	var inf := card(); var p: PanelContainer = inf[0]; a[1].add_child(p); p.custom_minimum_size = Vector2(440, 0); p.size_flags_horizontal = Control.SIZE_SHRINK_CENTER; huds.info = p; p.mouse_filter = Control.MOUSE_FILTER_IGNORE
	chips.iname = text("", 17, WINE, true); into(inf[1], chips.iname); chips.itext = text("", 14); chips.itext.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART; into(inf[1], chips.itext)
	var f: Label = chips.flash.duplicate(); c.add_child(f); chips.wflash = f
	var b := fly_button("act", "", Vector2(0, 0), Color("#f2c84b"), 17); c.add_child(b); b.set_anchors_and_offsets_preset(Control.PRESET_CENTER_BOTTOM); b.offset_top = -104; b.offset_bottom = -66; b.grow_horizontal = Control.GROW_DIRECTION_BOTH; b.pressed.connect(func(): pressed.emit("act"))
	_keys("wkeys", c); tr_(chips.wkeys, "walk.keys")
func bus_arrow(a: float) -> void: _bus_angle = a; _bus_arrow.queue_redraw()
func nav(a: float) -> void: nav_angle = a; arrow.queue_redraw()

func _top_right() -> void:
	top_right = HBoxContainer.new(); top_right.add_theme_constant_override("separation", 10); root.add_child(top_right); top_right.set_anchors_and_offsets_preset(Control.PRESET_TOP_RIGHT, Control.PRESET_MODE_MINSIZE, 20); top_right.grow_horizontal = Control.GROW_DIRECTION_BEGIN
	compass = Button.new(); compass.custom_minimum_size = Vector2(46, 46); style(compass, Color(HI, 0.92), INK, INK, 23, Vector2(2, 2), 2); top_right.add_child(compass); compass.pressed.connect(func(): pressed.emit("north"))
	compass.draw.connect(func():
		var m := Vector2(23, 23)
		for s in [[-1, Color("#d8322a")], [1, INK]]:
			var p := PackedVector2Array()
			for v in [Vector2(0, 15 * s[0]), Vector2(5, 0), Vector2(-5, 0)]: p.append(m + v.rotated(heading))
			compass.draw_colored_polygon(p, s[1]))
	var b := button("me", "me", Color("#1f2a44"), HI, 14); top_right.add_child(b); style(b, INDIGO, HI, INDIGO, 18, Vector2(15, 8), 2)
	var more := button("devs", "", INDIGO, HI, 14); more.text = "▼"; top_right.add_child(more); style(more, INDIGO, HI, INDIGO, 18, Vector2(10, 8), 2)
	more.pressed.connect(func(): toggle("devs"))
	var dc := card(); menus.devs = dc[0]; dc[0].visible = false; root.add_child(dc[0])
	for i in DEVS.size():
		var o := button("dev:%d" % i, "", HI, INDIGO, 16); o.alignment = HORIZONTAL_ALIGNMENT_LEFT; o.custom_minimum_size = Vector2(250, 34); into(dc[1], o)
		tr_(o, DEVS[i][0]); o.add_theme_constant_override("h_separation", 0)
		var tag := code_tag(DEVS[i][1], 11); o.add_child(tag); tag.set_anchors_and_offsets_preset(Control.PRESET_CENTER_RIGHT, Control.PRESET_MODE_MINSIZE, 8); tag.grow_horizontal = Control.GROW_DIRECTION_BEGIN; tag.grow_vertical = Control.GROW_DIRECTION_BOTH
	var x := Button.new(); x.text = "✕"; x.custom_minimum_size = Vector2(42, 42); x.add_theme_font_size_override("font_size", 18); style(x, INDIGO, HI, HI, 21, Vector2(4, 4), 2); x.visible = false; x.pressed.connect(func(): pressed.emit("country-close")); top_right.add_child(x); btn.close = x
	var c := card(); var p: PanelContainer = c[0]; root.add_child(p); p.set_anchors_and_offsets_preset(Control.PRESET_CENTER_TOP); p.offset_top = 16; p.grow_horizontal = Control.GROW_DIRECTION_BOTH; p.visible = false; huds.country = p
	var h := text("", 22, INDIGO, true); tr_(h, "country.title"); h.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER; into(c[1], h); var q := text("", 14, WINE); tr_(q, "country.hint"); q.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER; into(c[1], q); p.custom_minimum_size = Vector2(220, 0)

# ------------------------------------------------------------- help and loading
func _help() -> void:
	var c := card(); help_box = c[0]; root.add_child(help_box); help_box.visible = false; help_box.z_index = 20
	help_box.custom_minimum_size = Vector2(760, 640); help_box.set_anchors_and_offsets_preset(Control.PRESET_CENTER); help_box.grow_horizontal = Control.GROW_DIRECTION_BOTH; help_box.grow_vertical = Control.GROW_DIRECTION_BOTH
	help_text = RichTextLabel.new(); help_text.bbcode_enabled = true; help_text.size_flags_vertical = Control.SIZE_EXPAND_FILL; help_text.focus_mode = Control.FOCUS_NONE
	help_text.add_theme_font_override("normal_font", Signs.serif()); help_text.add_theme_font_override("bold_font", Signs.serif(true)); help_text.add_theme_font_size_override("normal_font_size", 15); help_text.add_theme_font_size_override("bold_font_size", 15); help_text.add_theme_color_override("default_color", INDIGO); help_text.add_theme_constant_override("line_separation", 3)
	into(c[1], help_text)
	var b := Button.new(); b.text = "✕"; style(b, INDIGO, HI, INDIGO, 6); b.size_flags_horizontal = Control.SIZE_SHRINK_CENTER; b.pressed.connect(func(): help_box.visible = false); into(c[1], b)
var _city := "skopje"
func fill_help() -> void:
	if not help_text: return
	var e := func(s: String) -> String: return s.replace("[", "[lb]")
	var o := "[center][font_size=26][b]%s %s[/b][/font_size]\n[i]%s[/i][/center]\n\n" % [badge[0].text, badge[1].text, e.call(t("help.tagline"))]
	var lead: String = "help.lead" + ("" if _city == "skopje" else "." + _city); o += e.call(t(lead)) + "\n"
	var rows := func(h: String, list: Array) -> void:
		pass
	var secs := [["h.controls", [["c.left", "c.pan"], ["c.right", "c.orbit"], ["c.wheel", "c.zoomCursor"], ["=[Esc]", "c.esc"]]],
		["h.keyboard", [["k.wasd", "c.pan"], ["=[Q] [E]", "k.qe"], ["=[F] [R]", "k.rf"], ["=[C] [V]", "k.cv"], ["k.zoomKeys", "k.zoom"], ["=[Q] [E] · [F] [R]", "k.stunt"], ["=[E] [V] [C]", "k.walkD"]]],
		["h.pad", [["p.lstick", "p.lstickD"], ["p.rstick", "p.rstickD"], ["=[LT] / [RT]", "p.lt"], ["=[LB] / [RB]", "p.lb"], ["=[Y]", "p.y"], ["p.aOrRt", "p.a"], ["=[B]", "p.b"], ["=[X]", "p.x"], ["=[Start]", "p.start"], ["=[Y] · [LT]", "p.fire"], ["p.walk", "p.walkD"], ["p.bus", "p.busD"]]],
		["h.buttons", [["b.places", "b.placesD"], ["v.overview", "b.overviewD"], ["bar.fly", "b.planeD"], ["bar.bus", "b.busD"], ["bar.walk", "b.walkD"], ["b.times", "b.timesD"], ["b.weather", "b.weatherD"], ["b.season", "b.seasonD"], ["bar.live", "b.liveD"], ["bar.names", "b.namesD"], ["bar.ink", "b.inkD"], ["b.quality", "b.qualityD"], ["bar.sound", "b.soundD"], ["bar.traffic", "b.trafficD"], ["b.lang", "b.langD"]]],
		["h.fly", [["f.lr", "f.lrD"], ["f.ud", "f.udD.inv" if Prefs.on("invertPlane", true) else "f.udD"], ["f.boost", "f.boostD"], ["f.slow", "f.slowD"], ["f.jet", "f.jetD"], ["f.rockets", "f.rocketsD"], ["f.eject", "f.ejectD"], ["f.esc", "f.escD"]]]]
	for s in secs:
		o += "\n[color=#7a1f1a][font_size=18][b]%s[/b][/font_size][/color]\n[table=2]" % e.call(t(s[0]))
		for r in s[1]: o += "[cell expand=2 padding=0,3,14,3][b]%s[/b][/cell][cell expand=5 padding=0,3,0,3]%s[/cell]" % [e.call(r[0].substr(1) if r[0][0] == "=" else t(r[0])), e.call(t(r[1]))]
		o += "[/table]\n"
	for k in ["f.race", "f.fire"]: o += "\n%s\n" % e.call(t(k + ("" if _city == "skopje" else "." + _city)))
	o += "\n%s\n\n[color=#7a1f1a][font_size=18][b]%s[/b][/font_size][/color]\n%s\n\n%s\n\n[i]%s · Godot[/i]" % [e.call(t("f.auto")), e.call(t("h.style")), e.call(t("s.intro")), e.call(t("s.heights")), e.call(t("help.foot"))]
	help_text.text = o
func _loader() -> void:
	loader = ColorRect.new(); loader.color = Color("#f2e8d8"); loader.set_anchors_preset(Control.PRESET_FULL_RECT); loader.z_index = 30; root.add_child(loader)
	var v := VBoxContainer.new(); v.custom_minimum_size = Vector2(360, 0); v.set_anchors_and_offsets_preset(Control.PRESET_CENTER); v.grow_horizontal = Control.GROW_DIRECTION_BOTH; v.grow_vertical = Control.GROW_DIRECTION_BOTH; v.add_theme_constant_override("separation", 16); loader.add_child(v)
	var h := HBoxContainer.new(); h.alignment = BoxContainer.ALIGNMENT_CENTER; h.add_theme_constant_override("separation", 12); v.add_child(h); var ct := code_tag("091", 22); h.add_child(ct); var n := text("Скопје", 34, INK, true); h.add_child(n); load_badge = [ct.get_child(0), n]
	load_bar = ProgressBar.new(); load_bar.show_percentage = false; load_bar.custom_minimum_size = Vector2(0, 16); load_bar.max_value = 1; load_bar.add_theme_stylebox_override("background", box(HI, INK, 8, 2, Vector2.ZERO, 2)); load_bar.add_theme_stylebox_override("fill", box(Color("#e8703a"), INK, 8, 2, Vector2.ZERO)); v.add_child(load_bar)
	load_text = text("", 15, INK); load_text.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER; v.add_child(load_text)
func loading(f: float) -> void:
	if f >= 1.0:
		if loader.visible and loader.modulate.a == 1.0: create_tween().tween_property(loader, "modulate:a", 0.0, 0.5).finished.connect(func(): loader.visible = false; loader.modulate.a = 1.0)
		return
	loader.visible = true; load_bar.value = f; load_text.text = t("stage.terrain" if f < 0.1 else "stage.buildings" if f < 0.6 else "stage.trees")

func _process(dt: float) -> void:
	bar_wake -= dt
	if bar.visible and (bar.get_global_rect().grow(30).has_point(root.get_local_mouse_position()) or open_menu()): bar_wake = maxf(bar_wake, 1.5)
	var s: StyleBoxFlat = bar.get_theme_stylebox("panel"); var a := clampf(bar_wake, 0, 1)
	s.bg_color.a = a; s.border_color.a = a; s.shadow_color.a = 0.35 * a
	compass.queue_redraw()

# ------------------------------------------------------------- names on the map
var _names: Array = []
func set_labels(list: Array) -> void:
	for e in _names: e[0].queue_free()
	_names.clear()
	for l in list:
		var kind: String = l.kind; var c: Label
		if kind == "landmark":
			c = text(l.name, 13, INK, true); c.add_theme_stylebox_override("normal", box(HI, INK, 8, 1.5, Vector2(9, 3), 1))
			var tip := Control.new(); tip.mouse_filter = Control.MOUSE_FILTER_IGNORE; c.add_child(tip); c.set_meta("tip", tip)
			tip.draw.connect(func(): var w := c.size.x / 2; var h := c.size.y - 2; tip.draw_colored_polygon(PackedVector2Array([Vector2(w - 6, h), Vector2(w + 6, h), Vector2(w, h + 8)]), HI); tip.draw_polyline(PackedVector2Array([Vector2(w - 6, h + 1), Vector2(w, h + 8), Vector2(w + 6, h + 1)]), INK, 1.5, true))
		elif kind == "river": c = text(l.name, 15, Color("#2f6f8a"), true); c.add_theme_color_override("font_outline_color", Color(1, 1, 1, 0.7)); c.add_theme_constant_override("outline_size", 6)
		else: c = text(String(l.name).to_upper(), 17, HI, true); c.add_theme_color_override("font_outline_color", INK); c.add_theme_constant_override("outline_size", 7)
		c.mouse_filter = Control.MOUSE_FILTER_IGNORE; c.modulate.a = 0; c.visible = false; labels.add_child(c)
		_names.append([c, Vector3(l.p[0], l.p[1], l.p[2]), kind])
func place_labels(cam: Camera3D, dist: float, on: bool, dt: float) -> void:
	labels.visible = on
	if not on: return
	var full := Rect2(Vector2.ZERO, root.size).grow(60)
	for e in _names:
		var c: Label = e[0]; var show_ := (dist > 2200) if e[2] == "district" else (dist < 5200)
		if show_ and not cam.is_position_behind(e[1]):
			var p := cam.unproject_position(e[1]) * (root.size / get_viewport().get_visible_rect().size); show_ = full.has_point(p)
			if show_: c.position = (p - Vector2(c.size.x / 2, c.size.y + 8)).round()
		else: show_ = false
		c.modulate.a = move_toward(c.modulate.a, 1.0 if show_ else 0.0, dt * 4); c.visible = c.modulate.a > 0
func country_tag(z: Dictionary) -> Control:
	var p := PanelContainer.new(); p.add_theme_stylebox_override("panel", box(LINEN, INDIGO, 9, 1.5, Vector2(6, 3), 2)); p.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
	var h := HBoxContainer.new(); h.mouse_filter = Control.MOUSE_FILTER_IGNORE; p.add_child(h); h.add_child(code_tag(Kit.app.cities[z.city].code, 10)); h.add_child(text(z.name, 14, INDIGO, true))
	if not CityMap.has(z.city): p.modulate.a = 0.55
	return p
