import { Icon } from './Icons.jsx';

/**
 * Rendered as plain DOM; PanoramaEngine positions every element carrying
 * data-yaw / data-pitch on top of the panorama each frame.
 */
export default function Hotspots({ node, onLink, onInfo, order, byId }) {
  return (
    <>
      {node.links.map((l) => {
        const back = order[l.to] < order[node.id];
        return (
          <button
            key={`l-${l.to}`}
            className={`hs hs-nav ${back ? 'is-back' : ''}`}
            data-yaw={l.yaw}
            data-pitch={l.pitch}
            data-floor="1"
            onClick={() => onLink(l)}
            onPointerDown={(e) => e.stopPropagation()}
            aria-label={`Go to ${byId[l.to].name}`}
          >
            <span className="hs-disc">
              <span className="hs-ring" />
              <Icon name="up" size={26} />
            </span>
            <span className="hs-label">
              <small>{back ? 'Back to' : 'Go to'}</small>
              {byId[l.to].name}
            </span>
          </button>
        );
      })}
      {node.info.map((inf) => (
        <button
          key={`i-${inf.title}`}
          className="hs hs-info"
          data-yaw={inf.yaw}
          data-pitch={inf.pitch}
          onClick={() => onInfo(inf)}
          onPointerDown={(e) => e.stopPropagation()}
          aria-label={inf.title}
        >
          <span className="hs-dot" />
          <span className="hs-tip">{inf.title}</span>
        </button>
      ))}
    </>
  );
}
