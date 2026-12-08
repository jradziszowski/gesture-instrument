import * as tf from '@tensorflow/tfjs';
import { GESTURE_IDS, classifyGesture, type GestureId } from '../gestures/rules';
import { fromFeatureVector } from '../gestures/normalize';
import type { SplitResult } from './dataset';

export type ClassMetrics = {
  label: GestureId;
  precision: number;
  recall: number;
  f1: number;
  support: number;
};

export type Metrics = {
  accuracy: number;
  /** confusion[prawdziwa][przewidziana] */
  confusion: number[][];
  perClass: ClassMetrics[];
};

export type EvalReport = {
  createdAt: string;
  classes: GestureId[];
  counts: { train: number; val: number; test: number };
  warnings: string[];
  model: Metrics;
  rules: Metrics;
};

export function computeMetrics(trueY: number[], predY: number[]): Metrics {
  const n = GESTURE_IDS.length;
  const confusion = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  trueY.forEach((t, i) => confusion[t][predY[i]]++);

  let correct = 0;
  for (let i = 0; i < n; i++) correct += confusion[i][i];

  const perClass = GESTURE_IDS.map((label, i) => {
    const tp = confusion[i][i];
    const support = confusion[i].reduce((a, b) => a + b, 0);
    const predicted = confusion.reduce((sum, row) => sum + row[i], 0);
    const precision = predicted ? tp / predicted : 0;
    const recall = support ? tp / support : 0;
    const f1 = precision + recall ? (2 * precision * recall) / (precision + recall) : 0;
    return { label, precision, recall, f1, support };
  });

  return { accuracy: trueY.length ? correct / trueY.length : 0, confusion, perClass };
}

/** Ocena na zbiorze TESTOWYM: model ML oraz klasyfikator regułowy (baseline) na tych samych próbkach. */
export function evaluateModel(model: tf.LayersModel, split: SplitResult): EvalReport {
  const test = split.test;
  const trueY = test.map((s) => GESTURE_IDS.indexOf(s.label));

  const modelY = tf.tidy(() => {
    const out = model.predict(tf.tensor2d(test.map((s) => s.features))) as tf.Tensor;
    return Array.from(out.argMax(1).dataSync());
  });
  const ruleY = test.map((s) =>
    GESTURE_IDS.indexOf(classifyGesture(fromFeatureVector(s.features)).gesture),
  );

  return {
    createdAt: new Date().toISOString(),
    classes: GESTURE_IDS,
    counts: { train: split.train.length, val: split.val.length, test: split.test.length },
    warnings: split.warnings,
    model: computeMetrics(trueY, modelY),
    rules: computeMetrics(trueY, ruleY),
  };
}
