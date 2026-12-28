// The front of a cartridge, one time into two pictures: a face over all of each picture, and q is the own dots of a cartridge 284 wide there, with y up.
out highp vec2 q;
void main() {
  vec2 corner = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1));
  q = vec2(-142.0 + 284.0 * corner.x, 117.0 - 234.0 * corner.y);
  gl_Position = vec4(corner.x * 2.0 - 1.0, corner.y * 2.0 - 1.0, 0.0, 1.0);
}
