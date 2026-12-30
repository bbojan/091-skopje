extends Node3D
## 091 in Godot: loads a map and wires its modes, input and interface together (src/main.ts).
## Test run: godot --path godot -- --city ohrid --view center --mode jet --time night --weather rain --after 4 --shot /tmp/x.png

const HOME := "skopje"
var look: Look
var orbit: Orbit
var ui: UI
var sound: Sound
var hop: Hop
var map: CityMap
var life: Life
var surface: Surface
var flight: Flight
var drive: Drive
var walk: Walk
var eject: Eject
var rockets: Rockets
var race: Race
var fire: Fire
var country: Country
var radar: Radar
var grain: ShaderMaterial
var cam: Camera3D
var mode := "map" ## map, fly, eject, drive, walk, country
var ready_ := false ## the map's base is there and its parts are built
var racing := false; var firing := false; var jet := false
var live := true; var names := true; var fps := false; var smooth := true; var less := false
var quality := "auto"; var qlevel := 0
var args := {}
var down := {} ## held on-screen buttons
var _full_stop := false
var _resume_walk := false
var _crash := {}
var _heard := {}
var _pad := {}
var _pend: Callable
var _press := Vector2.INF
var _wheel := 0.0
var _slow_t := 0.0; var _fast_t := 0.0
var _saved := {}
var _tips: Array = [null, null]
var _frame := 0; var _t := 0.0; var _shots := 0
const Q := [1.0, 0.8, 0.65, 0.5]

func _ready() -> void:
	Kit.setup()
	var a := OS.get_cmdline_user_args()
	for i in range(0, a.size() - 1, 2): args[a[i].trim_prefix("--")] = a[i + 1]
	Prefs.frozen = args.has("shot")
	var loc := OS.get_locale_language(); var has_lang := func(l): return Kit.app.str.has(l)
	UI.lang = args.get("lang", Prefs.txt("lang", loc if has_lang.call(loc) else "mk" if loc in ["mk", "bg"] else "en"))
	racing = Prefs.on("race"); firing = not racing and Prefs.on("fire"); jet = not racing and not firing and Prefs.on("jet")
	names = Prefs.on("names", true); smooth = Prefs.on("smooth", true); less = Prefs.on("less"); quality = Prefs.txt("quality", "auto")
	look = Look.new(); add_child(look)
	orbit = Orbit.new(); orbit.invert = Prefs.on("invert"); add_child(orbit); cam = orbit.cam; cam.make_current()
	var layer := CanvasLayer.new(); layer.layer = 0; add_child(layer)
	var g := ColorRect.new(); g.set_anchors_preset(Control.PRESET_FULL_RECT); g.mouse_filter = Control.MOUSE_FILTER_IGNORE; grain = Kit.mat("grain"); g.material = grain; layer.add_child(g)
	ui = UI.new(); add_child(ui); ui.pressed.connect(_pressed); ui.held.connect(func(k, on): down[k] = on)
	sound = Sound.new(); sound.on = Prefs.on("sound", true) and not args.has("shot"); add_child(sound)
	hop = Hop.new(); hop.entered.connect(_entered); add_child(hop)
	var month: int = Time.get_date_dict_from_system().month
	look.set_time(args.get("time", "day"), true)
	look.set_weather(args.get("weather", Prefs.txt("weather", "vodno" if month in [12, 1, 2] else "clear")), true)
	look.set_season(args.get("season", Prefs.txt("season", ["winter", "winter", "spring", "spring", "spring", "summer", "summer", "summer", "autumn", "autumn", "autumn", "winter"][month - 1])), true)
	_quality(); _switches()
	var city: String = args.get("city", Prefs.txt("city", HOME))
	if not CityMap.has(city): city = HOME
	open(city, args.get("view", ""))
	if args.has("mode"): _pend = _test_mode

# ------------------------------------------------------------- maps
func open(id: String, view := "") -> void:
	if not CityMap.has(id):
		ui.loading(0.02); ui.load_text.text = "maps/%s?" % id; push_error("no map: run godot/tools/build-maps.sh " + id); return
	_leave()
	hop.end(); _drop_parts()
	if map: map.queue_free()
	ready_ = false; mode = "map"
	map = CityMap.new(id); map.detail = 0.8 if qlevel > 1 else 1.0; orbit.map = null
	map.ready_to_show.connect(_built.bind(view)); add_child(map)
	ui._city = id; ui.set_city(id); ui.loading(0.03); _huds(); _switches()
	if not args.has("shot"): Prefs.put("city", id)
	get_window().title = "%s %s" % [Kit.app.cities[id].code, Kit.app.cities[id].name]
func _built(view: String) -> void:
	orbit.map = map; look.fit(600)
	var v: Dictionary = map.base.views
	orbit.go(v[view if v.has(view) else v.keys()[0]], true)
	_make_parts()
	if _pend: var p := _pend; _pend = Callable(); p.call()
func _make_parts() -> void:
	var c: Dictionary = Kit.app.cities[map.id]
	life = Life.new(map, look); life.thin = less; life.live = live; add_child(life)
	surface = Surface.new(map)
	rockets = Rockets.new(); rockets.ground = _ground; add_child(rockets)
	eject = Eject.new(cam); eject.ground = _ground; add_child(eject)
	if not flight:
		flight = Flight.new(cam, c.banners, c.code); flight.ground = _ground; flight.edge_open = func(x, z): return hop.on and hop.open(x, z, flight.yaw)
		add_child(flight)
	flight.invert = Prefs.on("invertPlane", true); flight.hw = map.hw; flight.hh = map.hh
	drive = Drive.new(cam, surface); add_child(drive)
	walk = Walk.new(map, life, surface, cam); walk.invert = Prefs.on("invert"); add_child(walk)
	ui.set_labels(map.base.labels)
	ready_ = true
func _drop_parts(keep_flight := false) -> void:
	for n in [life, rockets, eject, drive, walk, race, fire] + ([] if keep_flight else [flight]): if is_instance_valid(n): n.queue_free()
	race = null; fire = null; life = null
	if not keep_flight: flight = null
func _ground(x: float, z: float) -> float:
	if hop.on: return hop.height(x, z)
	return map.terr.at(x, z)
## the F-15 has flown into the next map: it becomes the current one, everything moves into its frame
func _entered(m: CityMap, moved: Transform3D) -> void:
	map = m; orbit.map = m
	flight.pos = moved * flight.pos; flight._cp = moved * flight._cp; cam.position = moved * cam.position; orbit.target = flight.pos
	flight.banner.stop(); _drop_parts(true); _make_parts()
	ui._city = m.id; ui.set_city(m.id); _switches(); _tips = [null, null]
	if not args.has("shot"): Prefs.put("city", m.id)

# ------------------------------------------------------------- modes
func _leave() -> void:
	match mode:
		"fly", "eject": stop_flight(false)
		"drive": stop_drive(false)
		"walk": stop_walk(false)
		"country": close_country()
func _to_map(p: Vector3, d: float) -> void:
	mode = "map"
	var v := cam.position - p
	p.x = clampf(p.x, -map.hw, map.hw); p.z = clampf(p.z, -map.hh, map.hh)
	orbit.target = Vector3(p.x, map.terr.at(p.x, p.z), p.z); orbit.d = d; orbit.az = atan2(v.x, v.z); orbit.polar = clampf(acos(clampf(v.normalized().y, -1, 1)), 0.5, 1.25); orbit.goal = {}
	_huds()
func start_flight(at: Variant = null, yaw: Variant = null) -> void:
	if not ready_ or mode != "map": return
	ui.close(); mode = "fly"; down.clear(); _heard = {}
	flight.set_fire(firing); flight.set_jet(jet)
	if jet: hop.begin(map)
	if racing: start_race()
	else: flight.start(orbit.target if at == null else at, -orbit.az if yaw == null else yaw)
	_games(); _huds()
func stop_flight(to_map := true) -> void:
	var p := eject.pos if mode == "eject" else flight.pos
	flight.stop(); flight.set_fire(false); flight.set_jet(false); eject.stop(); _crash = {}; rockets.clear(); hop.end(); grain.set_shader_parameter("heat", 0.0)
	if race: race.visible = false
	if fire: fire.stop()
	_heard = {}
	_to_map(p, 700)
	if to_map and _resume_walk: _resume_walk = false; start_walk(orbit.target)
	else: _resume_walk = false
func start_race() -> void:
	race.reset(); _heard = {}; ui.huds.result.visible = false
	var r: Vector3 = race.rings[0].p; flight.start(Vector3(r.x, r.y - 230, r.z + 900), 0)
## shows the games as they are set; while flying it swaps the plane too
func _games() -> void:
	for k in [["race", racing], ["fire", firing], ["jet", jet]]:
		UI.style(ui.btn[k[0]], Color("#f7d83c") if k[1] else UI.HI, UI.INK, UI.INK, 9, Vector2(12, 4), 2)
	if not args.has("shot"): Prefs.put("race", racing); Prefs.put("fire", firing); Prefs.put("jet", jet)
	if mode != "fly": return
	if racing and not race: race = Race.new(map); add_child(race)
	if firing and not fire: fire = Fire.new(map, life, look); fire.put_out.connect(flight.celebrate); add_child(fire)
	if race: race.visible = racing
	if flight.fire != firing: flight.set_fire(firing)
	if flight.jet != jet: flight.set_jet(jet)
	if fire and firing and not fire.on: fire.start(flight.pos, flight.yaw)
	elif fire and not firing and fire.on: fire.stop()
	if jet and not hop.on: hop.begin(map)
	elif not jet and hop.on: hop.end()
	if not jet: grain.set_shader_parameter("heat", 0.0)
	_huds()
func _game(k: String) -> void:
	racing = k == "race" and not racing; firing = k == "fire" and not firing; jet = k == "jet" and not jet
	if mode == "fly" and racing and not race: race = Race.new(map); add_child(race)
	_games()
	if racing and mode == "fly": start_race()
func eject_pilot() -> void:
	if mode != "fly" or not flight.jet: return
	mode = "eject"; eject.start(flight.pos, flight.fwd() * flight.speed, flight.yaw); _crash = {"v": flight.fwd() * flight.speed, "spin": 0.0}
	for f in flight.flames: f.visible = false
	flight.active = false; grain.set_shader_parameter("heat", 0.0); sound.play("launch"); _huds()
func start_drive(at: Variant = null, yaw: Variant = null) -> bool:
	if not ready_ or mode != "map" or not Kit.app.cities[map.id].buses: return false
	if not drive.start(orbit.target if at == null else at, -orbit.az if yaw == null else yaw): return false
	ui.close(); mode = "drive"; down.clear(); _huds(); return true
func stop_drive(resume := true) -> void:
	var p := drive.pos; drive.stop(); _to_map(p, 450)
	if resume and _resume_walk: _resume_walk = false; start_walk(orbit.target)
	else: _resume_walk = false
func start_walk(at: Variant = null) -> void:
	if not ready_ or mode != "map": return
	ui.close(); mode = "walk"; walk.start(orbit.target if at == null else at, -orbit.az); _park(true); _huds()
func stop_walk(_x := true) -> void:
	var p := walk.pos; walk.stop(); _park(false); Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
	_to_map(p, 290); orbit.polar = 0.98
func _park(on: bool) -> void:
	var s: Array = map.base.planeSpot; flight.plane.visible = on
	flight.plane.position = Vector3(s[0], map.terr.at(s[0], s[1]) + 2.5, s[1]); flight.plane.rotation = Vector3.ZERO
func walk_action() -> void:
	var a := walk.action()
	if a == "bus":
		var b := life.nearest_bus(walk.pos.x, walk.pos.z, 12); stop_walk(); _resume_walk = true
		if not start_drive(Vector3(b.x, 0, b.z), b.yaw): _resume_walk = false; start_walk(Vector3(b.x, 0, b.z))
	elif a == "plane":
		var s: Array = map.base.planeSpot; stop_walk(); _resume_walk = true; start_flight(Vector3(s[0], map.terr.at(s[0], s[1]), s[1]), 0.0)
	elif a:
		walk.act(a)
		if a == "bark": sound.play("bark")

func open_country() -> void:
	if mode == "country" or not ready_: return
	_leave(); ui.close()
	if not country:
		country = Country.new(ui.country_tag); add_child(country); ui.root.add_child(country.ui); ui.root.move_child(country.ui, 1)
		country.picked.connect(func(id: String): _pressed("city:" + id) if CityMap.has(id) else null)
		await get_tree().process_frame
	mode = "country"
	_saved = {"time": look.time_name, "weather": look.weather_name, "season": look.season_name}
	look.set_time("day", true); look.set_weather("clear", true); look.set_season("summer", true)
	look.ink.set_shader_parameter("cloud_shade", 0.0)
	map.visible = false; life.visible = false; map.process_mode = Node.PROCESS_MODE_DISABLED
	country.visible = true; country.ui.visible = true; country.cam.make_current(); country.home(); _huds()
func close_country() -> void:
	mode = "map"; country.visible = false; country.ui.visible = false; cam.make_current()
	map.visible = true; map.process_mode = Node.PROCESS_MODE_INHERIT; life.visible = true
	look.set_time(_saved.time, true); look.set_weather(_saved.weather, true); look.set_season(_saved.season, true); _huds()

func _huds() -> void:
	var fly := mode in ["fly", "eject", "drive"]; var f := mode == "fly"
	ui.huds.fly.visible = fly; ui.huds.walk.visible = mode == "walk"; ui.bar.visible = mode == "map"; ui.huds.badge.visible = mode in ["map", "country"]
	ui.btn.me.visible = mode == "map"; ui.btn.devs.visible = mode == "map"; ui.compass.visible = mode != "country"; ui.btn.close.visible = mode == "country"; ui.huds.country.visible = mode == "country"
	ui.btn.race.visible = f and not jet; ui.btn.fire.visible = f and not jet; ui.btn.jet.visible = f and not racing and not firing; ui.btn.eject.visible = f and jet
	ui.btn["k:boost"].visible = f; ui.btn["k:drop"].visible = f and firing; ui.btn["k:shoot"].visible = f and jet
	ui.huds.nav.visible = false; ui.huds.result.visible = false; ui.radar_at.visible = f and jet
	for k in ["stats", "game", "warn", "next", "flash"]: ui.say(k, "")
	ui.say("keys", UI.t("drive.keys") if mode == "drive" else UI.t(("fire.keys" if firing else "jet.keys" if jet else "fly.keys") + (".inv" if flight.invert else "")) if f else "")
	ui.btn.bus.visible = Kit.app.cities[map.id].buses if map else false

# ------------------------------------------------------------- pressed buttons, settings
func _pressed(w: String) -> void:
	var p := w.split(":")
	match p[0]:
		"city":
			ui.close()
			if mode == "country": close_country()
			if map == null or p[1] != map.id: open(p[1])
		"view":
			ui.close()
			if ready_: orbit.go(map.base.views[p[1]])
		"lang": UI.lang = p[1]; Prefs.put("lang", p[1]); ui.close(); ui.set_lang(p[1]); _switches(); _huds()
		"country": open_country()
		"country-close": close_country()
		"f15":
			ui.close()
			_leave(); racing = false; firing = false; jet = true; start_flight()
		"help": ui.help_box.visible = not ui.help_box.visible; ui.fill_help()
		"fly": start_flight()
		"walk": start_walk()
		"bus": start_drive()
		"time": _cycle("time", ["day", "sunset", "night"])
		"weather": _cycle("weather", ["clear", "rain", "snow", "vodno"])
		"season": _cycle("season", ["summer", "autumn", "winter", "spring"])
		"race", "fire", "jet": _game(p[0])
		"eject": eject_pilot()
		"exit":
			if mode == "drive": stop_drive()
			else: stop_flight()
		"exit2": stop_walk()
		"again": start_race()
		"free": racing = false; _games()
		"act": walk_action()
		"wview": walk.set_view("first" if walk.view == "third" else "third")
		"wchar": walk.swap()
		"wrun": walk.run = not walk.run
		"north": _north()
		"live": live = not live; life.live = live; _switches()
		"names": names = not names; Prefs.put("names", names); _switches()
		"sound": sound.on = not sound.on; Prefs.put("sound", sound.on); _switches()
		"fps":
			fps = not fps; _switches()
			if not fps: open_title()
		"ink": look.ink.set_shader_parameter("ink_on", 0.0 if ui.btn.ink.get_meta("on") else 1.0); ui.turn("ink", not ui.btn.ink.get_meta("on"))
		"smooth": smooth = not smooth; Prefs.put("smooth", smooth); _quality(); _switches()
		"stream": Prefs.put("stream", not Prefs.on("stream")); _quality(); _switches()
		"traffic": less = not less; life.thin = less; Prefs.put("less", less); _switches()
		"quality": quality = {"auto": "high", "high": "low", "low": "auto"}[quality]; Prefs.put("quality", quality); qlevel = 0; _quality(); _switches()
		"invert": var v := not Prefs.on("invert"); Prefs.put("invert", v); orbit.invert = v; walk.invert = v; _switches()
		"invertPlane": var v := not Prefs.on("invertPlane", true); Prefs.put("invertPlane", v); flight.invert = v; _switches()
		"me": OS.shell_open("https://www.linkedin.com/in/%s/" % UI.DEVS[UI.dev(map.id)][2])
		"dev": ui.close(); OS.shell_open("https://www.linkedin.com/in/%s/" % UI.DEVS[int(p[1])][2])
		"shot": _screenshot()
		"share":
			var l := Geo.lat_lon(map.base.meta, orbit.target.x, orbit.target.z)
			DisplayServer.clipboard_set("https://bbojan.github.io/091-skopje/%s#@%.5f,%.5f,%d,%d°,%d°" % ["" if map.id == HOME else "?city=" + map.id, l.x, l.y, orbit.d, roundi(rad_to_deg(orbit.polar)), roundi(rad_to_deg(orbit.az))])
			ui.btn.share.text = UI.t("share.copied"); get_tree().create_timer(1.6).timeout.connect(func(): ui.btn.share.text = UI.t("share"))
func open_title() -> void: get_window().title = "%s %s" % [Kit.app.cities[map.id].code, Kit.app.cities[map.id].name]
func _cycle(k: String, l: Array) -> void:
	var now: String = {"time": look.time_name, "weather": look.weather_name, "season": look.season_name}[k]; var n: String = l[(l.find(now) + 1) % l.size()]
	if k == "time": look.set_time(n)
	elif k == "weather": look.set_weather(n); Prefs.put("weather", n)
	else: look.set_season(n); Prefs.put("season", n)
	_switches()
func _switches() -> void:
	ui.btn.time.text = UI.t("time." + look.time_name); ui.btn.season.text = UI.t("season." + look.season_name)
	ui.btn.weather.text = UI.t(Kit.app.cities[map.id if map else HOME].snow if look.weather_name == "vodno" else "weather." + look.weather_name)
	ui.btn.quality.text = UI.t("quality." + quality)
	for l in Kit.app.langs:
		if l[0] == UI.lang: ui.btn.lang.text = "🌐 " + l[1]
	for k in {"live": live, "names": names, "sound": sound.on, "fps": fps, "smooth": smooth, "stream": Prefs.on("stream"), "traffic": less, "invert": Prefs.on("invert"), "invertPlane": Prefs.on("invertPlane", true)}.keys():
		ui.turn(k, {"live": live, "names": names, "sound": sound.on, "fps": fps, "smooth": smooth, "stream": Prefs.on("stream"), "traffic": less, "invert": Prefs.on("invert"), "invertPlane": Prefs.on("invertPlane", true)}[k])
	if not ui.btn.ink.has_meta("on"): ui.turn("ink", true)
func _quality() -> void:
	var low := quality == "low" or (quality == "auto" and qlevel >= 3); var v := get_viewport()
	v.use_taa = smooth and not low
	v.screen_space_aa = Viewport.SCREEN_SPACE_AA_DISABLED if v.use_taa or not smooth else Viewport.SCREEN_SPACE_AA_FXAA
	v.scaling_3d_mode = Viewport.SCALING_3D_MODE_BILINEAR
	v.scaling_3d_scale = Q[2] if quality == "low" else Q[qlevel] if quality == "auto" else 1.0
	look.low = low; look.apply()
	RenderingServer.directional_shadow_atlas_set_size(2048 if low else 4096 if qlevel > 0 else 8192, true)
	if map: map.detail = 0.55 if low or Prefs.on("stream") else 0.8 if qlevel > 1 else 1.0
## automatic quality: slow for a while → fewer pixels; fast for long → more again
func _govern(dt: float) -> void:
	if quality != "auto" or args.has("shot") or not map.settled(): return
	_slow_t = _slow_t + dt if dt > 1 / 42.0 else maxf(0, _slow_t - dt * 2); _fast_t = _fast_t + dt if dt < 1 / 57.0 else 0.0
	if _slow_t > 1.5 and qlevel < 3: qlevel += 1; _slow_t = 0; _fast_t = -20; _quality()
	elif _fast_t > 20 and qlevel > 0: qlevel -= 1; _fast_t = 0; _quality()
func _north() -> void:
	if mode == "map": orbit.go({"t": [orbit.target.x, orbit.target.y, orbit.target.z], "d": orbit.d, "polar": orbit.polar, "az": 0.0})
	elif mode == "walk": walk.north = true
	elif mode == "drive": drive.north = true
func _screenshot() -> void:
	ui.visible = false; await RenderingServer.frame_post_draw; await RenderingServer.frame_post_draw
	var p := OS.get_system_dir(OS.SYSTEM_DIR_PICTURES).path_join("091-%s-%d.png" % [map.id, Time.get_unix_time_from_system()]); get_viewport().get_texture().get_image().save_png(p); ui.visible = true
	ui.btn.shot.text = "✓ " + p.get_file(); get_tree().create_timer(2).timeout.connect(func(): ui.btn.shot.text = UI.t("bar.shot"))

# ------------------------------------------------------------- input
func _unhandled_input(e: InputEvent) -> void:
	if e is InputEventKey and e.pressed and not e.echo and not e.meta_pressed: _key(e.physical_keycode)
	if mode == "country": country.input(e); return
	if e is InputEventMouseButton and e.pressed: ui.close(); ui.help_box.visible = false
	if mode == "walk":
		if e is InputEventMouseButton and e.pressed and e.button_index == MOUSE_BUTTON_LEFT: Input.mouse_mode = Input.MOUSE_MODE_CAPTURED
		elif e is InputEventMouseMotion and (Input.mouse_mode == Input.MOUSE_MODE_CAPTURED or e.button_mask): walk.look += e.relative
		return
	if mode != "map": return
	if e is InputEventMouseMotion and e.button_mask:
		if e.button_mask & (MOUSE_BUTTON_MASK_RIGHT | MOUSE_BUTTON_MASK_MIDDLE) or e.ctrl_pressed or e.shift_pressed: orbit.turn(e.relative)
		else: orbit.pan(e.relative)
	elif e is InputEventMouseButton and e.pressed:
		if e.button_index == MOUSE_BUTTON_WHEEL_UP: orbit.zoom(pow(0.9, e.factor), e.position)
		elif e.button_index == MOUSE_BUTTON_WHEEL_DOWN: orbit.zoom(pow(1 / 0.9, e.factor), e.position)
		elif e.button_index == MOUSE_BUTTON_WHEEL_LEFT: _wheel += 0.1 * e.factor
		elif e.button_index == MOUSE_BUTTON_WHEEL_RIGHT: _wheel -= 0.1 * e.factor
	elif e is InputEventMagnifyGesture: orbit.zoom(1 / e.factor, e.position)
	elif e is InputEventPanGesture:
		if absf(e.delta.x) > absf(e.delta.y): _wheel -= e.delta.x * 0.04
		else: orbit.zoom(exp(e.delta.y * 0.04), e.position)
func _key(k: Key) -> void:
	if k == KEY_ESCAPE:
		if ui.help_box.visible: ui.help_box.visible = false
		elif ui.open_menu(): ui.close()
		elif mode == "walk":
			if Input.mouse_mode == Input.MOUSE_MODE_CAPTURED: Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
			else: stop_walk()
		elif mode == "drive": stop_drive()
		elif mode in ["fly", "eject"]: stop_flight()
		elif mode == "country": close_country()
	elif mode == "walk":
		if k == KEY_E: walk_action()
		elif k == KEY_V: _pressed("wview")
		elif k == KEY_C: walk.swap()
	elif mode == "fly":
		var inv := -1 if flight.invert else 1
		match k:
			KEY_Q: flight.do_stunt("roll", -1)
			KEY_E: flight.do_stunt("roll", 1)
			KEY_F: flight.do_stunt("loop", inv)
			KEY_R: flight.do_stunt("loop", -inv)
			KEY_X: eject_pilot()
func _is(keys: Array) -> float:
	for k in keys:
		if Input.is_physical_key_pressed(k): return 1.0
	return 0.0
static func _dz(v: float) -> float: return 0.0 if absf(v) < 0.15 else (v - signf(v) * 0.15) / 0.85
func _read_pad() -> Dictionary:
	for d in Input.get_connected_joypads():
		if not Input.is_joy_known(d): continue
		var ax := func(a): return _dz(Input.get_joy_axis(d, a))
		var b := func(x): return Input.is_joy_button_pressed(d, x)
		return {"lx": clampf(ax.call(JOY_AXIS_LEFT_X) + float(b.call(JOY_BUTTON_DPAD_RIGHT)) - float(b.call(JOY_BUTTON_DPAD_LEFT)), -1, 1), "ly": clampf(ax.call(JOY_AXIS_LEFT_Y) + float(b.call(JOY_BUTTON_DPAD_DOWN)) - float(b.call(JOY_BUTTON_DPAD_UP)), -1, 1), "rx": ax.call(JOY_AXIS_RIGHT_X), "ry": ax.call(JOY_AXIS_RIGHT_Y),
			"lt": Input.get_joy_axis(d, JOY_AXIS_TRIGGER_LEFT), "rt": Input.get_joy_axis(d, JOY_AXIS_TRIGGER_RIGHT), "lb": b.call(JOY_BUTTON_LEFT_SHOULDER), "rb": b.call(JOY_BUTTON_RIGHT_SHOULDER), "a": b.call(JOY_BUTTON_A), "b": b.call(JOY_BUTTON_B), "x": b.call(JOY_BUTTON_X), "y": b.call(JOY_BUTTON_Y), "start": b.call(JOY_BUTTON_START)}
	return {}
func _steer(dt: float) -> void:
	var p := _read_pad(); var was := _pad; _pad = p
	var hit := func(k: String) -> bool: return p and p[k] and not (was and was[k])
	var g := func(k: String) -> float: return p[k] if p else 0.0
	var h := func(k: String) -> float: return 1.0 if down.get(k, false) else 0.0
	var x: float = _is([KEY_D, KEY_RIGHT]) - _is([KEY_A, KEY_LEFT]) + h.call("right") - h.call("left") + g.call("lx"); var y: float = _is([KEY_W, KEY_UP]) - _is([KEY_S, KEY_DOWN]) + h.call("up") - h.call("down") - g.call("ly")
	match mode:
		"fly":
			var sp := _is([KEY_SPACE]) > 0; var i := flight.inp
			i.turn = x; i.climb = y; i.boost = _is([KEY_SHIFT]) > 0 or (sp and not firing and not jet) or h.call("boost") > 0 or (p and (p.a or p.rt > 0.3))
			i.slow = _is([KEY_CTRL]) > 0 or (p and not firing and p.lt > 0.3); i.drop = (sp and firing) or h.call("drop") > 0 or (p and firing and p.lt > 0.3); i.shoot = (sp and jet) or h.call("shoot") > 0 or (p and jet and p.x)
			if args.has("auto"): _auto()
			if args.has("hold"):
				for k in args.hold.split(","): i[k] = true if i[k] is bool else 1.0
			if p:
				var fl := absf(p.rx) > 0.7 or absf(p.ry) > 0.7; p.flick = fl
				if fl and not (was and was.get("flick", false)):
					if absf(p.rx) >= absf(p.ry): flight.do_stunt("roll", 1 if p.rx > 0 else -1)
					else: flight.do_stunt("loop", 1 if p.ry > 0 else -1)
			if hit.call("b"): stop_flight()
			elif hit.call("x") and not jet: _game("race")
			elif hit.call("y") and jet: eject_pilot()
			elif hit.call("y"): _game("fire")
			elif hit.call("start") and racing: start_race()
			elif hit.call("start") and not firing: _game("jet")
		"eject": flight.inp.turn = x; flight.inp.climb = y
		"drive":
			drive.steer = x; drive.throttle = _is([KEY_W, KEY_UP]) - _is([KEY_S, KEY_DOWN]) + h.call("up") - h.call("down") + ((p.rt - p.lt if absf(p.rt - p.lt) > 0.05 else -p.ly) if p else 0.0)
			if args.has("hold"): drive.throttle = 1
			if hit.call("b"): stop_drive()
		"walk":
			walk.move = Vector2(x, y); if args.has("hold"): walk.move = Vector2(0, 1)
			if p: walk.look += Vector2(p.rx * 900, p.ry * 650) * dt
			walk.run = walk.run or false
			var r := walk.run; walk.set_meta("toggle", r); walk.run = r or _is([KEY_SHIFT]) > 0 or (p and p.x)
			if hit.call("a"): walk_action()
			elif hit.call("b"): stop_walk()
			elif hit.call("y"): _pressed("wview")
			elif hit.call("start"): walk.swap()
		"map":
			if hit.call("y"): start_flight()
			var rot: float = _is([KEY_E]) - _is([KEY_Q]) + g.call("rx"); var inv := -1.0 if orbit.invert else 1.0
			var tilt: float = (_is([KEY_R]) - _is([KEY_F])) * inv - g.call("ry") * inv
			var zm: float = _is([KEY_MINUS, KEY_KP_SUBTRACT, KEY_Z]) - _is([KEY_EQUAL, KEY_KP_ADD, KEY_X]) + g.call("lt") - g.call("rt")
			var up: float = _is([KEY_C]) - _is([KEY_V]) + float(p and p.lb) - float(p and p.rb)
			var w := clampf(_wheel, -0.6 * dt, 0.6 * dt) if _wheel else 0.0; _wheel -= w
			if Input.is_key_pressed(KEY_META): return
			if x or y or rot or tilt or zm or up or w:
				orbit.goal = {}; var f := Vector3(-sin(orbit.az), 0, -cos(orbit.az)); var s := orbit.d * 0.6 * dt
				orbit.target += (f * y + Vector3(-f.z, 0, f.x) * x) * s; orbit.az = wrapf(orbit.az - rot * 1.6 * dt, -PI, PI); orbit.polar = clampf(orbit.polar + tilt * 1.1 * dt, 0.12, 1.48)
				orbit.d = clampf(orbit.d * exp(zm * 1.4 * dt), Orbit.D0, Orbit.D1)
				var lift := clampf(up, -1, 1) * 0.6 * dt + w
				if lift:
					var a := Orbit.arm(orbit.polar, orbit.az) * orbit.d; a.y = maxf(1, a.y + lift * orbit.d); orbit.d = clampf(a.length(), Orbit.D0, Orbit.D1); orbit.polar = clampf(acos(a.y / a.length()), 0.12, 1.48)

# ------------------------------------------------------------- the frame
func _process(dt: float) -> void:
	_t += dt; _frame += 1
	RenderingServer.global_shader_parameter_set("g_time", _t)
	if fps and _frame % 30 == 0: get_window().title = "%d FPS" % Engine.get_frames_per_second()
	if map: ui.loading(1.0 if ready_ and (map.complete or mode != "map") else map.progress())
	if not ready_: return
	if mode == "country": country.update(dt); look.fit(9000); look.ink.set_shader_parameter("haze_range", Vector2(1.2, 4) * country.d); look.sun.directional_shadow_max_distance = country.d * 3; _shoot(dt); return
	_steer(dt)
	var at := orbit.target; var dist := orbit.d; var near := true
	match mode:
		"map": orbit.update(dt); at = orbit.target; dist = orbit.d; look.fit(dist); near = false
		"fly": _fly(dt); at = flight.pos; dist = cam.position.distance_to(at); look.fit(1050 if flight.jet else 480)
		"eject": _eject(dt); at = eject.pos; dist = 30; look.fit(220)
		"drive": drive.update(dt); at = drive.pos; dist = 45; look.fit(220); ui.say("stats", "%d %s" % [drive.kmh(), UI.t("u.kmh")])
		"walk": _walk(dt); at = walk.pos; dist = 8; look.fit(80); look.sun.directional_shadow_max_distance = 260
	if mode != "map" and ready_: cam.near = 0.2 if mode == "walk" else 1.0 if mode != "fly" else 3.0; cam.far = 90000.0 if hop.on else 25000.0 + map.hw
	RenderingServer.global_shader_parameter_set("g_near", 7.5 if mode == "walk" else 13.0 if mode == "drive" else 0.0)
	life.update(dt, dist, cam.position, at, not near)
	ui.place_labels(cam, dist, names and mode in ["map", "walk"], dt)
	var f := -cam.global_basis.z; ui.heading = -atan2(f.x, -f.z)
	_sounds(dt, dist); _govern(dt); _shoot(dt)

func _fly(dt: float) -> void:
	flight.update(dt)
	if hop.on: hop.update(dt, flight.pos, flight.yaw)
	var p := flight.pos; var km: String = UI.t("u.kmh"); var m: String = UI.t("u.m")
	ui.say("stats", "%d %s · %d %s" % [flight.kmh(), km, roundi(flight.agl()), m])
	var warn := UI.t("warn." + flight.warn) if flight.warn else ""; var vel := flight.fwd() * flight.speed
	var dist := func(d: float) -> String: return "%.1f %s" % [d / 1000, UI.t("u.km")] if d > 1000 else "%d %s" % [roundi(d), m]
	if firing and fire:
		fire.update(dt, p, vel, flight.yaw, flight.dropping, not flight.stunt.is_empty())
		flight.floor_want = 5.0 if fire.over_water else 38.0
		ui.say("game", "🔥 %d · ★ %d · 💧 %d%%" % [fire.out, fire.best, roundi(fire.water.tank * 100)])
		ui.say("flash", "" if not fire.flash else UI.t("fire.out") if fire.flash == "out" else UI.t("fire.new." + fire.flash))
		var near: Variant = null; var nd := 1e9
		for s in fire.burning():
			var d := Vector2(s.p.x - p.x, s.p.z - p.z).length()
			if d < nd: nd = d; near = s
		ui.huds.nav.visible = near != null
		var close: bool = near != null and nd < 480 and Vector2(near.p.x - p.x, near.p.z - p.z).dot(Vector2(sin(flight.yaw), -cos(flight.yaw))) > -60
		flight.aim = close; flight.falling = fire.water.falling(); flight.aim_y = near.top if close else fire.water.aim.p.y
		if near != null: ui.nav(atan2(near.p.x - p.x, -(near.p.z - p.z)) - flight.yaw); ui.say("dist", "🔥 %s · %s" % [UI.t("fire.kind." + near.kind), dist.call(nd)])
		if fire.scooping: warn = UI.t("fire.scoop")
		elif flight.warn == "low" and fire.over_water: warn = ""
		elif not warn and fire.water.tank <= 0: warn = UI.t(Kit.app.cities[map.id].refill)
		var n := fire.burning().size()
		if fire.out > _heard.get("out", 0): sound.play("out")
		elif n > _heard.get("fires", 0): sound.play("alarm")
		_heard.out = fire.out; _heard.fires = n; _heard.near = clampf(1 - nd / 520, 0, 1)
	elif racing and race:
		race.update(dt, p); var n := race.next
		if race.finished and not _heard.get("end", false): sound.play("finish"); _heard.end = true; ui.huds.result.visible = true; ui.chips.result.text = "%s %s\n%s %d/%d\n%s" % [UI.t("r.time"), Race.fmt(race.time), UI.t("r.balloons"), race.popped, race.balloons.size(), UI.t("newBest") if race.new_best else UI.t("best", {"t": Race.fmt(race.best)})]
		elif n > _heard.get("ring", 0): sound.play("ding")
		if race.popped > _heard.get("pop", 0): sound.play("pop")
		_heard.ring = n; _heard.pop = race.popped; if not race.finished: _heard.end = false
		ui.say("game", "◎ %d/%d · ⏱ %s · 🎈 %d/%d" % [n, race.rings.size(), Race.fmt(race.time), race.popped, race.balloons.size()]); ui.say("flash", race.flash)
		ui.huds.nav.visible = not race.finished
		if not race.finished: var r: Dictionary = race.rings[n]; ui.nav(atan2(r.p.x - p.x, -(r.p.z - p.z)) - flight.yaw); ui.say("dist", "%s · %s" % [(UI.t("finish") + ": " if r.final else "") + r.name, dist.call(Vector2(r.p.x - p.x, r.p.z - p.z).length())])
	else: ui.huds.nav.visible = false; ui.say("game", ""); ui.say("flash", "")
	ui.say("warn", warn)
	if flight.jet:
		if not radar: radar = Radar.new(); radar.hop = hop; ui.radar_at.add_child(radar)
		radar.show_at(Geo.lat_lon(map.base.meta, p.x, p.z), flight.yaw, dt)
		ui.say("next", "" if not hop.next else "→ %s %s" % [Kit.app.cities[hop.next].name, "✓" if hop.state(hop.next) == "ready" else "▓".repeat(int(hop.progress(hop.next) * 4)) + "░".repeat(4 - int(hop.progress(hop.next) * 4))])
		_heat()
		if flight.sonic_new: sound.play("sonic"); flight.sonic_new = false
		if flight.kick_new: sound.play("kick"); flight.kick_new = false
		for i in 2:
			var tip := flight.plane.transform * Vector3(-8.2 if i == 0 else 8.2, 0.15, 5.8)
			if flight.agl() > 600 and _tips[i] != null: rockets.contrail(i, _tips[i], tip)
			_tips[i] = tip if flight.agl() > 600 else null
	else: ui.say("next", "")
	_rockets(dt, flight.shooting)
func _rockets(dt: float, on: bool) -> void:
	if not on and not rockets.busy(): return
	rockets.update(dt, on, flight.pos, flight.fwd(), flight.right(), flight.speed)
	if rockets.launched: sound.play("launch")
	for b in rockets.booms: sound.play("boom", clampf(1 - cam.position.distance_to(b) / 6000, 0.15, 1))
## the shimmer behind the F-15's nozzles
func _heat() -> void:
	var v := float(flight.kmh())
	var l3 := func(a: float, b: float, c: float) -> float: return lerpf(a, b, clampf((v - 662) / 663, 0, 1)) if v <= 1325 else lerpf(b, c, clampf((v - 1325) / 1325, 0, 1))
	var a := flight.plane.transform * Vector3(0, 0.15, 12.6); var b := flight.plane.transform * Vector3(0, 0.15, 12.6 + l3.call(12, 22, 85))
	if cam.is_position_behind(a) or cam.is_position_behind(b): grain.set_shader_parameter("heat", 0.0); return
	var s := get_viewport().get_visible_rect().size
	grain.set_shader_parameter("heat", l3.call(0.3, 0.6, 1.5) * (1 + 1.6 * flight.sonic())); grain.set_shader_parameter("heat_t", _t)
	grain.set_shader_parameter("heat_r", l3.call(1.8, 2.4, 4.4) / (cam.position.distance_to(a) * 2 * tan(deg_to_rad(cam.fov / 2)))); grain.set_shader_parameter("heat_a", cam.unproject_position(a) / s); grain.set_shader_parameter("heat_b", cam.unproject_position(b) / s)
func _eject(dt: float) -> void:
	hop.ground.update(eject.pos.x, eject.pos.z)
	var landed := eject.update(dt, Vector2(flight.inp.turn, flight.inp.climb))
	if _crash:
		var v: Vector3 = _crash.v; v.y -= 9.8 * dt; v *= exp(-dt * 0.15); _crash.v = v; _crash.spin += dt * 1.6
		var p := flight.plane.position + v * dt; flight.plane.transform = Transform3D(Basis(Quaternion(Vector3.FORWARD, v.normalized())) * Basis(Vector3.BACK, _crash.spin), p)
		var g := _ground(p.x, p.z)
		if p.y <= g + 2: rockets.blast(Vector3(p.x, g, p.z)); flight.plane.visible = false; _crash = {}; sound.play("boom")
	_rockets(dt, false); ui.say("stats", "🪂 %d %s" % [roundi(eject.agl()), UI.t("u.m")])
	if landed: var p := eject.pos; stop_flight(false); orbit.target = Vector3(clampf(p.x, -map.hw + 40, map.hw - 40), 0, clampf(p.z, -map.hh + 40, map.hh - 40)); start_walk()
func _walk(dt: float) -> void:
	var keep: bool = walk.get_meta("toggle", false)
	walk.update(dt); walk.run = keep
	var a := walk.action(); var l := UI.t("act." + a) if a else ""
	ui.btn.act.visible = l != ""; ui.btn.act.text = "E — " + l
	ui.say("who", UI.t(walk.label())); ui.btn.wview.text = "👁" if walk.view == "third" else "🎥"; ui.btn.wchar.text = "🐕" if walk.who == "man" else UI.t("char." + walk.walker).split(" ")[0]
	var b := life.nearest_bus(walk.pos.x, walk.pos.z, 2500) if Kit.app.cities[map.id].buses and a != "bus" else {}
	ui.huds.busdist.visible = not b.is_empty()
	if b: ui.say("busdist", "🚌 %.1f %s" % [b.d / 1000, UI.t("u.km")] if b.d > 1000 else "🚌 %d %s" % [roundi(b.d), UI.t("u.m")]); ui.bus_arrow(atan2(b.x - walk.pos.x, -(b.z - walk.pos.z)) - walk.cam_yaw)
	var i := walk.info(); ui.huds.info.visible = not i.is_empty()
	if i: ui.chips.iname.text = i.name; ui.chips.itext.text = UI.t("info." + i.key)
	ui.say("wflash", UI.t("bark") if walk.bark > 0 else "")
func _sounds(dt: float, dist: float) -> void:
	var v := flight.kmh() if flight else 0; var f := mode == "fly"
	sound.update(dt, {"mode": "walk" if mode == "eject" else mode, "speed": clampf((v - 662) / 1988.0, 0, 1) if f and jet else clampf((v - 198) / 306.0, 0, 1) if f else minf(1, drive.kmh() / 70.0) if mode == "drive" else 0.0, "tractor": f and firing, "jet": f and jet, "burner": flight.burner() if f and jet else 0.0,
		"dropping": f and firing and flight.dropping and fire and fire.water.tank > 0, "scooping": f and firing and fire and fire.scooping, "fire": _heard.get("near", 0.0) if f and firing else 0.0, "rain": look.state.rain, "night": look.state.night, "near": 1.0 if mode == "walk" else clampf(1 - (dist - 300) / 5000, 0, 1)})

# ------------------------------------------------------------- test runs
func _test_mode() -> void:
	match args.mode:
		"fly": racing = false; firing = false; jet = false; start_flight()
		"jet": racing = false; firing = false; jet = true; start_flight(null, deg_to_rad(float(args.yaw)) if args.has("yaw") else null)
		"race": racing = true; firing = false; jet = false; race = Race.new(map); add_child(race); start_flight()
		"fire": racing = false; firing = true; jet = false; start_flight()
		"walk": start_walk()
		"bus": start_drive()
		"country": open_country()
		"help": ui.help_box.visible = true
		_: ui.toggle(args.mode)
	if args.has("do"):
		for k in args.do.split(","): get_tree().create_timer(float(k.split("@")[1])).timeout.connect(_do.bind(k.split("@")[0]))
## plays a game by itself, for the tests
func _auto() -> void:
	if racing and race and not race.finished and _frame % 20 == 0: flight.pos = race.rings[race.next].p
	if firing and fire and fire.burning().size():
		var s: Dictionary = fire.burning()[0]
		if fire.water.tank <= 0.02: fire.water.tank = 1.0
		if _frame % 240 == 0: flight.pos = Vector3(s.p.x, s.top + 60, s.p.z) - Vector3(sin(flight.yaw), 0, -cos(flight.yaw)) * 200
		flight.inp.drop = true
func _do(w: String) -> void:
	if w.begins_with("key"): _key(OS.find_keycode_from_string(w.substr(3)))
	else: _pressed(w)
var _wait := 0.0; var _times: Array = []
func _shoot(dt: float) -> void:
	if not args.has("shot"): return
	if not map.settled() and _wait == 0.0 and not hop.on and mode != "country": return
	if _wait == 0.0: print("settled after %.2f s" % (Time.get_ticks_msec() / 1000.0))
	_wait += dt
	if _wait > 1.0: _times.append(dt)
	if _wait > float(args.get("after", "2")) + 0.001 * _shots:
		_shots = 1000000
		get_viewport().get_texture().get_image().save_png(args.shot)
		_times.sort(); var n := _times.size(); var I := RenderingServer
		print("%s: %d frames, median %.1f ms, 95%% %.1f, worst %.1f · draws %d · prims %.2f M · video %d MB" % [args.get("mode", "map"), n, _times[n / 2] * 1000, _times[int(n * 0.95)] * 1000, _times[-1] * 1000, I.get_rendering_info(I.RENDERING_INFO_TOTAL_DRAW_CALLS_IN_FRAME), I.get_rendering_info(I.RENDERING_INFO_TOTAL_PRIMITIVES_IN_FRAME) / 1e6, I.get_rendering_info(I.RENDERING_INFO_VIDEO_MEM_USED) / 1048576])
		get_tree().quit()
