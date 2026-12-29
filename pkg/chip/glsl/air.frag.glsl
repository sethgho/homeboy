// The large spots of a field and the wind over it, in a small picture round the eye. They change slowly from place to place, so nobody works them out for each dot of the ground and for each blade.
precision highp float;
uniform vec4 corner;
uniform vec4 wind;
// Which place of the field the middle is, and the side of the picture in metres.
uniform vec3 airy;
// Where the band of a gust is along the wind, 1 over how wide it is, and how strong.
uniform vec3 blow;
in vec2 at;
layout(location = 0) out vec4 dot_;
// Large soft spots, so that no field is one flat color.
float spots(vec2 p) {
  return 0.5 + 0.25 * sin(p.x * 0.83 + 1.7 * sin(p.y * 0.61)) + 0.25 * sin(p.y * 1.13 + 1.3 * sin(p.x * 0.47 + 2.0));
}
// The wind at a place: long waves that run over the field. pkg/scene/day.blood has the same for the rules.
float gust(vec2 p, vec2 way, float time) {
  float a = dot(p, way), b = dot(p, vec2(-way.y, way.x));
  float off = (a - blow.x) * blow.y;
  off *= off;
  return 0.55 + 0.45 * sin(a * 0.55 - time * 2.1 + 1.4 * sin(b * 0.31 + time * 0.4)) + 0.18 * sin(a * 2.3 - time * 5.3 + b) + blow.z / (1.0 + off * off);
}
void main() {
  vec2 p = airy.xy + (at - 0.5) * airy.z, off = abs(at - 0.5);
  float storm = length(wind.xy), ends = smoothstep(0.42, 0.49, max(off.x, off.y));
  // At the edge both are as in the mean, and so is all beyond it.
  dot_ = vec4(mix(spots(p), 0.5, ends), storm > 0.001 ? mix(gust(vec2(corner.x + p.x, corner.z - p.y), wind.xy / storm, wind.z), 0.55, ends) : 0.0, 0.0, 1.0);
}
