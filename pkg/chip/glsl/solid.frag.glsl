// The light on every solid thing. Half numbers are twice as quick on this chip, so only places in a picture are full ones.
// DRY is a wall with no shine and no mirror, and DULL has no shine of the lamp, only a mirror. What is not defined costs nothing.
precision mediump float;
precision mediump sampler2DShadow;
in highp vec2 picture;
uniform sampler2D color;
uniform sampler2D relief;
uniform vec3 lampcolor;
uniform vec2 cone;
#ifdef AIR
uniform float dust;
#endif
layout(location = 0) out vec4 dot_;
#if defined(LAMP) || defined(AIR)
in vec3 to;
#endif
#if !defined(DRY) || defined(AIR)
in vec3 look;
#endif
#ifdef SHADOW
in highp vec4 shaded;
uniform sampler2DShadow dark;
#endif
#ifdef ROOM
in highp vec2 map;
uniform sampler2D light9;
uniform sampler2D side;
flat in vec3 beam;
flat in vec3 along;
flat in vec3 across;
#else
uniform vec3 lampto;
#define beam lampto
in vec3 up;
in vec3 along;
in vec3 across;
in vec3 light;
#ifndef MAN
in vec3 from;
#endif
uniform float glow;
#endif
#if defined(ROOM) && defined(SHOWN)
uniform float glow;
#endif
#if defined(MIRROR) && !defined(DRY)
uniform samplerCube world;
flat in vec3 up_;
#endif

// From light to the numbers of the screen, with the bend of the panel in it.
vec3 film(vec3 x) {
  x = min(x, 25.0);
  return (x * (4.4 * x + 0.36)) / (x * (4.4 * x + 1.45) + 0.07);
}
#ifdef AIR
// The turn whose tangent is x, near enough.
float turn(float x) { float a = abs(x), i = a > 1.0 ? 1.0 / a : a, r = i * (1.055 - 0.268 * i); r = a > 1.0 ? 1.5708 - r : r; return x < 0.0 ? -r : r; }
#endif

void main() {
#ifdef SHOWN
  // A surface that gives light with its own picture, as a screen or a sign: -glow is how strong. Under -9000 it shows its picture as it is.
  if (glow < -9000.0) { dot_ = vec4(pow(texture(color, picture).rgb, vec3(1.0 / 2.2)), 1.0); return; }
  dot_ = vec4(film(texture(color, picture).rgb * -glow), 1.0); return;
#endif
#ifndef ROOM
  if (glow > 0.0) { dot_ = vec4(film(vec3(1.0, 0.80, 0.52) * glow), 1.0); return; }
#endif
  vec4 a = texture(color, picture);
  vec3 base = a.rgb;
  float metal = a.a, rough = 0.8, open = 1.0;
#ifdef RELIEF
  vec4 b = texture(relief, picture);
  rough = b.z; open = b.w;
  vec2 r = b.xy * 2.0 - 1.0;
#else
  vec2 r = vec2(0.0);
#endif
#ifdef ROOM
  vec3 e = texture(light9, map).rgb;
#if defined(RELIEF) || !defined(DRY)
  vec4 way = texture(side, map);
#endif
#ifndef DRY
  float wet = clamp(way.a * 1.9 - open * 0.25 - 0.2, 0.0, 1.0);
  r *= 1.0 - wet * 0.92;
  rough = mix(rough, 0.07, wet);
  base *= 1.0 - wet * 0.55;
#endif
  vec3 n = vec3(r, 1.0 - 0.5 * dot(r, r));
#ifdef RELIEF
  way.xyz = way.xyz * 2.0 - 1.0;
  e *= clamp(0.45 + 0.55 * dot(n, way.xyz) / max(way.z, 0.2), 0.3, 2.0);
#endif
#else
  vec3 e = light;
  vec3 n = normalize(along * r.x + across * r.y + up * (1.0 - 0.5 * dot(r, r)));
#if defined(RELIEF) && !defined(MAN)
  e *= clamp(1.0 + 0.8 * (dot(n, from) - dot(up, from)), 0.3, 2.0);
#endif
#endif
#ifndef DRY
  vec3 own = mix(vec3(0.04), base, metal);
  vec3 l = normalize(look);
#endif
  base *= (1.0 - metal) * 0.3183;
  vec3 sum = base * e * open;
#ifdef LAMP
  float nearless = inversesqrt(dot(to, to));
  vec3 t = to * nearless;
  float k = clamp((dot(-t, beam) - cone.y) / (cone.x - cone.y), 0.0, 1.0);
  k *= k * max(dot(n, t), 0.0) * nearless * nearless;
#ifdef SHADOW
  k *= textureProjLod(dark, shaded, 0.0);
#endif
#if defined(DRY) || defined(DULL)
  sum += lampcolor * k * base;
#else
  vec3 half_ = normalize(t + l);
  vec3 off = cross(n, half_);
  float al = rough * rough + 0.01, nh = dot(n, half_) * al, d = al / (dot(off, off) + nh * nh);
  sum += lampcolor * k * (base + own * min(d * d * (rough * 0.08 + 0.08), 40.0));
#endif
#endif
#if defined(MIRROR) && !defined(DRY)
  vec3 back = reflect(-l, n);
#ifdef ROOM
  back = along * back.x + across * back.y + up_ * back.z;
#endif
  float less = 1.0 - max(dot(n, l), 0.0); less *= less; less *= less;
  sum += textureLod(world, back, rough * 5.0).rgb * (own + (1.0 - rough) * 0.8 * less) * open;
#endif
#ifdef AIR
  // Dust: the light of the lamp that it sends to the eye on the way. `to - look` goes from the eye to the lamp, and `along2` is how far the way goes before it is nearest to it.
  float far = length(look);
  vec3 go = look / far, q = to - look;
  float along2 = -dot(go, q);
  vec3 side2 = -go * along2 - q;
  float thin = inversesqrt(max(dot(side2, side2), 0.01));
  float in_ = (turn((far - along2) * thin) + turn(along2 * thin)) * thin;
  float under = clamp(dot(-go * clamp(along2, 0.0, far) - q, beam) * thin * 1.1 + 0.15, 0.0, 1.0);
  sum = sum * (1.0 - far * 0.028) + lampcolor * (dust * in_ * 0.0019 * (0.08 + 0.92 * under)) + vec3(0.0015, 0.0022, 0.003) * far;
#endif
#ifdef HAZE
  // Only how far it is. The light in the air round the lamp is one see-through face: halo.*.glsl.
  float deep = 1.0 / gl_FragCoord.w;
  sum = sum * (1.0 - deep * 0.035) + vec3(0.0034, 0.0032, 0.0030) * deep;
#endif
  highp float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  dot_ = vec4(film(sum) + (grain - 0.5) * 0.016, 1.0);
}
