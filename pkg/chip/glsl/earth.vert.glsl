// The ground under a field: one flat face. It goes on past the field as far as one sees, `much.z`, and there it is as the edge of the field is.
uniform highp mat4 see;
uniform highp vec4 corner;
uniform highp vec4 much;
out highp vec2 p;
void main() {
  p = vec2(gl_VertexID & 1, gl_VertexID >> 1) * (much.xy + much.z * 2.0) - much.z;
  gl_Position = see * vec4(corner.x + p.x, corner.y, corner.z - p.y, 1.0);
}
