class_name Country
extends Node3D
## The Macedonia view: the whole country as one relief with every map's zone; a zone or its badge opens the map
## (src/country.ts).

signal picked(id: String)
var c: Dictionary
var cam := Camera3D.new()
var W: float; var H: float; var X0: float; var Z0: float
var mat: ShaderMaterial
var target := Vector3.ZERO; var d := 1000.0; var polar := 0.55; var az := 0.0
var hover := -1
var tags: Array = [] ## [zone index, control, point]
var ui := Control.new()
var _labelled := Control.new()

func _init(make_tag: Callable) -> void:
	c = Geo.country(); var m: Dictionary = c.meta; var S: float = m.cell / 20.0
	W = (m.nx - 1) * S; H = (m.nz - 1) * S; X0 = -W / 2; Z0 = -H / 2
	var vp := SubViewport.new(); vp.size = Vector2i(4096, roundi(4096 * H / W)); vp.transparent_bg = true; vp.disable_3d = true; vp.render_target_update_mode = SubViewport.UPDATE_ONCE
	var p := Control.new(); p.size = vp.size; p.draw.connect(_overlay.bind(p)); vp.add_child(p); add_child(vp)
	mat = Kit.mat("country", {"overlay": vp.get_texture(), "zone": ImageTexture.create_from_image(Image.create_from_data(c.zw, c.zh, false, Image.FORMAT_R8, c.zone)), "box": Vector4(X0, Z0, W, H)})
	add_child(Kit.inst(c.land, mat)); add_child(Kit.inst(c.sides, Kit.plain("plain_two")))
	cam.fov = 28; add_child(cam)
	ui.mouse_filter = Control.MOUSE_FILTER_IGNORE; ui.set_anchors_preset(Control.PRESET_FULL_RECT)
	for i in Kit.app.zones.size():
		var z: Dictionary = Kit.app.zones[i]; var t: Control = make_tag.call(z)
		t.gui_input.connect(func(e): if e is InputEventMouseButton and e.pressed and e.button_index == MOUSE_BUTTON_LEFT: picked.emit(z.city))
		t.mouse_entered.connect(set_hover.bind(i)); t.mouse_exited.connect(set_hover.bind(-1))
		ui.add_child(t)
		var q := _scene(z.at[0], z.at[1]); tags.append([i, t, Vector3(q.x, height(q.x, q.y) + 30, q.y)])
func _scene(lat: float, lon: float) -> Vector2: var m: Dictionary = c.meta; return Vector2(X0 + (lon - m.box.w) * m.kx / 20, Z0 + (m.box.n - lat) * m.ky / 20)
func height(x: float, z: float) -> float:
	var m: Dictionary = c.meta; var S: float = m.cell / 20.0; var i := clampi(roundi((x - X0) / S), 0, int(m.nx) - 1); var j := clampi(roundi((z - Z0) / S), 0, int(m.nz) - 1)
	return (c.h.decode_s16((j * int(m.nx) + i) * 2) - m.min) * 0.13
func _overlay(p: Control) -> void:
	var k := p.size.x / W
	for z in Kit.app.zones:
		var r := PackedVector2Array(); for q in z.ring: r.append((_scene(q[1], q[0]) - Vector2(X0, Z0)) * k)
		p.draw_colored_polygon(r, Color(0.12, 0.165, 0.267, 0.16)); r.append(r[0]); p.draw_polyline(r, Color.html("#1f2a44"), 6, true)
	p.draw_set_transform(Vector2.ZERO, 0, Vector2.ONE * (p.size.x / (c.meta.nx - 1)))
	p.draw_multiline(c.border, Color.html("#7a1f1a"), 2.6)

func home() -> void:
	target = Vector3(0, 60, H * 0.02); polar = 0.55; az = 0
	var a := get_viewport().get_visible_rect().size.aspect()
	d = maxf(W / a, H * 0.85) / (2 * tan(deg_to_rad(14))) * 1.04
func set_hover(i: int) -> void:
	if hover == i: return
	hover = i; mat.set_shader_parameter("hover", i + 1.0)
	for t in tags: t[1].z_index = 1 if t[0] == i else 0
func zone_at(pos: Vector2) -> int:
	var o := cam.project_ray_origin(pos); var n := cam.project_ray_normal(pos)
	if n.y >= 0: return -1
	var t := (360.0 - o.y) / n.y; var e := -o.y / n.y
	while t < e: var p := o + n * t; if p.y <= height(p.x, p.z): break; t += 5
	var p := o + n * t; var u := (p.x - X0) / W; var v := (p.z - Z0) / H
	return -1 if u < 0 or v < 0 or u >= 1 or v >= 1 else c.zone[int(v * c.zh) * c.zw + int(u * c.zw)] - 1
func input(e: InputEvent) -> void:
	if e is InputEventMouseMotion:
		var k := 2 * d * tan(deg_to_rad(14)) / get_viewport().get_visible_rect().size.y
		if e.button_mask & (MOUSE_BUTTON_MASK_RIGHT | MOUSE_BUTTON_MASK_MIDDLE): az -= e.relative.x * 0.005; polar = clampf(polar - e.relative.y * 0.004, 0.02, 1.05)
		elif e.button_mask & MOUSE_BUTTON_MASK_LEFT: target += Vector3(cos(az), 0, -sin(az)) * -e.relative.x * k + Vector3(sin(az), 0, cos(az)) * -e.relative.y * k
		else: set_hover(zone_at(e.position))
	elif e is InputEventMouseButton:
		if e.button_index == MOUSE_BUTTON_WHEEL_UP: d *= pow(0.92, e.factor)
		elif e.button_index == MOUSE_BUTTON_WHEEL_DOWN: d /= pow(0.92, e.factor)
		elif e.button_index == MOUSE_BUTTON_LEFT:
			if e.pressed: set_meta("down", e.position)
			elif get_meta("down", Vector2.INF).distance_to(e.position) < 5:
				var z := zone_at(e.position); if z >= 0: picked.emit(Kit.app.zones[z].city)
	elif e is InputEventMagnifyGesture: d /= e.factor
	elif e is InputEventPanGesture: d *= 1 + e.delta.y * 0.03
func update(_dt: float) -> void:
	d = clampf(d, 900, W * 2.6); target.x = clampf(target.x, X0, -X0); target.z = clampf(target.z, Z0, -Z0)
	cam.look_at_from_position(target + Orbit.arm(maxf(polar, 0.02), az) * d, target, Vector3.UP)
	cam.near = clampf(d / 60, 5, 200); cam.far = d * 4 + W * 2
	var placed: Array = []; var vis := []
	var full := get_viewport().get_visible_rect()
	for t in tags:
		var p := cam.unproject_position(t[2]); t[1].visible = not cam.is_position_behind(t[2]) and full.grow(40).has_point(p)
		if t[1].visible: vis.append([p, t[1]])
	vis.sort_custom(func(a, b): return a[0].y < b[0].y)
	for e in vis:
		var r := Rect2(e[0] - e[1].size / 2, e[1].size)
		for k in 6:
			var hit := false
			for q in placed: if r.grow(1).intersects(q): r.position.y = q.end.y + 2; hit = true; break
			if not hit: break
		placed.append(r); e[1].position = r.position
