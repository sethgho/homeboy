// The picture as it is, only larger. With `glow` each dot of it becomes a hard square of so many dots of the panel, with few steps of light and the print of the old machines.
// With `dust` it is an impact frame: above 0 what is light has the ink `lampcolor` and all else is black, and below 0 the other way round.
precision mediump float;
precision highp int;
in highp vec2 at;
uniform sampler2D color;
uniform highp float glow;
uniform float dust;
uniform vec3 lampcolor;
layout(location = 0) out vec4 dot_;
void main() {
  vec3 c;
  ivec2 p = ivec2(gl_FragCoord.xy);
  if (glow > 0.0) { p = ivec2(gl_FragCoord.xy / glow); c = texelFetch(color, p, 0).rgb; } else c = texture(color, at).rgb;
  if (glow == 0.0 && dust == 0.0) { dot_ = vec4(c, 1.0); return; }
  // The print: 16 spots, each a little later than the one before.
  ivec2 q = p & 3;
  float spot = (float(((q.x ^ q.y) & 1) * 8 + (q.y & 1) * 4 + (((q.x ^ q.y) >> 1) & 1) * 2 + (q.y >> 1)) + 0.5) / 16.0;
  float light = max(c.r, max(c.g, c.b));
  if (dust != 0.0) {
    float on = step(0.52 + (spot - 0.5) * 0.18, light);
    dot_ = vec4(lampcolor * (dust > 0.0 ? on : 1.0 - on), 1.0);
    return;
  }
  c *= floor(light * 11.0 + spot * 0.7 + 0.15) / 11.0 / max(light, 0.02);
  dot_ = vec4(floor(c * 31.0 + 0.5) / 31.0, 1.0);
}
