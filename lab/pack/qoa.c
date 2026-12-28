/* Packs sound as QOA does it (qoaformat.org): slices of 20 samples in 64 bits, with a predictor of four for each channel. pkg/sound/mixer.blood unpacks it.
   qoa CHANNELS < samples.s16 > slices: the samples of 16 bits, the channels one after the other, and out come the slices, little-endian, the channels one after the other. */
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>

static const int scales[16] = {1, 7, 21, 45, 84, 138, 211, 304, 421, 562, 731, 928, 1157, 1419, 1715, 2048};
static const int bases[8] = {3, -3, 10, -10, 18, -18, 28, -28};
static const int quant[17] = {7, 7, 7, 5, 5, 3, 3, 1, 0, 0, 2, 2, 4, 4, 6, 6, 6};
static int worth[16][8];

typedef struct { int64_t history[4], weights[4]; } Lms;

static int64_t clamp16(int64_t v) { return v < -32768 ? -32768 : v > 32767 ? 32767 : v; }
static int64_t predict(const Lms *l) { return (l->weights[0] * l->history[0] + l->weights[1] * l->history[1] + l->weights[2] * l->history[2] + l->weights[3] * l->history[3]) >> 13; }
static void update(Lms *l, int64_t sample, int64_t r) {
  int64_t delta = r >> 4;
  for (int i = 0; i < 4; i++) l->weights[i] += l->history[i] < 0 ? -delta : delta;
  for (int i = 0; i < 3; i++) l->history[i] = l->history[i + 1];
  l->history[3] = sample;
}
static int divide(int64_t v, int scale) {
  /* The nearest step, as qoa_div does it, with the scale itself. */
  double n = (double)v / scales[scale];
  int q = (int)(n < 0 ? n - 0.5 : n + 0.5);
  return q < -8 ? -8 : q > 8 ? 8 : q;
}

int main(int argc, char **argv) {
  int channels = argc > 1 ? atoi(argv[1]) : 1;
  if (channels < 1 || channels > 2) return 2;
  for (int s = 0; s < 16; s++) for (int q = 0; q < 8; q++) { int v = scales[s] * bases[q]; worth[s][q] = v >= 0 ? (v + 2) / 4 : (v - 2) / 4; }
  size_t size = 0, room = 1 << 20; int16_t *all = malloc(room * 2); size_t got;
  while ((got = fread(all + size, 2, room - size, stdin)) > 0) { size += got; if (size == room) { room *= 2; all = realloc(all, room * 2); } }
  size_t many = size / channels, slices = (many + 19) / 20;
  Lms lms[2];
  for (int c = 0; c < 2; c++) { for (int i = 0; i < 4; i++) { lms[c].history[i] = 0; lms[c].weights[i] = 0; } lms[c].weights[2] = -(1 << 13); lms[c].weights[3] = 1 << 14; }
  for (size_t k = 0; k < slices; k++) {
    for (int c = 0; c < channels; c++) {
      uint64_t best_slice = 0; uint64_t best_error = UINT64_MAX; Lms best_lms = lms[c];
      for (int scale = 0; scale < 16; scale++) {
        Lms l = lms[c]; uint64_t slice = (uint64_t)scale, error = 0;
        for (int j = 0; j < 20; j++) {
          size_t at = k * 20 + j;
          int64_t sample = at < many ? all[at * channels + c] : 0;
          int64_t predicted = predict(&l);
          int q = quant[divide(sample - predicted, scale) + 8];
          int64_t r = worth[scale][q];
          int64_t made = clamp16(predicted + r);
          int64_t penalty = ((l.weights[0] * l.weights[0] + l.weights[1] * l.weights[1] + l.weights[2] * l.weights[2] + l.weights[3] * l.weights[3]) >> 18) - 0x8ff;
          if (penalty < 0) penalty = 0;
          if (at < many) error += (uint64_t)((sample - made) * (sample - made)) + (uint64_t)(penalty * penalty);
          if (error >= best_error) break;
          update(&l, made, r);
          slice = (slice << 3) | (uint64_t)q;
        }
        if (error < best_error) { best_error = error; best_slice = slice; best_lms = l; }
      }
      /* The slice that is kept always has its 20 numbers; after the end of the recording they count no error. */
      lms[c] = best_lms;
      unsigned char b[8]; for (int i = 0; i < 8; i++) b[i] = (best_slice >> (8 * i)) & 255;
      fwrite(b, 1, 8, stdout);
    }
  }
  return 0;
}
