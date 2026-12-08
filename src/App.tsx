import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { NormalizedLandmark } from '@mediapipe/tasks-vision';
import HandTracker from './components/HandTracker';
import DataCollector from './components/DataCollector';
import Trainer from './components/Trainer';
import AudioPanel from './components/AudioPanel';
import { normalizeLandmarks, toFeatureVector } from './gestures/normalize';
import { classifyGesture, GESTURE_LABELS, type GestureId } from './gestures/rules';
import { GestureStabilizer } from './gestures/stabilizer';
import { isModelLoaded, loadModel, predictGesture } from './ml/classifier';
import { Instrument } from './audio/instrument';
import { GestureTrigger, type GestureEvent } from './audio/gestureTrigger';

type Tab = 'live' | 'audio' | 'collect' | 'train';
const TABS: Array<[Tab, string]> = [
  ['live', 'Podgląd gestów'],
  ['audio', 'Dźwięk'],
  ['collect', 'Zbieranie danych'],
  ['train', 'Trening i ewaluacja'],
];

type Source = 'rules' | 'ml';

/** Poniżej tej pewności model ML zwraca „Brak gestu”. */
const CONFIDENCE_MIN = 0.7;

export default function App() {
  const ruleStabilizer = useMemo(() => new GestureStabilizer(5), []);
  const mlStabilizer = useMemo(() => new GestureStabilizer(5), []);
  const instrument = useMemo(() => new Instrument(), []);
  const [lastEvent, setLastEvent] = useState<GestureEvent | null>(null);
  const trigger = useMemo(
    () =>
      new GestureTrigger((e) => {
        if (e.type === 'on') instrument.noteOn(e.gesture);
        else instrument.noteOff();
        setLastEvent(e);
      }),
    [instrument],
  );
  const latest = useRef<NormalizedLandmark[] | null>(null);

  const [tab, setTab] = useState<Tab>('live');
  const [source, setSource] = useState<Source>('rules');
  const sourceRef = useRef<Source>('rules');
  const [gesture, setGesture] = useState<GestureId>('NONE');
  const [fingers, setFingers] = useState('-----');
  const [debug, setDebug] = useState('');
  const [modelReady, setModelReady] = useState(false);
  const [mlGesture, setMlGesture] = useState<GestureId>('NONE');
  const [mlConf, setMlConf] = useState(0);

  useEffect(() => {
    loadModel().then(setModelReady);
    return () => instrument.dispose();
  }, [instrument]);

  const changeSource = (s: Source) => {
    sourceRef.current = s;
    setSource(s);
  };

  const handleLandmarks = useCallback(
    (landmarks: NormalizedLandmark[] | null) => {
      latest.current = landmarks;
      if (!landmarks) {
        setFingers('-----');
        setDebug('');
        const rule = ruleStabilizer.update('NONE');
        const ml = mlStabilizer.update('NONE');
        setGesture(rule);
        setMlGesture(ml);
        setMlConf(0);
        trigger.update(sourceRef.current === 'ml' ? ml : rule);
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
      const rule = ruleStabilizer.update(raw);
      setGesture(rule);

      // klasyfikator ML (jeśli model jest załadowany)
      let ml = mlStabilizer.update('NONE');
      const pred = predictGesture(toFeatureVector(points));
      if (pred) {
        ml = mlStabilizer.update(pred.confidence >= CONFIDENCE_MIN ? pred.gesture : 'NONE');
        setMlGesture(ml);
        setMlConf(Math.round(pred.confidence * 100));
      }

      // dźwięk: zdarzenia tylko przy zmianie stabilnego gestu z wybranego źródła
      trigger.update(sourceRef.current === 'ml' ? ml : rule);
    },
    [ruleStabilizer, mlStabilizer, trigger],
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
        {modelReady
          ? `${GESTURE_LABELS[mlGesture]} (${mlConf}%)`
          : 'brak - wytrenuj w zakładce Trening'}
      </h2>
      <p>
        Źródło gestów dla dźwięku:{' '}
        <select value={source} onChange={(e) => changeSource(e.target.value as Source)}>
          <option value="rules">Reguły</option>
          <option value="ml" disabled={!modelReady}>
            Model ML
          </option>
        </select>
      </p>
      <p>Palce (kciuk, wskazujący, środkowy, serdeczny, mały): {fingers}</p>
      <p style={{ fontFamily: 'monospace', opacity: 0.8 }}>Debug: {debug || 'brak dłoni'}</p>

      <nav style={{ display: 'flex', gap: 8, margin: '16px 0' }}>
        {TABS.map(([id, name]) => (
          <button key={id} onClick={() => setTab(id)} disabled={tab === id}>
            {name}
          </button>
        ))}
      </nav>
      {tab === 'audio' && <AudioPanel instrument={instrument} lastEvent={lastEvent} />}
      {tab === 'collect' && <DataCollector latestLandmarks={latest} />}
      {tab === 'train' && <Trainer onModelChange={() => setModelReady(isModelLoaded())} />}
    </main>
  );
}
