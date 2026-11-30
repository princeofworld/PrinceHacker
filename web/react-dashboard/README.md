# PrinceCircle React Dashboard

Responsive React + Vite + Tailwind dashboard frontend.

## Run locally
```sh
npm install
npm run dev
npm run build
```

## Structure
- `src/Dashboard.jsx` — responsive dashboard shell, navigation, device overview, actions and plan UI
- `src/components/` — reusable dashboard components (legacy component set retained for API compatibility)
- `src/mockData.js` — mock profile, device, metrics, family activity and gallery data
- `src/api.js` — API adapter; loads `/api/profile`, `/devices` and `/api/media`, falling back to mock data
- `src/index.css` — responsive visual system

The screen-sharing control in this frontend queues a one-minute session request for the paired device; the paired device controls whether a session starts. Dashboard action buttons and JSON export are wired for the preview state.
