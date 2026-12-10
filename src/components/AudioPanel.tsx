import { useState } from 'react';
import { GESTURE_LABELS, type GestureId } from '../gestures/rules';
import { GESTURE_NOTES, type Instrument } from '../audio/instrument';
import type { GestureEvent } from '../audio/gestureTrigger';
import type { MotionSettings, MotionState } from '../audio/motion';

type Props = {
  instrument: Instrument;
  lastEvent: GestureEvent | null;
  motion: MotionState | null;
  settings: MotionSettings;
  onSettingsChange: (s: MotionSettings) => void;
};

function Bar({ label, value }: { label: string; value: number | null }) {
  return (
    <div style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 14 }}>
      <span style={{ width: 150 }}>{label}</span>
      <progress max={1} value={value ?? 0} style={{ width: 160 }} />
      <span style={{ fontFamily: 'monospace' }}>{value === null ? '-' : value.toFixed(2)}</span>
    </div>
  );
}

export default function AudioPanel({
  instrument,
  lastEvent,
  motion,
  settings,
  onSettingsChange,
}: Props) {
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

  const toggle = (key: keyof MotionSettings) =>
    onSettingsChange({ ...settings, [key]: !settings[key] });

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

      <h3>Sterowanie ruchem dłoni</h3>
      <div style={{ display: 'grid', gap: 4 }}>
        <label>
          <input
            type="checkbox"
            checked={settings.filterFromHeight}
            onChange={() => toggle('filterFromHeight')}
          />{' '}
          Wysokość dłoni → filtr (w górę = jaśniejszy dźwięk)
        </label>
        <label>
          <input type="checkbox" checked={settings.bendFromX} onChange={() => toggle('bendFromX')} />{' '}
          Położenie poziome → przestrojenie ±2 półtony (pitch bend)
        </label>
        <label>
          <input
            type="checkbox"
            checked={settings.volumeFromDistance}
            onChange={() => toggle('volumeFromDistance')}
          />{' '}
          Odległość od kamery → głośność (bliżej = głośniej)
        </label>
      </div>
      <div style={{ margin: '12px 0' }}>
        <Bar label="Wysokość (y)" value={motion?.y ?? null} />
        <Bar label="Poziomo (x)" value={motion?.x ?? null} />
        <Bar label="Bliskość" value={motion?.closeness ?? null} />
      </div>

      <h3>Mapowanie gestów</h3>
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
