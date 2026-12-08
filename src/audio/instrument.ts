import * as Tone from 'tone';
import type { GestureId } from '../gestures/rules';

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

/**
 * Prosty instrument oparty na Tone.js. Dźwięk trwa, dopóki gest jest trzymany
 * (noteOn przy zmianie gestu, noteOff przy zniknięciu gestu).
 */
export class Instrument {
  private synth: Tone.PolySynth | null = null;
  private volume: Tone.Volume | null = null;
  private current: string[] = [];

  get ready(): boolean {
    return this.synth !== null;
  }

  /** Musi zostać wywołane po kliknięciu użytkownika (polityka autoodtwarzania przeglądarki). */
  async start(): Promise<void> {
    await Tone.start();
    if (this.synth) return;
    this.volume = new Tone.Volume(-8).toDestination();
    this.synth = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: 'triangle' },
      envelope: { attack: 0.02, decay: 0.1, sustain: 0.6, release: 0.4 },
    }).connect(this.volume);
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

  setVolumeDb(db: number): void {
    if (this.volume) this.volume.volume.value = db;
  }

  dispose(): void {
    this.noteOff();
    this.synth?.dispose();
    this.volume?.dispose();
    this.synth = null;
    this.volume = null;
  }
}
