class_name Sound
extends Node
## Everything heard is made here, nothing recorded: loops and signals synthesised once into short samples (src/sound.ts).

const RATE := 22050
var on := true
var loops := {}
var sfx := {}
var _pool: Array[AudioStreamPlayer] = []
var _vol := {}

static func _wav(s: PackedFloat32Array, loop := true) -> AudioStreamWAV:
	var b := PackedByteArray(); b.resize(s.size() * 2)
	for i in s.size(): b.encode_s16(i * 2, int(clampf(s[i], -1, 1) * 32000))
	var w := AudioStreamWAV.new(); w.format = AudioStreamWAV.FORMAT_16_BITS; w.mix_rate = RATE; w.data = b
	if loop: w.loop_mode = AudioStreamWAV.LOOP_FORWARD; w.loop_end = s.size()
	return w
## looping noise through a band (a state-variable filter); its ends are cross-faded
static func _noise(freq: float, q: float, kind: int, sec := 2.0) -> PackedFloat32Array:
	var n := int(RATE * sec); var x := n / 8; var o := PackedFloat32Array(); o.resize(n + x)
	var lo := 0.0; var bd := 0.0; var f := 2 * sin(PI * minf(freq, RATE / 6.5) / RATE)
	for i in n + x:
		var hi := randf() * 2 - 1 - lo - bd / q
		bd += f * hi; lo += f * bd
		o[i] = [lo, bd / q, hi][kind]
	for i in x: var k := float(i) / x; o[i] = o[i] * sqrt(k) + o[n + i] * sqrt(1 - k)
	o.resize(n)
	return o
static func _tone(o: PackedFloat32Array, f: float, at: float, dur: float, type: String, vol: float, to := 0.0) -> PackedFloat32Array:
	var ph := 0.0; var a := int(at * RATE)
	for i in int(dur * RATE):
		if a + i >= o.size(): return o
		var t := i / float(RATE); ph = fmod(ph + (f * pow(to / f, t / dur) if to else f) / RATE, 1.0)
		var w := sin(ph * TAU) if type == "sine" else ph * 2 - 1 if type == "saw" else signf(0.5 - ph) if type == "square" else 1 - 4 * absf(ph - 0.5)
		o[a + i] += w * vol * minf(1, t / 0.008) * pow(0.0001 / vol, t / dur)
	return o
static func _burst(o: PackedFloat32Array, at: float, dur: float, vol: float, f: float, kind := 1) -> PackedFloat32Array:
	var n := _noise(f, 0.8, kind, dur); var a := int(at * RATE)
	for i in n.size(): if a + i < o.size(): o[a + i] += n[i] * vol * pow(0.0001 / vol, float(i) / n.size())
	return o

func _ready() -> void:
	WorkerThreadPool.add_task(_make)
	for i in 12: var p := AudioStreamPlayer.new(); add_child(p); _pool.append(p)
	if AudioServer.get_bus_effect_count(0) == 0:
		var l := AudioEffectCompressor.new(); l.threshold = -14; l.ratio = 8; AudioServer.add_bus_effect(0, l)

func _make() -> void:
	var s := {}
	var eng := func(beat: float, depth: float) -> PackedFloat32Array:
		var o := PackedFloat32Array(); o.resize(RATE); var lp := 0.0
		for i in RATE:
			var t := i / float(RATE); var x := (fmod(t * 60, 1.0) * 2 - 1) + (1 - 4 * absf(fmod(t * 30, 1.0) - 0.5))
			lp += (x - lp) * 0.13; o[i] = lp * 0.5 * (1 + depth * sin(TAU * beat * t))
		return o
	s.prop = eng.call(12.0, 0.34); s.bus = eng.call(8.0, 0.1)
	var wh := PackedFloat32Array(); wh.resize(RATE); for i in RATE: wh[i] = sin(TAU * 1200 * i / RATE)
	s.whine = wh
	var cr := PackedFloat32Array(); cr.resize(RATE * 3); for i in cr.size(): var t := i / float(RATE); cr[i] = sin(TAU * 4300 * t) * maxf(0, signf(sin(TAU * 17 * t)) * 0.5 + 0.5 * sin(TAU * t * 2 / 3))
	s.cricket = cr
	s.wind = _noise(700, 0.5, 1); s.rain = _noise(2200, 0.7, 2); s.water = _noise(1100, 0.6, 1); s.fire = _noise(320, 0.7, 0)
	s.jet = _noise(900, 0.5, 1); s.rumble = _noise(140, 0.7, 0); s.burn = _noise(1600, 0.5, 2)
	var L := {}; for k in s: L[k] = _wav(s[k])
	var E := {}
	var mk := func(k: String, sec: float, tones: Array, bursts: Array) -> void:
		var o := PackedFloat32Array(); o.resize(int(sec * RATE))
		for t in tones: o = _add_tone(o, t)
		for b in bursts: o = _add_burst(o, b)
		E[k] = _wav(o, false)
	mk.call("ding", 0.75, [[880.0, 0.0, 0.5, "sine", 0.34, 0.0], [1320.0, 0.07, 0.6, "sine", 0.25, 0.0]], [])
	mk.call("pop", 0.2, [[420.0, 0.0, 0.12, "sine", 0.36, 110.0]], [[0.0, 0.07, 0.55, 1800.0, 1]])
	mk.call("finish", 1.5, _melody([523, 659, 784, 1047, 1319], 0.13, 0.9), [])
	mk.call("out", 1.1, _melody([659, 784, 988, 1319], 0.11, 0.7), [])
	mk.call("alarm", 0.85, [[740.0, 0.0, 0.15, "square", 0.09, 0.0], [988.0, 0.18, 0.15, "square", 0.09, 0.0], [740.0, 0.42, 0.15, "square", 0.09, 0.0], [988.0, 0.6, 0.15, "square", 0.09, 0.0]], [])
	mk.call("launch", 0.5, [[900.0, 0.0, 0.35, "saw", 0.05, 260.0]], [[0.0, 0.45, 0.32, 2400.0, 2]])
	mk.call("boom", 1.4, [[70.0, 0.0, 0.9, "sine", 0.5, 32.0]], [[0.0, 1.3, 0.75, 160.0, 0], [0.0, 0.25, 0.4, 900.0, 1]])
	mk.call("kick", 1.5, [[48.0, 0.0, 1.1, "saw", 0.12, 75.0]], [[0.0, 1.4, 0.7, 90.0, 0], [0.0, 0.9, 0.35, 380.0, 1]])
	mk.call("sonic", 1.1, [[55.0, 0.0, 0.6, "sine", 0.45, 30.0], [55.0, 0.13, 0.6, "sine", 0.45, 30.0]], [[0.0, 0.9, 0.85, 110.0, 0], [0.0, 0.12, 0.5, 700.0, 1], [0.13, 0.9, 0.85, 110.0, 0], [0.13, 0.12, 0.5, 700.0, 1]])
	mk.call("bark", 0.45, [[380.0, 0.0, 0.11, "saw", 0.32, 170.0], [380.0, 0.27, 0.11, "saw", 0.32, 170.0]], [[0.0, 0.09, 0.3, 900.0, 1], [0.27, 0.09, 0.3, 900.0, 1]])
	mk.call("crackle", 0.05, [], [[0.0, 0.04, 0.3, 3500.0, 2]])
	for k in 5: mk.call("bird%d" % k, 0.6, range(2 + k % 3).map(func(i): var f := 2400 + randf() * 2200; return [f, i * (0.09 + randf() * 0.05), 0.07 + randf() * 0.05, "sine", 0.3, f * (1.1 + randf() * 0.5)]), [])
	_built.call_deferred(L, E)
static func _melody(n: Array, step: float, last: float) -> Array: return range(n.size()).map(func(i): return [float(n[i]), i * step, last if i == n.size() - 1 else step * 1.6, "tri", 0.32, 0.0])
static func _add_tone(o: PackedFloat32Array, t: Array) -> PackedFloat32Array: return _tone(o, t[0], t[1], t[2], t[3], t[4], t[5])
static func _add_burst(o: PackedFloat32Array, b: Array) -> PackedFloat32Array: return _burst(o, b[0], b[1], b[2], b[3], b[4])
func _built(L: Dictionary, E: Dictionary) -> void:
	sfx = E
	for k in L:
		var p := AudioStreamPlayer.new(); p.stream = L[k]; p.volume_db = -80; add_child(p); loops[k] = p; _vol[k] = 0.0

func play(ev: String, vol := 1.0) -> void:
	if not on or not sfx.has(ev): return
	for p in _pool: if not p.playing: p.stream = sfx[ev]; p.volume_db = linear_to_db(maxf(0.001, vol * 0.7)); p.play(); return
func _level(k: String, v: float, dt: float, pitch := 1.0) -> void:
	var p: AudioStreamPlayer = loops[k]
	_vol[k] += ((v if on else 0.0) - _vol[k]) * (1 - exp(-dt / 0.13))
	if _vol[k] < 0.0005: p.stop(); return
	if not p.playing: p.play(randf() * 0.9)
	p.volume_db = linear_to_db(_vol[k] * 0.7); p.pitch_scale = pitch

## s: mode, speed, tractor, jet, burner, dropping, scooping, fire, rain, night, near
func update(dt: float, s: Dictionary) -> void:
	if loops.is_empty(): return
	var fly: bool = s.mode == "fly"; var outside: bool = s.mode in ["map", "walk"]; var jet: bool = fly and s.jet; var prop: bool = fly and not s.jet; var v: float = s.speed
	_level("prop", (0.17 if s.tractor else 0.21) if prop else 0.0, dt, ((84 + 30 * v) if s.tractor else (62 + 26 * v)) / 60)
	_level("bus", 0.12 + 0.12 * v if s.mode == "drive" else 0.0, dt, (38 + 55 * v) / 60)
	_level("whine", 0.012 if jet else 0.016 if prop and s.tractor else 0.0, dt, (2300 + 900 * v if jet else 1150 + 500 * v) / 1200)
	_level("jet", 0.2 + 0.1 * v if jet else 0.0, dt, 0.8 + 0.6 * v)
	_level("rumble", 0.5 + 0.25 * s.burner if jet else 0.0, dt)
	_level("burn", 0.07 * s.burner if jet else 0.0, dt)
	_level("wind", 0.08 + 0.13 * v if prop else 0.05 + 0.07 * v if jet else 0.0, dt, 0.75 + v)
	_level("rain", 0.15 * s.rain * (0.4 + 0.6 * s.near if outside else 1.0), dt)
	_level("water", 0.4 if s.dropping else 0.32 if s.scooping else 0.0, dt, 0.6 if s.scooping and not s.dropping else 1.0)
	_level("fire", 0.4 * s.fire * s.fire, dt)
	if s.fire > 0.05 and randf() < dt * 16 * s.fire: play("crackle", s.fire * (0.4 + randf()))
	var calm: float = s.near * (1 - s.rain) if outside else 0.0
	_level("cricket", 0.035 * calm * s.night, dt)
	if randf() < dt * 0.55 * calm * (1 - s.night): play("bird%d" % (randi() % 5), 0.1 + randf() * 0.1)
