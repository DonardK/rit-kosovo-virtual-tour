# Explore RIT Kosovo — Virtual Campus Tour (First Floor Demo)

An immersive 360° walkthrough of the RIT Kosovo first floor, built with React + Three.js from 26 real 360° captures (`../FIRSTFLOOR_3D/`).

## Run it

Requires [Node.js](https://nodejs.org) 18 or newer.

```bash
npm install
npm run dev        # opens on http://localhost:5173
```

Production build:

```bash
npm run build      # outputs to dist/
npm run preview    # serves dist/ on http://localhost:4173
```

`dist/` can be hosted on any static host (Netlify, Vercel, GitHub Pages, the university web server). It must be served over HTTP(S) — opening `dist/index.html` directly from disk will not work. VR requires HTTPS (or localhost).

## Controls

| Action | Mouse / touch | Keyboard |
| --- | --- | --- |
| Look around | Drag | ← → (hold) or A / D |
| Move forward | Click a floor marker or ▲ | ↑ or W |
| Move back | ▼ | ↓ or S |
| Zoom | Scroll wheel | + / − |
| Floor map | Map button, click any stop | M |
| Hide interface | Eye button | H |
| Fullscreen | Fullscreen button | F |
| VR | "Enter VR" (shown only on WebXR headsets) | — |

## How it works

- **Real 360° photos.** Each stop is a full 360° capture, delivered as a `.glb` (a sphere whose texture is an 8192×4096 equirectangular JPEG). `scripts/build_panoramas.py` extracts that image and rotates it so the walking direction (`pano.forward` in `src/data/tour.json`) sits at yaw 0. Indoors, yaw 0 is always "along the main corridor toward the library", so the view stays continuous between stops.
- **Route:** gate → front yard → main entrance → garden benches → lobby (stairs, kitchen) → main corridor (Admissions, lockers, classrooms 102–105, restrooms) → library hall (backyard) → library. Side rooms are dead ends; ↑ inside one takes you back out to the corridor.
- **Transitions:** the viewer turns toward the destination, then the current panorama zooms forward and dissolves into the next one (a shader-based "walk-through"). Low-res previews load first; full-res panoramas swap in and neighbours are preloaded.
- **Hotspots:** floor markers move between locations; orange dots show info cards. They're DOM elements projected onto the 3D scene each frame, so they stay crisp. In VR they become 3D rings selectable with controller rays.
- **Floor map:** a schematic inferred from the 360° captures (front yard → entrance → one long corridor to the library, with side rooms). It's labelled "not to scale" because the photos don't give exact dimensions.

## Project structure

```
src/
  App.jsx                    state, navigation, keyboard
  data/tour.json             locations, 360° source + forward angle, links, info hotspots
  engine/PanoramaEngine.js   Three.js renderer, transitions, input, WebXR
  components/                Welcome, TopBar, LocationPanel, NavPad, FloorMap, InfoCard, Hotspots, Icons
  styles.css
public/panos/                generated panoramas (4096 full + 1024 _low preview)
scripts/build_panoramas.py   360° .glb → rotated panorama
scripts/make_standalone.py   dist/ → one self-contained HTML file
```

## Editing the tour

- Adjust a location's text, hotspot positions or links in `src/data/tour.json` (yaw: 0 = straight ahead, + = right; pitch: + = up).
- If a stop's starting direction is off, change its `pano.forward` (degrees from the centre of the source image, + = right) in `tour.json` and regenerate:
  ```bash
  pip install opencv-python numpy
  python scripts/build_panoramas.py            # reads ../FIRSTFLOOR_3D by default
  python scripts/build_panoramas.py ../FIRSTFLOOR_3D public/panos library   # just one stop
  ```
  Changing `forward` rotates the whole panorama, so shift that stop's link / info yaws by the same amount.
- Logo: the header and welcome screen use a text placeholder (`LogoMark` in `src/components/Welcome.jsx`). Replace it with the official logo file when available.
- Adding the second floor: capture a 360° at each stop (a `.glb` like the first floor, or a plain 2:1 equirectangular `.jpg`), add nodes to `tour.json`, rebuild the panoramas, and add positions to `src/components/FloorMap.jsx`.
