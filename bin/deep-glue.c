// The one piece that is not Blood: Blood cannot call a function that only eglGetProcAddress gives.
// It makes a picture with smooth edges that never leaves the small memory of the chip: EXT_multisampled_render_to_texture. 0 when the driver has no such thing.
void *eglGetProcAddress(const char *);
int glSmoothFrame(int looks, unsigned picture, int wide, int high) {
  void (*to)(unsigned, unsigned, unsigned, unsigned, int, int) = eglGetProcAddress("glFramebufferTexture2DMultisampleEXT");
  void (*store)(unsigned, int, unsigned, int, int) = eglGetProcAddress("glRenderbufferStorageMultisampleEXT");
  if (!to || !store) return 0;
  store(0x8d41, looks, 0x81a6, wide, high);
  to(0x8d40, 0x8ce0, 0x0de1, picture, 0, looks);
  return 1;
}
