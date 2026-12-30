class_name Radar
extends Control
## The F-15's radar: Macedonia round the plane, its heading up, the maps in colour (src/radar.ts).

const SPAN := 54000.0
const D := 190.0
var face := Panel.new()
var pic := Control.new()
var rim := Control.new()
var hop: Hop
var rings: Array = []
var at := Vector2.ZERO; var yaw := 0.0; var clock := 0.0
var c: Dictionary

func _init() -> void:
	c = Geo.country()
	custom_minimum_size = Vector2(D, D); size = custom_minimum_size; mouse_filter = MOUSE_FILTER_IGNORE
	var s := StyleBoxFlat.new(); s.bg_color = Color.html("#3a3e48"); s.set_corner_radius_all(int(D / 2)); s.corner_detail = 24
	face.add_theme_stylebox_override("panel", s); face.clip_children = CanvasItem.CLIP_CHILDREN_AND_DRAW
	for n in [face, pic, rim]: n.size = Vector2(D, D); n.mouse_filter = MOUSE_FILTER_IGNORE
	add_child(face); face.add_child(pic); add_child(rim)
	pic.draw.connect(_draw_map); rim.draw.connect(_draw_rim)
	for z in Kit.app.zones:
		var r := PackedVector2Array(); for p in z.ring: r.append(_g(p[1], p[0]))
		r.append(r[0]); rings.append([z.city, z.name, r, _g(z.at[0], z.at[1])])
func _g(lat: float, lon: float) -> Vector2: var m: Dictionary = c.meta; return Vector2((lon - m.box.w) * m.kx, (m.box.n - lat) * m.ky) / m.cell / 2
func show_at(l: Vector2, y: float, dt: float) -> void: at = _g(l.x, l.y); yaw = y; clock += dt; pic.queue_redraw(); rim.queue_redraw()

func _draw_map() -> void:
	var k: float = D / (SPAN / c.meta.cell / 2); var mid := Vector2(D, D) / 2
	pic.draw_set_transform(mid - (at * k).rotated(-yaw), -yaw, Vector2(k, k))
	pic.draw_texture(c.radar, Vector2.ZERO)
	var pulse := 0.5 + 0.5 * sin(clock * 6)
	for r in rings:
		var s := hop.state(r[0]) if hop else "open"
		match s:
			"current": pic.draw_polyline(r[2], Color.html("#1f2a44"), 4 / k, true)
			"ready": pic.draw_colored_polygon(r[2].slice(0, -1), Color(0.25, 0.745, 0.353, 0.38)); pic.draw_polyline(r[2], Color(0.25, 0.745, 0.353), 3 / k, true)
			"downloading":
				pic.draw_colored_polygon(r[2].slice(0, -1), Color(0.275, 0.667, 1, 0.16 + 0.06 * pulse)); pic.draw_polyline(r[2], Color(0.275, 0.667, 1, 0.5), 2 / k, true)
				var ln := 0.0; for i in r[2].size() - 1: ln += r[2][i].distance_to(r[2][i + 1])
				var left := ln * maxf(0.03, hop.progress(r[0])); var part := PackedVector2Array([r[2][0]])
				for i in r[2].size() - 1:
					var e: float = r[2][i].distance_to(r[2][i + 1])
					part.append(r[2][i].move_toward(r[2][i + 1], left)); left -= e
					if left <= 0: break
				pic.draw_polyline(part, Color(0.275, 0.667, 1), 4.5 / k, true); pic.draw_circle(part[-1], (4 + 1.5 * pulse) / k, Color.html("#eaf6ff"))
			"waiting": for i in r[2].size() - 1: pic.draw_dashed_line(r[2][i], r[2][i + 1], Color(0.275, 0.667, 1, 0.9), 2 / k, 4 / k)
			_: pic.draw_polyline(r[2], Color(0.12, 0.165, 0.267, 0.6), 1.4 / k, true)
	var f := Signs.serif(true)
	for r in rings:
		var p: Vector2 = mid + ((r[3] - at) * k).rotated(-yaw)
		if p.distance_to(mid) > D * 0.6: continue
		var s := hop.state(r[0]) if hop else "open"
		var t: String = r[1] + (" ✓" if s == "ready" else " ↓%d%%" % int(hop.progress(r[0]) * 100) if s == "downloading" else "")
		var w := f.get_string_size(t, HORIZONTAL_ALIGNMENT_LEFT, -1, 11).x
		pic.draw_set_transform(p + Vector2(-w / 2, 4), 0, Vector2.ONE)
		pic.draw_string_outline(f, Vector2.ZERO, t, HORIZONTAL_ALIGNMENT_LEFT, -1, 11, 4, Color(0.957, 0.929, 0.878, 0.9) if s != "downloading" else Color(0.04, 0.12, 0.24, 0.9))
		pic.draw_string(f, Vector2.ZERO, t, HORIZONTAL_ALIGNMENT_LEFT, -1, 11, Color.html("#1d5a2a" if s == "ready" else "#8fd0ff" if s == "downloading" else "#1f2a44"))
func _draw_rim() -> void:
	var m := Vector2(D, D) / 2
	rim.draw_arc(m, D / 4, 0, TAU, 48, Color(0.12, 0.165, 0.267, 0.35), 1, true)
	rim.draw_arc(m, D / 2 - 1, 0, TAU, 72, Color.html("#4b3428"), 3, true)
	var p := PackedVector2Array([Vector2(0, -11), Vector2(2, -4), Vector2(9, 2), Vector2(9, 4), Vector2(2, 2), Vector2(2, 6), Vector2(5, 9), Vector2(5, 10), Vector2(0, 9), Vector2(-5, 10), Vector2(-5, 9), Vector2(-2, 6), Vector2(-2, 2), Vector2(-9, 4), Vector2(-9, 2), Vector2(-2, -4)])
	for i in p.size(): p[i] += m
	rim.draw_colored_polygon(p, Color.html("#d8322a")); p.append(p[0]); rim.draw_polyline(p, Color.html("#fff8ec"), 1.5, true)
	var n := m + Vector2(0, -D / 2 + 12).rotated(-yaw); rim.draw_string(Signs.serif(true), n + Vector2(-5, 5), "N", HORIZONTAL_ALIGNMENT_LEFT, -1, 13, Color.html("#7a1f1a"))
