/** The calls of OpenGL ES 3 that pkg/chip/driver.blood names, on the WebGL 2 of a page. A program names a thing of the chip by a number, and WebGL gives an object, so this keeps both. */
type Num = number | bigint;
type Call = (...given: Num[]) => Num | void;

const FRAME = 0x8d40;
const STORE = 0x8d41;

/** What WebGL makes, by its number. 0 is nothing, and WebGL calls that null. */
class Things<T extends object> {
  private readonly all: (T | null)[] = [null];
  constructor(private readonly make: () => T | null) {}
  add(): number { const one = this.make(); if (one === null) throw new Error("the browser has no more room on its chip"); return this.all.push(one) - 1; }
  get(at: Num | undefined): T | null { return this.all[Number(at)] ?? null; }
  drop(at: number): T | null { const one = this.get(at); this.all[at] = null; return one; }
}

/** A frame with smooth edges whose dots go into a picture when the chip leaves it. The driver of the handheld does that by itself, and WebGL wants to be told. */
type Smooth = { frame: WebGLFramebuffer; into: WebGLFramebuffer; wide: number; high: number };

/** `memory` is that of the program that calls. */
export function callsOf(gl: WebGL2RenderingContext, memory: () => ArrayBuffer): Record<string, Call> {
  const buffers = new Things(() => gl.createBuffer());
  const pictures = new Things(() => gl.createTexture());
  const frames = new Things(() => gl.createFramebuffer());
  const stores = new Things(() => gl.createRenderbuffer());
  const lists = new Things(() => gl.createVertexArray());
  const programs = new Things(() => gl.createProgram());
  const placed: (WebGLUniformLocation | null)[] = [];
  const shaders: (WebGLShader | null)[] = [null];
  const smooth: Smooth[] = [];
  let bound: WebGLFramebuffer | null = null;
  let store: WebGLRenderbuffer | null = null;
  /** GL_UNPACK_ROW_LENGTH. */
  let line = 0;

  const bytes = (at: Num, size: Num): Uint8Array<ArrayBuffer> => new Uint8Array(memory(), Number(at) >>> 0, Number(size));
  const ints = (at: Num, many: Num): Int32Array<ArrayBuffer> => new Int32Array(memory(), Number(at) >>> 0, Number(many));
  const words = (at: Num, many: Num): Uint32Array<ArrayBuffer> => new Uint32Array(memory(), Number(at) >>> 0, Number(many));
  const floats = (at: Num, many: Num): Float32Array<ArrayBuffer> => new Float32Array(memory(), Number(at) >>> 0, Number(many));
  const text = (at: Num): string => { const all = new Uint8Array(memory(), Number(at) >>> 0); return new TextDecoder().decode(all.slice(0, all.indexOf(0))); };
  const makes = (things: Things<object>): Call => (many, at) => { const out = words(at ?? 0, many ?? 0); for (let i = 0; i < out.length; i++) out[i] = things.add(); };
  const tell = (log: string | null, size: Num, at: Num): void => { const out = bytes(at, size); const said = new TextEncoder().encode(log ?? "").subarray(0, out.length - 1); out.fill(0).set(said); };
  const place = (at: Num): WebGLUniformLocation | null => placed[Number(at)] ?? null;

  /** The dots of a picture, in the kind of numbers that WebGL wants for it. */
  const dots = (at: Num, wide: Num, high: Num, form: Num, kind: Num): ArrayBufferView<ArrayBuffer> | null => {
    if (Number(at) === 0) return null;
    const each = { 0x1908: 4, 0x1907: 3, 0x1903: 1, 0x1902: 1 }[Number(form)];
    if (each === undefined) throw new Error(`no picture of the form ${Number(form)}`);
    // The part can lie in a wider picture: then its lines are as long as those.
    const many = Math.max(line, Number(wide)) * Number(high);
    if (Number(kind) === gl.UNSIGNED_INT_5_9_9_9_REV) return words(at, many);
    if (Number(kind) === gl.HALF_FLOAT) return new Uint16Array(memory(), Number(at) >>> 0, many * each);
    if (Number(kind) === gl.FLOAT) return floats(at, many * each);
    if (Number(kind) === gl.UNSIGNED_BYTE) return bytes(at, many * each);
    throw new Error(`no picture of the kind ${Number(kind)}`);
  };

  const settle = (): void => {
    const one = smooth.find(({ frame }) => frame === bound);
    if (one === undefined) return;
    const cut = gl.isEnabled(gl.SCISSOR_TEST);
    if (cut) gl.disable(gl.SCISSOR_TEST);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, one.frame);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, one.into);
    gl.blitFramebuffer(0, 0, one.wide, one.high, 0, 0, one.wide, one.high, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    if (cut) gl.enable(gl.SCISSOR_TEST);
  };

  const n = (value: Num | undefined): number => Number(value);
  // Each call has the name and the order of the C function.
  return {
    glSmoothFrame: (looks, picture, wide, high) => {
      if (bound === null || store === null) return 0;
      const many = Math.min(n(looks), Number(gl.getParameter(gl.MAX_SAMPLES)));
      const into = gl.createFramebuffer();
      const color = gl.createRenderbuffer();
      if (into === null || color === null) return 0;
      gl.renderbufferStorageMultisample(STORE, many, gl.DEPTH_COMPONENT24, n(wide), n(high));
      gl.bindRenderbuffer(STORE, color);
      gl.renderbufferStorageMultisample(STORE, many, gl.RGBA8, n(wide), n(high));
      gl.framebufferRenderbuffer(FRAME, gl.COLOR_ATTACHMENT0, STORE, color);
      gl.bindRenderbuffer(STORE, store);
      gl.bindFramebuffer(FRAME, into);
      gl.framebufferTexture2D(FRAME, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, pictures.get(picture), 0);
      gl.bindFramebuffer(FRAME, bound);
      smooth.push({ frame: bound, into, wide: n(wide), high: n(high) });
      return 1;
    },
    glGetError: () => gl.getError(),
    glEnable: (what) => gl.enable(n(what)),
    glDisable: (what) => gl.disable(n(what)),
    glPolygonOffset: (slope, more) => gl.polygonOffset(n(slope), n(more)),
    glViewport: (x, y, wide, high) => gl.viewport(n(x), n(y), n(wide), n(high)),
    glScissor: (x, y, wide, high) => gl.scissor(n(x), n(y), n(wide), n(high)),
    glClearColor: (r, g, b, a) => gl.clearColor(n(r), n(g), n(b), n(a)),
    glClear: (what) => gl.clear(n(what)),
    glColorMask: (r, g, b, a) => gl.colorMask(n(r) !== 0, n(g) !== 0, n(b) !== 0, n(a) !== 0),
    glDepthMask: (keep) => gl.depthMask(n(keep) !== 0),
    glBlendFunc: (from, to) => gl.blendFunc(n(from), n(to)),
    glCreateShader: (kind) => shaders.push(gl.createShader(n(kind))) - 1,
    glShaderSource: (shader, _many, at) => { const one = shaders[n(shader)]; if (one) gl.shaderSource(one, text(new BigUint64Array(memory(), n(at) >>> 0, 1)[0] ?? 0n)); },
    glCompileShader: (shader) => { const one = shaders[n(shader)]; if (one) gl.compileShader(one); },
    glGetShaderiv: (shader, what, at) => { const one = shaders[n(shader)]; ints(at ?? 0, 1)[0] = one ? Number(gl.getShaderParameter(one, n(what))) : 0; },
    glGetShaderInfoLog: (shader, size, _used, at) => { const one = shaders[n(shader)]; tell(one ? gl.getShaderInfoLog(one) : "", size ?? 0, at ?? 0); },
    glDeleteShader: (shader) => { gl.deleteShader(shaders[n(shader)] ?? null); shaders[n(shader)] = null; },
    glCreateProgram: () => programs.add(),
    glAttachShader: (program, shader) => { const [a, b] = [programs.get(program), shaders[n(shader)]]; if (a && b) gl.attachShader(a, b); },
    glLinkProgram: (program) => { const one = programs.get(program); if (one) gl.linkProgram(one); },
    // A page has no such thing. The engine asks only when a host gave it a place to keep programs, and host/lens does not.
    glDeleteProgram: (program) => { gl.deleteProgram(programs.drop(n(program))); },
    glProgramParameteri: () => undefined, glGetProgramBinary: () => undefined, glProgramBinary: () => undefined,
    glGetProgramiv: (program, what, at) => { const one = programs.get(program); ints(at ?? 0, 1)[0] = one ? Number(gl.getProgramParameter(one, n(what))) : 0; },
    glGetProgramInfoLog: (program, size, _used, at) => { const one = programs.get(program); tell(one ? gl.getProgramInfoLog(one) : "", size ?? 0, at ?? 0); },
    glUseProgram: (program) => gl.useProgram(programs.get(program)),
    glGetUniformLocation: (program, name) => {
      const one = programs.get(program);
      const found = one ? gl.getUniformLocation(one, text(name ?? 0)) : null;
      return found === null ? -1 : placed.push(found) - 1;
    },
    glUniform1i: (at, value) => gl.uniform1i(place(at ?? -1), n(value)),
    glUniform1f: (at, value) => gl.uniform1f(place(at ?? -1), n(value)),
    glUniform2f: (at, a, b) => gl.uniform2f(place(at ?? -1), n(a), n(b)),
    glUniform3fv: (at, many, from) => gl.uniform3fv(place(at ?? -1), floats(from ?? 0, n(many) * 3)),
    glUniform4fv: (at, many, from) => gl.uniform4fv(place(at ?? -1), floats(from ?? 0, n(many) * 4)),
    glUniformMatrix4fv: (at, many, turned, from) => gl.uniformMatrix4fv(place(at ?? -1), n(turned) !== 0, floats(from ?? 0, n(many) * 16)),
    glGenBuffers: makes(buffers),
    glBindBuffer: (what, buffer) => gl.bindBuffer(n(what), buffers.get(buffer)),
    glBufferData: (what, size, at, how) => gl.bufferData(n(what), bytes(at ?? 0, size ?? 0), n(how)),
    glBufferSubData: (what, from, size, at) => gl.bufferSubData(n(what), n(from), bytes(at ?? 0, size ?? 0)),
    // A page cannot write into the memory of the chip. The engine then takes the call above.
    glMapBufferRange: () => 0n, glUnmapBuffer: () => 1,
    glGenVertexArrays: makes(lists),
    glBindVertexArray: (list) => gl.bindVertexArray(lists.get(list)),
    glVertexAttribPointer: (at, many, kind, whole, step, from) => gl.vertexAttribPointer(n(at), n(many), n(kind), n(whole) !== 0, n(step), n(from)),
    glVertexAttribIPointer: (at, many, kind, step, from) => gl.vertexAttribIPointer(n(at), n(many), n(kind), n(step), n(from)),
    glVertexAttribDivisor: (at, things) => gl.vertexAttribDivisor(n(at), n(things)),
    glUniformMatrix3fv: (at, many, turned, from) => gl.uniformMatrix3fv(place(at ?? -1), n(turned) !== 0, floats(from ?? 0, n(many) * 9)),
    glEnableVertexAttribArray: (at) => gl.enableVertexAttribArray(n(at)),
    glDrawArrays: (what, first, many) => gl.drawArrays(n(what), n(first), n(many)),
    glDrawArraysInstanced: (what, first, many, times) => gl.drawArraysInstanced(n(what), n(first), n(many), n(times)),
    glDrawElements: (what, many, kind, from) => gl.drawElements(n(what), n(many), n(kind), n(from)),
    glPixelStorei: (what, value) => { if (n(what) === gl.UNPACK_ROW_LENGTH) line = n(value); gl.pixelStorei(n(what), n(value)); },
    glGenTextures: makes(pictures),
    glDeleteTextures: (many, at) => { for (const one of words(at ?? 0, many ?? 0)) gl.deleteTexture(pictures.drop(one)); },
    glGenerateMipmap: (what) => gl.generateMipmap(n(what)),
    glActiveTexture: (which) => gl.activeTexture(n(which)),
    glBindTexture: (what, picture) => gl.bindTexture(n(what), pictures.get(picture)),
    glTexParameteri: (what, name, value) => gl.texParameteri(n(what), n(name), n(value)),
    glCompressedTexImage2D: (what, level, form, wide, high, edge, size, at) => gl.compressedTexImage2D(n(what), n(level), n(form), n(wide), n(high), n(edge), bytes(at ?? 0, size ?? 0)),
    glTexImage2D: (what, level, inside, wide, high, edge, form, kind, at) => gl.texImage2D(n(what), n(level), n(inside), n(wide), n(high), n(edge), n(form), n(kind), dots(at ?? 0, wide ?? 0, high ?? 0, form ?? 0, kind ?? 0)),
    glTexSubImage2D: (what, level, x, y, wide, high, form, kind, at) => gl.texSubImage2D(n(what), n(level), n(x), n(y), n(wide), n(high), n(form), n(kind), dots(at ?? 0, wide ?? 0, high ?? 0, form ?? 0, kind ?? 0)),
    glGenFramebuffers: makes(frames),
    glBindFramebuffer: (what, frame) => {
      const next = frames.get(frame);
      if (next !== bound) settle();
      gl.bindFramebuffer(n(what), next);
      bound = next;
    },
    glFramebufferTexture2D: (what, where, kind, picture, level) => gl.framebufferTexture2D(n(what), n(where), n(kind), pictures.get(picture), n(level)),
    glCheckFramebufferStatus: (what) => gl.checkFramebufferStatus(n(what)),
    glGenRenderbuffers: makes(stores),
    glBindRenderbuffer: (what, one) => { store = stores.get(one); gl.bindRenderbuffer(n(what), store); },
    glRenderbufferStorageMultisample: (what, looks, form, wide, high) => gl.renderbufferStorageMultisample(n(what), n(looks), n(form), n(wide), n(high)),
    glFramebufferRenderbuffer: (what, where, kind, one) => gl.framebufferRenderbuffer(n(what), n(where), n(kind), stores.get(one)),
    glDrawBuffers: (many, at) => gl.drawBuffers(words(at ?? 0, many ?? 0)),
    glInvalidateFramebuffer: (what, many, at) => gl.invalidateFramebuffer(n(what), words(at ?? 0, many ?? 0)),
  };
}
