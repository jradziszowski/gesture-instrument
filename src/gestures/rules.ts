import { distance, type Point } from './normalize';

/** Stan palców: [kciuk, wskazujący, środkowy, serdeczny, mały] - true = wyprostowany. */
export type FingerState = [boolean, boolean, boolean, boolean, boolean];

export type GestureId =
  | 'NONE'
  | 'ONE'
  | 'TWO'
  | 'THREE'
  | 'FOUR'
  | 'FIVE'
  | 'THUMB'
  | 'PINKY'
  | 'SHAKA'
  | 'ROCK';

export const GESTURE_LABELS: Record<GestureId, string> = {
  NONE: 'Brak gestu',
  ONE: 'Jeden palec',
  TWO: 'Dwa palce',
  THREE: 'Trzy palce',
  FOUR: 'Cztery palce',
  FIVE: 'Otwarta dłoń',
  THUMB: 'Kciuk',
  PINKY: 'Mały palec',
  SHAKA: 'Shaka',
  ROCK: 'Rock',
};

/** Kolejność klas używana w zbiorze danych i w wyjściu modelu ML. Nie zmieniaj po zebraniu danych! */
export const GESTURE_IDS = Object.keys(GESTURE_LABELS) as GestureId[];

// Gesty specjalne, sprawdzane w pierwszej kolejności.
// Klucz = stany palców (kciuk, wskazujący, środkowy, serdeczny, mały):
// '1' = wyprostowany, '0' = zgięty, '?' = dowolny.
const SPECIAL: Array<[string, GestureId]> = [
  ['10000', 'THUMB'],
  ['00001', 'PINKY'],
  ['10001', 'SHAKA'],
  ['?1001', 'ROCK'],
];

// Gesty liczbowe: rozpoznawane po LICZBIE wyprostowanych palców (kciuk też się liczy),
// niezależnie od tego, które to palce, np. środkowy + serdeczny + mały = trzy palce.
const BY_COUNT: GestureId[] = ['NONE', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE'];

function matchGesture(key: string): GestureId {
  for (const [pattern, id] of SPECIAL) {
    if ([...pattern].every((c, i) => c === '?' || c === key[i])) return id;
  }
  const count = [...key].filter((c) => c === '1').length;
  // Pojedynczy palec liczy się jako "jeden" tylko dla wskazującego
  // (sam środkowy lub serdeczny to najczęściej przypadkowe ułożenie dłoni).
  if (count === 1) return key === '01000' ? 'ONE' : 'NONE';
  return BY_COUNT[count] ?? 'NONE'; // pięść (00000) = brak gestu
}

// ---- Progi do dostrojenia (wartości z panelu debug w App) ----
// Palce (wskazujący..mały): stosunek |czubek - nadgarstek| / |początek palca (MCP) - nadgarstek|.
// Wyprostowany palec ma ok. 1.7-2.0, zgięty ok. 0.8-1.2.
const FINGER_RATIO_MIN = 1.5;
// Kciuk: odległość czubka kciuka od podstawy małego palca (w jednostkach rozmiaru dłoni).
// Kciuk odwiedziony ma ok. 1.6 i więcej, schowany w dłoni poniżej ok. 1.0.
const THUMB_DIST_MIN = 1.3;

// indeksy landmarków MediaPipe: [czubek, początek palca MCP]
const FINGERS: Array<[number, number]> = [
  [8, 5], // wskazujący
  [12, 9], // środkowy
  [16, 13], // serdeczny
  [20, 17], // mały
];

export type FingerMetrics = {
  /** odległość czubka kciuka od podstawy małego palca */
  thumb: number;
  /** stosunki dla: wskazujący, środkowy, serdeczny, mały */
  fingers: [number, number, number, number];
};

/** Surowe wartości, na podstawie których podejmowana jest decyzja (przydatne do strojenia). */
export function getFingerMetrics(p: Point[]): FingerMetrics {
  const wrist = p[0];
  const ratios = FINGERS.map(
    ([tip, mcp]) => distance(p[tip], wrist) / (distance(p[mcp], wrist) || 1e-6),
  );
  return {
    thumb: distance(p[4], p[17]),
    fingers: ratios as FingerMetrics['fingers'],
  };
}

export function getFingerStates(m: FingerMetrics): FingerState {
  return [
    m.thumb > THUMB_DIST_MIN,
    m.fingers[0] > FINGER_RATIO_MIN,
    m.fingers[1] > FINGER_RATIO_MIN,
    m.fingers[2] > FINGER_RATIO_MIN,
    m.fingers[3] > FINGER_RATIO_MIN,
  ];
}

/** Punkty powinny być już znormalizowane (normalizeLandmarks). */
export function classifyGesture(p: Point[]): {
  gesture: GestureId;
  fingers: FingerState;
  metrics: FingerMetrics;
} {
  const metrics = getFingerMetrics(p);
  const fingers = getFingerStates(metrics);
  const key = fingers.map((f) => (f ? '1' : '0')).join('');
  return { gesture: matchGesture(key), fingers, metrics };
}
