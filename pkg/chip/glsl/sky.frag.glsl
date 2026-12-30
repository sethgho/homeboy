// The sky: two colors, the glow round the sun, and the sun. With bands it has flat steps, as a print.
precision mediump float;
in highp vec3 way;
uniform vec4 haze;
uniform vec4 glows;
uniform vec4 top;
uniform highp vec4 disc;
uniform float stays;
layout(location = 0) out vec4 dot_;
void main() {
  highp vec3 l = normalize(way);
  highp float round_ = dot(l, disc.xyz);
  float up = clamp(l.y * 1.6, 0.0, 1.0), k = max(round_, 0.0);
  k *= k;
  k = max(k * k, 0.55 * k * k * k * k * k * k * k * k);
  highp float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
  // A square root: near the edge of the earth the color changes faster.
  up = sqrt(up);
  if (top.w > 0.0) {
    up = floor(up * top.w + 0.5 + grain * 0.25) / top.w;
    k = floor(k * top.w + 0.5 + grain * 0.25) / top.w;
  }
  vec3 c = mix(mix(haze.rgb, top.rgb, up), glows.rgb, k * glows.w);
  // The distance to the middle of the sun, by the square of the angle.
  highp float off = 2.0 - 2.0 * round_, edge = disc.w * disc.w;
  if (disc.w > 0.0) c = mix(c, vec3(1.0, 0.98, 0.9), 1.0 - smoothstep(edge * 0.96, edge * 1.04, off));
  dot_ = vec4(c * stays + grain * 0.008, 1.0);
}
