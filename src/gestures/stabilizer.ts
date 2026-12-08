import type { GestureId } from './rules';


export class GestureStabilizer {
  private candidate: GestureId = 'NONE';
  private count = 0;
  private stable: GestureId = 'NONE';

  constructor(private readonly framesRequired = 5) {}

  update(gesture: GestureId): GestureId {
    if (gesture === this.candidate) {
      this.count++;
    } else {
      this.candidate = gesture;
      this.count = 1;
    }
    if (this.count >= this.framesRequired) this.stable = this.candidate;
    return this.stable;
  }

  reset() {
    this.candidate = 'NONE';
    this.stable = 'NONE';
    this.count = 0;
  }
}
