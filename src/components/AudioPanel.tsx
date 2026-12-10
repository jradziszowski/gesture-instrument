import { GESTURE_LABELS } from '../gestures/rules';
import type { GestureEvent } from '../audio/gestureTrigger';
import type { MotionSettings, MotionState } from '../audio/motion';

type Props = {
  lastEvent: GestureEvent | null;
  motion: MotionState | null;
  settings: MotionSettings;
  onSettingsChange: (s: MotionSettings) => void;
};

function Meter({ label, value }: { label: string; value: number | null }) {
  return (
    <div className="meter">
      <span>{label}</span>
      <div className="bar">
        <span style={{ width: `${(value ?? 0) * 100}%` }} />
      </div>
      <span className="mono">{value === null ? '-' : value.toFixed(2)}</span>
    </div>
  );
}

const OPTIONS: Array<[keyof MotionSettings, string, string]> = [
  ['filterFromHeight', 'Wysokość dłoni → filtr', 'w górę = jaśniejszy dźwięk'],
  ['bendFromX', 'Położenie poziome → pitch bend', '±2 półtony'],
  ['volumeFromDistance', 'Odległość od kamery → głośność', 'bliżej = głośniej'],
];

export default function AudioPanel({ lastEvent, motion, settings, onSettingsChange }: Props) {
  const toggle = (key: keyof MotionSettings) =>
    onSettingsChange({ ...settings, [key]: !settings[key] });

  return (
    <div className="card">
      <h2>Sterowanie ruchem dłoni</h2>
      <div className="two-col">
        <div className="options">
          {OPTIONS.map(([key, title, hint]) => (
            <label key={key} className="option">
              <input type="checkbox" checked={settings[key]} onChange={() => toggle(key)} />
              <span>
                <b>{title}</b>
                <small>{hint}</small>
              </span>
            </label>
          ))}
        </div>
        <div>
          <Meter label="Wysokość" value={motion?.y ?? null} />
          <Meter label="Poziomo" value={motion?.x ?? null} />
          <Meter label="Bliskość" value={motion?.closeness ?? null} />
          <p className="mono" style={{ marginTop: 12 }}>
            Ostatnie zdarzenie:{' '}
            {lastEvent
              ? `${lastEvent.type === 'on' ? 'START' : 'STOP'} ${GESTURE_LABELS[lastEvent.gesture]}`
              : '-'}
          </p>
        </div>
      </div>
    </div>
  );
}
