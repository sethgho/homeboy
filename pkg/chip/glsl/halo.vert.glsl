// The dust that the lamp shines on: one face that always looks at the eye, and that turns with the lamp.
uniform highp mat4 see;
uniform highp vec3 middle;
uniform highp vec3 right;
uniform highp vec3 down;
out mediump vec2 at;
void main() {
  at = vec2(float(gl_VertexID & 1) * 2.0 - 1.0, float(gl_VertexID >> 1) * 1.3 - 0.3);
  gl_Position = see * vec4(middle + right * at.x + down * at.y, 1.0);
}
