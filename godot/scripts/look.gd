class_name Look
extends Node3D
## Light, colours and the ink pass; blends between times of day, weather and seasons (src/sky.ts, applyTime in main.ts).

const SEASONS := {"summer": Vector3(0, 0, 0), "autumn": Vector3(1, 0, 0), "winter": Vector3(0, 1, 0), "spring": Vector3(0, 0, 1)}
var sun := DirectionalLight3D.new()
var env := Environment.new()
var ink: ShaderMaterial
var quad: MeshInstance3D
var time_name := "day"; var weather_name := "clear"; var season_name := "summer"
var now: Dictionary; var wx: Dictionary; var season := Vector3.ZERO
var _t := {} ## running blends
var low := false
var state := {} ## what the other parts read: night, rain, snowfall, clouds, grey, haze, paper …
signal changed

func _ready() -> void:
	sun.shadow_enabled = true
	sun.directional_shadow_mode = DirectionalLight3D.SHADOW_ORTHOGONAL
	sun.shadow_bias = 0.04
	sun.shadow_normal_bias = 1.2
	sun.shadow_blur = 0.7
	add_child(sun)
	env.background_mode = Environment.BG_COLOR
	env.tonemap_mode = Environment.TONE_MAPPER_LINEAR
	env.ambient_light_source = Environment.AMBIENT_SOURCE_DISABLED
	env.reflected_light_source = Environment.REFLECTION_SOURCE_DISABLED
	var we := WorldEnvironment.new()
	we.environment = env
	add_child(we)
	ink = Kit.mat("ink")
	ink.render_priority = -100
	var q := QuadMesh.new()
	q.size = Vector2(2, 2)
	quad = Kit.inst(q, ink, false)
	quad.custom_aabb = AABB(Vector3.ONE * -1e6, Vector3.ONE * 2e6)
	quad.sorting_offset = -1e6
	add_child(quad)
	now = preset(time_name); wx = weather(weather_name); season = SEASONS[season_name]
	apply()

static func preset(n: String) -> Dictionary:
	var p: Dictionary = Kit.app.times[n]
	return {"dir": Vector3(p.sunDir[0], p.sunDir[1], p.sunDir[2]).normalized(), "sun": Kit.lin(p.sun), "sunI": p.sunI, "sky": Kit.lin(p.sky), "gnd": Kit.lin(p.gnd), "hemiI": p.hemiI,
		"paper": Kit.lin(p.paper), "haze": Kit.lin(p.haze), "ink": Kit.lin(p.ink), "grade": Vector3(p.grade[0], p.grade[1], p.grade[2]), "night": p.night}
static func weather(n: String) -> Dictionary:
	var w: Dictionary = Kit.app.weather[n].duplicate()
	w.overcast = Kit.lin(w.overcast)
	return w
static func blend(a: Dictionary, b: Dictionary, t: float) -> Dictionary:
	var o := {}
	for k in a: o[k] = lerp(a[k], b[k], t)
	if o.has("dir"): o.dir = o.dir.normalized()
	if o.has("snowLine"): o.snowLine = b.snowLine if a.snow == 0 else a.snowLine if b.snow == 0 else o.snowLine
	return o

func set_time(n: String, instant := false) -> void:
	time_name = n
	if instant: now = preset(n); _t.erase("time"); apply()
	else: _t.time = [now, preset(n), 0.0]
func set_weather(n: String, instant := false) -> void:
	weather_name = n
	if instant: wx = weather(n); _t.erase("wx"); apply()
	else: _t.wx = [wx, weather(n), 0.0]
func set_season(n: String, instant := false) -> void:
	season_name = n
	if instant: season = SEASONS[n]; _t.erase("season"); apply()
	else: _t.season = [season, SEASONS[n], 0.0]

func overcast(c: Color, amount: float) -> Color:
	if amount == 0.0: return c
	var lum := func(x: Color) -> float: return 0.2126 * x.r + 0.7152 * x.g + 0.0722 * x.b
	var k: float = lum.call(c) / maxf(lum.call(wx.overcast), 1e-6)
	var o: Color = wx.overcast
	return c.lerp(Color(o.r * k, o.g * k, o.b * k), amount)

func apply() -> void:
	var g := func(k: String, v: Variant) -> void: RenderingServer.global_shader_parameter_set(k, v)
	var paper := overcast(now.paper, wx.grey); var haze := overcast(now.haze, wx.grey)
	sun.light_color = overcast(now.sun, wx.grey * 0.6).linear_to_srgb()
	sun.light_energy = now.sunI * wx.sun / PI
	sun.look_at_from_position(now.dir * 1000.0, Vector3.ZERO, Vector3.UP)
	g.call("g_sky", Kit.vec(overcast(now.sky, wx.grey)) * now.hemiI * wx.sky / PI)
	g.call("g_gnd", Kit.vec(now.gnd) * now.hemiI * wx.sky / PI)
	g.call("g_sun_dir", now.dir)
	g.call("g_night", now.night); g.call("g_wet", wx.rain); g.call("g_snow", wx.snow); g.call("g_snow_line", wx.snowLine)
	g.call("g_puddle", Kit.vec(haze))
	g.call("g_autumn", season.x); g.call("g_winter", season.y); g.call("g_spring", season.z)
	env.background_color = paper.linear_to_srgb()
	state = {"night": now.night, "rain": wx.rain, "snowfall": wx.snowfall, "snow": wx.snow, "clouds": wx.clouds, "grey": wx.grey, "overcast": wx.overcast, "haze": haze, "paper": paper, "sky": now.sky}
	var p := {"paper": Kit.vec(paper), "haze": Kit.vec(haze), "ink_colour": Kit.vec(now.ink), "grade": now.grade, "sat": 1.12 * wx.sat, "haze_amt": 0.3 + 0.6 * wx.haze,
		"haze_range": Vector2(4000, 26000) * (1.0 - 1.2 * wx.haze), "sun_dir": now.dir, "cloud_shade": 0.0 if low else 0.62 * (1.0 - now.night) * (1.0 - 0.5 * wx.grey), "ao_on": 0.0 if low else 1.0}
	for k in p: ink.set_shader_parameter(k, p[k])
	changed.emit()

func _process(dt: float) -> void:
	if _t.is_empty(): return
	for k in _t.keys():
		var b: Array = _t[k]
		b[2] = minf(1.0, b[2] + dt / 1.4)
		var e: float = smoothstep(0.0, 1.0, b[2])
		if k == "time": now = blend(b[0], b[1], e)
		elif k == "wx": wx = blend(b[0], b[1], e)
		else: season = b[0].lerp(b[1], e)
		if b[2] >= 1.0: _t.erase(k)
	apply()

## shadows as sharp as the view needs: `d` = the camera's distance to what it looks at
func fit(d: float) -> void:
	sun.directional_shadow_max_distance = clampf(d * 2.3, 500.0, 15000.0)
