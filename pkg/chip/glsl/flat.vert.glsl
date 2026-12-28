// The flat things of the stage: one face for each mark. pkg/stage/chip.blood says what the seven groups of a mark are.
// It is built four times: KIND 0 blocks, 1 letters, 2 drawings, and INNER for the inside of blocks that cover all of it, with no blend, so the chip shades the dots under them never.
// A form along the screen (u, v, the light) changes evenly with x and y, so the corners work it out and the chip only spreads it. The stage takes it at the whole dot, and the chip at the middle of the dot: so the corners take it half a dot back.
uniform highp sampler2D marks;
uniform int first;
uniform int split;
flat out highp vec4 a;
flat out highp vec4 b;
out highp vec3 f;
// The light along the screen, which the dot works out at its whole place: spread, it would come out a tone lower at the edge of a tone.
flat out highp vec3 l;
#if KIND != 0
flat out highp vec4 c;
#endif
highp float even(vec4 g, vec2 p) { return g.x + g.y * (p.x - 0.5) + g.z * (p.y - 0.5); }
void main() {
  int i = gl_InstanceID + first;
  vec4 m0 = texelFetch(marks, ivec2(0, i), 0);
  vec4 m1 = texelFetch(marks, ivec2(1, i), 0);
  vec4 m2 = texelFetch(marks, ivec2(2, i), 0);
  vec4 m3 = texelFetch(marks, ivec2(3, i), 0);
  vec4 m4 = texelFetch(marks, ivec2(4, i), 0);
  vec4 m5 = texelFetch(marks, ivec2(5, i), 0);
  vec4 box_ = m0;
#if INNER
  // Only a block that is straight along the screen, with no line round it, and that covers each dot inside wholly.
  bool whole = int(m1.w) == 0 && m4.w == 0.0 && m3.w >= 256.0 && m1.z == 0.0 && m2.y == 0.0 && m1.y != 0.0 && m2.z != 0.0;
  float e = m5.x - 0.5 / max(m5.y, 0.0001);
  float hu = (m4.x - m4.z + min(0.0, m4.z + e)) / abs(m1.y) - 0.01;
  float hv = (m4.y - m4.z + min(0.0, m4.z + e)) / abs(m2.z) - 0.01;
  vec2 mid = vec2(-m1.x / m1.y, -m2.x / m2.z) + 0.5;
  box_ = vec4(max(m0.xy, mid - vec2(hu, hv)), min(m0.zw, mid + vec2(hu, hv)));
  if (!whole || hu <= 0.0 || hv <= 0.0 || box_.z <= box_.x || box_.w <= box_.y) box_ = vec4(0.0);
#endif
  vec2 corner = vec2((gl_VertexID & 1) == 0 ? box_.x : box_.z, (gl_VertexID >> 1) == 0 ? box_.y : box_.w);
#if KIND == 1
  vec4 m6 = texelFetch(marks, ivec2(6, i), 0);
  f = vec3(m1.x + m4.x - 0.5 + (corner.x - 0.5) * m1.y, m2.x + m2.z * (corner.y - 0.5) + m4.y - 0.5, m3.x + m3.z * (corner.y - 0.5));
  a = vec4(m5.w, m6.x, m6.y, m6.z);
  b = vec4(m4.z, m4.w, m2.w, m3.w);
  c = vec4(m5.xy, 0.0, 0.0);
  l = vec3(m3.x, 0.0, m3.z);
#elif KIND == 2
  vec4 m6 = texelFetch(marks, ivec2(6, i), 0);
  // A drawing takes its dots at whole places, so it works out u and v itself: spread, they can come out just under a whole number.
  f = vec3(0.0);
  a = vec4(m1.x + m4.x, m1.y, m1.z, m5.w);
  b = vec4(m2.x + m4.y, m2.y, m2.z, m6.x);
  c = vec4(m6.y, m3.w, m2.w, 0.0);
  l = m3.xyz;
#else
  f = vec3(even(m1, corner), even(m2, corner), 0.0);
  l = m3.xyz;
  a = vec4(m4.x - m4.z, m4.y - m4.z, m4.z, m4.w);
  b = vec4(m5.x, m5.y, m2.w, m3.w);
#endif
  float order = i < split ? 0.95 - 0.4 * float(i) / 2048.0 : -0.55 - 0.4 * float(i - split) / 2048.0;
  gl_Position = vec4(corner.x / 512.0 - 1.0, 1.0 - corner.y / 384.0, order, 1.0);
}
