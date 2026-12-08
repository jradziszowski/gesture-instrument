import { useRef, useState } from 'react';
import * as tf from '@tensorflow/tfjs';
import { GESTURE_IDS, GESTURE_LABELS } from '../gestures/rules';
import { getAllSamples } from '../storage/datasetDb';
import { downloadJson } from '../storage/files';
import { splitByTakes } from '../ml/dataset';
import { MODEL_DB_URL, MODEL_DOWNLOAD_URL, trainModel } from '../ml/trainer';
import { evaluateModel, type EvalReport, type Metrics } from '../ml/evaluate';
import { setModel } from '../ml/classifier';

type Props = { onModelChange: () => void };

const pct = (v: number) => `${(v * 100).toFixed(1)}%`;

function ConfusionMatrix({ title, metrics }: { title: string; metrics: Metrics }) {
  return (
    <div style={{ marginBottom: 24 }}>
      <h4>
        {title} - dokładność: {pct(metrics.accuracy)}
      </h4>
      <div style={{ overflowX: 'auto' }}>
        <table style={{ borderCollapse: 'collapse', fontSize: 13 }}>
          <thead>
            <tr>
              <th style={{ padding: 4 }}>prawda \ predykcja</th>
              {GESTURE_IDS.map((id) => (
                <th key={id} style={{ padding: 4 }}>
                  {id}
                </th>
              ))}
              <th style={{ padding: 4 }}>recall</th>
            </tr>
          </thead>
          <tbody>
            {metrics.confusion.map((row, i) => {
              const total = row.reduce((a, b) => a + b, 0) || 1;
              return (
                <tr key={GESTURE_IDS[i]}>
                  <th style={{ padding: 4, textAlign: 'left' }}>{GESTURE_IDS[i]}</th>
                  {row.map((count, j) => (
                    <td
                      key={j}
                      style={{
                        padding: 4,
                        textAlign: 'center',
                        background:
                          count === 0
                            ? 'transparent'
                            : i === j
                              ? `rgba(0,200,120,${0.15 + (0.6 * count) / total})`
                              : `rgba(255,60,90,${0.2 + (0.6 * count) / total})`,
                      }}
                    >
                      {count}
                    </td>
                  ))}
                  <td style={{ padding: 4 }}>{pct(metrics.perClass[i].recall)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function Trainer({ onModelChange }: Props) {
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState<string[]>([]);
  const [report, setReport] = useState<EvalReport | null>(null);
  const [error, setError] = useState('');
  const modelRef = useRef<tf.LayersModel | null>(null);

  const run = async () => {
    setBusy(true);
    setError('');
    setLog([]);
    setReport(null);
    try {
      const split = splitByTakes(await getAllSamples());
      if (split.train.length === 0 || split.test.length === 0) {
        throw new Error(
          'Za mało danych: potrzeba min. 3 nagrań dla gestów (zakładka „Zbieranie danych”).',
        );
      }
      const model = await trainModel(split, (p) =>
        setLog((prev) => [
          ...prev.slice(-99),
          `epoka ${p.epoch}: loss=${p.loss.toFixed(3)} acc=${pct(p.acc)} ` +
            `val_loss=${p.valLoss.toFixed(3)} val_acc=${pct(p.valAcc)}`,
        ]),
      );
      await model.save(MODEL_DB_URL);
      modelRef.current = model;
      setModel(model);
      setReport(evaluateModel(model, split));
      onModelChange();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section>
      <h2>Trening i ewaluacja</h2>
      <p style={{ maxWidth: 720 }}>
        Zbiór dzielony jest po nagraniach na train / val / test (ok. 70 / 15 / 15). Trening
        używa też lustrzanych odbić próbek treningowych. Wynik liczony jest na zbiorze
        testowym, którego model nigdy nie widział, i porównywany z klasyfikatorem regułowym.
      </p>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button onClick={run} disabled={busy}>
          {busy ? 'Trenowanie...' : 'Trenuj model'}
        </button>
        <button
          onClick={() => modelRef.current?.save(MODEL_DOWNLOAD_URL)}
          disabled={!modelRef.current}
        >
          Pobierz model (do public/models/)
        </button>
        <button
          onClick={() => report && downloadJson('evaluation-report.json', report, true)}
          disabled={!report}
        >
          Pobierz raport JSON
        </button>
      </div>
      {error && <p style={{ color: '#ff6680' }}>{error}</p>}

      {log.length > 0 && (
        <pre style={{ maxHeight: 160, overflow: 'auto', fontSize: 12 }}>{log.join('\n')}</pre>
      )}

      {report && (
        <div>
          <p>
            Próbki: train {report.counts.train}, val {report.counts.val}, test{' '}
            {report.counts.test}. <b>Model ML: {pct(report.model.accuracy)}</b> | Reguły:{' '}
            {pct(report.rules.accuracy)}
          </p>
          {report.warnings.length > 0 && (
            <ul>
              {report.warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          )}
          <ConfusionMatrix title="Model ML" metrics={report.model} />
          <ConfusionMatrix title="Klasyfikator regułowy" metrics={report.rules} />
          <h4>Metryki per gest (model ML)</h4>
          <table style={{ borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                {['Gest', 'Precision', 'Recall', 'F1', 'Próbki test'].map((h) => (
                  <th key={h} style={{ padding: '2px 12px', textAlign: 'left' }}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {report.model.perClass.map((c) => (
                <tr key={c.label}>
                  <td style={{ padding: '2px 12px' }}>{GESTURE_LABELS[c.label]}</td>
                  <td style={{ padding: '2px 12px' }}>{pct(c.precision)}</td>
                  <td style={{ padding: '2px 12px' }}>{pct(c.recall)}</td>
                  <td style={{ padding: '2px 12px' }}>{pct(c.f1)}</td>
                  <td style={{ padding: '2px 12px' }}>{c.support}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
