import { Icon } from './Icons.jsx';

export default function InfoCard({ info, onClose }) {
  return (
    <aside className={`infocard glass ${info ? 'on' : ''}`} aria-hidden={!info}>
      {info && (
        <>
          <div className="info-head">
            <Icon name="pin" />
            <h3>{info.title}</h3>
            <button className="icon-btn" onClick={onClose} aria-label="Close">
              <Icon name="close" size={16} />
            </button>
          </div>
          <p>{info.text}</p>
        </>
      )}
    </aside>
  );
}
