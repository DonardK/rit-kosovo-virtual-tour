import { useEffect, useRef } from 'react';
import { Icon } from './Icons.jsx';

/*
 * Schematic first-floor plan inferred from the 360° captures: the campus gate
 * and front yard, the main entrance, then one long corridor running east from
 * the lobby to the library, with classrooms on the right (south) and the
 * windows / restrooms on the left (north). Not to scale. `heading` maps a
 * location's yaw 0 onto the plan (0 = east, -90 = north).
 */
const POS = {
  gate: { x: 84, y: 390, heading: -90 },
  parking: { x: 96, y: 318, heading: -40 },
  entrance: { x: 196, y: 262, heading: -85 },
  benches: { x: 112, y: 196, heading: 18 },
  lobby: { x: 268, y: 235, heading: 0 },
  stairs: { x: 278, y: 282, heading: 0 },
  lobbyInner: { x: 318, y: 235, heading: 0 },
  kitchen: { x: 318, y: 188, heading: 0 },
  admissionsHall: { x: 370, y: 235, heading: 0 },
  admissions: { x: 386, y: 282, heading: 0 },
  lockers: { x: 426, y: 235, heading: 0 },
  lockersEnd: { x: 482, y: 235, heading: 0 },
  class102Hall: { x: 538, y: 235, heading: 0 },
  class102: { x: 554, y: 282, heading: 0 },
  corridorMid: { x: 594, y: 235, heading: 0 },
  class103Hall: { x: 650, y: 235, heading: 0 },
  class103: { x: 660, y: 282, heading: 0 },
  class104Hall: { x: 706, y: 235, heading: 0 },
  class104: { x: 724, y: 282, heading: 0 },
  corridorEast: { x: 760, y: 235, heading: 0 },
  class105Hall: { x: 814, y: 235, heading: 0 },
  class105: { x: 832, y: 282, heading: 0 },
  libraryHall: { x: 866, y: 235, heading: 0 },
  vestibule: { x: 910, y: 235, heading: 0 },
  backyard: { x: 900, y: 104, heading: 0 },
  library: { x: 954, y: 235, heading: 0 },
};

const ROOMS = [
  { x: 244, y: 154, w: 50, h: 54, label: 'Reception' },
  { x: 246, y: 262, w: 58, h: 54, label: 'Stairs' },
  { x: 297, y: 154, w: 42, h: 54, label: 'Kitchen' },
  { x: 342, y: 154, w: 50, h: 54, label: 'Staff WC' },
  { x: 352, y: 262, w: 66, h: 54, label: 'Admissions' },
  { x: 422, y: 262, w: 94, h: 54, label: 'Lockers' },
  { x: 520, y: 262, w: 66, h: 54, label: '102' },
  { x: 630, y: 262, w: 56, h: 54, label: '103' },
  { x: 690, y: 262, w: 66, h: 54, label: '104' },
  { x: 676, y: 154, w: 60, h: 54, label: 'Student WC' },
  { x: 798, y: 262, w: 66, h: 54, label: '105' },
  { x: 884, y: 262, w: 42, h: 54, label: 'Stairs' },
  { x: 932, y: 160, w: 50, h: 150, label: 'Library' },
];

export default function FloorMap({ big, onBig, open, nodes, current, visited, links, onSelect, subscribeView, onClose }) {
  const coneRef = useRef(null);
  const headingRef = useRef(0);
  const p = POS[current] || POS.lobby;
  headingRef.current = p.heading;

  useEffect(
    () =>
      subscribeView((yaw) => {
        if (coneRef.current) coneRef.current.setAttribute('transform', `rotate(${yaw + headingRef.current})`);
      }),
    [subscribeView]
  );

  // one dotted segment per walkable connection (main corridor plus side rooms)
  const edges = new Map();
  // a stop without a POS entry is simply left off the map instead of crashing it
  nodes.forEach((n) =>
    n.links.forEach((l) => POS[n.id] && POS[l.to] && edges.set([n.id, l.to].sort().join('|'), [POS[n.id], POS[l.to]]))
  );
  const pathD = [...edges.values()].map(([a, b]) => `M${a.x} ${a.y} L${b.x} ${b.y}`).join(' ');

  return (
    <section className={`floormap glass ${open ? 'on' : ''} ${big ? 'big' : ''}`} aria-hidden={!open}>
      <div className="map-head">
        <div>
          <span className="map-title">First Floor</span>
          <span className="map-sub">Schematic · not to scale</span>
        </div>
        <div className="map-actions">
          <button className="icon-btn" onClick={onBig} aria-label={big ? 'Shrink map' : 'Enlarge map'} title={big ? 'Shrink map' : 'Enlarge map'}>
            <Icon name={big ? 'shrink' : 'expand'} size={15} />
          </button>
          <button className="icon-btn" onClick={onClose} aria-label="Close map">
            <Icon name="close" size={16} />
          </button>
        </div>
      </div>
      <svg viewBox="20 60 970 350" className="map-svg">
        <defs>
          <radialGradient id="cone" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="scale(70)">
            <stop offset="0" stopColor="#F76902" stopOpacity="0.55" />
            <stop offset="1" stopColor="#F76902" stopOpacity="0" />
          </radialGradient>
          <pattern id="grid" width="20" height="20" patternUnits="userSpaceOnUse">
            <path d="M20 0H0V20" fill="none" stroke="rgba(255,255,255,0.04)" />
          </pattern>
        </defs>
        <rect x="20" y="60" width="970" height="350" fill="url(#grid)" />
        {/* outdoor: front yard and backyard */}
        <rect x="28" y="78" width="196" height="330" rx="26" className="m-garden" />
        <text x="40" y="100" className="m-zone">
          OUTDOOR
        </text>
        <rect x="840" y="72" width="144" height="66" rx="18" className="m-garden" />
        <text x="852" y="92" className="m-zone">
          BACKYARD
        </text>
        {/* building */}
        <rect x="236" y="146" width="752" height="178" rx="6" className="m-building" />
        <rect x="244" y="214" width="684" height="42" rx="4" className="m-corridor" />
        <line x1="420" y1="152" x2="670" y2="152" className="m-windows" />
        <text x="545" y="140" className="m-tiny" textAnchor="middle">
          windows
        </text>
        <line x1="236" y1="220" x2="236" y2="250" className="m-door" />
        <line x1="896" y1="146" x2="924" y2="146" className="m-door" />
        {ROOMS.map((r) => (
          <g key={`${r.label}-${r.x}`}>
            <rect x={r.x} y={r.y} width={r.w} height={r.h} rx="4" className="m-room" />
            <text x={r.x + r.w / 2} y={r.y > 235 ? r.y + r.h - 9 : r.y + 16} className="m-room-label" textAnchor="middle">
              {r.label}
            </text>
          </g>
        ))}
        <path d={pathD} className="m-route" />
        {/* view cone */}
        <g transform={`translate(${p.x} ${p.y})`} className="m-cone-wrap">
          <g ref={coneRef}>
            <path d="M0 0 L68 -34 A76 76 0 0 1 68 34 Z" fill="url(#cone)" />
          </g>
        </g>
        {nodes.map((n) => {
          const q = POS[n.id];
          if (!q) return null;
          const isCur = n.id === current;
          const isNext = links.includes(n.id);
          const cls = ['m-node', isCur && 'cur', visited.has(n.id) && 'seen', isNext && 'next'].filter(Boolean).join(' ');
          return (
            <g key={n.id} className={cls} transform={`translate(${q.x} ${q.y})`} onClick={() => !isCur && onSelect(n.id)}>
              <title>{n.name}</title>
              <circle r="16" className="m-hit" />
              {isCur && <circle r="13" className="m-pulse" />}
              <circle r={isCur ? 8 : 6} className="m-dot" />
            </g>
          );
        })}
      </svg>
      <div className="map-legend">
        <span>
          <i className="lg cur" /> You are here
        </span>
        <span>
          <i className="lg next" /> Next stops
        </span>
        <span>
          <i className="lg seen" /> Visited
        </span>
      </div>
    </section>
  );
}
