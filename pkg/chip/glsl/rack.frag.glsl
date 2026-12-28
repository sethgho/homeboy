// The plastic of a cartridge: soft light from the top left, the bevel, a small shine that moves with the turn and the nod, and on the front its marks.
// extra.x of the mesh is the part: 0 the front, 1 the bevel, 2 the sides, 3 the shadow.
precision highp float;
precision highp int;
uniform vec3 color;
uniform vec3 ground;
uniform float light;
uniform float shade;
// How wide the soft edge of the shadow is, as a part of the way from its middle to its edge.
uniform float blur;
uniform int form;
#if !BAKE
uniform highp sampler2D label;
uniform float labelled;
// The front as glsl/rack.frag.glsl drew it one time: the parts F and M, and P.
uniform sampler2D front_fixed;
uniform sampler2D front_more;
uniform highp mat3 turned;
in highp vec3 at;
in vec3 n;
flat in highp vec4 extra;
in vec4 color_;
in highp vec3 eye;
layout(location = 0) out vec4 dot_;
#endif

const vec3 INK = vec3(0.106, 0.051, 0.122);
const vec3 GOLD = vec3(0.86, 0.63, 0.27);

float box(vec2 p, vec2 half_, float r) { vec2 d = abs(p) - half_ + r; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r; }

// How much of a dot is inside, when d is how far its middle is outside, in its own dots.
float inside(float d, float px) { return clamp(0.5 - d / px, 0.0, 1.0); }

// The front in three parts, so that it is the same for each color: the dot is color * M + F + the picture * P.
void lay(inout vec3 F, inout float M, inout float P, vec3 c, float k) { F = mix(F, c, k); M *= 1.0 - k; P *= 1.0 - k; }

// The forms, as pkg/rack has them.
const int HOMEBOY = 0;
const int SUPER = 1;
const int GENESIS = 2;

// Where the grooves beside the word of HOMEBOY are: four lines on each side, in the band between the label and the top.
const float GROOVE_LOW = 94.0;
const float GROOVE_STEP = 3.2;
bool in_grooves(vec2 q) { return form == HOMEBOY && q.y > GROOVE_LOW - 1.0 && q.y < GROOVE_LOW + 3.0 * GROOVE_STEP + 1.0 && abs(q.x) > 42.0 && abs(q.x) < 123.0; }
// The ribs of GENESIS go over all the top, and the grips of SUPER are short lines on both sides of the label.
bool in_ribs(vec2 q) { return form == GENESIS && q.y > 92.0 && q.y < 111.0 && abs(q.x) < 112.0; }
bool in_grips(vec2 q) { return form == SUPER && q.y > -40.0 && q.y < 70.0 && abs(q.x) > 123.0 && abs(q.x) < 134.0; }
// How deep a line of lines is cut at q: 1 in the middle of a line, with `step` between the lines along y.
float lines(vec2 q, float low, float step) {
  float d = abs(mod(q.y - low + 0.5 * step, step) - 0.5 * step);
  return smoothstep(1.0, 0.2, d);
}
bool screws() { return form == HOMEBOY || form == 3; }
bool pins() { return form == HOMEBOY || form == 3; }

// How high the plastic is, in dots of a cartridge 284 wide: the label lies in it, the lines and the contacts are cut into it, and the screws stand out of it. The light comes from this, and the colors do not.
float height(vec2 q) {
  float h = -1.6 * smoothstep(1.2, -1.2, box(q - vec2(0.0, 0.5), vec2(119.0, 86.5), 7.0));
  if (in_grooves(q)) h -= 0.7 * lines(q, GROOVE_LOW, GROOVE_STEP) * smoothstep(0.0, 2.0, min(abs(q.x) - 42.0, 123.0 - abs(q.x)));
  if (in_ribs(q)) h -= 0.8 * lines(q, 93.5, 3.5) * smoothstep(0.0, 2.0, 112.0 - abs(q.x));
  if (in_grips(q)) h -= 0.8 * lines(q, -38.0, 4.0) * smoothstep(0.0, 1.5, min(abs(q.x) - 123.0, 134.0 - abs(q.x)));
  // GENESIS: a line where it gets narrower, between its upper part and the part that goes into the console.
  if (form == GENESIS) h -= 0.6 * smoothstep(1.2, 0.3, abs(q.y + 86.0)) * step(abs(q.x), 122.0);
  if (screws()) {
    for (int s = 0; s < 2; s++) {
      float r = length(q - vec2(s == 0 ? -121.5 : 121.5, -93.0));
      h += 1.3 * sqrt(max(0.0, 1.0 - (r / 4.6) * (r / 4.6))) - 0.5 * smoothstep(5.8, 4.8, r) * smoothstep(4.2, 4.8, r);
    }
  }
  if (pins()) h -= 1.0 * smoothstep(1.0, -1.0, box(q - vec2(0.0, -106.0), vec2(84.0, 8.0), 1.0));
  return h;
}

void front(vec2 q, float px, out vec3 F, out float M, out float P) {
  F = vec3(0.0);
  M = 1.0;
  P = 0.0;
  // The bottom of a line that is cut is a little darker.
  if (in_grooves(q)) M *= 1.0 - 0.10 * lines(q, GROOVE_LOW, GROOVE_STEP);
  if (in_ribs(q)) M *= 1.0 - 0.10 * lines(q, 93.5, 3.5);
  if (in_grips(q)) M *= 1.0 - 0.10 * lines(q, -38.0, 4.0);
  float frame = box(q - vec2(0.0, 0.5), vec2(119.0, 86.5), 7.0);
  lay(F, M, P, INK, inside(frame, px));
  // The picture, and the dark strip with the name below it.
  float pic = inside(box(q - vec2(0.0, 19.5), vec2(114.0, 62.5), 3.0), px);
  F *= 1.0 - pic;
  M *= 1.0 - pic;
  P = mix(P, 1.0, pic);
  if (screws()) {
    for (int s = 0; s < 2; s++) lay(F, M, P, INK * 1.6, inside(length(q - vec2(s == 0 ? -121.5 : 121.5, -93.0)) - 4.6, px));
  }
  if (pins()) {
    float b = box(q - vec2(0.0, -106.0), vec2(84.0, 8.0), 1.0);
    lay(F, M, P, INK, inside(b, px));
    lay(F, M, P, mix(GOLD, GOLD * 0.62, step(mod(q.x + 84.0, 5.6), 1.8)), inside(b + 2.0, px));
  }
}

#if BAKE
in highp vec2 q;
layout(location = 0) out vec4 fixed_;
layout(location = 1) out vec4 more_;
void main() {
  vec3 F;
  float M;
  float P;
  front(q, 0.5, F, M, P);
  fixed_ = vec4(F, M * 0.5);
  // The slope of the plastic, as the x and y of its normal.
  vec2 slope = vec2(height(q + vec2(0.5, 0.0)) - height(q - vec2(0.5, 0.0)), height(q + vec2(0.0, 0.5)) - height(q - vec2(0.0, 0.5)));
  vec3 normal = normalize(vec3(-slope, 1.0));
  more_ = vec4(P, normal.xy * 0.5 + 0.5, 1.0);
}
#else
void main() {
  int part = int(extra.x + 0.5);
  if (part == 3) { dot_ = vec4(0.0, 0.0, 0.0, shade * smoothstep(0.0, max(blur, 0.001), color_.a)); return; }
  vec3 normal = normalize(n);
  vec3 c = color;
  if (part == 0) {
    vec2 q = at.xy;
    vec2 uv = vec2((q.x + 142.0) / 284.0, (117.0 - q.y) / 234.0);
    vec4 fixed_ = texture(front_fixed, uv);
    vec4 more = texture(front_more, uv);
    float pic = more.r;
    vec2 slope = more.gb * 2.0 - 1.0;
    normal = normalize(turned * vec3(slope, sqrt(max(0.0, 1.0 - dot(slope, slope)))));
    c = color * fixed_.a * 2.0 + fixed_.rgb;
    if (pic > 0.0) {
      vec3 picture = labelled > 0.5 ? texture(label, vec2((q.x + 114.0) / 228.0, (82.0 - q.y) / 125.0)).rgb : mix(color * 0.70, color * 0.92, step(0.5, fract((q.x + q.y) / 14.0)));
      c += picture * pic;
    }
  } else if (part == 2) {
    c = color * 0.72;
  }
  vec3 l = normalize(vec3(-0.45, 0.62, 0.65));
  vec3 v = normalize(eye);
  float lit = 0.58 + 0.52 * max(dot(normal, l), 0.0);
  vec3 h = normalize(l + v);
  float shine = pow(max(dot(normal, h), 0.0), 48.0) * 0.16;
  c = c * lit + shine;
  dot_ = vec4(mix(ground, c, light), 1.0);
}
#endif
