shader_type spatial;
render_mode diffuse_lambert, specular_disabled, ambient_light_disabled, fog_disabled;
#include "common.gdshaderinc"
// Buildings: windows, shutters, shops with awnings, cornices, roof tiles, snow, lit windows at night (src/city.ts).
uniform vec4 bounds;
varying vec2 vXZ;
varying vec4 vFacade;
varying float vSnowY;
varying float vSnowN;
float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void vertex() { vFacade = CUSTOM0; vXZ = VERTEX.xz; vSnowY = VERTEX.y; vSnowN = NORMAL.y; COLOR.rgb = lin(COLOR.rgb); }
void fragment() {
	if (vXZ.x < bounds.x || vXZ.y < bounds.y || vXZ.x > bounds.z || vXZ.y > bounds.w) discard;
	vec3 col0 = COLOR.rgb;
	float gWin = 0.0;
	vec3 gWinCol = vec3(0.0);
	if (vFacade.w >= 1.0) {
          float levels = floor(vFacade.w);
          float rs = fract(vFacade.w);
          float u = vFacade.x, v = vFacade.y, top = vFacade.z;
          float fh = max(top / levels, 2.6);
          float bay = mix(2.7, 4.0, rs);
          float fu = u / bay;
          float fl = v / fh;
          float fi = floor(fl);
          float fv = fract(fl);
          vec2 aa = max(fwidth(vec2(fu, fl)), vec2(1e-4));
          float cu = fract(fu);
          float ww = mix(0.24, 0.36, fract(rs * 7.31));
          bool shop = levels >= 3.0 && fi < 1.0;
          if (shop) ww = 0.44;
          float wx = smoothstep(0.5 - ww - aa.x, 0.5 - ww + aa.x, cu) * (1.0 - smoothstep(0.5 + ww - aa.x, 0.5 + ww + aa.x, cu));
          float y0 = shop ? 0.08 : 0.30, y1 = shop ? 0.78 : 0.82;
          float wy = smoothstep(y0 - aa.y, y0 + aa.y, fv) * (1.0 - smoothstep(y1 - aa.y, y1 + aa.y, fv));
          float within = step(v, top - 0.45) * step(0.6, v);
          float win = wx * wy * within;
          float detail = 1.0 - smoothstep(0.25, 0.6, max(aa.x, aa.y));
          // night: a random share of windows glow warm; far away it averages out
          float cellH = h21(vec2(floor(fu) + rs * 91.0, fi + rs * 37.0));
          float lit = step(cellH, shop ? 0.8 : 0.45);
          gWin = mix(0.12 * within, win * lit, detail) * (shop ? 1.5 : 1.0);
          gWinCol = mix(vec3(1.0, 0.62, 0.26), vec3(1.0, 0.82, 0.5), h21(vec2(cellH, rs))) * 1.15;
          vec3 glass = shop ? vec3(0.22, 0.27, 0.36) : mix(vec3(0.26, 0.32, 0.44), vec3(0.40, 0.36, 0.33), step(0.6, fract(rs * 3.7)));
          col0 = mix(col0, glass, win * 0.78 * detail);
          col0 *= 1.0 - win * 0.12 * (1.0 - detail);
          // shutters on older low buildings
          float shut = step(0.5, fract(rs * 5.3)) * step(levels, 4.0) * (1.0 - float(shop));
          float sx = smoothstep(0.5 - ww - 0.13 - aa.x, 0.5 - ww - 0.13 + aa.x, cu) * (1.0 - smoothstep(0.5 - ww - aa.x, 0.5 - ww + aa.x, cu))
                   + smoothstep(0.5 + ww - aa.x, 0.5 + ww + aa.x, cu) * (1.0 - smoothstep(0.5 + ww + 0.13 - aa.x, 0.5 + ww + 0.13 + aa.x, cu));
          vec3 shutCol = mix(vec3(0.20, 0.38, 0.30), vec3(0.45, 0.22, 0.14), step(0.5, fract(rs * 11.0)));
          col0 = mix(col0, shutCol, shut * sx * wy * within * 0.75 * detail);
          // balcony slab lines on some buildings
          float hasBalc = step(0.55, fract(rs * 13.17)) * step(1.0, fi) * within;
          float bl = smoothstep(0.02 - aa.y, 0.02, fv) * (1.0 - smoothstep(0.09, 0.09 + aa.y, fv));
          col0 *= 1.0 - hasBalc * bl * 0.22 * detail;
          // cornice band under the roofline
          float cb = smoothstep(top - 0.42 - aa.y * fh, top - 0.42, v) * (1.0 - smoothstep(top - 0.02, top, v));
          float cl = smoothstep(top - 0.50 - aa.y * fh, top - 0.50, v) * (1.0 - smoothstep(top - 0.42, top - 0.42 + aa.y * fh, v));
          col0 = mix(col0, min(col0 * 1.08 + 0.03, vec3(1.0)), cb * detail);
          col0 *= 1.0 - cl * 0.18 * detail;
          // striped shop awnings above ground-floor windows
          float hasAwn = step(0.45, fract(rs * 17.3)) * float(shop);
          float aw = smoothstep(0.80 - aa.y, 0.80, fv) * (1.0 - smoothstep(0.97, 0.97 + aa.y, fv)) * step(fi, 0.5);
          float awx = smoothstep(0.5 - ww - 0.06 - aa.x, 0.5 - ww - 0.06, cu) * (1.0 - smoothstep(0.5 + ww + 0.06, 0.5 + ww + 0.06 + aa.x, cu));
          vec3 awCol = fract(rs * 23.0) < 0.33 ? vec3(0.62, 0.10, 0.07) : fract(rs * 23.0) < 0.66 ? vec3(0.08, 0.33, 0.18) : vec3(0.10, 0.18, 0.42);
          float stripe = step(0.5, fract(u * 1.6));
          col0 = mix(col0, mix(awCol, vec3(0.92, 0.88, 0.80), stripe * 0.85), hasAwn * aw * awx * detail);
          // fake ambient occlusion near the ground
          col0 *= mix(0.80, 1.0, smoothstep(0.0, 3.5, v));
        } else if (vFacade.w < -1.5 && vFacade.w > -2.5) {
          // terracotta roof tiles: courses along the slope + barrel ripples
          vec2 tc = vec2(vFacade.x / 0.26, vFacade.y / 0.40);
          vec2 ta = max(fwidth(tc), vec2(1e-4));
          float tdet = 1.0 - smoothstep(0.3, 0.7, max(ta.x, ta.y));
          float course = fract(tc.y);
          float line = 1.0 - smoothstep(0.0, 0.16 + ta.y, course);
          float barrel = 0.5 + 0.5 * cos(6.2831 * (tc.x + 0.5 * floor(tc.y)));
          col0 *= 1.0 - tdet * (line * 0.22 + barrel * 0.07);
          col0 *= 1.0 + tdet * 0.04 * (1.0 - course);
        }
        // weather: snow on roofs and other upward faces, darker wet roofs
        if (g_snow > 0.0) {
          float sAlt = smoothstep(g_snow_line - 30.0, g_snow_line + 30.0, vSnowY);
          col0 = mix(col0, vec3(0.95, 0.96, 0.99), g_snow * sAlt * smoothstep(0.45, 0.8, vSnowN) * 0.92);
        }
        if (g_wet > 0.0) col0 *= 1.0 - g_wet * 0.12 * step(0.5, vSnowN);
	ALBEDO = col0;
	EMISSION = col0 * hemi(vSnowN) + gWinCol * gWin * g_night;
	ROUGHNESS = 1.0;
}
