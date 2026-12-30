#include "common.gdshaderinc"
// The ground: seasons, burnt patches, wet streets, puddles, snow, glints on water, vineyards and fields painted on the
// farmland's marker colour. Ported from src/city.ts.
uniform vec4 bounds = vec4(-1e9, -1e9, 1e9, 1e9);
uniform float vine_share = 0.0;
uniform vec2 rice = vec2(0.0);
const vec3 WATER = vec3(0.2384, 0.5520, 0.6584);
const vec3 POOL = vec3(0.1651, 0.6514, 0.7913);
const vec3 FARM = vec3(0.7084, 0.6445, 0.2831);
const vec3 ROADS[7] = {vec3(0.9131, 0.8550, 0.7991), vec3(0.5841, 0.5271, 0.6105), vec3(0.6514, 0.5972, 0.6584), vec3(0.7231, 0.6724, 0.7011), vec3(0.8879, 0.7682, 0.6445), vec3(0.8550, 0.7157, 0.4793), vec3(0.4678, 0.4020, 0.4342)};
varying vec3 vWPos;
varying float vNy;

  float fHash1(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
  vec2 fHash2(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
  vec4 fHash4(vec2 p) { vec4 p4 = fract(vec4(p.xyxy) * vec4(0.1031, 0.1030, 0.0973, 0.1099)); p4 += dot(p4, p4.wzxy + 33.33); return fract((p4.xxyz + p4.yzzw) * p4.zywx); }
vec3 ground(vec3 raw, bool water) {
	vec3 col0 = raw;
	float wm = water ? 1.0 - smoothstep(0.012, 0.045, min(distance(raw, WATER), distance(raw, POOL))) : 0.0;
	if (vine_share > 0.0) {
  // a crisp edge where the terrain colour turns from the marker to its neighbour (no tan halo)
  float fd = distance(raw, FARM), farm = 1.0 - smoothstep(0.045, 0.045 + max(fwidth(fd), 0.004), fd);
  if (farm > 0.0) {
    vec2 wp = vWPos.xz + (vec2(wxNoise(vWPos.xz * 0.004), wxNoise(vWPos.xz * 0.004 + 7.3)) - 0.5) * 90.0;
    vec2 g = floor(wp / 240.0);
    float d1 = 1e9, d2 = 1e9;
    vec2 s1 = vec2(0.0), s2 = vec2(0.0), c1 = vec2(0.0);
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      vec2 c = g + vec2(float(i), float(j));
      vec2 s = (c + 0.15 + 0.7 * fHash2(c)) * 240.0;
      float d = distance(wp, s);
      if (d < d1) { d2 = d1; s2 = s1; d1 = d; s1 = s; c1 = c; } else if (d < d2) { d2 = d; s2 = s; }
    }
    float edgeB = dot(wp - (s1 + s2) * 0.5, normalize(s1 - s2)); // to the block's border
    vec4 h = fHash4(c1);
    float ang = h.x * 3.14159;
    vec2 dir = vec2(cos(ang), sin(ang));
    vec2 q = vec2(dot(wp - s1, dir), dot(wp - s1, vec2(-dir.y, dir.x)));
    float sw = 16.0 + 34.0 * h.y;
    float si = floor(q.y / sw);
    float sl = 45.0 + 120.0 * fHash1(c1 + si * 0.37);
    float off = fHash1(c1 * 1.7 + si) * sl;
    float tu = (q.x + off) / sl;
    vec2 plot = vec2(si, floor(tu));
    float r = fHash1(c1 * 13.1 + plot * 0.71), r2 = fHash1(c1 * 5.3 + plot * 1.93);
    float fy = fract(q.y / sw), fx = fract(tu);
    float edge = min(min(fy, 1.0 - fy) * sw, min(fx, 1.0 - fx) * sl);
    vec3 col;
    if (r < vine_share) {
      // vines in rows along the strip
      float rc = q.y / 2.5, fw = fwidth(rc);
      float cover = mix(mix(0.44, 0.3, g_spring), 0.16, g_winter);
      float v = 1.0 - smoothstep(cover - fw, cover + fw, abs(fract(rc) - 0.5) * 2.0);
      v = mix(v, cover, smoothstep(0.3, 0.8, fw));
      vec3 leaf = mix(vec3(0.1912, 0.3763, 0.0648), vec3(0.2462, 0.4179, 0.0723), r2);
      leaf = mix(leaf, mix(vec3(0.6939, 0.4564, 0.0630), vec3(0.4564, 0.0802, 0.0423), step(0.62, r2)), g_autumn);
      leaf = mix(leaf, vec3(0.3968, 0.6105, 0.1119), g_spring);
      leaf = mix(leaf, vec3(0.2384, 0.1301, 0.0802), g_winter);
      vec3 soil = mix(vec3(0.7157, 0.5457, 0.3231), vec3(0.6240, 0.4508, 0.2542), wxNoise(vWPos.xz * 0.3));
      col = mix(soil, leaf, v);
    } else if (r < 0.70) {
      col = mix(vec3(0.8228, 0.6654, 0.3050), vec3(0.6445, 0.4678, 0.2664), max(g_winter, g_autumn * 0.5));
      col = mix(col, vec3(0.5029, 0.6445, 0.2016), g_spring);
    } else if (r < 0.84) {
      float fr = q.y / 1.1, fw = fwidth(fr);
      float furrow = mix(abs(fract(fr) - 0.5) * 2.0, 0.5, smoothstep(0.3, 0.8, fw));
      col = mix(vec3(0.5711, 0.3613, 0.2016), vec3(0.6654, 0.4564, 0.2664), furrow);
    } else if (r < 0.94) {
      col = mix(vec3(0.4735, 0.6240, 0.1878), vec3(0.5972, 0.5583, 0.2623), g_autumn);
      col = mix(col, vec3(0.3968, 0.6038, 0.1500), g_spring);
    } else {
      col = mix(vec3(0.6445, 0.6445, 0.3231), vec3(0.5210, 0.5841, 0.2542), wxNoise(vWPos.xz * 0.08));
    }
    col *= 0.94 + 0.12 * r2;
if (rice.x > 0.0) {
    float riceZ = 1.0 - smoothstep(rice.y - 4.0, rice.y + 4.0, vWPos.y + (wxNoise(vWPos.xz * 0.0015) - 0.5) * 24.0);
    if (fHash1(c1 * 3.7 + plot * 2.31) < rice.x * riceZ) {
      float bl = 20.0 + 20.0 * fHash1(c1 * 2.9 + plot * 0.53), fb = fract(q.x / bl), bund = min(fb, 1.0 - fb) * bl;
      vec3 rc = mix(vec3(0.1529, 0.3968, 0.0561), vec3(0.2232, 0.4793, 0.0782), r2 * 0.7 + 0.3 * wxNoise(vWPos.xz * 0.05));
      rc = mix(rc, mix(vec3(0.6867, 0.4793, 0.0802), vec3(0.5841, 0.3712, 0.0612), r2), g_autumn);
      rc = mix(rc, mix(vec3(0.2918, 0.4678, 0.4564), vec3(0.3968, 0.5583, 0.2623), 0.25 + 0.3 * r2), g_spring);
      rc = mix(rc, mix(vec3(0.3663, 0.2789, 0.1946), vec3(0.4452, 0.3372, 0.2122), r2), g_winter);
      float bw2 = fwidth(bund) + 0.001;
      col = mix(rc, vec3(0.5029, 0.5972, 0.2384), (1.0 - smoothstep(0.5 - bw2 * 0.5, 0.5 + bw2 * 0.5, bund)) * min(1.0, 0.8 / bw2));
    }
    }
    // grass verges round the plots and dirt tracks round the blocks; far away (a pixel wider than they
    // are) they fade to their share of the pixel instead of widening
    float ew = fwidth(edge) + 0.001, bw = fwidth(edgeB) + 0.001;
    col = mix(col, vec3(0.5647, 0.6240, 0.2705), (1.0 - smoothstep(0.8 - ew * 0.5, 0.8 + ew * 0.5, edge)) * min(1.0, 1.2 / ew));
    col = mix(col, vec3(0.7835, 0.6584, 0.4233), (1.0 - smoothstep(2.2 - bw * 0.5, 2.2 + bw * 0.5, edgeB)) * min(1.0, 3.0 / bw));
    col0 = mix(col0, col, farm);
  }
	}
  if (g_autumn > 0.0 || g_winter > 0.0 || g_spring > 0.0) {
    float green = smoothstep(0.02, 0.10, raw.g - max(raw.r, raw.b)) * (1.0 - wm);
    float gl = dot(col0, vec3(0.2126, 0.7152, 0.0722));
    col0 = mix(col0, vec3(gl * 1.3, gl * 1.08, gl * 0.42), green * g_autumn * 0.6);
    col0 = mix(col0, vec3(gl * 1.2, gl * 1.02, gl * 0.72), green * g_winter * 0.85);
    col0 = mix(col0, col0 * vec3(0.92, 1.12, 0.8) + vec3(0.0, 0.03, 0.0), green * g_spring * 0.7);
  }
	if (g_burn_on > 0.0) {
		// ash and soot where a fire burned, with a ragged edge
		vec2 bq = vWPos.xz + (vec2(wxNoise(vWPos.xz * 0.11), wxNoise(vWPos.xz * 0.11 + 31.0)) - 0.5) * 14.0;
		vec3 ash = mix(vec3(0.045, 0.04, 0.036), vec3(0.17, 0.155, 0.14), wxNoise(vWPos.xz * 0.55));
		col0 = mix(col0, ash, burnAt(bq, 0.7) * 0.85 * (1.0 - wm));
	}
  if (g_wet > 0.0 || g_snow > 0.0) {
    float road = 0.0;
    for (int i = 0; i < 7; i++) road = max(road, 1.0 - smoothstep(0.004, 0.02, distance(raw, ROADS[i])));
    float dry = 1.0 - wm;
    vec2 q = vWPos.xz;
    float n1 = wxNoise(q * 0.045), n2 = wxNoise(q * 0.21 + 17.0);
    if (g_wet > 0.0) {
      float wet = g_wet * dry;
      col0 *= 1.0 - wet * mix(0.16, 0.3, road);
      // puddles mirror the grey sky (mostly on roads and flat ground), with rain rings
      float pud = smoothstep(0.62, 0.78, n1 * 0.7 + n2 * 0.3) * smoothstep(0.9, 0.98, vNy) * mix(0.35, 1.0, road);
      float ring = 0.5 + 0.5 * sin(length(fract(q * 0.35) - 0.5) * 38.0 - g_time * 7.0);
      col0 = mix(col0, g_puddle, pud * wet * (0.55 + 0.15 * ring));
    }
    if (g_snow > 0.0) {
      float alt = smoothstep(g_snow_line - 30.0, g_snow_line + 30.0, vWPos.y + (n1 - 0.5) * 60.0);
      float flatness = smoothstep(0.35, 0.8, vNy);
      float sn = g_snow * dry * alt * mix(0.55, 1.0, flatness) * mix(1.0, 0.3, road);
      vec3 snowCol = mix(vec3(0.80, 0.85, 0.95), vec3(0.97, 0.97, 0.99), flatness);
      col0 = mix(col0, snowCol, sn);
    }
  }
	if (water) {
  if (wm > 0.0) {
    vec2 p = vWPos.xz;
    float fw = clamp(length(fwidth(p)) * 0.08, 0.0, 1.0);
    // long streaks along the river's length (the Vardar runs west → east),
    // sliding downstream; narrow across the current
    float along = sin(p.x * 0.034 - g_time * 0.9 + sin(p.y * 0.045) * 1.6);
    float across = sin(p.y * 0.45 + sin(p.x * 0.012) * 2.2);
    float w1 = along * across;
    float w2 = sin(p.x * 0.012 - g_time * 0.25 + p.y * 0.01);
    float glint = smoothstep(0.5, 0.92, w1) * (1.0 - fw);
    col0 = mix(col0, vec3(0.86, 0.95, 1.0), glint * 0.42 * wm);
    col0 *= 1.0 - wm * 0.06 * w2;
  }
	}
	return col0;
}
