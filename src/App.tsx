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
import {
  DEFAULT_MOTION_SETTINGS,
  MotionSmoother,
  extractMotion,
  type MotionSettings,
  type MotionState,
} from './audio/motion';

type Tab = 'live' | 'audio' | 'collect' | 'train';
const TABS: Array<[Tab, string]> = [
  ['live', 'Podgląd'],
  ['audio', 'Dźwięk'],
  ['collect', 'Zbieranie danych'],
  ['train', 'Trening i ewaluacja'],
];

type Source = 'rules' | 'ml';
const SOURCES: Array<[Source, string]> = [
  ['rules', 'Reguły'],
  ['ml', 'Model ML'],
];

const FINGER_NAMES = ['Kciuk', 'Wskazujący', 'Środkowy', 'Serdeczny', 'Mały'];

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
  const motionSmoother = useMemo(() => new MotionSmoother(), []);
  const [motion, setMotion] = useState<MotionState | null>(null);
  const [motionSettings, setMotionSettings] = useState<MotionSettings>(DEFAULT_MOTION_SETTINGS);
  const motionSettingsRef = useRef<MotionSettings>(DEFAULT_MOTION_SETTINGS);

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

  const changeMotionSettings = (s: MotionSettings) => {
    motionSettingsRef.current = s;
    setMotionSettings(s);
  };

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
        motionSmoother.reset();
        setMotion(null);
        instrument.resetMotion();
        trigger.update(sourceRef.current === 'ml' ? ml : rule);
        return;
      }
      const points = normalizeLandmarks(landmarks);

      // ruch dłoni -> parametry dźwięku
      const smoothed = motionSmoother.update(extractMotion(landmarks));
      setMotion(smoothed);
      instrument.applyMotion(smoothed, motionSettingsRef.current);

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
    [ruleStabilizer, mlStabilizer, trigger, motionSmoother, instrument],
  );

  const mainGesture = source === 'ml' && modelReady ? mlGesture : gesture;
  const handVisible = fingers !== '-----';

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <div className="logo" aria-hidden>
            ✋
          </div>
          <div>
            <h1>Wirtualny instrument</h1>
            <p>Gesty dłoni zamieniają się w dźwięk</p>
          </div>
        </div>
        <div className="pills">
          <span className={`pill ${handVisible ? 'on' : ''}`}>
            {handVisible ? 'Dłoń wykryta' : 'Brak dłoni'}
          </span>
          <span className={`pill ${modelReady ? 'on' : ''}`}>
            {modelReady ? 'Model ML gotowy' : 'Model ML: brak'}
          </span>
          <span className={`pill ${instrument.ready ? 'on' : ''}`}>
            {instrument.ready ? 'Dźwięk włączony' : 'Dźwięk wyłączony'}
          </span>
        </div>
      </header>

      <div className="layout">
        <HandTracker onLandmarks={handleLandmarks} />

        <aside className="side">
          <div className="card">
            <div className="label">Rozpoznany gest</div>
            <div className={`gesture-name ${mainGesture === 'NONE' ? 'idle' : ''}`}>
              {GESTURE_LABELS[mainGesture]}
            </div>
            <div className="sub">
              {source === 'ml' && modelReady
                ? `Pewność modelu: ${mlConf}%`
                : `Reguły geometryczne · palce ${fingers}`}
            </div>
            {source === 'ml' && modelReady && (
              <div className="bar" aria-hidden>
                <span style={{ width: `${mlConf}%` }} />
              </div>
            )}

            <div className="label" style={{ marginTop: 18 }}>
              Źródło gestów dla dźwięku
            </div>
            <div className="segmented" role="group" aria-label="Źródło gestów">
              {SOURCES.map(([id, name]) => (
                <button
                  key={id}
                  className={source === id ? 'active' : ''}
                  disabled={id === 'ml' && !modelReady}
                  onClick={() => changeSource(id)}
                >
                  {name}
                </button>
              ))}
            </div>

            <div className="label">Palce</div>
            <div className="fingers">
              {FINGER_NAMES.map((name, i) => (
                <div key={name} className={`finger ${fingers[i] === '1' ? 'up' : ''}`}>
                  {name}
                </div>
              ))}
            </div>
          </div>

          <div className="card">
            <div className="label">Porównanie klasyfikatorów</div>
            <p style={{ margin: '8px 0 2px' }}>
              <b>Reguły:</b> {GESTURE_LABELS[gesture]}
            </p>
            <p style={{ margin: 0 }}>
              <b>Model ML:</b>{' '}
              {modelReady ? `${GESTURE_LABELS[mlGesture]} (${mlConf}%)` : 'wytrenuj w zakładce Trening'}
            </p>
          </div>
        </aside>
      </div>

      <nav className="tabs" aria-label="Sekcje">
        {TABS.map(([id, name]) => (
          <button key={id} className={tab === id ? 'active' : ''} onClick={() => setTab(id)}>
            {name}
          </button>
        ))}
      </nav>

      <section className="card">
        {tab === 'live' && (
          <>
            <h2>Jak grać</h2>
            <p className="sub">
              Wejdź w zakładkę „Dźwięk”, kliknij „Włącz dźwięk” i pokaż gest do kamery. Każdy gest
              gra własny dźwięk, dopóki go trzymasz. Pięść albo zniknięcie dłoni wyciszają
              instrument.
            </p>
            <h3>Podgląd techniczny</h3>
            <p className="mono">{debug || 'brak dłoni w kadrze'}</p>
          </>
        )}
        {tab === 'audio' && (
          <AudioPanel
            instrument={instrument}
            lastEvent={lastEvent}
            motion={motion}
            settings={motionSettings}
            onSettingsChange={changeMotionSettings}
          />
        )}
        {tab === 'collect' && <DataCollector latestLandmarks={latest} />}
        {tab === 'train' && <Trainer onModelChange={() => setModelReady(isModelLoaded())} />}
      </section>
    </div>
  );
}
