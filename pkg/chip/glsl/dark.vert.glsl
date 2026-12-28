// What the lamp sees: only how far it is.
uniform highp mat4 shade;
uniform highp mat4 stand;
layout(location = 0) in highp vec3 at;
#ifdef MAN
#ifdef FLOATS
layout(location = 4) in highp vec4 bone;
#else
layout(location = 4) in uvec4 bone;
#endif
layout(location = 5) in highp vec4 weight;
uniform highp vec4 bones[153];
#endif
void main() {
  highp vec4 p = vec4(at, 1.0);
#ifdef MAN
  highp vec4 a = vec4(0.0), b = vec4(0.0), c = vec4(0.0);
#if defined(SPELLED)
  // The same with no loop: each bone by its name.
  highp ivec4 k = ivec4(bone) * 3;
  a = bones[k.x] * weight.x + bones[k.y] * weight.y + bones[k.z] * weight.z + bones[k.w] * weight.w;
  b = bones[k.x + 1] * weight.x + bones[k.y + 1] * weight.y + bones[k.z + 1] * weight.z + bones[k.w + 1] * weight.w;
  c = bones[k.x + 2] * weight.x + bones[k.y + 2] * weight.y + bones[k.z + 2] * weight.z + bones[k.w + 2] * weight.w;
#else
  for (int i = 0; i < 4; i++) {
    int k = int(bone[i]) * 3;
    a += bones[k] * weight[i]; b += bones[k + 1] * weight[i]; c += bones[k + 2] * weight[i];
  }
#endif
  p = vec4(dot(a, p), dot(b, p), dot(c, p), 1.0);
#endif
  gl_Position = shade * (stand * p);
}
