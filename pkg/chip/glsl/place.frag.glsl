// The light in a house that the game made. The map from above says how much light comes to a place, from which side and from how high, so that a candle lies on the relief of the wall behind it.
// SHINE has the glint of that light: floors, things and bodies. COVER is a stain that lies on something. SHOWS shines by itself.
precision mediump float;
precision mediump sampler2DShadow;
in highp vec2 picture;
in highp vec2 plan;
in vec4 look;
in vec4 small;
in vec3 toward;
#ifdef WALL
flat in vec3 along;
flat in vec3 across;
flat in vec3 up;
#else
in vec3 along;
in vec3 across;
in vec3 up;
#endif
uniform sampler2D color;
uniform sampler2D relief;
uniform sampler2D light9;
uniform vec4 sight;
uniform float glow;
uniform float stays;
// The color that far things go into, and how much of it one metre has.
uniform vec4 haze;
uniform vec3 lampcolor;
uniform vec2 cone;
uniform vec3 lampto;
#ifdef LAMP
in vec3 to;
in highp vec4 shaded;
uniform sampler2DShadow dark;
#endif
#ifdef SUN
in highp vec3 shaded;
in highp vec3 rests;
uniform sampler2DShadow dark;
uniform sampler2DShadow still;
uniform vec4 glows;
#endif
layout(location = 0) out vec4 dot_;

// From light to the numbers of the screen, with the bend of the panel in it.
vec3 film(vec3 x) {
  x = min(x, 25.0);
  return (x * (4.4 * x + 0.36)) / (x * (4.4 * x + 1.45) + 0.07);
}

#if defined(SHINE) || defined(LAMP) || defined(SUN)
float glint(vec3 n, vec3 h, float rough) {
  vec3 off = cross(n, h);
  float al = rough * rough + 0.015, nh = dot(n, h) * al, d = al / (dot(off, off) + nh * nh);
  return min(d * d * (rough * 0.08 + 0.08), 24.0);
}
#endif

void main() {
  vec4 a = texture(color, picture);
  float long2 = dot(look.xyz, look.xyz), near = inversesqrt(long2), far = long2 * near;
  // How near it is goes into the fourth number of the picture, which nobody needs: 1 at one metre, less by the same for each doubling, and 0 is the sky. So a step of a sixth of the way is the same step near by and far away. The last step draws its lines from it, and no depth goes into memory.
  // In `mediump` the driver of a PC (llvmpipe, Mesa 25.2) falls down on this logarithm.
  highp float away = max(far, 1.0);
  float here = clamp(1.0 - log2(away) * 0.125, 0.0, 1.0);
#ifdef SHOWS
  dot_ = vec4(film(a.rgb * (glow * small.w * max(1.0 - far * haze.w * 0.667, 0.0))) * stays, here);
#else
  vec4 b = texture(relief, picture);
  vec2 r = b.xy * 2.0 - 1.0;
  vec3 n = along * r.x + across * r.y + up * (1.0 - 0.5 * dot(r, r));
#ifndef WALL
  n = normalize(n);
#endif
  vec3 l = look.xyz * near;
#ifdef COVER
  float metal = 0.0;
#else
  float metal = a.a;
#endif
  // Metal shows what is round it. There is no picture of that here, so some of the light stays on it.
  vec3 base = a.rgb * ((1.0 - 0.6 * metal) * small.w);
  vec4 w = texture(light9, plan);
  // The map has the light at the height of the flame. Higher or lower it is farther away.
#ifdef SUN
  vec3 t = toward, c = w.rgb * (0.6 + 0.4 * n.y);
#else
  float flat_ = dot(toward.xz, toward.xz), e2 = flat_ + toward.y * toward.y + 0.12;
  vec3 t = toward * inversesqrt(e2), c = w.rgb * ((flat_ + 0.5) / (e2 + 0.4));
#endif
  float k = max(dot(n, t), 0.0);
  // What lies low is in the shadow of what stands there.
#ifdef SUN
  float open = b.w * mix(w.a, 1.0, clamp(look.w * 1.6 - 0.3, 0.0, 1.0));
#else
  float open = b.w * mix(w.a, 1.0, clamp(look.w * 1.6 - 0.3, 0.0, 1.0)) * (1.0 - 0.4 * clamp(look.w * 2.0 - 5.6, 0.0, 0.8));
#endif
  float own = max(1.0 - far * sight.w, 0.0);
  // `glow` is below 0 for a set with less light than 1, and no light is less than none.
  own = max(own * own * (0.3 + 0.7 * max(dot(n, l), 0.0)) + 0.055 + glow, 0.0);
  vec3 sum = base * (c * (k + 0.22) + sight.rgb * own + small.rgb) * open;
#ifdef SHINE
  vec3 mirror = mix(vec3(0.04), a.rgb, metal);
#if defined(LAMP) || defined(SUN)
  // In the light of the lamp nobody sees the glint of one's own eyes.
  sum += c * mirror * (k * glint(n, normalize(t + l), b.z) * open);
#else
  sum += (c * (k * glint(n, normalize(t + l), b.z)) + sight.rgb * (own * 0.12 * glint(n, l, b.z))) * mirror * open;
#endif
#endif
#ifdef LAMP
  // `cone` is where it is out, and 1 over how wide its edge is.
  float to2 = dot(to, to), nearless = inversesqrt(to2);
  vec3 q = to * nearless;
  float s = clamp((dot(-q, lampto) - cone.x) * cone.y, 0.0, 1.0);
  s *= s * textureProjLod(dark, shaded, 0.0) * max(dot(n, q), 0.0) * nearless * nearless * max(1.0 - 0.1 * to2 * nearless, 0.0);
#ifdef SHINE
  sum += lampcolor * (s * (base + mirror * glint(n, normalize(q + l), b.z)));
#else
  sum += lampcolor * (s * base);
#endif
#endif
  float lost = min(far * haze.w, 0.9);
  vec3 mist = haze.rgb;
#ifdef SUN
  // `lampto` is the way that its light goes, and `cone.x` how much of it runs along an edge.
  float against = max(dot(l, lampto), 0.0), s = max(dot(n, -lampto), 0.0);
  highp vec2 q = abs(shaded.xy - 0.5), q2 = abs(rests.xy - 0.5);
  float sees = max(q.x, q.y) > 0.49 ? 1.0 : textureLod(dark, shaded, 0.0);
  if (max(q2.x, q2.y) < 0.49) sees *= textureLod(still, rests, 0.0);
  sum += lampcolor * (s * sees * base);
#ifdef SHINE
  // Straight before the sun the middle of both ways is nowhere, but such a side has no light from it.
  if (s > 0.0) sum += lampcolor * mirror * (s * sees * glint(n, normalize(l - lampto), b.z));
#endif
  float rim = 1.0 - max(dot(n, l), 0.0);
  rim *= rim * rim;
  sum += lampcolor * (rim * cone.x * (0.25 + against) * (0.35 + 0.65 * sees)) * (0.3 + base);
  against *= against;
  mist = mix(mist, glows.rgb, against * against * glows.w);
#endif
  sum *= 1.0 - lost;
  highp float grain = fract(dot(gl_FragCoord.xy, vec2(0.75487766, 0.56984029)));
  vec3 seen = (film(sum) + mist * lost) * stays + (grain - 0.5) * 0.008;
#ifdef COVER
  // Where one sees through it there is nothing, also for what is in the air behind it. This comes after the last look at a picture: before it, the dots beside a hole would not know how fine a picture to take.
  if (a.a < 0.012) discard;
  dot_ = vec4(seen * a.a, a.a);
#else
  dot_ = vec4(seen, here);
#endif
#endif
}
