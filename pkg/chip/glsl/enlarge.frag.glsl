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
#ifdef RUSH
// The middle of the picture in its place, and how far a dot at the edge runs towards it.
uniform highp vec3 rush;
// Some looks on the way from this dot to the middle. Each dot begins a little later than the one beside it, so one sees a soft line and not six pictures.
// `seed` is the dot: with hard squares all of one square is the same.
vec3 look(highp vec2 p, highp vec2 seed) {
  highp vec2 way = rush.xy - p;
  vec2 far = way / rush.xy;
  float late = fract(52.98 * fract(dot(seed, vec2(0.0671, 0.00584))));
  way *= rush.z * smoothstep(0.02, 0.9, dot(far, far)) / 6.0;
  p += way * late;
  vec3 sum = texture(color, p).rgb;
  for (int i = 1; i < 6; i++) { p += way; sum += texture(color, p).rgb; }
  return sum / 6.0;
}
#else
vec3 look(highp vec2 p, highp vec2 seed) { return texture(color, p).rgb; }
#endif
layout(location = 0) out vec4 dot_;
#ifdef LINES
// How black, and the way to the next dot of the house. Then the middle of its last dot to the right, of its lowest and of its highest: beyond them nothing is drawn, and that is no sky.
uniform highp vec3 lines[2];
// On a flat thing the nearness changes evenly, so the two sides together are twice the middle. Where one thing ends they are not.
float edge(highp vec2 p) {
  highp float right = lines[1].x, low = lines[1].y, high = lines[1].z;
  p = vec2(min(p.x, right), clamp(p.y, low, high));
  float two = 2.0 * texture(color, p).a;
  float a = texture(color, vec2(p.x - lines[0].y, p.y)).a + texture(color, vec2(min(p.x + lines[0].y, right), p.y)).a - two;
  float b = texture(color, vec2(p.x, max(p.y - lines[0].z, low))).a + texture(color, vec2(p.x, min(p.y + lines[0].z, high))).a - two;
  float most = max(abs(a), abs(b));
  return lines[0].x * smoothstep(0.010, 0.018, most);
}
#endif

void main() {
  vec3 c;
  ivec2 p = ivec2(gl_FragCoord.xy);
  if (glow > 0.0) { p = ivec2(gl_FragCoord.xy / glow);
#ifdef RUSH
    c = look((vec2(p) + 0.5) / vec2(1024.0, 768.0), vec2(p));
#else
    c = texelFetch(color, p, 0).rgb;
#endif
  } else c = look(at, gl_FragCoord.xy);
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
#ifdef LINES
  float line = edge(glow > 0.0 ? (vec2(p) + 0.5) / vec2(1024.0, 768.0) : at);
#ifdef RUSH
  // In the blur there is no line.
  vec2 off = (rush.xy - at) / rush.xy;
  line *= 1.0 - smoothstep(0.02, 0.3, rush.z * dot(off, off) * 4.0);
#endif
  c *= 1.0 - line;
#endif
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
