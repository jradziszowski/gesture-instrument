import { useState } from 'react';
import { GESTURE_LABELS, type GestureId } from '../gestures/rules';
import { GESTURE_NOTES, type Instrument } from '../audio/instrument';
import type { GestureEvent } from '../audio/gestureTrigger';

type Props = {
  instrument: Instrument;
  lastEvent: GestureEvent | null;
};

export default function AudioPanel({ instrument, lastEvent }: Props) {
  const [enabled, setEnabled] = useState(instrument.ready);
  const [volume, setVolume] = useState(-8);
  const [error, setError] = useState('');

  const enable = async () => {
    try {
      await instrument.start();
      instrument.setVolumeDb(volume);
      setEnabled(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <section>
      <h2>Dźwięk</h2>
      <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
        <button onClick={enable} disabled={enabled}>
          {enabled ? 'Dźwięk włączony' : 'Włącz dźwięk'}
        </button>
        <label>
          Głośność: {volume} dB{' '}
          <input
            type="range"
            min={-40}
            max={0}
            value={volume}
            onChange={(e) => {
              const v = Number(e.target.value);
              setVolume(v);
              instrument.setVolumeDb(v);
            }}
          />
        </label>
      </div>
      {error && <p style={{ color: '#ff6680' }}>{error}</p>}
      <p style={{ fontFamily: 'monospace' }}>
        Ostatnie zdarzenie:{' '}
        {lastEvent
          ? `${lastEvent.type === 'on' ? 'START' : 'STOP '} ${GESTURE_LABELS[lastEvent.gesture]}`
          : '-'}
      </p>
      <table style={{ borderCollapse: 'collapse' }}>
        <thead>
          <tr>
            <th style={{ padding: '2px 12px', textAlign: 'left' }}>Gest</th>
            <th style={{ padding: '2px 12px', textAlign: 'left' }}>Dźwięk</th>
          </tr>
        </thead>
        <tbody>
          {(Object.keys(GESTURE_NOTES) as GestureId[]).map((id) => (
            <tr key={id}>
              <td style={{ padding: '2px 12px' }}>{GESTURE_LABELS[id]}</td>
              <td style={{ padding: '2px 12px' }}>{GESTURE_NOTES[id]!.join(' + ')}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
