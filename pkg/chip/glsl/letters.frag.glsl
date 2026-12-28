// A letter on a cartridge: its dots are as far from the edge of the letter as they say, so it is sharp at each size. extra is where its dots begin, how wide and how high they are, and where in them this dot is.
precision highp float;
precision highp int;
uniform highp sampler2D face;
uniform vec3 ground;
uniform float light;
in highp vec3 at;
in vec3 n;
flat in highp vec4 extra;
in vec4 color_;
in highp vec3 eye;
in highp vec3 raw;
layout(location = 0) out vec4 dot_;

float dot_at(int i) { return texelFetch(face, ivec2(i & 4095, i >> 12), 0).r * 255.0; }

void main() {
  int first = int(extra.x + 0.5);
  int wide = int(extra.y);
  int high = int(extra.z);
  vec2 g = raw.xy;
  vec2 c = clamp(g - 0.5, vec2(0.0), vec2(float(wide - 1) - 0.001, float(high - 1) - 0.001));
  ivec2 d = ivec2(c);
  vec2 f = c - vec2(d);
  int i = first + d.y * wide + d.x;
  float a = mix(dot_at(i), dot_at(i + 1), f.x);
  float b = mix(dot_at(i + wide), dot_at(i + wide + 1), f.x);
  float far = (128.0 - mix(a, b, f.y)) * 6.0 / 127.0;
  float px = max(length(fwidth(g)) * 0.7071, 0.0001);
  float cover = clamp(0.5 - far / px, 0.0, 1.0) * color_.a;
  if (cover <= 0.0) discard;
  dot_ = vec4(mix(ground, color_.rgb, light), cover);
}
