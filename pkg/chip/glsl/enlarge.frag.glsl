// The picture as it is, only larger. With `glow` each dot of it becomes a hard square of so many dots of the panel, with few steps of light and the print of the old machines.
// With `dust` it is an impact frame: above 0 what is light has the ink `lampcolor` and all else is black, and below 0 the other way round.
precision mediump float;
precision highp int;
in highp vec2 at;
uniform sampler2D color;
uniform highp float glow;
uniform float dust;
uniform vec3 lampcolor;
// The inks: dark with how much, middle with how many dots one sees, light.
uniform vec4 inks[3];
layout(location = 0) out vec4 dot_;
void main() {
  vec3 c;
  ivec2 p = ivec2(gl_FragCoord.xy);
  if (glow > 0.0) { p = ivec2(gl_FragCoord.xy / glow); c = texelFetch(color, p, 0).rgb; } else c = texture(color, at).rgb;
  if (inks[0].a > 0.0) {
    // A print has two inks at each place, and dots where the one goes into the other. The dots lie in lines at 45 degrees, 6 of the panel apart.
    float tone = dot(c, vec3(0.3, 0.55, 0.15));
    // A bow for a sine: it is much quicker, and nobody sees the difference.
    vec2 r = fract(gl_FragCoord.xy * 0.1178511) * 2.0 - 1.0, bow = r * (1.0 - abs(r)) * 4.0;
    float print_ = bow.x * bow.y * 0.5, two = clamp(tone * 2.2, 0.0, 2.0), base = floor(min(two, 1.999)), part = two - base;
    part = mix(part, smoothstep(-0.16, 0.16, part - 0.5 - print_ * 0.9), inks[1].a);
    vec3 ink = base < 0.5 ? mix(inks[0].rgb, inks[1].rgb, part) : mix(inks[1].rgb, inks[2].rgb, part);
    c = mix(c, ink, inks[0].a);
  }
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
