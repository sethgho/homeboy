// The blades of a field: one triangle each. A tile has the same blades each time, turned another way, and the map says how high they are here, of which kind, and which way they lie.
// The first blades of a tile are spread evenly over it, so a far tile needs only its first ones, and those are wider.
uniform highp mat4 see;
uniform highp vec4 corner;
uniform highp vec4 much;
uniform highp vec4 wind;
uniform mediump vec4 kinds[24];
uniform highp sampler2D map;
layout(location = 0) in highp vec2 at;
layout(location = 1) in mediump vec4 part;
layout(location = 2) in mediump vec2 own;
layout(location = 4) in highp vec4 tile;
out mediump vec3 color_;
void main() {
  // Where it stands: the corner of the tile, and the blade in it, turned.
  highp vec2 q = at - 0.5;
  if (tile.z > 3.5) q.x = -q.x;
  highp float t = mod(tile.z, 4.0);
  q = t < 0.5 ? q : t < 1.5 ? vec2(-q.y, q.x) : t < 2.5 ? -q : vec2(q.y, -q.x);
  highp vec2 p = tile.xy + (q + 0.5) * (8.0 * corner.w);
#ifdef LARGE
  // The map has the cells round the eye, each at its place counted round 512.
  highp vec4 m = texelFetch(map, ivec2(p / corner.w) & 511, 0);
#else
  highp vec4 m = texelFetch(map, ivec2(p / corner.w), 0);
#endif
  highp vec3 w = vec3(corner.x + p.x, corner.y, corner.z - p.y);
  highp vec3 look = w - eye;
  highp float far = length(look);
  // How many blades there are at this distance, and if this is one of them. It grows and does not jump.
  highp float near = min(much.y / far, 1.0), many = much.x * near * near, rank = float(gl_VertexID / 3) / 800.0;
  mediump float grows = clamp((many - rank) / (many * 0.3), 0.0, 1.0) * clamp((much.z - far) * 0.2, 0.0, 1.0);
  highp float tall = m.r * wind.w * (0.62 + 0.76 * own.x) * grows;
  color_ = vec3(0.0);
  if (tall < 0.004) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  int kind = int(m.a * 255.0 + 0.5) * 3;
  mediump vec4 root = kinds[kind], tip = kinds[kind + 1], bloom = kinds[kind + 2];
  // What a mower cut has no flower.
  bool blooms = own.y < root.w && m.r > 0.25;
  mediump vec2 lies = m.gb * 2.0 - 1.0;
  lies = dot(lies, lies) < 0.01 ? vec2(0.0) : vec2(lies.x, -lies.y);
  highp vec2 flat_ = look.xz / max(length(look.xz), 0.001);
  // The wide side turns to the eye, but not all of the way.
  highp vec2 side = normalize(vec2(-flat_.y, flat_.x) + part.zw * 0.6);
  highp vec2 blown = textureLod(air, (p - airy.xy) * airy.z + 0.5, 0.0).xy;
  highp float storm = length(wind.xy), g = blown.y;
  highp vec2 bend = part.zw * 0.38 + lies * 0.75 + wind.xy * (g * 0.8);
  bend *= min(1.0, 0.92 / max(length(bend), 0.001));
  highp float up = part.y, wide = much.w * (0.7 + 0.6 * own.x) / near * (0.4 + 0.6 * grows);
  // A flower or an ear is only at the top, over the blades.
  if (blooms) { up = 0.66 + 0.46 * up; wide = min(wide * 1.25, tall * 0.11); } else wide = min(wide, 0.02 + tall * 0.24);
  highp vec3 b = w + vec3(side.x, 0.0, side.y) * (wide * part.x);
  b.xz += bend * (tall * up);
  b.y += tall * up * (1.0 - 0.45 * dot(bend, bend));
  gl_Position = see * vec4(b, 1.0);
  // The light comes one time for the whole blade.
  mediump vec3 l = look / far, to = goes(w);
  mediump float s = lit(w + vec3(0.0, tall * 0.6, 0.0));
  mediump vec4 sky = textureLod(light9, w.xz * ground, 0.0);
  mediump float tint = 0.7 + 0.34 * own.y + 0.34 * blown.x;
  // The foot of a high blade is in the shade of the others, and a short one is all tip.
  mediump float deep = clamp(tall * 6.0, 0.0, 1.0), end = blooms ? 1.0 : mix(1.0 - 0.45 * deep, 1.0, part.y);
  mediump vec3 c = blooms ? bloom.rgb * (0.7 + 0.5 * own.x) : mix(root.rgb, tip.rgb, end) * tint;
  // Blades that lie away from the eye show their long side, and are light. So a mower leaves stripes.
  mediump float lie = dot(lies, vec2(flat_)), against = max(dot(l, -to), 0.0);
  mediump vec3 sum = c * (sky.rgb * (0.8 * sky.a) + near_by(w) + bloom.w * (0.7 + 0.5 * sin(wind.z * 9.0 + own.y * 40.0)) + lampcolor * (s * (0.42 + (0.32 - 0.14 * deep) * lie + 0.14 * storm * g)));
  sum += c * lampcolor * (s * tip.w * against * against * against * (0.4 + 1.6 * up));
  color_ = hazed(sum * mix(1.0 - 0.72 * deep, 1.0, up), l, far);
}
