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
// Where the band of a gust is along the wind, 1 over how wide it is, and how strong.
uniform highp vec3 blow;
uniform highp vec4 sparks[6];
uniform mediump sampler2D light9;
uniform highp sampler2DShadow dark;
uniform highp sampler2DShadow still;

mediump vec3 film(mediump vec3 x) {
  x = min(x, 25.0);
  return (x * (4.4 * x + 0.36)) / (x * (4.4 * x + 1.45) + 0.07);
}
// How much of the sun or the lamp comes to a place, before the surface turns away from it.
mediump float lit(highp vec3 w) {
#ifdef SUN
  highp vec3 a = (shade * vec4(w, 1.0)).xyz * 0.5 + 0.5, b = (rest * vec4(w, 1.0)).xyz * 0.5 + 0.5;
  highp vec2 c = abs(a.xy - 0.5), d = abs(b.xy - 0.5);
  mediump float s = max(c.x, c.y) > 0.49 ? 1.0 : textureLod(dark, a, 0.0);
  return max(d.x, d.y) > 0.49 ? s : s * textureLod(still, b, 0.0);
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
// Large soft spots, so that no field is one flat color.
mediump float spots(highp vec2 p) {
  return 0.5 + 0.25 * sin(p.x * 0.83 + 1.7 * sin(p.y * 0.61)) + 0.25 * sin(p.y * 1.13 + 1.3 * sin(p.x * 0.47 + 2.0));
}
// The wind at a place: long waves that run over the field. pkg/scene/day.blood has the same for the rules.
mediump float gust(highp vec2 p, highp vec2 way, highp float time) {
  highp float a = dot(p, way), b = dot(p, vec2(-way.y, way.x));
  highp float off = (a - blow.x) * blow.y;
  off *= off;
  return 0.55 + 0.45 * sin(a * 0.55 - time * 2.1 + 1.4 * sin(b * 0.31 + time * 0.4)) + 0.18 * sin(a * 2.3 - time * 5.3 + b) + blow.z / (1.0 + off * off);
}
