// The color is already as weak as it must be.
precision mediump float;
in highp vec2 at;
uniform sampler2D color;
layout(location = 0) out vec4 dot_;
void main() {
  dot_ = texture(color, at);
}
