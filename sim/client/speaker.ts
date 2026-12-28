/** The loudspeaker of the simulated handhelds. It is off until somebody wants it: a browser makes no sound before a click. */
const RATE = 24000;
const AHEAD = 0.05;

export class Speaker {
  private context: AudioContext | undefined;
  private readonly next = new Map<number, number>();

  set on(on: boolean) {
    if (on) { this.context ??= new AudioContext({ sampleRate: RATE }); void this.context.resume(); } else void this.context?.suspend();
  }

  play(who: number, samples: Int16Array): void {
    const { context } = this;
    if (context === undefined || context.state !== "running") return;
    const now = context.currentTime;
    let at = this.next.get(who) ?? 0;
    // The page was late, or so early that the delay grows: start again a little ahead.
    if (at < now || at > now + AHEAD * 4) at = now + AHEAD;
    const buffer = context.createBuffer(1, samples.length, RATE);
    buffer.copyToChannel(Float32Array.from(samples, (sample) => sample / 32768), 0);
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(context.destination);
    source.start(at);
    this.next.set(who, at + samples.length / RATE);
  }
}
