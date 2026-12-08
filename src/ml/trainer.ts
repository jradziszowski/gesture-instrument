import * as tf from '@tensorflow/tfjs';
import { GESTURE_IDS } from '../gestures/rules';
import { FEATURE_SIZE, toXY, type SplitResult } from './dataset';

export const MODEL_DB_URL = 'indexeddb://gesture-model';
export const MODEL_DOWNLOAD_URL = 'downloads://gesture-model';

export type EpochInfo = {
  epoch: number;
  loss: number;
  acc: number;
  valLoss: number;
  valAcc: number;
};

/** Mała sieć gęsta: 63 cechy -> 64 -> 32 -> klasy. Wystarczy do klasyfikacji pozy dłoni. */
export function buildModel(): tf.LayersModel {
  const model = tf.sequential();
  model.add(tf.layers.dense({ inputShape: [FEATURE_SIZE], units: 64, activation: 'relu' }));
  model.add(tf.layers.dropout({ rate: 0.2 }));
  model.add(tf.layers.dense({ units: 32, activation: 'relu' }));
  model.add(tf.layers.dense({ units: GESTURE_IDS.length, activation: 'softmax' }));
  model.compile({
    optimizer: tf.train.adam(0.001),
    loss: 'categoricalCrossentropy',
    metrics: ['accuracy'],
  });
  return model;
}

function oneHot(ys: number[]): tf.Tensor2D {
  return tf.tidy(() =>
    tf.cast(tf.oneHot(tf.tensor1d(ys, 'int32'), GESTURE_IDS.length), 'float32'),
  ) as tf.Tensor2D;
}

/**
 * Trening z wczesnym zatrzymaniem (patience epok bez poprawy val_loss).
 * Zbiór treningowy jest powiększany o odbicia lustrzane (symulacja drugiej dłoni).
 */
export async function trainModel(
  split: SplitResult,
  onEpoch: (info: EpochInfo) => void,
  maxEpochs = 100,
  patience = 12,
): Promise<tf.LayersModel> {
  const train = toXY(split.train, true);
  const val = toXY(split.val, false);
  const xs = tf.tensor2d(train.xs, [train.xs.length, FEATURE_SIZE]);
  const ys = oneHot(train.ys);
  const hasVal = val.xs.length > 0;
  const xv = hasVal ? tf.tensor2d(val.xs, [val.xs.length, FEATURE_SIZE]) : null;
  const yv = hasVal ? oneHot(val.ys) : null;

  const model = buildModel();
  let best = Infinity;
  let wait = 0;

  try {
    await model.fit(xs, ys, {
      epochs: maxEpochs,
      batchSize: 32,
      shuffle: true,
      validationData: xv && yv ? [xv, yv] : undefined,
      callbacks: {
        onEpochEnd: async (epoch, logs) => {
          const l = logs ?? {};
          onEpoch({
            epoch: epoch + 1,
            loss: l.loss ?? NaN,
            acc: l.acc ?? NaN,
            valLoss: l.val_loss ?? NaN,
            valAcc: l.val_acc ?? NaN,
          });
          const monitored = l.val_loss ?? l.loss ?? Infinity;
          if (monitored < best - 1e-4) {
            best = monitored;
            wait = 0;
          } else if (++wait >= patience) {
            model.stopTraining = true;
          }
          await tf.nextFrame();
        },
      },
    });
  } finally {
    xs.dispose();
    ys.dispose();
    xv?.dispose();
    yv?.dispose();
  }
  return model;
}
