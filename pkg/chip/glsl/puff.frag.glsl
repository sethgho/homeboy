// Brightest in the middle, and nothing at its edge. The fourth number is how much it hides.
precision mediump float;
in vec2 spot;
in vec4 light;
layout(location = 0) out vec4 dot_;
void main() { float k = max(1.0 - dot(spot, spot), 0.0); dot_ = light * (k * k); }
