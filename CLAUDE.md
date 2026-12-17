# RIT Kosovo Virtual Campus Tour — project context

Immersive 360° tour of the RIT Kosovo first floor (demo), for prospective students.
Owner: Donard Krasniqi (CIT student, RIT Kosovo). Built with React 18 + Vite + plain Three.js (no R3F, by design: transitions need direct renderer control).

## Source material
- 26 real 360° captures in `../FIRSTFLOOR_3D/`: 25 numbered in walking order, plus `103Class.glb` (added later, unnumbered). Each is a `.glb`: a UV sphere whose only texture is an 8192x4096 equirectangular JPEG (not mirrored).
- `scripts/build_panoramas.py` extracts that JPEG and rolls it horizontally so `pano.forward` (source yaw of the walking direction, 0 = image centre, + = right) lands at yaw 0; writes 4096x2048 + 1024 `_low` to `public/panos/`.
- The 17 old phone photos in `../` (`*.jpeg`) are no longer used. They were reprojected into partial panoramas by the previous version of the build script.
- Forward angles and hotspot yaws were set by eye from labelled previews; nudge them if a marker sits off its door.

## Route (26 nodes, array order matters: lower index = "back")
gate(1) → parking(2) → entrance(3) → benches(4) → lobby(5) [stairs(6)] → lobbyInner(7) [kitchen(8)] → admissionsHall(9) [admissions(10)] → lockers(11) → lockersEnd(12) → class102Hall(13) [class102(14)] → corridorMid(15) → class103Hall(16) [class103(17)] → class104Hall(18) [class104(19)] → corridorEast(20) → class105Hall(21) [class105(22)] → libraryHall(23) → vestibule(24) [backyard(25)] → library(26)
[brackets] = dead-end side rooms. ↑ in a side room follows its only link back out (`forwardLink` fallback in App.jsx); halls with side rooms have `startYaw: 0` so you face down the corridor again.

Yaw convention: 0 = forward along the corridor/path, + = right; pitch + = up. Indoors, every node uses the same world frame (0 = toward the library), so camera yaw stays continuous; rooms on the right are entered around yaw +45..55 and exited at -90.
Edit `tour.json` directly. Changing a node's `pano.forward` rotates its panorama, so shift that node's link/info yaws by the same amount and rebuild it.

## Architecture
- `src/engine/PanoramaEngine.js` — renderer, two sphere layers with a custom shader (samples equirect by direction; `uZoom` magnifies around view axis for walk-through transitions), drag+inertia, wheel zoom, held-key turning, DOM hotspot projection (`bindHotspots` positions elements with `data-yaw`/`data-pitch`), low→high texture upgrade, neighbour preloading, WebXR (3D rings + controller ray select). Transition modes: forward (turn, zoom in, crossfade), back (zoom out), jump (fade through; map/restart).
- `src/App.jsx` — state (started, nodeId, visited, UI toggles), link selection (↑ picks the link you're facing within 60°, else next in route; ↓ previous), keyboard.
- `src/components/` — Welcome, TopBar, LocationPanel (progress), NavPad, FloorMap (schematic SVG, positions + map `heading` in `POS`, rooms in `ROOMS`, route drawn from links, live view cone), InfoCard, Hotspots, Icons.
- Branding: RIT orange #F76902, dark glass UI. Logo is a text placeholder (`LogoMark` in Welcome.jsx) — swap for the official asset.

## Commands
- `npm install` / `npm run dev` / `npm run build`
- `python scripts/build_panoramas.py [source_dir] [out_dir] [node_id ...]` (needs opencv-python, numpy; defaults to `../FIRSTFLOOR_3D` and `public/panos`)
- `python scripts/make_standalone.py` after `npm run build` → `RIT-Kosovo-Virtual-Tour.html` (single ~39 MB file, panoramas embedded as data URLs via `window.__PANOS`, runs from file://). A copy lives in the parent folder.

## Hosting
- Live at https://donardk.github.io/rit-kosovo-virtual-tour/ (public repo DonardK/rit-kosovo-virtual-tour).
- `.github/workflows/deploy.yml` builds with Vite and deploys to GitHub Pages on every push to `main`; `base: './'` keeps asset paths working under the /rit-kosovo-virtual-tour/ subpath.
- The repo holds code + generated `public/panos/` only; the .glb sources, old photos and the standalone HTML stay local (gitignored / outside the repo).

## Status / ideas
- Switched to real 360° captures (Dec 2026). Tested in the in-app browser: full route, side rooms in and out, backyard, map jumps, standalone bundle served over HTTP. VR untested on real hardware.
- The east staircase and lobby stairs are view-only. FloorMap skips any stop missing from `POS` (add one there for every new node).
- Possible next: second floor, official logo, smaller standalone (lower JPEG quality or 3072 panoramas).
