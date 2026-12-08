import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type MutableRefObject,
} from 'react';
import type { NormalizedLandmark } from '@mediapipe/tasks-vision';
import { GESTURE_IDS, GESTURE_LABELS, type GestureId } from '../gestures/rules';
import { normalizeLandmarks, toFeatureVector } from '../gestures/normalize';
import {
  addSamples,
  clearSamples,
  deleteTake,
  getAllSamples,
  type Sample,
} from '../storage/datasetDb';
import { downloadJson, readJsonFile } from '../storage/files';
import { buildDatasetFile, parseDatasetFile, splitByTakes } from '../ml/dataset';

type Props = {
  /** Najnowsze landmarki z kamery (aktualizowane przez App w każdej klatce). */
  latestLandmarks: MutableRefObject<NormalizedLandmark[] | null>;
};

const COUNTDOWN_S = 3; // czas na ustawienie dłoni
const DURATION_S = 4; // długość jednego nagrania
const INTERVAL_MS = 100; // jedna próbka co 100 ms (ok. 40 na nagranie)
const MIN_SAMPLES = 15; // krótsze nagrania (dłoń znikała z kadru) są odrzucane

type Phase = 'idle' | 'countdown' | 'recording';

export default function DataCollector({ latestLandmarks }: Props) {
  const [label, setLabel] = useState<GestureId>('ONE');
  const [phase, setPhase] = useState<Phase>('idle');
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [message, setMessage] = useState('');
  const [samples, setSamples] = useState<Sample[]>([]);
  const timers = useRef<number[]>([]);

  const refresh = useCallback(async () => setSamples(await getAllSamples()), []);

  useEffect(() => {
    refresh();
    const pending = timers.current;
    return () => pending.forEach((id) => (window.clearInterval(id), window.clearTimeout(id)));
  }, [refresh]);

  const stats = useMemo(() => {
    const split = splitByTakes(samples);
    const rows = GESTURE_IDS.map((id) => ({
      id,
      samples: samples.filter((s) => s.label === id).length,
      takes: new Set(samples.filter((s) => s.label === id).map((s) => s.takeId)).size,
      train: split.train.filter((s) => s.label === id).length,
      val: split.val.filter((s) => s.label === id).length,
      test: split.test.filter((s) => s.label === id).length,
    }));
    return { split, rows };
  }, [samples]);

  const finishTake = async (collected: Sample[]) => {
    if (collected.length < MIN_SAMPLES) {
      setMessage(`Odrzucono: tylko ${collected.length} próbek (dłoń nie była stale widoczna).`);
    } else {
      await addSamples(collected);
      setMessage(`Zapisano nagranie: ${collected.length} próbek.`);
      await refresh();
    }
    setPhase('idle');
  };

  const beginCapture = (currentLabel: GestureId) => {
    setPhase('recording');
    const takeId = `${currentLabel}-${Date.now()}`;
    const collected: Sample[] = [];
    const startedAt = Date.now();
    setSecondsLeft(DURATION_S);

    const interval = window.setInterval(() => {
      const elapsed = (Date.now() - startedAt) / 1000;
      setSecondsLeft(Math.max(0, Math.ceil(DURATION_S - elapsed)));
      const landmarks = latestLandmarks.current;
      if (landmarks) {
        collected.push({
          label: currentLabel,
          takeId,
          features: toFeatureVector(normalizeLandmarks(landmarks)),
          createdAt: Date.now(),
        });
      }
      if (elapsed >= DURATION_S) {
        window.clearInterval(interval);
        void finishTake(collected);
      }
    }, INTERVAL_MS);
    timers.current.push(interval);
  };

  const startRecording = () => {
    if (phase !== 'idle') return;
    const currentLabel = label;
    setMessage('');
    setPhase('countdown');
    let left = COUNTDOWN_S;
    setSecondsLeft(left);
    const countdown = window.setInterval(() => {
      left -= 1;
      if (left > 0) {
        setSecondsLeft(left);
        return;
      }
      window.clearInterval(countdown);
      beginCapture(currentLabel);
    }, 1000);
    timers.current.push(countdown);
  };

  const undoLastTake = async () => {
    const all = await getAllSamples();
    const last = all[all.length - 1];
    if (!last) return;
    await deleteTake(last.takeId);
    setMessage(`Usunięto ostatnie nagranie (${GESTURE_LABELS[last.label]}).`);
    await refresh();
  };

  const clearAll = async () => {
    if (!window.confirm('Usunąć WSZYSTKIE próbki z przeglądarki?')) return;
    await clearSamples();
    setMessage('Wyczyszczono zbiór danych.');
    await refresh();
  };

  const exportDataset = () => downloadJson('dataset.json', buildDatasetFile(samples));

  const importDataset = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const imported = parseDatasetFile(await readJsonFile(file));
      await addSamples(imported);
      setMessage(`Zaimportowano ${imported.length} próbek (dodane do istniejących).`);
      await refresh();
    } catch (err) {
      setMessage(`Błąd importu: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const busy = phase !== 'idle';

  return (
    <section>
      <h2>Zbieranie danych</h2>
      <p style={{ maxWidth: 720 }}>
        Wybierz gest, kliknij „Nagraj”, ustaw dłoń i trzymaj gest przez {DURATION_S} s. Zbierz{' '}
        <b>min. 8 nagrań na gest</b> i w każdym zmieniaj warunki: odległość od kamery, obrót
        dłoni, wnętrze/grzbiet dłoni, lewą/prawą rękę, położenie w kadrze, a w gestach 2, 3 i 4
        kciuk schowany lub odstawiony. Do klasy „Brak gestu” nagrywaj pięść, luźną dłoń i
        ruch między gestami.
      </p>

      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <select
          value={label}
          disabled={busy}
          onChange={(e) => setLabel(e.target.value as GestureId)}
        >
          {GESTURE_IDS.map((id) => (
            <option key={id} value={id}>
              {GESTURE_LABELS[id]}
            </option>
          ))}
        </select>
        <button onClick={startRecording} disabled={busy}>
          Nagraj
        </button>
        <button onClick={undoLastTake} disabled={busy || samples.length === 0}>
          Cofnij ostatnie nagranie
        </button>
        <strong>
          {phase === 'countdown' && `Przygotuj się: ${secondsLeft}`}
          {phase === 'recording' && `Nagrywanie... ${secondsLeft}`}
        </strong>
      </div>
      {message && <p>{message}</p>}

      <table style={{ marginTop: 12, borderCollapse: 'collapse' }}>
        <thead>
          <tr>
            {['Gest', 'Nagrania', 'Próbki', 'Train', 'Val', 'Test'].map((h) => (
              <th key={h} style={{ padding: '2px 12px', textAlign: 'left' }}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {stats.rows.map((r) => (
            <tr key={r.id}>
              <td style={{ padding: '2px 12px' }}>{GESTURE_LABELS[r.id]}</td>
              <td style={{ padding: '2px 12px' }}>{r.takes}</td>
              <td style={{ padding: '2px 12px' }}>{r.samples}</td>
              <td style={{ padding: '2px 12px' }}>{r.train}</td>
              <td style={{ padding: '2px 12px' }}>{r.val}</td>
              <td style={{ padding: '2px 12px' }}>{r.test}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {stats.split.warnings.length > 0 && (
        <ul>
          {stats.split.warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      )}

      <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
        <button onClick={exportDataset} disabled={samples.length === 0}>
          Eksportuj dataset.json
        </button>
        <label>
          Importuj: <input type="file" accept="application/json" onChange={importDataset} />
        </label>
        <button onClick={clearAll} disabled={busy || samples.length === 0}>
          Wyczyść wszystko
        </button>
      </div>
    </section>
  );
}
