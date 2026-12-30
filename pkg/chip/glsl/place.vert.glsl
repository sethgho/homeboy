// A house that the game made itself, and all that stands in it. Its light is a map seen from above, so it lies right on whatever stands wherever.
// WALL is a piece of the house, THING a set and MAN a body. LAMP has the lamp with its shadow, and SUN has the sun in its place.
uniform highp mat4 see;
uniform highp mat4 stand;
uniform highp mat4 shade;
uniform highp mat4 rest;
uniform highp vec3 eye;
uniform highp vec3 lamp;
uniform highp vec2 ground;
// The last of the three is the weak light that the lamp gives to all sides.
uniform highp vec4 sparks[6];
uniform mediump sampler2D side;
layout(location = 0) in highp vec3 at;
layout(location = 1) in mediump vec4 normal;
layout(location = 2) in mediump vec4 tangent;
layout(location = 3) in highp vec2 uv;
#ifdef MAN
layout(location = 4) in uvec4 bone;
layout(location = 5) in highp vec4 weight;
uniform highp vec4 bones[153];
#endif
out highp vec2 picture;
out highp vec2 plan;
out mediump vec4 look;
out mediump vec4 small;
out mediump vec3 toward;
#ifdef WALL
flat out mediump vec3 along;
flat out mediump vec3 across;
flat out mediump vec3 up;
#else
out mediump vec3 along;
out mediump vec3 across;
out mediump vec3 up;
#endif
#ifdef LAMP
out mediump vec3 to;
out highp vec4 shaded;
#endif
#ifdef SUN
out highp vec3 shaded;
out highp vec3 rests;
#endif

void main() {
  highp vec4 p = vec4(at, 1.0);
  mediump vec3 n = normal.xyz, t = tangent.xyz;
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
#ifdef WALL
  highp vec4 w = p;
  mediump vec3 z = n, x = t;
  small.w = normal.w * 2.0;
#else
  highp vec4 w = stand * p;
  mediump vec3 z = normalize(mat3(stand) * n), x = mat3(stand) * t;
  x = normalize(x - z * dot(x, z));
  small.w = 1.0;
#endif
  picture = uv;
  along = x;
  across = cross(z, x) * tangent.w;
  up = z;
  // A little away from the surface: the light of a wall is the one before it.
#ifdef WALL
  plan = (w.xz + z.xz * 0.14) * ground;
#else
  plan = (w.xz + z.xz * 0.25) * ground;
#endif
  look = vec4(eye - w.xyz, w.y);
  // From where the light comes that stands still: how far it is on the map, and how high. It changes slowly, so once for each corner is enough.
#ifdef SUN
  // In the open that light is the sky.
  toward = vec3(0.0, 1.0, 0.0);
#else
  highp vec4 s4 = textureLod(side, plan, 0.0);
  highp vec2 g = s4.xy * 2.0 - 1.0;
  highp float m = length(g) + 0.004;
  g /= 1.03 - min(m, 0.97);
  toward = vec3(g.x, s4.z * 3.2 - w.y, g.y);
#endif
  mediump vec3 sum = vec3(0.0);
  for (int i = 0; i < 3; i++) {
    highp vec3 s = sparks[i * 2].xyz - w.xyz;
    mediump float far = length(s) * sparks[i * 2].w;
    mediump float k = max(1.0 - far, 0.0);
    sum += sparks[i * 2 + 1].rgb * (k * k * max(0.45 + 0.55 * dot(z, s / max(length(s), 0.05)), 0.0));
  }
  small.rgb = sum;
#ifdef LAMP
  to = lamp - w.xyz;
  shaded = shade * vec4(w.xyz + z * 0.02, 1.0);
  shaded.xyz = shaded.xyz * 0.5 + 0.5 * shaded.w;
#endif
#ifdef SUN
  shaded = (shade * vec4(w.xyz + z * 0.03, 1.0)).xyz * 0.5 + 0.5;
  rests = (rest * vec4(w.xyz + z * 0.09, 1.0)).xyz * 0.5 + 0.5;
#endif
  gl_Position = see * w;
}
