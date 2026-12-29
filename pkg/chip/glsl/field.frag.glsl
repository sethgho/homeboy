precision mediump float;
in vec3 color_;
layout(location = 0) out vec4 dot_;
void main() { dot_ = vec4(color_, 1.0); }
