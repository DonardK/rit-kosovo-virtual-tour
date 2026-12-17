import { Icon } from './Icons.jsx';

/** Logo placeholder — replace with <img src="/logo.svg" /> once the official asset is available. */
export function LogoMark({ compact = false }) {
  return (
    <div className={`logo ${compact ? 'compact' : ''}`} aria-label="RIT Kosovo">
      <span className="logo-rit">RIT</span>
      <span className="logo-divider" />
      <span className="logo-k">Kosovo</span>
    </div>
  );
}

export default function Welcome({ visible, onStart, count }) {
  return (
    <div className={`welcome ${visible ? '' : 'out'}`} aria-hidden={!visible}>
      <div className="welcome-grid" />
      <div className="welcome-inner">
        <LogoMark />
        <p className="eyebrow">
          <span className="dot" /> Virtual Campus Tour · First Floor Demo
        </p>
        <h1>
          Explore <em>RIT Kosovo</em>
        </h1>
        <p className="subtitle">Your campus experience begins here.</p>
        <p className="intro">
          Walk the first floor of our campus from wherever you are — from the front yard and main entrance, past
          Admissions and the classrooms, all the way to the library. Look around in 360°, follow the markers, or jump
          anywhere using the floor map.
        </p>
        <button className="start-btn" onClick={onStart} tabIndex={visible ? 0 : -1}>
          <span>Start Tour</span>
          <Icon name="right" size={20} />
        </button>
        <ul className="features">
          <li>
            <strong>{count}</strong> locations
          </li>
          <li>
            <strong>360°</strong> look-around
          </li>
          <li>
            <strong>VR</strong> ready
          </li>
        </ul>
      </div>
      <p className="welcome-foot">Bring the college to them first — not them to college.</p>
    </div>
  );
}
