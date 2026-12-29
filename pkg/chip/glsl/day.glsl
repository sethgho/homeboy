// What a field, its ground and the small things in the air share: the sun or the lamp, the haze and the film. Without SUN the lamp is there, and it is off when its color is 0.
uniform highp mat4 shade;
uniform highp mat4 rest;
uniform highp vec3 eye;
uniform highp vec3 lamp;
uniform mediump vec3 lampto;
uniform mediump vec3 lampcolor;
uniform mediump vec2 cone;
uniform mediump vec4 haze;
uniform mediump vec4 glows;
uniform mediump float stays;
uniform highp vec2 ground;
// The large spots and the wind round the eye, from air.frag.glsl: which place of the field its middle is, and 1 over its side.
uniform highp sampler2D air;
uniform highp vec3 airy;
uniform highp vec4 sparks[6];
uniform mediump sampler2D light9;
uniform highp sampler2DShadow dark;
uniform highp sampler2DShadow still;

mediump vec3 film(mediump vec3 x) {
  x = min(x, 25.0);
  return (x * (4.4 * x + 0.36)) / (x * (4.4 * x + 1.45) + 0.07);
}
#ifdef SUN
// How much of the sun comes to a place, by its places in the two pictures of the shadow.
mediump float lit_at(highp vec3 a, highp vec3 b) {
  highp vec2 c = abs(a.xy - 0.5), d = abs(b.xy - 0.5);
  mediump float s = max(c.x, c.y) > 0.49 ? 1.0 : textureLod(dark, a, 0.0);
  return max(d.x, d.y) > 0.49 ? s : s * textureLod(still, b, 0.0);
}
#endif
// How much of the sun or the lamp comes to a place, before the surface turns away from it.
mediump float lit(highp vec3 w) {
#ifdef SUN
  return lit_at((shade * vec4(w, 1.0)).xyz * 0.5 + 0.5, (rest * vec4(w, 1.0)).xyz * 0.5 + 0.5);
#else
  highp vec3 to = lamp - w;
  highp float far = length(to);
  mediump float s = clamp((dot(to, -lampto) / far - cone.x) * cone.y, 0.0, 1.0);
  if (s == 0.0) return 0.0;
  highp vec4 a = shade * vec4(w, 1.0);
  a.xyz = a.xyz * 0.5 + 0.5 * a.w;
  return s * s * textureProjLod(dark, a, 0.0) * max(1.0 - 0.1 * far, 0.0) / max(far * far, 0.05);
#endif
}
// The way that the light goes.
mediump vec3 goes(highp vec3 w) {
#ifdef SUN
  return lampto;
#else
  return normalize(w - lamp);
#endif
}
// The haze on the way to the eye. `look` goes from the eye to the place and is one long.
mediump vec3 hazed(mediump vec3 c, mediump vec3 look, highp float far) {
  mediump float lost = min(far * haze.w, 0.9);
#ifdef SUN
  mediump float k = max(dot(look, -lampto), 0.0);
  k *= k;
  return (film(c * (1.0 - lost)) + mix(haze.rgb, glows.rgb, k * k * glows.w) * lost) * stays;
#else
  return (film(c * (1.0 - lost)) + haze.rgb * lost) * stays;
#endif
}
// The two small lights.
mediump vec3 near_by(highp vec3 w) {
  mediump vec3 sum = vec3(0.0);
  if (sparks[0].w > 999.0) return sum;
  for (int i = 0; i < 2; i++) {
    mediump float k = max(1.0 - length(sparks[i * 2].xyz - w) * sparks[i * 2].w, 0.0);
    sum += sparks[i * 2 + 1].rgb * (k * k * 0.7);
  }
  return sum;
}
// The large spots of the field at a place of it, and the wind there.
mediump vec2 aired(highp vec2 p) { return textureLod(air, (p - airy.xy) * airy.z + 0.5, 0.0).xy; }
