<p align="center">
  <img src="./public/favicon.webp" alt="Hill Climb Remote Icon" width="80" />
</p>

<h1 align="center">Hill Climb Remote</h1>

<p align="center">
  A browser-based 2D physics hill-climbing game where your laptop is the game screen and any smartphone (iOS or Android) turns into a wireless real-time controller—with zero app downloads required.
</p>

---

Hill Climb Remote lets players scan a QR code or enter a 6-digit Room ID on their phone to start driving over endless hills using low-latency WebSockets powered by **Supabase Realtime**.

## Key Features

- **Instant Phone Pairing**: Connects any iPhone or Android browser via QR code or 6-digit Room ID over Supabase Realtime (Broadcast & Presence) with low-latency two-way sync.
- **Two-Way Controller USP**: Displays live speed, fuel, distance, and coins right between the Gas and Brake pedals, triggers vibration/visual feedback on game events, and automatically switches to Pause and Play Again remotes when needed.
- **Authentic Hill Climb Physics & Loop**: Powered by Planck.js and HTML5 Canvas with tall spring suspension, endless procedural hills, coins, fuel cans, 200m checkpoints, flip/air-time bonuses, and Driver Down / Out of Fuel states.
- **Audio & Visuals**: Real-time synthesized engine sound and SFX via the Web Audio API, plus dirt spray and exhaust particle effects.

## Tech Stack

- **Frontend (`client/`)**: React 19, Vite, Planck.js (`planck`), HTML5 Canvas, Web Audio API, `qrcode.react`
- **Realtime Transport**: Supabase Realtime (`@supabase/supabase-js` Broadcast & Presence)

## Project Structure

```text
hill-climb/
├── public/
│   └── favicon.webp                # App icon
└── client/
    ├── .env                        # Supabase URL & publishable key
    ├── vite.config.js              # Dev server config (port 5000, host: true)
    └── src/
        ├── App.jsx                 # Routes "/" (Laptop) and "/play" (Phone)
        ├── socket.js               # Supabase Realtime adapter (Broadcast + Presence)
        ├── laptop/
        │   ├── LaptopApp.jsx       # Room pairing UI (QR code & 6-digit code) + game host
        │   ├── GameCanvas.jsx      # Game loop, HUD sync, and event triggers
        │   └── engine/
        │       ├── physics.js      # Planck.js vehicle, suspension, pickups, and crash detection
        │       ├── terrain.js      # Endless procedural hill generation
        │       ├── renderer.js     # HTML5 Canvas rendering and particle effects
        │       └── audio.js        # Web Audio API synthesized engine & SFX
        └── phone/
            └── PhoneApp.jsx        # Mobile Gas/Brake pedals, live HUD, haptics & remote actions
```

## Getting Started

### Prerequisites

- Node.js (v18+ recommended) and npm
- A [Supabase](https://supabase.com/) project (used for Realtime Broadcast & Presence—no database tables required)

### 1. Configure Environment Variables

In `client/.env`:

```env
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your-supabase-publishable-key
```

### 2. Install & Run the Client

```bash
cd client
npm install
npm run dev
```

The Vite dev server runs on port `5000` with `host: true` so devices on your local Wi-Fi can connect.

## How to Play

1. Open the app on your **laptop** (`http://localhost:5000/`, or `http://<your-lan-ip>:5000/` when testing locally with a phone on the same Wi-Fi). A 6-digit Room ID and QR code will appear.
2. On your **smartphone**, scan the QR code or navigate to `/play` and enter the 6-digit Room ID.
3. Use the **Gas** and **Brake** pedals on your phone to drive, balance mid-air for flips, collect coins and fuel cans, and pass 200m checkpoints.

## Realtime Events Overview

All communication runs over a per-room Supabase Realtime channel (`hill-climb-room-<roomCode>`):

- **Pairing & Presence**: Laptop and phone track presence (`role: "laptop" | "phone"`) to verify rooms and detect disconnects (`phone-connected`, `phone-disconnected`, `host-disconnected`, `replaced-by-new-phone`).
- **Phone → Laptop**: `controls` (`gas`, `brake`), `action` (`pause`, `restart`, upgrades, map selection)
- **Laptop → Phone**: `hud-update` (live speed, fuel, distance, coins, screen state), `game-event` (`coin`, `fuel`, `checkpoint`, `flip`, `crash`), `ping-check` / `ping-ack`
