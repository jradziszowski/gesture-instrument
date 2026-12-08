import type { GestureId } from '../gestures/rules';

export type GestureEvent = {
  type: 'on' | 'off';
  gesture: GestureId;
  /** czas zdarzenia (performance.now), użyteczny przy nagrywaniu melodii w Etapie 8 */
  timeMs: number;
};

/**
 * Zamienia strumień stabilnych gestów na zdarzenia dźwiękowe.
 * - zdarzenie powstaje tylko przy ZMIANIE gestu (trzymany gest nie powtarza dźwięku),
 * - minIntervalMs to ochrona przed zbyt szybkimi przełączeniami (debouncing).
 */
export class GestureTrigger {
  private active: GestureId = 'NONE';
  private lastChange = -Infinity;

  constructor(
    private readonly onEvent: (e: GestureEvent) => void,
    private readonly minIntervalMs = 150,
  ) {}

  update(stable: GestureId, now = performance.now()): void {
    if (stable === this.active) return;
    // Zbyt szybka zmiana: pomijamy, kolejna klatka spróbuje ponownie, więc zdarzenie nie przepada.
    if (now - this.lastChange < this.minIntervalMs) return;

    if (this.active !== 'NONE') this.onEvent({ type: 'off', gesture: this.active, timeMs: now });
    if (stable !== 'NONE') this.onEvent({ type: 'on', gesture: stable, timeMs: now });
    this.active = stable;
    this.lastChange = now;
  }

  reset(now = performance.now()): void {
    this.update('NONE', now);
  }
}
