import { GESTURE_IDS } from '../gestures/rules';
import { flipFeatureVectorX } from '../gestures/normalize';
import type { Sample } from '../storage/datasetDb';

export const FEATURE_SIZE = 63; // 21 punktów x (x, y, z)

// ---------- plik zbioru danych (ml/data/dataset.json) ----------

export function buildDatasetFile(samples: Sample[]) {
  return {
    version: 1,
    classes: GESTURE_IDS,
    featureSize: FEATURE_SIZE,
    samples: samples.map((s) => ({
      label: s.label,
      takeId: s.takeId,
      features: s.features.map((v) => Math.round(v * 1e5) / 1e5),
      createdAt: s.createdAt,
    })),
  };
}

export function parseDatasetFile(json: unknown): Sample[] {
  const file = json as { samples?: Sample[] };
  if (!file || !Array.isArray(file.samples)) throw new Error('To nie jest plik zbioru danych.');
  return file.samples.map((s, i) => {
    if (!GESTURE_IDS.includes(s.label)) throw new Error(`Próbka ${i}: nieznany gest "${s.label}".`);
    if (!Array.isArray(s.features) || s.features.length !== FEATURE_SIZE)
      throw new Error(`Próbka ${i}: zła liczba cech.`);
    return { label: s.label, takeId: s.takeId, features: s.features, createdAt: s.createdAt };
  });
}

// ---------- podział train / val / test ----------

export type SplitResult = {
  train: Sample[];
  val: Sample[];
  test: Sample[];
  warnings: string[];
};

// deterministyczny generator liczb losowych (ten sam podział przy tym samym zbiorze)
function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Podział po NAGRANIACH (nie po pojedynczych próbkach), osobno dla każdego gestu.
 * Kolejne klatki jednego nagrania są prawie identyczne - gdyby trafiły jednocześnie
 * do zbioru treningowego i testowego, wynik testu byłby zawyżony (wyciek danych).
 * Dla gestu potrzeba min. 3 nagrań (po jednym na train / val / test).
 */
export function splitByTakes(
  samples: Sample[],
  seed = 42,
  valFrac = 0.15,
  testFrac = 0.15,
): SplitResult {
  const rand = mulberry32(seed);
  const result: SplitResult = { train: [], val: [], test: [], warnings: [] };

  for (const label of GESTURE_IDS) {
    const takes = new Map<string, Sample[]>();
    for (const s of samples) {
      if (s.label !== label) continue;
      const arr = takes.get(s.takeId);
      if (arr) arr.push(s);
      else takes.set(s.takeId, [s]);
    }

    const ids = [...takes.keys()].sort();
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }

    const n = ids.length;
    if (n === 0) {
      result.warnings.push(`${label}: brak danych`);
      continue;
    }
    if (n < 3) {
      result.warnings.push(`${label}: tylko ${n} nagrań (min. 3) - całość trafia do treningu`);
      ids.forEach((id) => result.train.push(...takes.get(id)!));
      continue;
    }
    const nTest = Math.max(1, Math.round(n * testFrac));
    const nVal = Math.max(1, Math.round(n * valFrac));
    ids.forEach((id, i) => {
      const target = i < nTest ? result.test : i < nTest + nVal ? result.val : result.train;
      target.push(...takes.get(id)!);
    });
  }
  return result;
}

/** Zamiana próbek na tablice wejścia/etykiet; opcjonalnie dodaje odbicia lustrzane (augmentacja). */
export function toXY(samples: Sample[], augmentFlip = false) {
  const xs: number[][] = [];
  const ys: number[] = [];
  for (const s of samples) {
    const y = GESTURE_IDS.indexOf(s.label);
    xs.push(s.features);
    ys.push(y);
    if (augmentFlip) {
      xs.push(flipFeatureVectorX(s.features));
      ys.push(y);
    }
  }
  return { xs, ys };
}
