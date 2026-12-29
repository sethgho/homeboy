/** The loudspeaker of the simulated handhelds. It is off until somebody wants it: a browser makes no sound before a click. */
/** The two kinds of sound: one channel, and the two channels of a game that says what it hears. A context of its own for each, so that the browser changes no rate at the edge of a piece. */
const RATES = [24000, 48000] as const;
const AHEAD = 0.05;

export class Speaker {
  private contexts: AudioContext[] = [];
  private readonly next = new Map<string, number>();

  set on(on: boolean) {
    if (on && this.contexts.length === 0) this.contexts = RATES.map((sampleRate) => new AudioContext({ sampleRate }));
    for (const context of this.contexts) void (on ? context.resume() : context.suspend());
  }

  /** With `both` the samples are for the left and the right ear by turns. */
  play(who: number, samples: Int16Array, both = false): void {
    const context = this.contexts[both ? 1 : 0];
    const channels = both ? 2 : 1;
    const long = samples.length / channels;
    if (context === undefined || context.state !== "running") return;
    const now = context.currentTime;
    const key = `${who} ${channels}`;
    let at = this.next.get(key) ?? 0;
    // The page was late, or so early that the delay grows: start again a little ahead.
    if (at < now || at > now + AHEAD * 4) at = now + AHEAD;
    const buffer = context.createBuffer(channels, long, context.sampleRate);
    for (let k = 0; k < channels; k++) buffer.copyToChannel(Float32Array.from({ length: long }, (_, i) => (samples[i * channels + k] ?? 0) / 32768), k);
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(context.destination);
    source.start(at);
    this.next.set(key, at + long / context.sampleRate);
  }
}
