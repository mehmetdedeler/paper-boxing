const alpha = (cutoff: number, dt: number) => 1 / (1 + 1 / (2 * Math.PI * cutoff * dt));
/** Smooths slow movement a lot and fast movement a little. */
export class OneEuro {
  private x: number | null = null; private dx = 0; private t = 0;
  constructor(public minCutoff = 1.4, public beta = 1.6, private dCutoff = 1) {}
  next(v: number, tMs: number): number {
    if (this.x === null || tMs - this.t > 500) { this.x = v; this.dx = 0; this.t = tMs; return v; }
    const dt = Math.max(0.001, (tMs - this.t) / 1000); this.t = tMs;
    const d = (v - this.x) / dt;
    this.dx += alpha(this.dCutoff, dt) * (d - this.dx);
    this.x += alpha(this.minCutoff + this.beta * Math.abs(this.dx), dt) * (v - this.x);
    return this.x;
  }
  reset() { this.x = null; }
}
