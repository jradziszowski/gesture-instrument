import type { Instrument } from '../audio/instrument';
import Scope from './Scope';

type Props = {
  instrument: Instrument;
  enabled: boolean;
  onEnable: () => void;
  volume: number;
  onVolume: (db: number) => void;
  error: string;
};

export default function SoundCard({ instrument, enabled, onEnable, volume, onVolume, error }: Props) {
  return (
    <div className="card">
      <div className="label">Dźwięk</div>
      {enabled ? (
        <>
          <Scope instrument={instrument} />
          <label className="volume">
            <span>Głośność</span>
            <input
              type="range"
              min={-40}
              max={0}
              value={volume}
              onChange={(e) => onVolume(Number(e.target.value))}
            />
            <span className="mono">{volume} dB</span>
          </label>
        </>
      ) : (
        <div className="enable">
          <p className="sub">Przeglądarka wymaga kliknięcia, zanim zagra pierwszy dźwięk.</p>
          <button className="primary" onClick={onEnable}>
            ▶ Włącz dźwięk
          </button>
        </div>
      )}
      {error && <p style={{ color: 'var(--bad)' }}>{error}</p>}
    </div>
  );
}
