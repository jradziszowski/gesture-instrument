import { openDB, type DBSchema } from 'idb';
import type { GestureId } from '../gestures/rules';

export type Sample = {
  id?: number; // nadawane przez IndexedDB - nigdy nie ustawiaj ręcznie
  label: GestureId;
  takeId: string; // jedno nagranie (seria próbek); podział zbiorów robimy po nagraniach
  features: number[]; // 63 liczby: znormalizowane landmarki
  createdAt: number;
};

interface GestureDB extends DBSchema {
  samples: {
    key: number;
    value: Sample;
    indexes: { 'by-take': string };
  };
}

const dbPromise = openDB<GestureDB>('gesture-instrument', 1, {
  upgrade(db) {
    const store = db.createObjectStore('samples', { keyPath: 'id', autoIncrement: true });
    store.createIndex('by-take', 'takeId');
  },
});

export async function addSamples(samples: Sample[]): Promise<void> {
  const db = await dbPromise;
  const tx = db.transaction('samples', 'readwrite');
  await Promise.all([
    ...samples.map((s) =>
      tx.store.add({
        label: s.label,
        takeId: s.takeId,
        features: s.features,
        createdAt: s.createdAt,
      }),
    ),
    tx.done,
  ]);
}

export async function getAllSamples(): Promise<Sample[]> {
  return (await dbPromise).getAll('samples');
}

export async function deleteTake(takeId: string): Promise<void> {
  const db = await dbPromise;
  const keys = await db.getAllKeysFromIndex('samples', 'by-take', takeId);
  const tx = db.transaction('samples', 'readwrite');
  await Promise.all([...keys.map((k) => tx.store.delete(k)), tx.done]);
}

export async function clearSamples(): Promise<void> {
  await (await dbPromise).clear('samples');
}
