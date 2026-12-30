// Cut grass, petals, seeds and sparks: 512 of them in one draw. Each one is two triangles at most, and it is lit from both sides.
uniform highp mat4 see;
layout(location = 0) in highp vec4 at;
layout(location = 1) in highp vec4 along;
layout(location = 2) in highp vec4 color;
out mediump vec3 color_;
void main() {
  // The corners go round: the foot, the right side, the end, the left side.
  int k = gl_VertexID == 0 || gl_VertexID == 3 ? 0 : gl_VertexID == 1 ? 1 : gl_VertexID == 2 || gl_VertexID == 4 ? 2 : 3;
  highp vec3 look = at.xyz - eye;
  highp float far = length(look), shape = color.w;
  mediump vec3 l = look / far, to = goes(at.xyz);
  highp vec3 b;
  mediump float turned = 0.7;
  if (shape > 1.5) {
    // It looks at the eye.
    highp vec3 x = normalize(cross(l, vec3(0.0, 1.0, 0.0)) + vec3(0.0001)), y = cross(x, l);
    b = (k == 0 ? -y : k == 1 ? x : k == 2 ? y : -x) * at.w;
  } else {
    highp vec3 z = normalize(along.xyz + vec3(0.00001)), x = normalize(cross(z, abs(z.y) > 0.9 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0))), y = cross(x, z);
    highp vec3 side = (x * cos(along.w) + y * sin(along.w)) * at.w;
    turned = 0.35 + 0.65 * abs(dot(cross(z, side / max(at.w, 0.0001)), to));
    if (shape < 0.5) b = k == 0 ? -along.xyz - side : k == 1 ? side - along.xyz : k == 2 ? along.xyz : -along.xyz - side;
    else b = k == 0 ? -along.xyz : k == 1 ? side : k == 2 ? along.xyz : -side;
  }
  gl_Position = see * vec4(at.xyz + b, 1.0);
  mediump vec3 sum = color.rgb;
  if (shape < 2.5) {
    mediump vec4 sky = textureLod(light9, at.xz * ground, 0.0);
    mediump float against = max(dot(l, -to), 0.0);
    sum *= sky.rgb * 0.8 + near_by(at.xyz) + lampcolor * (lit(at.xyz) * (turned + against * against * 0.8));
  }
  color_ = hazed(sum, l, far);
}
