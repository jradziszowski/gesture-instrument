import { useCallback, useMemo, useRef, useState } from 'react';
import type { NormalizedLandmark } from '@mediapipe/tasks-vision';
import HandTracker from './components/HandTracker';
import DataCollector from './components/DataCollector';
import { normalizeLandmarks } from './gestures/normalize';
import { classifyGesture, GESTURE_LABELS, type GestureId } from './gestures/rules';
import { GestureStabilizer } from './gestures/stabilizer';

type Tab = 'live' | 'collect';
const TABS: Array<[Tab, string]> = [
  ['live', 'Podgląd gestów'],
  ['collect', 'Zbieranie danych'],
];

export default function App() {
  const stabilizer = useMemo(() => new GestureStabilizer(5), []);
  const latest = useRef<NormalizedLandmark[] | null>(null);
  const [tab, setTab] = useState<Tab>('live');
  const [gesture, setGesture] = useState<GestureId>('NONE');
  const [fingers, setFingers] = useState('-----');
  const [debug, setDebug] = useState('');

  const handleLandmarks = useCallback(
    (landmarks: NormalizedLandmark[] | null) => {
      latest.current = landmarks;
      if (!landmarks) {
        setFingers('-----');
        setDebug('');
        setGesture(stabilizer.update('NONE'));
        return;
      }
      const { gesture: raw, fingers: states, metrics } = classifyGesture(
        normalizeLandmarks(landmarks),
      );
      setFingers(states.map((f) => (f ? '1' : '0')).join(''));
      setDebug(
        `kciuk=${metrics.thumb.toFixed(2)}  wsk=${metrics.fingers[0].toFixed(2)}  ` +
          `sro=${metrics.fingers[1].toFixed(2)}  ser=${metrics.fingers[2].toFixed(2)}  ` +
          `maly=${metrics.fingers[3].toFixed(2)}`,
      );
      setGesture(stabilizer.update(raw));
    },
    [stabilizer],
  );

  return (
    <main style={{ padding: 24 }}>
      <h1 style={{ fontSize: '1.8rem', lineHeight: 1.3 }}>
        Wirtualny instrument sterowany gestami dłoni
      </h1>
      <HandTracker onLandmarks={handleLandmarks} />
      <h2>Gest (reguły): {GESTURE_LABELS[gesture]}</h2>
      <p>Palce (kciuk, wskazujący, środkowy, serdeczny, mały): {fingers}</p>
      <p style={{ fontFamily: 'monospace', opacity: 0.8 }}>Debug: {debug || 'brak dłoni'}</p>

      <nav style={{ display: 'flex', gap: 8, margin: '16px 0' }}>
        {TABS.map(([id, name]) => (
          <button key={id} onClick={() => setTab(id)} disabled={tab === id}>
            {name}
          </button>
        ))}
      </nav>
      {tab === 'collect' && <DataCollector latestLandmarks={latest} />}
    </main>
  );
}
