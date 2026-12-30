class_name Geo
extends RefCounted
## The maps' outlines and the country's grid: which map lies where, what lies ahead of the F-15 (src/hop.ts).

static var _c: Dictionary = {}
static func country() -> Dictionary:
	if not _c: _c = (load("res://data/country.res") as Baked).d
	return _c
static func zone_of(id: String) -> Dictionary:
	for z in Kit.app.zones: if z.city == id: return z
	return {}
static func _in(r: Array, lat: float, lon: float) -> bool:
	var inside := false; var q: Array = r[-1]
	for p in r:
		if (p[1] > lat) != (q[1] > lat) and lon < p[0] + (lat - p[1]) * (q[0] - p[0]) / (q[1] - p[1]): inside = not inside
		q = p
	return inside
static func in_map(id: String, lat: float, lon: float) -> bool: var z := zone_of(id); return z and _in(z.ring, lat, lon)
static func map_at(lat: float, lon: float, but := "") -> String:
	for z in Kit.app.zones: if z.city != but and _in(z.ring, lat, lon) and CityMap.has(z.city): return z.city
	return ""
static func lat_lon(m: Dictionary, x: float, z: float) -> Vector2: return Vector2(m.lat0 - z / m.ky, m.lon0 + x / m.kx)

## the map a heading leads to: {id, dist}, empty if none
static func ahead(id: String, m: Dictionary, x: float, z: float, yaw: float) -> Dictionary:
	var hw: float = m.w / 2; var hh: float = m.h / 2; var d := Vector2(sin(yaw), -cos(yaw)); var t := 0.0
	if absf(x) < hw and absf(z) < hh:
		t = 1e9
		if absf(d.x) > 1e-6: t = minf(t, ((hw if d.x > 0 else -hw) - x) / d.x)
		if absf(d.y) > 1e-6: t = minf(t, ((hh if d.y > 0 else -hh) - z) / d.y)
	var s := 0.0
	while s <= t + 4000:
		var l := lat_lon(m, x + d.x * s, z + d.y * s)
		if not in_map(id, l.x, l.y):
			var o := map_at(l.x, l.y, id)
			if o: return {"id": o, "dist": s}
		s += 400
	return {}

## where a map lies in the frame of another
static func place(of: String, frame: String) -> Transform3D:
	var a: Dictionary = Kit.app.cities[of]; var b: Dictionary = Kit.app.cities[frame]; var m: Dictionary = a.meta; var f: Dictionary = b.meta
	return Transform3D(Basis.from_scale(Vector3(f.kx / m.kx, b.exag / a.exag, f.ky / m.ky)), Vector3((m.lon0 - f.lon0) * f.kx, (a.base - b.base) * b.exag, (f.lat0 - m.lat0) * f.ky))
