class_name Banner
extends Node3D
## The banner a plane tows after a fire is out, or a roll while firefighting: a cloth that follows the tail (src/flight.ts).

const LEN := 46.0
const H := 6.2
const SEGS := 30
const TOW := 11.0
var cloth := MeshInstance3D.new()
var mats: Array = []
var pts := PackedVector3Array()
var out := 0.0
var left := 0.0
var clock := 0.0
var text := 0
var rope: MeshInstance3D
var pole: MeshInstance3D

func _init(texts: Dictionary, code: String) -> void:
	visible = false
	pts.resize(SEGS + 1)
	for t in [texts.fire, texts.roll]:
		var vp := Signs.banner(t, code)
		add_child(vp)
		mats.append(Kit.mat("banner", {"tex": vp.get_texture()}))
	add_child(cloth)
	cloth.custom_aabb = AABB(Vector3.ONE * -1e6, Vector3.ONE * 2e6)
	var c := CylinderMesh.new(); c.top_radius = 0.07; c.bottom_radius = 0.07; c.height = 1; c.radial_segments = 5
	rope = Kit.inst(c, Kit.mat("plain", {"tint": Color.html("#4b3428")}))
	var q := CylinderMesh.new(); q.top_radius = 0.16; q.bottom_radius = 0.16; q.height = H * 1.06; q.radial_segments = 6
	pole = Kit.inst(q, Kit.mat("plain", {"tint": Color.html("#7a1f1a")}))
	add_child(rope); add_child(pole)

func show_text(seconds: float, tail: Vector3, fwd: Vector3, which := 0) -> void:
	if which != text: text = which; visible = false
	if not visible:
		out = 0
		for i in SEGS + 1: pts[i] = tail - fwd * (TOW + i * 0.2)
		visible = true
	left = seconds
func stop() -> void: left = 0; out = 0; visible = false

func update(dt: float, tail: Vector3, fwd: Vector3) -> void:
	if not visible: return
	clock += dt; left -= dt
	out = clampf(out + (dt / 1.3 if left > 0 else -dt), 0, 1)
	if left <= 0 and out <= 0: visible = false; return
	var seg := maxf(LEN / SEGS * out, 0.05); var prev := tail
	for i in SEGS + 1:
		var p := pts[i]; var d := p - prev
		if d.length_squared() < 1e-6: d = -fwd
		p = prev + d.normalized() * (TOW if i == 0 else seg)
		p.y += (prev.y - 0.4 - p.y) * minf(1, dt * 0.8) * (1.0 if i == 0 else 0.3)
		pts[i] = p; prev = p
	var v := PackedVector3Array(); var n := PackedVector3Array(); var uv := PackedVector2Array(); var ix := PackedInt32Array()
	for i in SEGS + 1:
		var d := pts[mini(i + 1, SEGS)] - pts[maxi(i - 1, 0)]; d.y = 0; d = d.normalized()
		var nn := Vector3(-d.z, 0, d.x); var k := float(i) / SEGS
		var w := (sin(i * 0.62 - clock * 9) * 0.75 + sin(i * 0.23 - clock * 4.1) * 0.5) * k * out
		v.append(pts[i] + nn * w + Vector3(0, H / 2, 0)); v.append(pts[i] + nn * w * 1.25 - Vector3(0, H / 2, 0))
		var m := Vector3(nn.x, 0.15, nn.z); n.append(m); n.append(m)
		uv.append(Vector2(k, 0)); uv.append(Vector2(k, 1))
		if i < SEGS: for q in [0, 2, 1, 1, 2, 3]: ix.append(i * 2 + q)
	var a := []; a.resize(Mesh.ARRAY_MAX)
	a[Mesh.ARRAY_VERTEX] = v; a[Mesh.ARRAY_NORMAL] = n; a[Mesh.ARRAY_TEX_UV] = uv; a[Mesh.ARRAY_INDEX] = ix
	var am := ArrayMesh.new(); am.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a)
	cloth.mesh = am; cloth.material_override = mats[text]
	var rv := pts[0] - tail
	rope.transform = Transform3D(Basis(Quaternion(Vector3.UP, rv.normalized())).scaled_local(Vector3(1, rv.length(), 1)), (tail + pts[0]) / 2)
	pole.position = pts[0]
