import { GESTURE_LABELS, type GestureId } from '../gestures/rules';
import { GESTURE_NOTES } from '../audio/instrument';

const ORDER: GestureId[] = [
  'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'THUMB', 'PINKY', 'SHAKA', 'ROCK',
];

/** Skrócone opisy akordów, żeby kafelek nie łamał się na kilka linii. */
const CHORD_NAMES: Partial<Record<GestureId, string>> = { SHAKA: 'C-dur', ROCK: 'G-dur' };

function noteText(id: GestureId): string {
  return CHORD_NAMES[id] ?? GESTURE_NOTES[id]?.join(' + ') ?? '';
}

type Props = {
  /** Gest, który aktualnie steruje dźwiękiem. */
  active: GestureId;
  /** Kliknięcie kafelka odtwarza dźwięk (do testowania bez kamery). */
  onTap: (gesture: GestureId) => void;
};

export default function Pads({ active, onTap }: Props) {
  return (
    <div className="card">
      <div className="pads-head">
        <h2>Klawiatura gestów</h2>
        <span className="sub">Kliknij kafelek, aby usłyszeć dźwięk</span>
      </div>
      <div className="pads">
        {ORDER.map((id) => (
          <button
            key={id}
            className={`pad ${active === id ? 'active' : ''}`}
            onClick={() => onTap(id)}
          >
            <span className="pad-note">{noteText(id)}</span>
            <span className="pad-name">{GESTURE_LABELS[id]}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
