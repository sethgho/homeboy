// Soft spots in the air: flames, sparks, rain, drops.
uniform highp mat4 see;
layout(location = 0) in highp vec3 at;
layout(location = 1) in mediump vec2 way;
layout(location = 2) in mediump vec4 color;
out mediump vec2 spot;
out mediump vec4 light;
void main() { spot = way; light = color; gl_Position = see * vec4(at, 1.0); }
