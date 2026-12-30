class_name Terr
extends RefCounted
## The height grid of a map: the exact height of the drawn terrain (cells split along the same diagonal as the mesh).

var nx: int; var nz: int; var cell: float; var x0: float; var z0: float; var lo: float; var exag: float
var h: PackedByteArray

func _init(d: Dictionary) -> void:
	nx = int(d.nx); nz = int(d.nz); cell = d.cell; x0 = d.x0; z0 = d.z0; lo = d.get("min", 0.0); exag = d.exag
	h = d.d

func v(i: int, j: int) -> float:
	return h.decode_u16((j * nx + i) * 2) * 0.1 * exag

func at(x: float, z: float) -> float:
	var fx := clampf((x - x0) / cell, 0.0, nx - 1.001)
	var fz := clampf((z - z0) / cell, 0.0, nz - 1.001)
	var i := int(fx); var j := int(fz)
	fx -= i; fz -= j
	var b := v(i + 1, j); var c := v(i, j + 1)
	if fx + fz <= 1.0:
		var a := v(i, j)
		return a + (b - a) * fx + (c - a) * fz
	var d := v(i + 1, j + 1)
	return d + (c - d) * (1.0 - fx) + (b - d) * (1.0 - fz)
