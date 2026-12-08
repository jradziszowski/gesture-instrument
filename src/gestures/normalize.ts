import type { NormalizedLandmark } from '@mediapipe/tasks-vision';

export type Point = { x: number; y: number; z: number };

export const WRIST = 0;
export const MIDDLE_MCP = 9;

export function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

/**
 * Normalizacja landmarków:
 * 1. korekta proporcji obrazu (MediaPipe zwraca x, y w zakresie 0-1 niezależnie od proporcji kadru),
 * 2. przesunięcie tak, aby nadgarstek był w punkcie (0, 0, 0)  -> niezależność od położenia w kadrze,
 * 3. skalowanie przez rozmiar dłoni (nadgarstek -> początek środkowego palca)
 *    -> niezależność od odległości dłoni od kamery.
 *
 * @param aspect proporcje obrazu z kamery (szerokość / wysokość), domyślnie 640x480.
 */
export function normalizeLandmarks(landmarks: NormalizedLandmark[], aspect = 4 / 3): Point[] {
  const pts: Point[] = landmarks.map((l) => ({ x: l.x * aspect, y: l.y, z: l.z * aspect }));
  const wrist = pts[WRIST];
  const centered = pts.map((p) => ({ x: p.x - wrist.x, y: p.y - wrist.y, z: p.z - wrist.z }));
  const size = distance(centered[MIDDLE_MCP], { x: 0, y: 0, z: 0 }) || 1e-6;
  return centered.map((p) => ({ x: p.x / size, y: p.y / size, z: p.z / size }));
}

/** Płaski wektor 63 liczb (21 punktów x 3 współrzędne) - wejście dla klasyfikatora ML (Etap 5). */
export function toFeatureVector(points: Point[]): number[] {
  return points.flatMap((p) => [p.x, p.y, p.z]);
}

/** Odwrotność toFeatureVector: 63 liczby -> 21 punktów. */
export function fromFeatureVector(v: number[]): Point[] {
  const pts: Point[] = [];
  for (let i = 0; i + 2 < v.length; i += 3) pts.push({ x: v[i], y: v[i + 1], z: v[i + 2] });
  return pts;
}

/** Odbicie lustrzane (x -> -x). Symuluje drugą dłoń, używane do augmentacji danych treningowych. */
export function flipFeatureVectorX(v: number[]): number[] {
  return v.map((val, i) => (i % 3 === 0 ? -val : val));
}
