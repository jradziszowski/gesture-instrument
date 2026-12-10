import * as Tone from 'tone';
import type { GestureId } from '../gestures/rules';
import type { MotionSettings, MotionState } from './motion';

/** Mapowanie gest -> dźwięki (jeden dźwięk lub akord). Zmieniaj dowolnie. */
export const GESTURE_NOTES: Partial<Record<GestureId, string[]>> = {
  ONE: ['C4'],
  TWO: ['D4'],
  THREE: ['E4'],
  FOUR: ['F4'],
  FIVE: ['G4'],
  THUMB: ['A4'],
  PINKY: ['B4'],
  SHAKA: ['C3', 'E3', 'G3'], // akord C-dur
  ROCK: ['G3', 'B3', 'D4'], // akord G-dur
};

const FILTER_MIN_HZ = 250;
const FILTER_MAX_HZ = 6000;
const BEND_RANGE_CENTS = 200; // +/- 2 półtony
const LEVEL_MIN = 0.15; // najcichej (dłoń daleko)
const RAMP_S = 0.05; // płynna zmiana parametru, bez trzasków

/**
 * Instrument oparty na Tone.js. Dźwięk trwa, dopóki gest jest trzymany.
 * Tor: syntezator -> filtr dolnoprzepustowy -> bramka poziomu (ruch) -> głośność -> wyjście.
 */
export class Instrument {
  private synth: Tone.PolySynth | null = null;
  private filter: Tone.Filter | null = null;
  private level: Tone.Gain | null = null;
  private volume: Tone.Volume | null = null;
  private analyser: Tone.Analyser | null = null;
  private current: string[] = [];

  get ready(): boolean {
    return this.synth !== null;
  }

  /** Musi zostać wywołane po kliknięciu użytkownika (polityka autoodtwarzania przeglądarki). */
  async start(): Promise<void> {
    await Tone.start();
    if (this.synth) return;
    this.volume = new Tone.Volume(-8).toDestination();
    this.analyser = new Tone.Analyser('waveform', 256);
    this.volume.connect(this.analyser);
    this.level = new Tone.Gain(1).connect(this.volume);
    this.filter = new Tone.Filter(FILTER_MAX_HZ, 'lowpass').connect(this.level);
    this.synth = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: 'sawtooth' },
      envelope: { attack: 0.02, decay: 0.1, sustain: 0.6, release: 0.4 },
    }).connect(this.filter);
  }

  noteOn(gesture: GestureId): void {
    const notes = GESTURE_NOTES[gesture];
    if (!this.synth || !notes) return;
    this.noteOff();
    this.synth.triggerAttack(notes, Tone.now());
    this.current = notes;
  }

  noteOff(): void {
    if (!this.synth || this.current.length === 0) return;
    this.synth.triggerRelease(this.current, Tone.now());
    this.current = [];
  }

  /** Aktualny przebieg dźwięku (wartości -1..1) do wizualizacji; null, gdy dźwięk jest wyłączony. */
  getWaveform(): Float32Array | null {
    if (!this.analyser) return null;
    const v = this.analyser.getValue();
    return Array.isArray(v) ? v[0] : v;
  }

  setVolumeDb(db: number): void {
    if (this.volume) this.volume.volume.value = db;
  }

  /** Stosuje ruch dłoni do parametrów dźwięku; wyłączone mapowania wracają do wartości neutralnych. */
  applyMotion(m: MotionState, s: MotionSettings): void {
    if (!this.synth || !this.filter || !this.level) return;

    const cutoff = s.filterFromHeight
      ? FILTER_MIN_HZ * Math.pow(FILTER_MAX_HZ / FILTER_MIN_HZ, m.y) // skala wykładnicza (naturalna dla słuchu)
      : FILTER_MAX_HZ;
    this.filter.frequency.rampTo(cutoff, RAMP_S);

    const bend = s.bendFromX ? (m.x * 2 - 1) * BEND_RANGE_CENTS : 0;
    this.synth.set({ detune: bend });

    const level = s.volumeFromDistance ? LEVEL_MIN + (1 - LEVEL_MIN) * m.closeness : 1;
    this.level.gain.rampTo(level, RAMP_S);
  }

  /** Powrót do neutralnych wartości (np. po zniknięciu dłoni lub wyłączeniu mapowań). */
  resetMotion(): void {
    if (!this.synth || !this.filter || !this.level) return;
    this.filter.frequency.rampTo(FILTER_MAX_HZ, RAMP_S);
    this.synth.set({ detune: 0 });
    this.level.gain.rampTo(1, RAMP_S);
  }

  dispose(): void {
    this.noteOff();
    this.synth?.dispose();
    this.filter?.dispose();
    this.level?.dispose();
    this.volume?.dispose();
    this.analyser?.dispose();
    this.analyser = null;
    this.synth = null;
    this.filter = null;
    this.level = null;
    this.volume = null;
  }
}
