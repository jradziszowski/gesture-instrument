import type { NormalizedLandmark } from '@mediapipe/tasks-vision';

export type Point = { x: number; y: number; z: number };

export const WRIST = 0;
export const MIDDLE_MCP = 9;

export function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}


export function normalizeLandmarks(landmarks: NormalizedLandmark[], aspect = 4 / 3): Point[] {
  const pts: Point[] = landmarks.map((l) => ({ x: l.x * aspect, y: l.y, z: l.z * aspect }));
  const wrist = pts[WRIST];
  const centered = pts.map((p) => ({ x: p.x - wrist.x, y: p.y - wrist.y, z: p.z - wrist.z }));
  const size = distance(centered[MIDDLE_MCP], { x: 0, y: 0, z: 0 }) || 1e-6;
  return centered.map((p) => ({ x: p.x / size, y: p.y / size, z: p.z / size }));
}

export function toFeatureVector(points: Point[]): number[] {
  return points.flatMap((p) => [p.x, p.y, p.z]);
}
