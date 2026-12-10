import type { NormalizedLandmark } from '@mediapipe/tasks-vision';

/** Znormalizowane parametry ruchu dłoni, każdy w zakresie 0..1. */
export type MotionState = {
  /** 0 = lewa krawędź obrazu widoczna na ekranie (lustro), 1 = prawa */
  x: number;
  /** 0 = dół kadru, 1 = góra kadru */
  y: number;
  /** 0 = dłoń daleko od kamery, 1 = dłoń blisko */
  closeness: number;
};

export type MotionSettings = {
  filterFromHeight: boolean;
  bendFromX: boolean;
  volumeFromDistance: boolean;
};

export const DEFAULT_MOTION_SETTINGS: MotionSettings = {
  filterFromHeight: true,
  bendFromX: false,
  volumeFromDistance: false,
};

// ---- Stałe do dostrojenia ----
/** Strefa kadru, którą uznajemy za "pełny zakres" (krawędzie kadru są trudno osiągalne). */
const MARGIN = 0.12;
/** Rozmiar dłoni (nadgarstek -> środkowy MCP, w jednostkach wysokości kadru): daleko / blisko. */
const SIZE_FAR = 0.08;
const SIZE_NEAR = 0.3;
/** Wygładzanie wykładnicze: 0 = brak zmian, 1 = brak wygładzania. */
const SMOOTHING = 0.3;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const remap = (v: number, lo: number, hi: number) => clamp01((v - lo) / (hi - lo));

const PALM = [0, 5, 9, 13, 17];

/** Wyciąga położenie i odległość dłoni z surowych landmarków (przed normalizacją). */
export function extractMotion(landmarks: NormalizedLandmark[], aspect = 4 / 3): MotionState {
  let cx = 0;
  let cy = 0;
  for (const i of PALM) {
    cx += landmarks[i].x;
    cy += landmarks[i].y;
  }
  cx /= PALM.length;
  cy /= PALM.length;

  const w = landmarks[0];
  const m = landmarks[9];
  const size = Math.hypot((w.x - m.x) * aspect, w.y - m.y);

  return {
    // obraz jest wyświetlany jako lustro, więc odwracamy x
    x: remap(1 - cx, MARGIN, 1 - MARGIN),
    // y rośnie w dół obrazu, więc odwracamy
    y: remap(1 - cy, MARGIN, 1 - MARGIN),
    closeness: remap(size, SIZE_FAR, SIZE_NEAR),
  };
}

/** Wygładzanie wykładnicze ruchu (usuwa drżenie wykrywania landmarków). */
export class MotionSmoother {
  private state: MotionState | null = null;

  update(next: MotionState): MotionState {
    if (!this.state) {
      this.state = next;
    } else {
      const s = this.state;
      this.state = {
        x: s.x + (next.x - s.x) * SMOOTHING,
        y: s.y + (next.y - s.y) * SMOOTHING,
        closeness: s.closeness + (next.closeness - s.closeness) * SMOOTHING,
      };
    }
    return this.state;
  }

  reset() {
    this.state = null;
  }
}
