// A cartridge: the plastic of its form, or the letters on it. Its own dots are those of a cartridge 284 wide, with y up and z out of the screen.
// The eye is EYE dots in front of the screen, so a turned cartridge comes nearer on one side.
uniform highp vec4 place;
uniform highp mat3 turned;
uniform highp float order;
layout(location = 0) in highp vec3 point;
layout(location = 1) in vec3 normal;
layout(location = 2) in highp vec4 more;
layout(location = 3) in vec4 tint;
out highp vec3 at;
out vec3 n;
flat out highp vec4 extra;
out vec4 color_;
out highp vec3 eye;
// For a letter: where in its dots this point is.
out highp vec3 raw;
const float EYE = 1700.0;
void main() {
  vec3 p = turned * point * place.z;
  p.z += place.w;
  float w = (EYE - p.z) / EYE;
  at = point;
  n = turned * normal;
  raw = normal;
  extra = more;
  color_ = tint;
  eye = vec3(0.0, 0.0, EYE) - p;
  gl_Position = vec4((place.x / 512.0 - 1.0) * w + p.x / 512.0, (1.0 - place.y / 384.0) * w + p.y / 384.0, (order - p.z / 60000.0) * w, w);
}
