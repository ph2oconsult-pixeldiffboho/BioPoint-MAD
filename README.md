# BioPoint MAD

Screening-grade mesophilic anaerobic digestion (MAD) diagnostic engine. Models recuperative thickening, THP coupling, and reactor-type-aware mixing physics. Identifies binding constraints (FAN, mixing, SRT) and flags geometric infeasibility before chemistry tuning.

**Confidence: 85–91 / 100 for screening-grade decision support.** Not appropriate for guaranteed equipment sizing, CFD replacement, transient upset modelling, or detailed sidestream design.

---

## What this app is

A browser-based diagnostic tool for engineers evaluating mesophilic anaerobic digestion configurations. Built on the BioPoint physics engine (RecupModelV3) — verified against a 22-scenario regression baseline.

Key features:
- Mass / gas / energy balance for separate or combined PS/WAS digestion
- Recuperative thickening with asymmetric β strategy
- Reactor-type-aware mixing curves (gas / mechanical / draft-tube / staged)
- THP coupling — rheology benefit, hydrolysis uplift, NH₃ release penalty
- FAN-centric constraint hierarchy with geometric feasibility check
- pH control logic with un-controlled state display
- Sidestream N split (centrate vs cake)
- Disturbance test panel (pH, WAS N, capture)
- Robustness score across 192 perturbation scenarios

---

## Local development

```bash
npm install
npm run dev
```

Visit http://localhost:5173.

## Production build

```bash
npm run build
npm run preview   # preview the production build locally
```

Build output lands in `dist/`.

## Deploy to Vercel

### Option 1 — Vercel CLI

```bash
npm i -g vercel
vercel
```

Vercel auto-detects Vite. Accept the defaults; the framework preset is `Vite`, build command `npm run build`, output directory `dist`.

### Option 2 — Vercel dashboard / Git integration

1. Push this directory to a Git repository (GitHub / GitLab / Bitbucket).
2. In the Vercel dashboard, click **New Project** → import the repo.
3. Vercel auto-detects Vite. Defaults are correct; click **Deploy**.
4. First deployment takes ~30 seconds. Subsequent pushes auto-deploy.

No environment variables required. No API routes. No database. Pure static frontend.

---

## Tech stack

| Component | Choice | Why |
|---|---|---|
| Framework | React 18 | Mature, well-supported on Vercel |
| Build | Vite 5 | Fastest build, simplest config for SPA |
| Styling | Tailwind CSS 3 | Utility classes, no runtime cost |
| Charts | Recharts | Used by the existing JSX |
| Icons | lucide-react | Used by the existing JSX |
| Hosting | Vercel | Static site, no server needed |

The app is a single-page application with all calculations done client-side. There are no API routes, no backend, no auth. State is held in React `useState`; physics is computed in `useMemo` blocks.

---

## File structure

```
biopoint-mad/
├── package.json           # dependencies + scripts
├── vite.config.js         # Vite config (React plugin)
├── tailwind.config.js     # Tailwind content scanning
├── postcss.config.js      # Tailwind + autoprefixer
├── index.html             # entry HTML
├── public/
│   └── favicon.svg        # simple SVG favicon
└── src/
    ├── main.jsx           # React bootstrap
    ├── index.css          # Tailwind directives + base styles
    └── App.jsx            # the entire model (3,200 lines)
```

`src/App.jsx` contains the complete physics, diagnostic logic, and UI. It is a port of BioPoint's RecupModelV3 component, verified against the same regression baseline used by the Python `engine/mad.py` module that runs inside the larger BioPoint platform.

---

## Relationship to the BioPoint platform

This standalone app and BioPoint's Python `engine/mad.py` are two implementations of the same physics:

- **This app (React, browser)** — direct user access for engineers exploring scenarios. Screening-grade interactive diagnostic.
- **`engine/mad.py` (Python, server-side)** — used inside the BioPoint platform as part of the orchestrated flowsheet evaluation (FS02 AD-led and other AD-containing flowsheets).

Both implementations produce equivalent numbers — verified by passing the same 22-scenario regression baseline. Drift is prevented by maintaining the regression baseline as a shared reference.

---

## Limitations

- Mesophilic only (35°C). Thermophilic operation not in scope.
- Steady-state. No transient or commissioning dynamics.
- Municipal sludge only. Significant co-digestion (>20% non-municipal) drops below screening-grade.
- TS range 3–8%. Outside this range outputs become conservative.
- Reactor `staged` mode is a screening approximation, not true plug-flow physics.
- See `MODEL_LIMITATIONS.md` (in the BioPoint repo) for the full list.

For decision-grade work — procurement specs, EPA submissions, equipment sizing — ADM1 simulation, site rheometry, and vendor capture data are still required.

---

## License

Internal — water platform.
