// The ground under a field. Near by one sees it between the blades, and far away it is the field: so it has the color that the blades have together.
uniform highp vec4 corner;
uniform highp vec2 cells;
uniform highp vec4 wind;
uniform mediump vec4 kinds[24];
uniform highp sampler2D map;
uniform mediump sampler2D grain;
#ifdef LARGE
// The whole field with one dot for 4 by 4 cells. The map has only those round the eye.
uniform highp sampler2D whole;
uniform highp vec4 pane;
#endif
in highp vec2 p;
in highp vec3 look_;
in highp vec2 cell_;
#ifdef SUN
in highp vec3 a_;
in highp vec3 b_;
#endif
layout(location = 0) out vec4 dot_;
void main() {
  highp float far = length(look_);
  vec3 l = look_ / far;
  vec2 blown = aired(p);
  // The edge between two cells is as rough as grass, and not a line.
  vec4 rough = texture(grain, p * 0.71);
#ifdef LARGE
  highp vec2 q = clamp(cell_ * cells + (rough.xy - 0.5) * 1.6, vec2(0.5), cells - 0.5), off = abs(q - pane.xy);
  highp vec4 m = texture(map, q / 512.0), n = texture(whole, cell_ + (rough.xy - 0.5) * 4.0 / cells);
  float k = clamp((max(off.x, off.y) - pane.z) * pane.w, 0.0, 1.0);
  m = vec4(mix(m.rgb, n.rgb, k), k > 0.2 + 0.6 * rough.z ? n.a : m.a);
#else
  highp vec4 m = texture(map, cell_ + (rough.xy - 0.5) * 1.6 / cells);
#endif
  int kind = int(m.a * 255.0 + 0.5) * 3;
  vec4 root = kinds[kind], tip = kinds[kind + 1], bloom = kinds[kind + 2];
  float tall = m.r * wind.w, over = clamp(tall * 12.0, 0.0, 1.0), deep = clamp(tall * 6.0, 0.0, 1.0);
  // Far away the tips hide the ground. Near by there are blades for that.
  float hides = clamp(far * 0.055 - 0.2, 0.0, 1.0);
  vec3 c = mix(tip.rgb, bloom.rgb, root.w * 0.7) * (0.87 + 0.34 * blown.x);
  c = mix(root.rgb * (0.6 + 0.8 * rough.z), c * (0.62 + 0.6 * rough.z) * mix(0.9, mix(0.42, 0.33 + 0.44 * texture(grain, p * 0.13).x, hides), deep), over);
  vec2 lies = m.gb * 2.0 - 1.0;
  lies = dot(lies, lies) < 0.01 ? vec2(0.0) : vec2(lies.x, -lies.y);
  highp vec3 w = eye + look_;
  vec3 to = goes(w);
#ifdef SUN
  float s = lit_at(a_, b_);
#else
  float s = lit(w);
#endif
  float storm = length(wind.xy), lie = dot(lies, l.xz / max(length(l.xz), 0.001)), against = max(dot(l, -to), 0.0);
  vec4 sky = texture(light9, w.xz * ground);
  float turned = mix(max(-to.y, 0.0), 0.42 + (0.32 - 0.14 * deep) * lie + 0.14 * storm * blown.y * deep, over);
  vec3 sum = c * (sky.rgb * (0.8 * sky.a) + near_by(w) + (bloom.w > 0.0 ? bloom.w * (0.7 + 0.5 * sin(wind.z * 5.0 + rough.w * 6.3 + rough.x * 9.0)) : 0.0) + lampcolor * (s * (turned + over * tip.w * against * against * against)));
  dot_ = vec4(hazed(sum, l, far), 1.0);
}
