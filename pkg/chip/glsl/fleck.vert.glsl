// Small things in front of the flat ones, in dots of the panel.
layout(location = 0) in highp vec4 at;
layout(location = 1) in highp vec4 how;
layout(location = 2) in mediump vec4 color;
out highp vec2 on_;
flat out highp vec3 size_;
flat out mediump vec4 color_;
void main() {
  highp float far = length(at.zw);
  highp vec2 along = far > 0.01 ? at.zw / far : vec2(1.0, 0.0);
  size_ = vec3(max(far, 0.5), how.x, how.y);
  // One dot more to each side, for the soft edge.
  on_ = vec2((gl_VertexID & 1) == 0 ? -1.0 : 1.0, (gl_VertexID & 2) == 0 ? -1.0 : 1.0) * (size_.xy + 1.0);
  color_ = color;
  highp vec2 p = at.xy + along * on_.x + vec2(-along.y, along.x) * on_.y;
  gl_Position = vec4(p.x / 512.0 - 1.0, 1.0 - p.y / 384.0, 0.0, 1.0);
}
