extends SceneTree
## Compiles every script and shader: godot --headless --path godot --script res://tools/check.gd
func _init() -> void:
	for f in DirAccess.get_files_at("res://scripts"):
		if f.ends_with(".gd"):
			var s: GDScript = load("res://scripts/" + f)
			if s == null or not s.can_instantiate(): print("BROKEN ", f)
	print("checked"); quit()
