class_name CountryGround
extends MeshInstance3D
## The country's 100 m terrain round the maps while the F-15 flies: a grid finer near the plane, built on a worker thread,
## sunk below the maps that are there (src/countryground.ts).

const N := 161
const R := 45000.0
const SNAP := 1500.0
var c: Dictionary
var frame := ""
var ax: float; var bx: float; var az: float; var bz: float; var base: float; var ex: float
var holes: Array = [] ## Rect2 in this frame
var _at := Vector2.INF
var _task := -1
var _made: ArrayMesh
var _off := PackedFloat32Array()
var _ix := PackedInt32Array()

func _init() -> void:
	c = Geo.country()
	material_override = Kit.mat("plain", {"linear_colour": true, "far_snow": 1.0})
	cast_shadow = SHADOW_CASTING_SETTING_OFF
	custom_aabb = AABB(Vector3.ONE * -1e6, Vector3.ONE * 2e6)
	for k in N: var t := k / (N - 1.0) * 2 - 1; _off.append(R * (0.22 * t + 0.78 * t * absf(t)))
	for j in N - 1: for i in N - 1: for k in [0, 1, N, 1, N + 1, N]: _ix.append(j * N + i + k)

func set_frame(id: String) -> void:
	frame = id
	var s: Dictionary = Kit.app.cities[id]; var m: Dictionary = s.meta; var cm: Dictionary = c.meta
	ax = cm.kx / (m.kx * cm.cell); bx = (m.lon0 - cm.box.w) * cm.kx / cm.cell; az = cm.ky / (m.ky * cm.cell); bz = (cm.box.n - m.lat0) * cm.ky / cm.cell
	base = s.base; ex = s.exag
	_at = Vector2.INF
func _h(i: int, j: int) -> float: return c.h.decode_s16((clampi(j, 0, int(c.meta.nz) - 1) * int(c.meta.nx) + clampi(i, 0, int(c.meta.nx) - 1)) * 2)
func height(x: float, z: float) -> float:
	var gx := ax * x + bx; var gz := az * z + bz; var i := floori(gx); var j := floori(gz); gx -= i; gz -= j
	return (lerpf(lerpf(_h(i, j), _h(i + 1, j), gx), lerpf(_h(i, j + 1), _h(i + 1, j + 1), gx), gz) - base) * ex

func update(x: float, z: float) -> void:
	if _task >= 0:
		if not WorkerThreadPool.is_task_completed(_task): return
		WorkerThreadPool.wait_for_task_completion(_task); _task = -1
		mesh = _made; return
	var at := (Vector2(x, z) / SNAP).round() * SNAP
	if at == _at: return
	_at = at
	_task = WorkerThreadPool.add_task(_build.bind(at, holes.duplicate(), ax, bx, az, bz, base, ex))

func _build(at: Vector2, hs: Array, ax_: float, bx_: float, az_: float, bz_: float, base_: float, ex_: float) -> void:
	var v := PackedVector3Array(); var n := PackedVector3Array(); var col := PackedColorArray(); var nx := int(c.meta.nx); var nz := int(c.meta.nz)
	v.resize(N * N); n.resize(N * N); col.resize(N * N)
	var H: PackedByteArray = c.h; var C: PackedByteArray = c.cover; var pal: Array = c.pal
	var paper := Color.html("#f2e8d8").srgb_to_linear(); var snowy := Color.html("#efe9e0").srgb_to_linear()
	for j in N:
		for i in N:
			var X := at.x + _off[i]; var Z := at.y + _off[j]; var gx := clampf(ax_ * X + bx_, 0, nx - 1.01); var gz := clampf(az_ * Z + bz_, 0, nz - 1.01)
			var a := int(gx); var b := int(gz); var fx := gx - a; var fz := gz - b; var o := (b * nx + a) * 2
			var h := lerpf(lerpf(H.decode_s16(o), H.decode_s16(o + 2), fx), lerpf(H.decode_s16(o + nx * 2), H.decode_s16(o + nx * 2 + 2), fx), fz)
			var y := (h - base_) * ex_
			for r in hs:
				var d := minf(minf(X - r.position.x, r.end.x - X), minf(Z - r.position.y, r.end.y - Z))
				if d > 0: y -= 25 + minf(400, d); break
			var k := j * N + i; var cv := C[b * nx + a]; var p: Color = pal[(cv & 127) % 8]
			if cv & 127 != 4: p = p.lerp(snowy, smoothstep(1900.0, 2500.0, h) * 0.7)
			v[k] = Vector3(X, y, Z); col[k] = p if cv >> 7 else p.lerp(paper, 0.45)
	for j in N:
		for i in N:
			var l := v[j * N + maxi(i - 1, 0)]; var r := v[j * N + mini(i + 1, N - 1)]; var u := v[maxi(j - 1, 0) * N + i]; var d := v[mini(j + 1, N - 1) * N + i]
			n[j * N + i] = Vector3((l.y - r.y) / (r.x - l.x), 1, (u.y - d.y) / (d.z - u.z)).normalized()
	var arr := []; arr.resize(Mesh.ARRAY_MAX)
	arr[Mesh.ARRAY_VERTEX] = v; arr[Mesh.ARRAY_NORMAL] = n; arr[Mesh.ARRAY_COLOR] = col; arr[Mesh.ARRAY_INDEX] = _ix
	var m := ArrayMesh.new(); m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr); _made = m

func _exit_tree() -> void:
	if _task >= 0: WorkerThreadPool.wait_for_task_completion(_task); _task = -1
