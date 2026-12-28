// The light in the dust, out of a small picture that the workshop works out. It adds light, and never takes any away.
precision mediump float;
in vec2 at;
uniform sampler2D color;
uniform float dust;
layout(location = 0) out vec4 dot_;
void main() { dot_ = vec4(texture(color, at * 0.5 + 0.5).rgb * dust, 1.0); }
