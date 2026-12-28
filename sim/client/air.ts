/** The radio between the handhelds. It can be bad, slow or out of range, and it never tells the handhelds so. */
export type Ear = { hear: (packet: Uint8Array<ArrayBuffer>) => void };

export class Air {
  near = true;
  /** Packets lost, from 0 to 1. */
  loss = 0.1;
  /** Packets in a second, for each handheld. */
  speed = 30;
  private readonly ears: Ear[] = [];

  join(ear: Ear): void { this.ears.push(ear); }

  carry(from: Ear, packet: Uint8Array<ArrayBuffer>): void {
    if (!this.near) return;
    for (const ear of this.ears) if (ear !== from && Math.random() >= this.loss) ear.hear(packet);
  }
}
