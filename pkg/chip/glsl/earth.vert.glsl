// The ground under a field: one flat face. It goes on past the field as far as one sees, `much.z`, and there it is as the edge of the field is.
// All that goes in a straight line over a flat face is worked out here, and not for each dot.
uniform highp mat4 see;
uniform highp vec4 corner;
uniform highp vec4 much;
uniform highp vec2 cells;
out highp vec2 p;
out highp vec3 look_;
out highp vec2 cell_;
#ifdef SUN
out highp vec3 a_;
out highp vec3 b_;
#endif
void main() {
  p = vec2(gl_VertexID & 1, gl_VertexID >> 1) * (much.xy + much.z * 2.0) - much.z;
  highp vec3 w = vec3(corner.x + p.x, corner.y, corner.z - p.y);
  look_ = w - eye;
  cell_ = p / (corner.w * cells);
#ifdef SUN
  a_ = (shade * vec4(w, 1.0)).xyz * 0.5 + 0.5;
  b_ = (rest * vec4(w, 1.0)).xyz * 0.5 + 0.5;
#endif
  gl_Position = see * vec4(w, 1.0);
}
