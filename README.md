# Hill Climb Remote

Hill Climb Remote is a browser-based 2D physics hill-climbing game where your laptop acts as the game screen and any smartphone (iOS or Android) turns into a wireless real-time controller—with zero app downloads required. Players simply scan a QR code or enter a 6-digit Room ID on their phone to start driving over endless hills using low-latency WebSockets.

## Key Features

- **Instant Phone Pairing**: Connects any iPhone or Android browser via QR code or 6-digit Room ID over Socket.io with low-latency two-way sync.
- **Two-Way Controller USP**: Displays live speed, fuel, distance, and coins right between the Gas and Brake pedals, triggers vibration/visual feedback on game events, and automatically switches to Pause and Play Again remotes when needed.
- **Authentic Hill Climb Physics & Loop**: Powered by Planck.js and HTML5 Canvas with tall spring suspension, endless procedural hills, coins, fuel cans, 200m checkpoints, flip/air-time bonuses, and Driver Down / Out of Fuel states.
- **Audio & Visuals**: Real-time synthesized engine sound and SFX via the Web Audio API, plus dirt spray and exhaust particle effects.

## Tech Stack

- **Frontend (`client/`)**: React 19, Vite, Planck.js (`planck`), HTML5 Canvas, Web Audio API, `qrcode.react`, `socket.io-client`
- **Backend (`server/`)**: Node.js, Express 5, Socket.io 4

## Project Structure

```text
hill-climb/
├── client/
│   ├── src/
│   │   ├── App.jsx                 # Routes "/" (Laptop) and "/play" (Phone)
│   │   ├── socket.js               # Socket.io client setup (VITE_BACKEND_URL or local proxy)
│   │   ├── laptop/
│   │   │   ├── LaptopApp.jsx       # Room pairing UI (QR code & 6-digit code) + game host
│   │   │   ├── GameCanvas.jsx      # Game loop, HUD sync, and event triggers
│   │   │   └── engine/
│   │   │       ├── physics.js      # Planck.js vehicle, suspension, pickups, and crash detection
│   │   │       ├── terrain.js      # Endless procedural hill generation
│   │   │       ├── renderer.js     # HTML5 Canvas rendering and particle effects
│   │   │       └── audio.js        # Web Audio API synthesized engine & SFX
│   │   └── phone/
│   │       └── PhoneApp.jsx        # Mobile Gas/Brake pedals, live HUD, haptics & remote actions
│   └── vite.config.js              # Dev server (port 5000) + /socket.io proxy to port 3001
└── server/
    └── server.js                   # Express + Socket.io room & two-way relay server (port 3001)
```

## Getting Started

### Prerequisites

- Node.js (v18+ recommended) and npm

### 1. Start the Signaling & Relay Server

```bash
cd server
npm install
npm run dev
```

The server starts on `http://0.0.0.0:3001` (or `process.env.PORT`).

### 2. Start the Client

```bash
cd client
npm install
npm run dev
```

The Vite dev server runs on port `5000` with `host: true` so devices on your local Wi-Fi can connect.

### Environment Configuration

In `client/.env`:
- **Remote / Deployed Backend**: Set `VITE_BACKEND_URL` to your deployed Socket.io server URL (e.g., `VITE_BACKEND_URL=https://hill-climb.onrender.com`).
- **Local Development**: Leave `VITE_BACKEND_URL` unset or empty to use Vite's built-in `/socket.io` WebSocket proxy to `http://localhost:3001`.

## How to Play

1. Open the app on your **laptop** (`http://localhost:5000/`). A 6-digit Room ID and QR code will appear.
2. On your **smartphone** (connected to the same Wi-Fi if running locally, or over the internet if using a deployed backend), scan the QR code or navigate to `/play` and enter the 6-digit Room ID.
3. Use the **Gas** and **Brake** pedals on your phone to drive, balance mid-air for flips, collect coins and fuel cans, and pass 200m checkpoints.

## Socket.io Events Overview

- **Pairing**: `create-room`, `join-room`, `phone-connected`, `phone-disconnected`, `host-disconnected`, `replace-by-new-phone`
- **Phone → Laptop**: `controls` (`gas`, `brake`), `action` (`pause`, `restart`, etc.)
- **Laptop → Phone**: `hud-update` (live speed, fuel, distance, coins, screen state), `game-event` (`coin`, `fuel`, `flip`, `crash`), `ping-check`
