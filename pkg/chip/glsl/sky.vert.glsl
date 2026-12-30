// What is behind all things: one face over the whole picture. `turned` has the right, the upper and the far side of the eye.
uniform highp mat3 turned;
uniform highp vec2 cone;
out highp vec3 way;
void main() {
  highp vec2 a = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  way = turned * vec3(a * cone, 1.0);
  gl_Position = vec4(a, 0.99999, 1.0);
}
