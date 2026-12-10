import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { NormalizedLandmark } from '@mediapipe/tasks-vision';
import HandTracker from './components/HandTracker';
import DataCollector from './components/DataCollector';
import Trainer from './components/Trainer';
import AudioPanel from './components/AudioPanel';
import Pads from './components/Pads';
import SoundCard from './components/SoundCard';
import { normalizeLandmarks, toFeatureVector } from './gestures/normalize';
import { classifyGesture, GESTURE_LABELS, type GestureId } from './gestures/rules';
import { GestureStabilizer } from './gestures/stabilizer';
import { isModelLoaded, loadModel, predictGesture } from './ml/classifier';
import { GESTURE_NOTES, Instrument } from './audio/instrument';
import { GestureTrigger, type GestureEvent } from './audio/gestureTrigger';
import {
  DEFAULT_MOTION_SETTINGS,
  MotionSmoother,
  extractMotion,
  type MotionSettings,
  type MotionState,
} from './audio/motion';

type Mode = 'play' | 'data';
type DataTab = 'collect' | 'train';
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

  const [mode, setMode] = useState<Mode>('play');
  const [dataTab, setDataTab] = useState<DataTab>('collect');
  const [source, setSource] = useState<Source>('rules');
  const sourceRef = useRef<Source>('rules');
  const [gesture, setGesture] = useState<GestureId>('NONE');
  const [fingers, setFingers] = useState('-----');
  const [modelReady, setModelReady] = useState(false);
  const [mlGesture, setMlGesture] = useState<GestureId>('NONE');
  const [mlConf, setMlConf] = useState(0);

  const [audioOn, setAudioOn] = useState(false);
  const [volume, setVolume] = useState(-8);
  const [audioError, setAudioError] = useState('');
  const [tapped, setTapped] = useState<GestureId | null>(null);

  useEffect(() => {
    loadModel().then(setModelReady);
    return () => instrument.dispose();
  }, [instrument]);

  const enableAudio = async () => {
    try {
      await instrument.start();
      instrument.setVolumeDb(volume);
      setAudioOn(true);
      setAudioError('');
    } catch (e) {
      setAudioError(e instanceof Error ? e.message : String(e));
    }
  };

  const changeVolume = (db: number) => {
    setVolume(db);
    instrument.setVolumeDb(db);
  };

  const tapPad = (g: GestureId) => {
    if (!audioOn) {
      setAudioError('Najpierw włącz dźwięk.');
      return;
    }
    instrument.noteOn(g);
    setTapped(g);
    window.setTimeout(() => {
      instrument.noteOff();
      setTapped(null);
    }, 350);
  };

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
      const { gesture: raw, fingers: states } = classifyGesture(points);
      setFingers(states.map((f) => (f ? '1' : '0')).join(''));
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

  const handVisible = fingers !== '-----';
  const mainGesture = source === 'ml' && modelReady ? mlGesture : gesture;
  const mainNotes = GESTURE_NOTES[mainGesture]?.join(' + ');
  const mismatch = modelReady && handVisible && gesture !== mlGesture;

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
          <span className={`pill ${audioOn ? 'on' : ''}`}>
            {audioOn ? 'Dźwięk włączony' : 'Dźwięk wyłączony'}
          </span>
        </div>
      </header>

      <div className="layout">
        <HandTracker
          onLandmarks={handleLandmarks}
          overlay={
            mainGesture !== 'NONE' && (
              <div className="badge">
                <b>{GESTURE_LABELS[mainGesture]}</b>
                {mainNotes && <span>{mainNotes}</span>}
              </div>
            )
          }
        />

        <aside className="side">
          <div className="card">
            <div className="label">Rozpoznany gest</div>
            <div className={`gesture-name ${mainGesture === 'NONE' ? 'idle' : ''}`}>
              {handVisible ? GESTURE_LABELS[mainGesture] : 'Pokaż dłoń'}
            </div>
            <div className="sub">
              {!handVisible
                ? 'Ustaw dłoń przed kamerą, aby zacząć grać'
                : source === 'ml' && modelReady
                  ? `Pewność modelu: ${mlConf}%`
                  : `Reguły geometryczne · palce ${fingers}`}
            </div>
            {source === 'ml' && modelReady && handVisible && (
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

          <SoundCard
            instrument={instrument}
            enabled={audioOn}
            onEnable={enableAudio}
            volume={volume}
            onVolume={changeVolume}
            error={audioError}
          />

          <div className={`card compare ${mismatch ? 'mismatch' : ''}`}>
            <div className="label">Porównanie klasyfikatorów</div>
            <p style={{ margin: '8px 0 2px' }}>
              <b>Reguły:</b> {handVisible ? GESTURE_LABELS[gesture] : '-'}
            </p>
            <p style={{ margin: 0 }}>
              <b>Model ML:</b>{' '}
              {!modelReady
                ? 'wytrenuj w zakładce Dane i ML'
                : handVisible
                  ? `${GESTURE_LABELS[mlGesture]} (${mlConf}%)`
                  : '-'}
            </p>
            {mismatch && <p className="warn">Klasyfikatory się nie zgadzają</p>}
          </div>
        </aside>
      </div>

      <Pads active={tapped ?? (handVisible ? mainGesture : 'NONE')} onTap={tapPad} />

      <nav className="tabs" aria-label="Widok">
        <button className={mode === 'play' ? 'active' : ''} onClick={() => setMode('play')}>
          Graj
        </button>
        <button className={mode === 'data' ? 'active' : ''} onClick={() => setMode('data')}>
          Dane i ML
        </button>
      </nav>

      {mode === 'play' && (
        <AudioPanel
          lastEvent={lastEvent}
          motion={motion}
          settings={motionSettings}
          onSettingsChange={changeMotionSettings}
        />
      )}

      {mode === 'data' && (
        <>
          <div className="segmented" role="group" aria-label="Narzędzia ML">
            <button
              className={dataTab === 'collect' ? 'active' : ''}
              onClick={() => setDataTab('collect')}
            >
              Zbieranie danych
            </button>
            <button
              className={dataTab === 'train' ? 'active' : ''}
              onClick={() => setDataTab('train')}
            >
              Trening i ewaluacja
            </button>
          </div>
          <section className="card">
            {dataTab === 'collect' && <DataCollector latestLandmarks={latest} />}
            {dataTab === 'train' && (
              <Trainer onModelChange={() => setModelReady(isModelLoaded())} />
            )}
          </section>
        </>
      )}
    </div>
  );
}
