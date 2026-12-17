import { useRef } from 'react';
import { Icon } from './Icons.jsx';

/** Hold the side arrows to keep turning; a quick tap turns 30°. */
function TurnButton({ dir, engine, label }) {
  const held = useRef(null);
  const down = (e) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    held.current = setTimeout(() => {
      engine.current?.setTurn(dir);
      held.current = 'hold';
    }, 220);
  };
  const up = () => {
    if (held.current === 'hold') engine.current?.setTurn(0);
    else {
      clearTimeout(held.current);
      engine.current?.nudge(dir * 30);
    }
    held.current = null;
  };
  return (
    <button className="pad-btn pad-side" onPointerDown={down} onPointerUp={up} onPointerCancel={up} aria-label={label} title={label}>
      <Icon name={dir < 0 ? 'left' : 'right'} size={20} />
    </button>
  );
}

export default function NavPad({ engine, onForward, onBack, forwardName, canBack, busy }) {
  return (
    <nav className="navpad">
      <div className="pad glass">
        <TurnButton dir={-1} engine={engine} label="Turn left (←)" />
        <div className="pad-mid">
          <button className="pad-btn pad-fwd" onClick={onForward} disabled={busy || !forwardName} title="Move forward (↑)" aria-label="Move forward">
            <Icon name="up" size={22} />
          </button>
          <button className="pad-btn pad-back" onClick={onBack} disabled={busy || !canBack} title="Move back (↓)" aria-label="Move back">
            <Icon name="down" size={22} />
          </button>
        </div>
        <TurnButton dir={1} engine={engine} label="Turn right (→)" />
      </div>
      <div className="pad-next">
        {forwardName ? (
          <>
            <span>Next</span> {forwardName}
          </>
        ) : (
          <span>End of the first floor</span>
        )}
      </div>
    </nav>
  );
}
