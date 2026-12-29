// The ground under a field. Near by one sees it between the blades, and far away it is the field: so it has the color that the blades have together.
uniform highp vec4 corner;
uniform highp vec2 cells;
uniform highp vec4 wind;
uniform mediump vec4 kinds[24];
uniform highp sampler2D map;
uniform mediump sampler2D grain;
in highp vec2 p;
layout(location = 0) out vec4 dot_;
void main() {
  highp vec3 w = vec3(corner.x + p.x, corner.y, corner.z - p.y), look = w - eye;
  highp float far = length(look);
  vec3 l = look / far;
  // The edge between two cells is as rough as grass, and not a line.
  vec4 rough = texture(grain, p * 0.71);
  highp vec4 m = texture(map, (p / corner.w + (rough.xy - 0.5) * 1.6) / cells);
  int kind = int(m.a * 255.0 + 0.5) * 3;
  vec4 root = kinds[kind], tip = kinds[kind + 1], bloom = kinds[kind + 2];
  float tall = m.r * wind.w, over = clamp(tall * 12.0, 0.0, 1.0), deep = clamp(tall * 6.0, 0.0, 1.0);
  // Far away the tips hide the ground. Near by there are blades for that.
  float hides = clamp(far * 0.055 - 0.2, 0.0, 1.0);
  vec3 c = mix(tip.rgb, bloom.rgb, root.w * 0.7) * (0.87 + 0.34 * spots(p));
  c = mix(root.rgb * (0.6 + 0.8 * rough.z), c * (0.62 + 0.6 * rough.z) * mix(0.9, mix(0.42, 0.33 + 0.44 * texture(grain, p * 0.13).x, hides), deep), over);
  vec2 lies = m.gb * 2.0 - 1.0;
  lies = dot(lies, lies) < 0.01 ? vec2(0.0) : vec2(lies.x, -lies.y);
  vec3 to = goes(w);
  float s = lit(w), storm = length(wind.xy), lie = dot(lies, look.xz / max(length(look.xz), 0.001)), against = max(dot(l, -to), 0.0);
  float g = storm > 0.001 ? gust(w.xz, wind.xy / storm, wind.z) : 0.0;
  vec4 sky = texture(light9, w.xz * ground);
  float turned = mix(max(-to.y, 0.0), 0.42 + (0.32 - 0.14 * deep) * lie + 0.14 * storm * g * deep, over);
  vec3 sum = c * (sky.rgb * (0.8 * sky.a) + near_by(w) + bloom.w * (0.7 + 0.5 * sin(wind.z * 5.0 + rough.w * 6.3 + rough.x * 9.0)) + lampcolor * (s * (turned + over * tip.w * against * against * against)));
  dot_ = vec4(hazed(sum, l, far), 1.0);
}
