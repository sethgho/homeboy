// One dot of a mark, with the formulas of pkg/stage/band.blood: the 16 tones of an ink, and the spots of the print. flat.vert.glsl says what a, b and f are for each KIND.
// No dot is thrown away: one that the mark does not cover gets nothing in the blend.
precision highp float;
precision highp int;
uniform highp sampler2D inks;
#if KIND == 1
uniform highp sampler2D type_dots;
#endif
uniform highp sampler2D art_dots;
uniform float grain;
flat in highp vec4 a;
flat in highp vec4 b;
in highp vec3 f;
flat in highp vec3 l;
#if KIND != 0
flat in highp vec4 c;
#endif
layout(location = 0) out vec4 dot_;
const float SPOTS[64] = float[64](0.27, 0.05, 0.11, 0.33, -0.27, -0.08, -0.14, -0.33, 0.17, -0.47, -0.42, 0.20, -0.20, 0.45, 0.39, -0.17, 0.08, -0.36, -0.30, 0.14, -0.11, 0.36, 0.30, -0.05, 0.42, 0.23, 0.02, 0.48, -0.45, -0.23, -0.02, -0.39, -0.27, -0.08, -0.14, -0.33, 0.27, 0.05, 0.11, 0.33, -0.20, 0.45, 0.39, -0.17, 0.17, -0.47, -0.42, 0.20, -0.11, 0.36, 0.30, -0.05, 0.08, -0.36, -0.30, 0.14, -0.45, -0.23, -0.02, -0.39, 0.42, 0.23, 0.02, 0.48);

// How much of the dot the mark covers, from 0 to 256, when its edge is far away. Inside far is less than 0.
float part(float far, float fat, float sharp, float edge, float strength) {
  float d = far - fat;
  float e = edge * 0.5;
  float line = edge > 0.0 ? abs(d + e) - e : d;
  return floor(clamp(0.5 - line * sharp, 0.0, 1.0) * strength);
}

int tone(float light) { return clamp(int(floor(light + 0.5)), 0, 15); }

// The light of the dot with the spots of the print, at its whole place.
float light() {
  int x = int(gl_FragCoord.x);
  int y = 767 - int(gl_FragCoord.y);
  return l.x + l.y * float(x) + l.z * float(y) + grain * SPOTS[(y & 7) * 8 + (x & 7)];
}

#if KIND == 1
float dot_at(bool own, int i) {
  ivec2 p = ivec2(i & 4095, i >> 12);
  return floor((own ? texelFetch(art_dots, p, 0).r : texelFetch(type_dots, p, 0).r) * 255.0 + 0.5);
}
#endif

void main() {
#if INNER
  dot_ = vec4(texelFetch(inks, ivec2(tone(light()), int(b.z)), 0).rgb, 1.0);
#elif KIND == 0
  float u = abs(f.x) - a.x;
  float v = abs(f.y) - a.y;
  float far = max(u, v);
  if (a.z != 0.0) far = length(max(vec2(u, v), 0.0)) + min(far, 0.0);
  float cover = part(far - a.z, b.x, b.y, a.w, b.w);
  dot_ = vec4(texelFetch(inks, ivec2(tone(light()), int(b.z)), 0).rgb, cover / 256.0);
#elif KIND == 1
  bool own = a.w > 0.5;
  int from = int(a.x);
  int wide = int(a.y);
  int high = int(a.z);
  float v = clamp(f.y, 0.0, float(high - 1) - 0.001);
  int above = int(v);
  float low = v - float(above);
  float u = clamp(f.x, 0.0, float(wide - 1) - 0.001);
  int d = int(u);
  int at = from + above * wide + d;
  float p = mix(dot_at(own, at), dot_at(own, at + wide), low);
  float q = mix(dot_at(own, at + 1), dot_at(own, at + wide + 1), low);
  float cover = part((p + (q - p) * (u - float(d)) - 128.0) * (-b.x * 6.0 / 127.0), c.x, c.y, b.y, b.w);
  dot_ = vec4(texelFetch(inks, ivec2(tone(light()), int(b.z)), 0).rgb, cover / 256.0);
#else
  // A drawing: a byte for each of its dots, which says the ink and how much darker.
  float x = floor(gl_FragCoord.x);
  float y = 767.0 - floor(gl_FragCoord.y);
  float u = a.x + a.y * x + a.z * y;
  float v = b.x + b.y * x + b.z * y;
  float cover = 0.0;
  vec3 color = vec3(0.0);
  if (u >= 0.0 && v >= 0.0 && u < b.w && v < c.x) {
    int i = int(a.w) + int(v) * int(b.w) + int(u);
    int byte_ = int(floor(texelFetch(art_dots, ivec2(i & 4095, i >> 12), 0).r * 255.0 + 0.5));
    if (byte_ != 0) {
      int t = max(tone(light()) - ((byte_ >> 4) & 12), 0);
      color = texelFetch(inks, ivec2(t, ((byte_ & 63) + int(c.z)) & 255), 0).rgb;
      cover = c.y;
    }
  }
  dot_ = vec4(color, cover / 256.0);
#endif
}
