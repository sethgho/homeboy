// The edge is worked out for each dot, so it is as smooth as that of the letters. The shapes are those of scene.Bit.
precision mediump float;
in highp vec2 on_;
flat in highp vec3 size_;
flat in mediump vec4 color_;
layout(location = 0) out vec4 dot_;
void main() {
  highp float u = on_.x / size_.x, v = abs(on_.y), shape = size_.z;
  if (shape > 2.5) {
    // Light: it hides nothing.
    highp float r = clamp(1.0 - length(vec2(u, v / size_.y)), 0.0, 1.0);
    dot_ = vec4(color_.rgb * (r * r * color_.a), 0.0);
    return;
  }
  highp float wide = shape < 0.5 ? 0.5 - 0.5 * u : shape < 1.5 ? 1.0 - u * u : sqrt(max(1.0 - u * u, 0.0));
  highp float cover = clamp(size_.y * wide - v + 0.5, 0.0, 1.0) * clamp(size_.x - abs(on_.x) + 0.5, 0.0, 1.0) * color_.a;
  dot_ = vec4(color_.rgb * cover, cover);
}
