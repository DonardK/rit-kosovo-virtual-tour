import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import tour from './data/tour.json';
import { PanoramaEngine, angleDiff } from './engine/PanoramaEngine.js';
import Welcome from './components/Welcome.jsx';
import Hotspots from './components/Hotspots.jsx';
import TopBar from './components/TopBar.jsx';
import LocationPanel from './components/LocationPanel.jsx';
import NavPad from './components/NavPad.jsx';
import FloorMap from './components/FloorMap.jsx';
import InfoCard from './components/InfoCard.jsx';
import { Icon } from './components/Icons.jsx';

const PANO_BASE = `${import.meta.env.BASE_URL}panos/`;
const nodes = tour.nodes;
const byId = Object.fromEntries(nodes.map((n) => [n.id, n]));
const order = Object.fromEntries(nodes.map((n, i) => [n.id, i]));

export default function App() {
  const mountRef = useRef(null);
  const hotspotRef = useRef(null);
  const engineRef = useRef(null);
  const viewListeners = useRef(new Set());

  const [started, setStarted] = useState(false);
  const [nodeId, setNodeId] = useState(null);
  const [visited, setVisited] = useState(() => new Set());
  const [busy, setBusy] = useState(false);
  const [uiHidden, setUiHidden] = useState(false);
  const [mapOpen, setMapOpen] = useState(true);
  const [mapBig, setMapBig] = useState(false);
  const [info, setInfo] = useState(null);
  const [hint, setHint] = useState(false);
  const [isFull, setIsFull] = useState(false);
  const [vrOk, setVrOk] = useState(false);
  const [done, setDone] = useState(false);

  const node = nodeId ? byId[nodeId] : null;

  /* ---------------------------------------------------------- engine setup */
  useEffect(() => {
    const engine = new PanoramaEngine(mountRef.current, {
      panoBase: PANO_BASE,
      nodes,
      onNodeChange: (id) => {
        setNodeId(id);
        setInfo(null);
      },
      onBusy: setBusy,
      onView: (yaw, pitch) => viewListeners.current.forEach((fn) => fn(yaw, pitch)),
      onHotspotSelect: (link) => followLinkRef.current?.(link),
    });
    engine.onInteract = () => setHint(false);
    engineRef.current = engine;
    // welcome backdrop: the lobby, gently drifting
    engine.showInitial('lobby', 0).then(() => engine.startDrift(0, 28));
    engine.loadTexture(tour.start, true);
    engine.loadTexture(tour.start);
    PanoramaEngine.vrSupported().then(setVrOk);
    const onFs = () => setIsFull(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onFs);
    return () => {
      document.removeEventListener('fullscreenchange', onFs);
      engine.dispose();
    };
  }, []);

  // track visited locations once the tour is running
  useEffect(() => {
    if (!started || !nodeId) return;
    setVisited((v) => {
      if (v.has(nodeId)) return v;
      const n = new Set(v);
      n.add(nodeId);
      if (n.size === nodes.length) setDone(true);
      return n;
    });
  }, [nodeId, started]);

  // position DOM hotspots after each render of the current location
  useEffect(() => {
    engineRef.current?.bindHotspots(started ? hotspotRef.current : null);
  }, [nodeId, started, uiHidden]);

  /* ------------------------------------------------------------ navigation */
  const go = useCallback((id, opts) => {
    const e = engineRef.current;
    if (!e) return;
    setHint(false);
    e.goTo(id, opts);
  }, []);

  const followLink = useCallback(
    (link) => {
      if (!nodeId) return;
      const back = order[link.to] < order[nodeId];
      // walking toward something you clicked: turn and walk; "Back" steps backwards
      const mode = back && Math.abs(angleDiff(link.yaw, 180)) < 30 ? 'back' : 'forward';
      go(link.to, { mode, yaw: link.yaw });
    },
    [nodeId, go]
  );
  const followLinkRef = useRef(followLink);
  followLinkRef.current = followLink;

  const forwardLink = useMemo(() => {
    if (!node) return null;
    const fwd = node.links.filter((l) => order[l.to] > order[node.id]);
    if (fwd[0]) return fwd[0];
    // side room (dead end before the end of the tour): "forward" leads back out to the route
    const isLast = order[node.id] === nodes.length - 1;
    return !isLast && node.links.length === 1 ? node.links[0] : null;
  }, [node]);
  const backLink = useMemo(() => (node ? node.links.find((l) => order[l.to] < order[node.id]) : null), [node]);

  const moveForward = useCallback(() => {
    const e = engineRef.current;
    if (!node || !e) return;
    // prefer whatever link you're looking at; otherwise continue along the route
    const ahead = node.links
      .map((l) => ({ l, d: Math.abs(angleDiff(e.yaw, l.yaw)) }))
      .filter((x) => x.d < 60)
      .sort((a, b) => a.d - b.d)[0];
    if (ahead) return followLink(ahead.l);
    if (forwardLink) go(forwardLink.to, { mode: 'forward', yaw: forwardLink.yaw });
  }, [node, forwardLink, followLink, go]);

  const moveBack = useCallback(() => {
    if (backLink) go(backLink.to, { mode: 'back' });
  }, [backLink, go]);

  const start = useCallback(() => {
    setNodeId(null);
    setStarted(true);
    setVisited(new Set());
    setDone(false);
    setHint(true);
    engineRef.current?.stopDrift();
    go(tour.start, { mode: 'jump' });
    setTimeout(() => setHint(false), 8000);
  }, [go]);

  const restart = useCallback(() => {
    setVisited(new Set(nodeId === tour.start ? [tour.start] : []));
    setDone(false);
    setInfo(null);
    go(tour.start, { mode: 'jump' });
  }, [go, nodeId]);

  const toggleFull = useCallback(() => {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen?.();
  }, []);

  /* -------------------------------------------------------------- keyboard */
  useEffect(() => {
    if (!started) return;
    const e = engineRef.current;
    const down = (ev) => {
      if (ev.target.closest?.('input,textarea')) return;
      const k = ev.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) ev.preventDefault();
      if (ev.repeat && (k === 'arrowup' || k === 'arrowdown' || k === 'w' || k === 's')) return;
      setHint(false);
      if (k === 'arrowup' || k === 'w') moveForward();
      else if (k === 'arrowdown' || k === 's') moveBack();
      else if (k === 'arrowleft' || k === 'a') e.setTurn(-1);
      else if (k === 'arrowright' || k === 'd') e.setTurn(1);
      else if (k === 'm') setMapOpen((v) => !v);
      else if (k === 'h') setUiHidden((v) => !v);
      else if (k === 'f') toggleFull();
      else if (k === '+' || k === '=') e.zoomBy(-8);
      else if (k === '-') e.zoomBy(8);
      else if (k === 'escape') setInfo(null);
    };
    const up = (ev) => {
      const k = ev.key.toLowerCase();
      if (['arrowleft', 'arrowright', 'a', 'd'].includes(k)) e.setTurn(0);
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [started, moveForward, moveBack, toggleFull]);

  const subscribeView = useCallback((fn) => {
    viewListeners.current.add(fn);
    return () => viewListeners.current.delete(fn);
  }, []);

  const showUI = started && !uiHidden;

  return (
    <div className={`app ${busy ? 'is-busy' : ''} ${started ? 'is-started' : ''}`}>
      <div className="stage" ref={mountRef} />
      <div className="vignette" />

      {started && node && (
        <div className={`hotspot-layer ${busy ? 'hidden' : ''} ${uiHidden ? 'minimal' : ''}`} ref={hotspotRef}>
          <Hotspots node={node} onLink={followLink} onInfo={setInfo} order={order} byId={byId} />
        </div>
      )}

      {showUI && node && (
        <>
          <TopBar
            onRestart={restart}
            onFull={toggleFull}
            isFull={isFull}
            onHide={() => setUiHidden(true)}
            mapOpen={mapOpen}
            onMap={() => setMapOpen((v) => !v)}
            vrOk={vrOk}
            onVR={() => engineRef.current?.enterVR()}
          />
          <LocationPanel node={node} index={order[node.id]} total={nodes.length} visited={visited.size} />
          <NavPad
            engine={engineRef}
            onForward={moveForward}
            onBack={moveBack}
            forwardName={forwardLink ? byId[forwardLink.to].name : null}
            canBack={!!backLink}
            busy={busy}
          />
          <FloorMap
            open={mapOpen}
            big={mapBig}
            onBig={() => setMapBig((v) => !v)}
            nodes={nodes}
            current={node.id}
            visited={visited}
            links={node.links.map((l) => l.to)}
            onSelect={(id) => {
              setMapBig(false);
              go(id, { mode: 'jump' });
            }}
            subscribeView={subscribeView}
            onClose={() => setMapOpen(false)}
          />
          <InfoCard info={info} onClose={() => setInfo(null)} />
        </>
      )}

      {started && uiHidden && (
        <button className="show-ui glass" onClick={() => setUiHidden(false)} title="Show interface (H)">
          <Icon name="eye" /> <span>Show interface</span>
        </button>
      )}

      <div className={`hint ${hint && started ? 'on' : ''}`}>
        <Icon name="drag" />
        <span>Drag to look around</span>
        <i />
        <span>Use arrows to move</span>
      </div>

      {done && showUI && (
        <div className="toast glass" onAnimationEnd={(e) => e.animationName === 'toastOut' && setDone(false)}>
          <Icon name="check" />
          <div>
            <strong>First floor explored</strong>
            <span>You've visited every location in this demo.</span>
          </div>
        </div>
      )}

      <Welcome visible={!started} onStart={start} count={nodes.length} />
    </div>
  );
}
