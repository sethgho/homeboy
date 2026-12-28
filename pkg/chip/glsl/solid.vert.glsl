// Every solid thing. What changes slowly over a face is worked out at its points, and most numbers are half ones.
// ROOM is flat, so its light is counted as the wall sees it: the wall lies in x and y, and z goes away from it. The rest is counted in the room.
uniform highp mat4 see;
uniform highp mat4 stand;
uniform highp mat4 shade;
uniform highp vec3 eye;
uniform highp vec3 lamp;
layout(location = 0) in highp vec3 at;
layout(location = 1) in mediump vec3 normal;
layout(location = 2) in mediump vec4 tangent;
layout(location = 3) in highp vec2 uv;
out highp vec2 picture;
#ifndef DRY
flat out mediump vec3 up_;
#endif
#if defined(LAMP) || defined(AIR)
out mediump vec3 to;
#endif
#if !defined(DRY) || defined(AIR)
out mediump vec3 look;
#endif
#ifdef SHADOW
out highp vec4 shaded;
#endif
#ifdef ROOM
layout(location = 4) in highp vec2 place;
out highp vec2 map;
uniform mediump vec3 lampto;
flat out mediump vec3 beam;
flat out mediump vec3 along;
flat out mediump vec3 across;
#else
out mediump vec3 up;
out mediump vec3 along;
out mediump vec3 across;
out mediump vec3 light;
#ifdef MAN
layout(location = 4) in uvec4 bone;
layout(location = 5) in highp vec4 weight;
uniform highp vec4 bones[153];
uniform mediump vec3 six[6];
#else
layout(location = 4) in mediump vec4 arrives;
layout(location = 5) in mediump vec4 comes;
out mediump vec3 from;
#endif
#endif

void main() {
  highp vec4 p = vec4(at, 1.0);
  mediump vec3 n = normal, t = tangent.xyz;
#ifdef MAN
  highp vec4 a = vec4(0.0), b = vec4(0.0), c = vec4(0.0);
  for (int i = 0; i < 4; i++) {
    int k = int(bone[i]) * 3;
    a += bones[k] * weight[i]; b += bones[k + 1] * weight[i]; c += bones[k + 2] * weight[i];
  }
  p = vec4(dot(a, p), dot(b, p), dot(c, p), 1.0);
  n = vec3(dot(a.xyz, n), dot(b.xyz, n), dot(c.xyz, n));
  t = vec3(dot(a.xyz, t), dot(b.xyz, t), dot(c.xyz, t));
#endif
  highp vec4 w = stand * p;
  picture = uv;
  mediump vec3 z = normalize(mat3(stand) * n), x = mat3(stand) * t;
  x = normalize(x - z * dot(x, z));
  mediump vec3 y = cross(z, x) * tangent.w;
  along = x;
  across = y;
#ifndef DRY
  up_ = z;
#endif
  highp vec3 l = eye - w.xyz, m = lamp - w.xyz;
#ifdef ROOM
  map = place;
  l = vec3(dot(l, x), dot(l, y), dot(l, z));
  m = vec3(dot(m, x), dot(m, y), dot(m, z));
  beam = vec3(dot(lampto, x), dot(lampto, y), dot(lampto, z));
#else
  up = z;
#ifdef MAN
  mediump vec3 q = z * z;
  light = (z.x > 0.0 ? six[0] : six[1]) * q.x + (z.y > 0.0 ? six[2] : six[3]) * q.y + (z.z > 0.0 ? six[4] : six[5]) * q.z;
#else
  light = arrives.rgb;
  from = mat3(stand) * comes.xyz;
#endif
#endif
#if defined(LAMP) || defined(AIR)
  to = m;
#endif
#if !defined(DRY) || defined(AIR)
  look = l;
#endif
#ifdef SHADOW
  shaded = shade * vec4(w.xyz + z * 0.015, 1.0);
  shaded.xyz = shaded.xyz * 0.5 + 0.5 * shaded.w;
#endif
  gl_Position = see * w;
}
