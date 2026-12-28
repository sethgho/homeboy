// One face over all of the panel. The picture lies in the lower left part of its place, and `cone` says how much of it that is.
uniform highp vec2 cone;
out highp vec2 at;
void main() { vec2 p = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) * 2.0; at = p * cone; gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }
