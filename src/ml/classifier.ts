import * as tf from '@tensorflow/tfjs';
import { GESTURE_IDS, type GestureId } from '../gestures/rules';
import { MODEL_DB_URL } from './trainer';

let model: tf.LayersModel | null = null;

/** Ładuje model z IndexedDB (po treningu w przeglądarce) lub z public/models/ (wersja z repo). */
export async function loadModel(): Promise<boolean> {
  for (const url of [MODEL_DB_URL, '/models/gesture-model.json']) {
    try {
      setModel(await tf.loadLayersModel(url));
      return true;
    } catch {
      // próbujemy następnego źródła
    }
  }
  return false;
}

export function setModel(m: tf.LayersModel) {
  if (model && model !== m) model.dispose();
  model = m;
}

export function isModelLoaded(): boolean {
  return model !== null;
}

/** Klasyfikacja jednej klatki: wejście = 63 znormalizowane cechy. */
export function predictGesture(features: number[]): { gesture: GestureId; confidence: number } | null {
  if (!model) return null;
  const m = model;
  return tf.tidy(() => {
    const out = m.predict(tf.tensor2d([features])) as tf.Tensor;
    const probs = Array.from(out.dataSync());
    let best = 0;
    probs.forEach((p, i) => {
      if (p > probs[best]) best = i;
    });
    return { gesture: GESTURE_IDS[best], confidence: probs[best] };
  });
}
