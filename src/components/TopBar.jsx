import { Icon } from './Icons.jsx';
import { LogoMark } from './Welcome.jsx';

function Btn({ icon, label, onClick, active }) {
  return (
    <button className={`icon-btn ${active ? 'active' : ''}`} onClick={onClick} title={label} aria-label={label}>
      <Icon name={icon} />
    </button>
  );
}

export default function TopBar({ onRestart, onFull, isFull, onHide, mapOpen, onMap, vrOk, onVR }) {
  return (
    <header className="topbar">
      <LogoMark compact />
      <div className="toolbar glass">
        <Btn icon="map" label="Floor map (M)" onClick={onMap} active={mapOpen} />
        <Btn icon="restart" label="Restart tour" onClick={onRestart} />
        <Btn icon="eyeOff" label="Hide interface (H)" onClick={onHide} />
        <Btn icon={isFull ? 'shrink' : 'expand'} label="Fullscreen (F)" onClick={onFull} />
        {vrOk && (
          <button className="vr-btn" onClick={onVR} title="Enter VR">
            <Icon name="vr" /> <span>Enter VR</span>
          </button>
        )}
      </div>
    </header>
  );
}
