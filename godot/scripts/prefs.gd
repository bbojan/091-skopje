class_name Prefs
extends RefCounted
## Settings and records, kept in user://091.cfg.

static var frozen := false ## test runs save nothing
static var _c: ConfigFile
static func _f() -> ConfigFile:
	if not _c: _c = ConfigFile.new(); _c.load("user://091.cfg")
	return _c
static func put(k: String, v: Variant) -> void: 
	_f().set_value("091", k, v)
	if not frozen: _f().save("user://091.cfg")
static func txt(k: String, d := "") -> String: return _f().get_value("091", k, d)
static func num(k: String, d := 0.0) -> float: return _f().get_value("091", k, d)
static func on(k: String, d := false) -> bool: return _f().get_value("091", k, d)
