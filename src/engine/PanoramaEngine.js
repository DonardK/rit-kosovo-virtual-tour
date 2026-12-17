import * as THREE from 'three';

const DEG = Math.PI / 180;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = {
  inOutCubic: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  outCubic: (t) => 1 - Math.pow(1 - t, 3),
  inOutSine: (t) => -(Math.cos(Math.PI * t) - 1) / 2,
};
/** shortest signed angle from a to b, degrees */
export const angleDiff = (a, b) => ((((b - a) % 360) + 540) % 360) - 180;

/** unit vector for a yaw/pitch (degrees). yaw 0 = forward (-Z), + = right. */
export function dirFromYawPitch(yaw, pitch, r = 1) {
  const y = yaw * DEG, p = pitch * DEG;
  return new THREE.Vector3(Math.cos(p) * Math.sin(y) * r, Math.sin(p) * r, -Math.cos(p) * Math.cos(y) * r);
}

const vertexShader = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// Samples an equirectangular panorama by view direction. uZoom magnifies the
// layer around the view axis, which lets two panoramas "walk" through each
// other during a transition with a single camera.
const fragmentShader = /* glsl */ `
  uniform sampler2D uTex;
  uniform float uOpacity;
  uniform float uZoom;
  uniform float uExposure;
  varying vec3 vDir;
  #define PI 3.141592653589793
  void main() {
    vec3 d = normalize(vDir);
    vec3 c = (viewMatrix * vec4(d, 0.0)).xyz;
    c.xy /= uZoom;
    d = normalize((vec4(c, 0.0) * viewMatrix).xyz);
    float lon = atan(d.x, -d.z);
    float lat = asin(clamp(d.y, -1.0, 1.0));
    vec2 uv = vec2(lon / (2.0 * PI) + 0.5, lat / PI + 0.5);
    vec4 col = texture2D(uTex, uv);
    gl_FragColor = vec4(col.rgb * uExposure, uOpacity);
    #include <colorspace_fragment>
  }
`;

export class PanoramaEngine {
  constructor(container, { panoBase, nodes, onView, onNodeChange, onBusy, onHotspotSelect }) {
    this.container = container;
    this.panoBase = panoBase;
    this.nodes = Object.fromEntries(nodes.map((n) => [n.id, n]));
    this.onView = onView;
    this.onNodeChange = onNodeChange;
    this.onBusy = onBusy;
    this.onHotspotSelect = onHotspotSelect;

    this.yaw = 0;
    this.pitch = 0;
    this.fov = 75;
    this.vel = { yaw: 0, pitch: 0 };
    this.turnInput = 0; // -1..1 from held keys / buttons
    this.drift = null; // idle drift for the welcome screen
    this.tweens = new Set();
    this.textures = new Map();
    this.busy = false;
    this.currentId = null;
    this.hotspots = [];

    const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.xr.enabled = true;
    renderer.setClearColor(0x07080b, 1);
    container.appendChild(renderer.domElement);
    this.renderer = renderer;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(this.fov, 1, 0.1, 200);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);

    const geo = new THREE.SphereGeometry(50, 96, 48);
    this.layers = [0, 1].map((i) => {
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uTex: { value: null },
          uOpacity: { value: 0 },
          uZoom: { value: 1 },
          uExposure: { value: 1 },
        },
        vertexShader,
        fragmentShader,
        side: THREE.BackSide,
        transparent: true,
        depthTest: false,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.renderOrder = i;
      mesh.visible = false;
      this.scene.add(mesh);
      return mesh;
    });
    this.front = 0; // index of layer currently shown

    this._setupVR();
    this._bindInput();
    this._resize = this._resize.bind(this);
    window.addEventListener('resize', this._resize);
    this._resize();

    this._last = performance.now();
    renderer.setAnimationLoop((t) => this._tick(t));
  }

  /* ---------------------------------------------------------------- loading */
  _url(id, low) {
    const name = `${id}${low ? '_low' : ''}.jpg`;
    // standalone build: panoramas are embedded as data URLs (works from file://)
    if (typeof window !== 'undefined' && window.__PANOS?.[name]) return window.__PANOS[name];
    return `${this.panoBase}${name}`;
  }

  loadTexture(id, low = false) {
    const key = `${id}${low ? '_low' : ''}`;
    if (this.textures.has(key)) return this.textures.get(key);
    const p = new Promise((resolve, reject) => {
      new THREE.TextureLoader().load(
        this._url(id, low),
        (tex) => {
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.wrapS = THREE.RepeatWrapping;
          tex.minFilter = THREE.LinearFilter;
          tex.generateMipmaps = false;
          this.renderer.initTexture(tex);
          resolve(tex);
        },
        undefined,
        reject
      );
    });
    p.ready = false;
    p.then(() => (p.ready = true));
    this.textures.set(key, p);
    return p;
  }

  /** Best texture available right now, waiting only for the small preview. */
  async _bestTexture(id) {
    const hi = this.loadTexture(id);
    const lo = this.loadTexture(id, true);
    if (hi.ready) return { tex: await hi, hi: true };
    const first = await Promise.race([hi.then((t) => ({ tex: t, hi: true })), lo.then((t) => ({ tex: t, hi: false }))]);
    return first;
  }

  preloadNeighbours(id) {
    const node = this.nodes[id];
    if (!node) return;
    node.links.forEach((l) => {
      this.loadTexture(l.to, true);
      this.loadTexture(l.to);
    });
  }

  /* ------------------------------------------------------------- navigation */
  async showInitial(id, yaw = 0) {
    const { tex, hi } = await this._bestTexture(id);
    const layer = this.layers[this.front];
    layer.material.uniforms.uTex.value = tex;
    layer.visible = true;
    this.currentId = id;
    this.yaw = yaw;
    this.pitch = 0;
    await this._tween(900, ease.outCubic, (k) => {
      layer.material.uniforms.uOpacity.value = k;
      layer.material.uniforms.uZoom.value = 0.9 + 0.1 * k;
    });
    if (!hi) this._upgrade(id);
    this.preloadNeighbours(id);
    this.onNodeChange?.(id);
  }

  /**
   * mode: 'forward' (turn toward yaw, then walk in), 'back' (step backwards),
   * 'jump' (fade through, used for map selection / restart)
   */
  async goTo(id, { mode = 'forward', yaw = null } = {}) {
    if (this.busy || !this.nodes[id] || id === this.currentId) return false;
    this.busy = true;
    this.onBusy?.(true);
    this.drift = null;
    this.vel.yaw = this.vel.pitch = 0;
    const node = this.nodes[id];
    const texP = this._bestTexture(id);
    const xr = this.renderer.xr.isPresenting;

    if (mode === 'forward' && yaw !== null && !xr) {
      const d = angleDiff(this.yaw, yaw);
      const from = { y: this.yaw, p: this.pitch };
      const dur = clamp(Math.abs(d) * 6 + Math.abs(this.pitch) * 6, 220, 750);
      await this._tween(dur, ease.inOutCubic, (k) => {
        this.yaw = from.y + d * k;
        this.pitch = from.p * (1 - k);
      });
    }

    const { tex, hi } = await texP;
    const old = this.layers[this.front];
    const nextIdx = 1 - this.front;
    const next = this.layers[nextIdx];
    next.material.uniforms.uTex.value = tex;
    next.material.uniforms.uOpacity.value = 0;
    next.visible = true;
    // draw the incoming layer above the outgoing one
    old.renderOrder = 0;
    next.renderOrder = 1;

    const zoom = {
      forward: { oldTo: 1.7, newFrom: 0.72 },
      back: { oldTo: 0.7, newFrom: 1.45 },
      jump: { oldTo: 1.25, newFrom: 0.86 },
    }[mode];

    if (mode === 'jump') {
      await this._tween(420, ease.inOutSine, (k) => {
        old.material.uniforms.uOpacity.value = 1 - k;
        old.material.uniforms.uZoom.value = 1 + (zoom.oldTo - 1) * k;
      });
      old.visible = false;
      this.yaw = node.startYaw ?? 0;
      this.pitch = 0;
      this.currentId = id;
      this.onNodeChange?.(id);
      await this._tween(700, ease.outCubic, (k) => {
        next.material.uniforms.uOpacity.value = k;
        next.material.uniforms.uZoom.value = zoom.newFrom + (1 - zoom.newFrom) * k;
      });
    } else {
      let announced = false;
      await this._tween(950, ease.inOutCubic, (k) => {
        old.material.uniforms.uZoom.value = 1 + (zoom.oldTo - 1) * k;
        old.material.uniforms.uOpacity.value = 1 - ease.inOutSine(clamp((k - 0.15) / 0.75, 0, 1));
        next.material.uniforms.uZoom.value = zoom.newFrom + (1 - zoom.newFrom) * k;
        next.material.uniforms.uOpacity.value = ease.inOutSine(clamp(k / 0.7, 0, 1));
        if (!announced && k > 0.45) {
          announced = true;
          this.currentId = id;
          this.onNodeChange?.(id);
        }
      });
      old.visible = false;
    }
    old.material.uniforms.uZoom.value = 1;
    next.material.uniforms.uZoom.value = 1;
    this.front = nextIdx;
    this.currentId = id;

    if (!hi) this._upgrade(id);
    this.preloadNeighbours(id);

    this.busy = false;
    this.onBusy?.(false);

    // settle the view on what this location is about
    if (mode !== 'jump' && !xr && node.startYaw !== undefined) {
      const d = angleDiff(this.yaw, node.startYaw);
      if (Math.abs(d) > 12) {
        const from = this.yaw;
        this._tween(clamp(Math.abs(d) * 7, 500, 1300), ease.inOutCubic, (k) => {
          if (!this.dragging) this.yaw = from + d * k;
        });
      }
    }
    return true;
  }

  /** swap the low-res preview for the full panorama with a short crossfade */
  async _upgrade(id) {
    const tex = await this.loadTexture(id);
    if (this.currentId !== id || this.busy) return;
    const cur = this.layers[this.front];
    if (cur.material.uniforms.uTex.value === tex) return;
    const nextIdx = 1 - this.front;
    const next = this.layers[nextIdx];
    next.material.uniforms.uTex.value = tex;
    next.material.uniforms.uOpacity.value = 0;
    next.material.uniforms.uZoom.value = 1;
    next.visible = true;
    cur.renderOrder = 0;
    next.renderOrder = 1;
    await this._tween(450, ease.inOutSine, (k) => (next.material.uniforms.uOpacity.value = k));
    if (this.currentId !== id) return;
    cur.visible = false;
    this.front = nextIdx;
  }

  /* -------------------------------------------------------------- controls */
  setTurn(v) {
    this.turnInput = v;
    if (v) this.drift = null;
  }

  nudge(deg) {
    if (this.busy) return;
    const from = this.yaw;
    this._tween(420, ease.outCubic, (k) => (this.yaw = from + deg * k));
  }

  zoomBy(delta) {
    this.fov = clamp(this.fov + delta, 45, 95);
    this._applyFov();
  }

  startDrift(center = 0, amp = 22) {
    this.drift = { center, amp, t0: performance.now() };
  }

  stopDrift() {
    this.drift = null;
  }

  _bindInput() {
    const el = this.renderer.domElement;
    el.style.touchAction = 'none';
    let lastX = 0, lastY = 0, lastT = 0;
    el.addEventListener('pointerdown', (e) => {
      this.dragging = true;
      this.drift = null;
      this.onInteract?.();
      lastX = e.clientX;
      lastY = e.clientY;
      lastT = performance.now();
      this.vel.yaw = this.vel.pitch = 0;
      el.setPointerCapture(e.pointerId);
      el.classList.add('grabbing');
    });
    el.addEventListener('pointermove', (e) => {
      if (!this.dragging) return;
      const now = performance.now();
      const dt = Math.max(now - lastT, 1);
      const degPerPx = this.fov / this.container.clientHeight;
      const dy = (e.clientX - lastX) * degPerPx;
      const dp = (e.clientY - lastY) * degPerPx;
      this.yaw -= dy;
      this.pitch = clamp(this.pitch + dp, -85, 85);
      this.vel.yaw = (-dy / dt) * 1000;
      this.vel.pitch = (dp / dt) * 1000;
      lastX = e.clientX;
      lastY = e.clientY;
      lastT = now;
    });
    const end = (e) => {
      if (!this.dragging) return;
      this.dragging = false;
      el.classList.remove('grabbing');
      if (performance.now() - lastT > 80) this.vel.yaw = this.vel.pitch = 0;
      try {
        el.releasePointerCapture(e.pointerId);
      } catch {}
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.zoomBy(e.deltaY * 0.04);
      },
      { passive: false }
    );
  }

  _applyFov() {
    const aspect = this.container.clientWidth / Math.max(this.container.clientHeight, 1);
    // keep horizontal view generous on narrow windows
    this.camera.fov = aspect < 1 ? clamp(this.fov / aspect, 45, 110) : this.fov;
    this.camera.updateProjectionMatrix();
  }

  _resize() {
    const w = this.container.clientWidth, h = this.container.clientHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / Math.max(h, 1);
    this._applyFov();
  }

  /* -------------------------------------------------------------- hotspots */
  /** elements carrying data-yaw / data-pitch get positioned every frame */
  bindHotspots(root) {
    this.hotspots = root
      ? [...root.querySelectorAll('[data-yaw]')].map((el) => ({
          el,
          dir: dirFromYawPitch(parseFloat(el.dataset.yaw), parseFloat(el.dataset.pitch || 0), 10),
          floor: el.dataset.floor === '1',
        }))
      : [];
    this._buildVRHotspots();
  }

  _updateHotspots() {
    if (!this.hotspots.length) return;
    const w = this.container.clientWidth, h = this.container.clientHeight;
    const fwd = new THREE.Vector3();
    this.camera.getWorldDirection(fwd);
    const v = new THREE.Vector3();
    for (const hs of this.hotspots) {
      const facing = hs.dir.clone().normalize().dot(fwd);
      if (facing < 0.15) {
        hs.el.style.opacity = '0';
        hs.el.style.pointerEvents = 'none';
        continue;
      }
      v.copy(hs.dir).project(this.camera);
      const x = (v.x * 0.5 + 0.5) * w;
      const y = (-v.y * 0.5 + 0.5) * h;
      const fade = clamp((facing - 0.15) / 0.25, 0, 1);
      hs.el.style.opacity = String(fade);
      hs.el.style.pointerEvents = fade > 0.5 ? 'auto' : 'none';
      // floor markers lie on the ground: squash with the viewing angle
      if (hs.floor) {
        const tilt = clamp(58 + this.pitch * 0.8, 12, 62);
        hs.el.style.setProperty('--tilt', `${tilt}deg`);
      }
      hs.el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
    }
  }

  /* -------------------------------------------------------------------- VR */
  _setupVR() {
    this.vrGroup = new THREE.Group();
    this.vrGroup.visible = false;
    this.scene.add(this.vrGroup);
    this.raycaster = new THREE.Raycaster();
    this.controllers = [0, 1].map((i) => {
      const c = this.renderer.xr.getController(i);
      const line = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1)]),
        new THREE.LineBasicMaterial({ color: 0xf76902 })
      );
      line.scale.z = 12;
      c.add(line);
      c.addEventListener('select', () => this._vrSelect(c));
      this.scene.add(c);
      return c;
    });
    this.renderer.xr.addEventListener('sessionstart', () => {
      this.vrGroup.visible = true;
      this.onXR?.(true);
    });
    this.renderer.xr.addEventListener('sessionend', () => {
      this.vrGroup.visible = false;
      this.onXR?.(false);
    });
  }

  _labelTexture(text) {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = 'rgba(10,12,16,0.72)';
    g.beginPath();
    g.roundRect(8, 24, 496, 80, 40);
    g.fill();
    g.fillStyle = '#fff';
    g.font = '600 40px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, 256, 66);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  _buildVRHotspots() {
    this.vrGroup.clear();
    const node = this.nodes[this.currentId];
    if (!node) return;
    node.links.forEach((l) => {
      const pos = dirFromYawPitch(l.yaw, l.pitch, 6);
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.32, 0.46, 48),
        new THREE.MeshBasicMaterial({ color: 0xf76902, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthTest: false })
      );
      ring.position.copy(pos);
      ring.lookAt(0, 0, 0);
      ring.renderOrder = 10;
      ring.userData.link = l;
      const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: this._labelTexture(l.label), depthTest: false }));
      label.scale.set(1.6, 0.4, 1);
      label.position.copy(pos).add(new THREE.Vector3(0, 0.7, 0));
      label.renderOrder = 11;
      this.vrGroup.add(ring, label);
    });
  }

  _vrSelect(controller) {
    const m = new THREE.Matrix4().extractRotation(controller.matrixWorld);
    this.raycaster.ray.origin.setFromMatrixPosition(controller.matrixWorld);
    this.raycaster.ray.direction.set(0, 0, -1).applyMatrix4(m);
    const hit = this.raycaster.intersectObjects(this.vrGroup.children.filter((o) => o.userData.link))[0];
    if (hit) this.onHotspotSelect?.(hit.object.userData.link);
  }

  async enterVR() {
    if (!navigator.xr) return;
    const session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor'] });
    await this.renderer.xr.setSession(session);
  }

  static async vrSupported() {
    try {
      return !!(navigator.xr && (await navigator.xr.isSessionSupported('immersive-vr')));
    } catch {
      return false;
    }
  }

  /* ------------------------------------------------------------------ loop */
  _tween(duration, easing, fn) {
    return new Promise((resolve) => {
      this.tweens.add({ start: performance.now(), duration, easing, fn, resolve });
    });
  }

  _tick(now) {
    const dt = Math.min((now - this._last) / 1000, 0.05);
    this._last = now;

    for (const t of this.tweens) {
      const k = clamp((now - t.start) / t.duration, 0, 1);
      t.fn(t.easing(k));
      if (k >= 1) {
        this.tweens.delete(t);
        t.resolve();
      }
    }

    if (!this.dragging && !this.busy) {
      // inertia
      this.yaw += this.vel.yaw * dt;
      this.pitch = clamp(this.pitch + this.vel.pitch * dt, -85, 85);
      const decay = Math.pow(0.0025, dt);
      this.vel.yaw *= decay;
      this.vel.pitch *= decay;
      if (this.turnInput) this.yaw += this.turnInput * 75 * dt;
      if (this.drift) {
        const s = (now - this.drift.t0) / 1000;
        const target = this.drift.center + Math.sin(s * 0.18) * this.drift.amp;
        this.yaw += (target - this.yaw) * Math.min(dt * 1.5, 1);
        this.pitch += (2 - this.pitch) * Math.min(dt, 1);
      }
    }

    this.camera.rotation.y = -this.yaw * DEG;
    this.camera.rotation.x = this.pitch * DEG;
    this._updateHotspots();
    this.renderer.render(this.scene, this.camera);

    if (this.onView && (Math.abs(this._lastYaw - this.yaw) > 0.2 || this._lastYaw === undefined)) {
      this._lastYaw = this.yaw;
      this.onView(this.yaw, this.pitch);
    }
  }

  dispose() {
    this.renderer.setAnimationLoop(null);
    window.removeEventListener('resize', this._resize);
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
