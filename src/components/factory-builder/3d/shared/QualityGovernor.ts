/**
 * Decides whether the expensive effects may run. "Auto" tries them once the
 * view is smooth, watches the frame times, and takes them away for good on a
 * computer that cannot keep up.
 */
export type VisualQuality = 'auto' | 'high' | 'fast';
export type Verdict = 'on' | 'off' | null;

const CALM = 90; // smooth frames before trying
const SETTLE = 6; // first frames with effects are never representative
const TRIAL = 50;
const SMOOTH = 0.022, TOO_SLOW = 0.03, HICCUP = 0.12; // seconds per frame

export class QualityGovernor {
  private frames = 0;
  private sum = 0;
  private hiccups = 0;
  private refused: boolean;
  private asked = false;

  constructor(public quality: VisualQuality, slowBefore: boolean, private remember: (slow: boolean) => void = () => undefined) {
    this.refused = slowBefore;
  }

  /** The user chose something in Settings. */
  set(quality: VisualQuality) {
    if (quality === this.quality) return;
    this.quality = quality;
    if (quality === 'auto') this.refused = false; // try again
    this.restart();
  }

  private restart() { this.frames = 0; this.sum = 0; this.hiccups = 0; this.asked = false; }

  /** Call once per drawn frame. Says when to switch; null means carry on. */
  frame(dt: number, on: boolean): Verdict {
    if (this.quality === 'fast') return on ? 'off' : null;
    if (this.quality === 'high') {
      if (on || this.asked) return null;
      this.asked = true;
      return 'on';
    }
    if (dt > 1) { this.restart(); return null; } // the tab was in the background
    if (!on) {
      if (this.refused || this.asked) return null;
      this.frames++; this.sum += dt;
      if (this.frames < CALM) return null;
      const smooth = this.sum / this.frames < SMOOTH;
      this.restart();
      this.asked = smooth;
      return smooth ? 'on' : null;
    }
    this.asked = false;
    if (++this.frames <= SETTLE) return null;
    this.sum += dt;
    if (dt > HICCUP) this.hiccups++;
    const n = this.frames - SETTLE;
    if (this.hiccups >= 4 || (n >= TRIAL && this.sum / n > TOO_SLOW)) {
      this.refused = true;
      this.remember(true);
      this.restart();
      return 'off';
    }
    if (n >= TRIAL) { this.frames = SETTLE; this.sum = 0; this.hiccups = 0; } // keep watching
    return null;
  }
}
