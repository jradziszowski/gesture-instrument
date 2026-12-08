import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { NormalizedLandmark } from '@mediapipe/tasks-vision';
import HandTracker from './components/HandTracker';
import DataCollector from './components/DataCollector';
import Trainer from './components/Trainer';
import { normalizeLandmarks, toFeatureVector } from './gestures/normalize';
import { classifyGesture, GESTURE_LABELS, type GestureId } from './gestures/rules';
import { GestureStabilizer } from './gestures/stabilizer';
import { isModelLoaded, loadModel, predictGesture } from './ml/classifier';

type Tab = 'live' | 'collect' | 'train';
const TABS: Array<[Tab, string]> = [
  ['live', 'Podgląd gestów'],
  ['collect', 'Zbieranie danych'],
  ['train', 'Trening i ewaluacja'],
];

/** Poniżej tej pewności model ML zwraca „Brak gestu”. */
const CONFIDENCE_MIN = 0.7;

export default function App() {
  const ruleStabilizer = useMemo(() => new GestureStabilizer(5), []);
  const mlStabilizer = useMemo(() => new GestureStabilizer(5), []);
  const latest = useRef<NormalizedLandmark[] | null>(null);

  const [tab, setTab] = useState<Tab>('live');
  const [gesture, setGesture] = useState<GestureId>('NONE');
  const [fingers, setFingers] = useState('-----');
  const [debug, setDebug] = useState('');
  const [modelReady, setModelReady] = useState(false);
  const [mlGesture, setMlGesture] = useState<GestureId>('NONE');
  const [mlConf, setMlConf] = useState(0);

  useEffect(() => {
    loadModel().then(setModelReady);
  }, []);

  const handleLandmarks = useCallback(
    (landmarks: NormalizedLandmark[] | null) => {
      latest.current = landmarks;
      if (!landmarks) {
        setFingers('-----');
        setDebug('');
        setGesture(ruleStabilizer.update('NONE'));
        setMlGesture(mlStabilizer.update('NONE'));
        setMlConf(0);
        return;
      }
      const points = normalizeLandmarks(landmarks);

      // klasyfikator regułowy
      const { gesture: raw, fingers: states, metrics } = classifyGesture(points);
      setFingers(states.map((f) => (f ? '1' : '0')).join(''));
      setDebug(
        `kciuk=${metrics.thumb.toFixed(2)}  wsk=${metrics.fingers[0].toFixed(2)}  ` +
          `sro=${metrics.fingers[1].toFixed(2)}  ser=${metrics.fingers[2].toFixed(2)}  ` +
          `maly=${metrics.fingers[3].toFixed(2)}`,
      );
      setGesture(ruleStabilizer.update(raw));

      // klasyfikator ML (jeśli model jest załadowany)
      const ml = predictGesture(toFeatureVector(points));
      if (ml) {
        setMlGesture(mlStabilizer.update(ml.confidence >= CONFIDENCE_MIN ? ml.gesture : 'NONE'));
        setMlConf(Math.round(ml.confidence * 100));
      }
    },
    [ruleStabilizer, mlStabilizer],
  );

  return (
    <main style={{ padding: 24 }}>
      <h1 style={{ fontSize: '1.8rem', lineHeight: 1.3 }}>
        Wirtualny instrument sterowany gestami dłoni
      </h1>
      <HandTracker onLandmarks={handleLandmarks} />
      <h2>Reguły: {GESTURE_LABELS[gesture]}</h2>
      <h2>
        Model ML:{' '}
        {modelReady ? `${GESTURE_LABELS[mlGesture]} (${mlConf}%)` : 'brak - wytrenuj w zakładce Trening'}
      </h2>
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
      {tab === 'train' && <Trainer onModelChange={() => setModelReady(isModelLoaded())} />}
    </main>
  );
}
