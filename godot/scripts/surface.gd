class_name Surface
extends RefCounted
## What stands and lies on a map's ground: outlines nobody walks through, the ways and areas with their height above
## the bare terrain, the roads for the bus (src/walk.ts, src/drive.ts).

var t: Terr
var w: Dictionary
var hw: float; var hh: float
var _patch: Dictionary = {}

func _init(m: CityMap) -> void:
	t = m.terr; w = m.base.walk; hw = m.hw; hh = m.hh
	for p in w.patches:
		for i in p.xy.size(): _patch[Vector2i(((p.xy[i] + Vector2(hw, hh)) / 8.0).floor())] = [p, i]

func _cell(x: float, z: float) -> int:
	var i := int((x + hw) / w.cell); var j := int((z + hh) / w.cell)
	return -1 if x < -hw or z < -hh or i >= w.gx or j >= w.gz else j * w.gx + i

static func _in(p: PackedVector2Array, a: int, b: int, x: float, z: float) -> bool:
	var inside := false; var q := p[b - 1]
	for i in range(a, b):
		var c := p[i]
		if (c.y > z) != (q.y > z) and x < (q.x - c.x) * (z - c.y) / (q.y - c.y) + c.x: inside = not inside
		q = c
	return inside

func blocked(x: float, z: float) -> bool:
	var c := _cell(x, z)
	if c < 0: return false
	var g: Dictionary = w.walls.grid; var s: PackedInt32Array = w.walls.s
	for k in range(g.s[c], g.s[c + 1]):
		var id: int = g.i[k]
		if _in(w.walls.p, s[id], s[id + 1], x, z): return true
	return false

func lift(x: float, z: float) -> float:
	var c := _cell(x, z); var l := 0.0
	if c < 0: return l
	var g: Dictionary = w.segs.grid; var d: PackedFloat32Array = w.segs.d; var p := Vector2(x, z)
	for k in range(g.s[c], g.s[c + 1]):
		var o: int = g.i[k] * 8
		var r := p.distance_to(Geometry2D.get_closest_point_to_segment(p, Vector2(d[o], d[o + 1]), Vector2(d[o + 2], d[o + 3])))
		if r < d[o + 4]: l = maxf(l, d[o + 5])
		elif r < d[o + 6]: l = maxf(l, 0.9)
	g = w.areas.grid
	for k in range(g.s[c], g.s[c + 1]):
		var id: int = g.i[k]
		if w.areas.lift[id] > l and _in(w.areas.p, w.areas.s[id], w.areas.s[id + 1], x, z): l = w.areas.lift[id]
	return l

## the ground under someone's feet
func at(x: float, z: float) -> float:
	var h := t.at(x, z) + lift(x, z)
	var c := Vector2i(floori((x + hw) / 8), floori((z + hh) / 8))
	if _patch.has(c):
		var e: Array = _patch[c]
		h = maxf(h, e[0].h[e[1] * 81 + clampi(roundi(z + hh - c.y * 8), 0, 8) * 9 + clampi(roundi(x + hw - c.x * 8), 0, 8)])
	return h + 0.02

## the nearest road: {at, tx, tz, hw, dist}, empty if none within r
func road(x: float, z: float, r: float, streets := false) -> Dictionary:
	var best := {}; var bd := r; var d: PackedFloat32Array = w.segs.d; var g: Dictionary = w.segs.grid; var p := Vector2(x, z)
	var n := ceili(r / w.cell); var ci := int((x + hw) / w.cell); var cj := int((z + hh) / w.cell)
	for ring in n + 1:
		if best and (ring - 1) * w.cell > bd: break
		for j in range(cj - ring, cj + ring + 1):
			for i in range(ci - ring, ci + ring + 1):
				if maxi(absi(i - ci), absi(j - cj)) != ring or i < 0 or j < 0 or i >= w.gx or j >= w.gz: continue
				var c: int = j * w.gx + i
				for k in range(g.s[c], g.s[c + 1]):
					var o: int = g.i[k] * 8
					if d[o + 7] == 0 or (streets and d[o + 7] < 2): continue
					var a := Vector2(d[o], d[o + 1]); var b := Vector2(d[o + 2], d[o + 3])
					var q := Geometry2D.get_closest_point_to_segment(p, a, b); var e := p.distance_to(q)
					if e < bd: bd = e; var v := (b - a).normalized(); best = {"at": q, "t": v, "hw": d[o + 4], "dist": e}
	return best
