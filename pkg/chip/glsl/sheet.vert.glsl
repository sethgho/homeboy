// The flat things: one strip for each band of 8 lines, only as wide as what is in it.
uniform highp vec4 spans[48];
out highp vec2 at;
void main() {
  vec4 two = spans[gl_InstanceID >> 1];
  vec2 span = (gl_InstanceID & 1) == 0 ? two.xy : two.zw;
  at = vec2((gl_VertexID & 1) == 0 ? span.x : span.y, float(gl_InstanceID + (gl_VertexID >> 1)) / 96.0);
  gl_Position = vec4(at.x * 2.0 - 1.0, 1.0 - at.y * 2.0, 0.0, 1.0);
}
