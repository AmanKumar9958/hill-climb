import { useEffect, useRef, useState } from "react";
import { socket } from "../socket";
import { createGameEngine } from "./engine/physics";
import { renderGame } from "./engine/renderer";
import { createSoundEngine } from "./engine/audio";

export default function GameCanvas({
  roomCode,
  controlsRef,
  restartCount,
  pauseToggleCount,
  onShowQr,
}) {
  const canvasRef = useRef(null);
  const engineRef = useRef(null);
  const soundRef = useRef(null);
  const cameraRef = useRef({ x: 3.5, y: 2.5, particles: [] });
  const keyControlsRef = useRef({ gas: false, brake: false });
  const pausedRef = useRef(false);

  const [isPaused, setIsPaused] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [audioUnlocked, setAudioUnlocked] = useState(false);
  const [activePedals, setActivePedals] = useState({ gas: false, brake: false });

  const [hud, setHud] = useState({
    distance: 0,
    bestRunDistance: 0,
    allTimeBest: 0,
    runCoins: 0,
    totalCoins: 0,
    fuel: 100,
    nextFuelDist: 110,
    nextCheckpoint: 200,
    checkpointsReached: 0,
    flipsCount: 0,
    speedKmh: 0,
    isOut: false,
    outTitle: "",
    outMessage: "",
  });

  const unlockAudio = () => {
    if (soundRef.current) {
      soundRef.current.unlock();
      setAudioUnlocked(true);
    }
  };

  const toggleSound = () => {
    unlockAudio();
    const next = !soundOn;
    setSoundOn(next);
    if (soundRef.current) soundRef.current.setMuted(!next);
  };

  const togglePause = () => {
    if (engineRef.current?.getState().isOut) return;
    pausedRef.current = !pausedRef.current;
    setIsPaused(pausedRef.current);
  };

  const handleRestart = () => {
    if (!engineRef.current) return;
    pausedRef.current = false;
    setIsPaused(false);
    engineRef.current.reset();
    cameraRef.current = { x: 3.5, y: 2.5, particles: [] };
  };

  // Phone Restart button
  useEffect(() => {
    if (restartCount > 0) handleRestart();
  }, [restartCount]);

  // Phone Pause / Resume button
  useEffect(() => {
    if (pauseToggleCount > 0) togglePause();
  }, [pauseToggleCount]);

  // Keyboard fallback + unlock audio on first click/key on laptop
  useEffect(() => {
    const onKeyDown = (e) => {
      unlockAudio();
      if (e.key === "ArrowRight") keyControlsRef.current.gas = true;
      if (e.key === "ArrowLeft") keyControlsRef.current.brake = true;
      if (e.key.toLowerCase() === "r") handleRestart();
      if (e.key.toLowerCase() === "p" || e.key === "Escape") togglePause();
    };
    const onKeyUp = (e) => {
      if (e.key === "ArrowRight") keyControlsRef.current.gas = false;
      if (e.key === "ArrowLeft") keyControlsRef.current.brake = false;
    };
    const onFirstClick = () => unlockAudio();

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("pointerdown", onFirstClick, { once: true });

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("pointerdown", onFirstClick);
    };
  }, []);

  // Main 60 FPS Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    const engine = createGameEngine();
    const sound = createSoundEngine();
    engineRef.current = engine;
    soundRef.current = sound;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener("resize", resize);

    let animId;
    let lastTime = performance.now();
    let lastHudUpdate = 0;
    let lastSentScreen = "";

    const loop = (now) => {
      const dt = (now - lastTime) / 1000;
      lastTime = now;

      const mergedControls = {
        gas: controlsRef.current.gas || keyControlsRef.current.gas,
        brake: controlsRef.current.brake || keyControlsRef.current.brake,
      };

      if (!pausedRef.current) {
        engine.step(dt, mergedControls);
      }

      const state = engine.getState();

      // Play sounds on laptop AND send instant feedback events to phone
      const events = engine.consumeEvents();
      for (const evType of events) {
        sound.playEvent(evType);
        if (roomCode) {
          socket.emit("game-event", { roomCode, type: evType });
        }
      }

      // Live engine hum
      sound.updateEngine(
        state.speedKmh,
        mergedControls.gas,
        pausedRef.current || state.isOut || state.fuel <= 0
      );

      renderGame(ctx, canvas.width, canvas.height, state, cameraRef.current, mergedControls);

      const currentScreen = state.isOut
        ? "out"
        : pausedRef.current
          ? "paused"
          : "driving";

      // Update laptop HUD + send live dashboard data to phone (~10x/sec, or instantly on screen change)
      if (now - lastHudUpdate > 95 || currentScreen !== lastSentScreen) {
        lastHudUpdate = now;
        lastSentScreen = currentScreen;

        setHud({
          distance: state.distance,
          bestRunDistance: state.bestRunDistance,
          allTimeBest: state.allTimeBest,
          runCoins: state.runCoins,
          totalCoins: state.totalCoins,
          fuel: state.fuel,
          nextFuelDist: state.nextFuelDist,
          nextCheckpoint: state.nextCheckpoint,
          checkpointsReached: state.checkpointsReached,
          flipsCount: state.flipsCount,
          speedKmh: state.speedKmh,
          isOut: state.isOut,
          outTitle: state.outTitle,
          outMessage: state.outMessage,
        });
        setActivePedals(mergedControls);

        if (roomCode) {
          socket.emit("hud-update", {
            roomCode,
            data: {
              screen: currentScreen,
              speedKmh: state.speedKmh,
              fuel: state.fuel,
              distance: state.distance,
              bestRunDistance: state.bestRunDistance,
              runCoins: state.runCoins,
              totalCoins: state.totalCoins,
              outTitle: state.outTitle,
              outMessage: state.outMessage,
            },
          });
        }
      }

      animId = requestAnimationFrame(loop);
    };

    animId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener("resize", resize);
      sound.destroy();
    };
  }, [controlsRef, roomCode]);

  const fuelColor =
    hud.fuel <= 25 ? "#ef4444" : hud.fuel <= 50 ? "#facc15" : "#22c55e";

  return (
    <div style={styles.wrapper}>
      <canvas ref={canvasRef} style={styles.canvas} />

      {/* Top Left: Fuel, Coins, Distance, Speed */}
      <div style={styles.hudLeft}>
        <div style={styles.fuelBox}>
          <div style={styles.fuelHeader}>
            <span style={styles.statLabel}>FUEL ({hud.fuel}%)</span>
            <span style={styles.fuelNext}>Next Can: {hud.nextFuelDist}m</span>
          </div>
          <div style={styles.fuelTrack}>
            <div
              style={{
                ...styles.fuelFill,
                width: `${hud.fuel}%`,
                background: fuelColor,
              }}
            />
          </div>
        </div>

        <div style={styles.statBox}>
          <span style={styles.statLabel}>COINS</span>
          <span style={{ ...styles.statValue, color: "#facc15" }}>
            {hud.totalCoins}
          </span>
        </div>

        <div style={styles.statBox}>
          <span style={styles.statLabel}>NEXT CP: {hud.nextCheckpoint}m</span>
          <span style={styles.statValue}>{hud.distance} m</span>
        </div>

        <div style={styles.statBox}>
          <span style={styles.statLabel}>SPEED</span>
          <span style={styles.statValue}>{hud.speedKmh} km/h</span>
        </div>
      </div>

      {/* Low Fuel Warning */}
      {!hud.isOut && !isPaused && hud.fuel <= 25 && (
        <div style={styles.lowFuelBanner}>
          {hud.fuel === 0
            ? "OUT OF GAS! COAST TO FUEL CAN!"
            : `LOW FUEL! Next can in ${hud.nextFuelDist}m`}
        </div>
      )}

      {/* Top Right: Sound Toggle, Pause, Phone Status, QR */}
      <div style={styles.hudRight}>
        <button onClick={toggleSound} style={styles.qrBtn}>
          {!audioUnlocked ? "Enable Sound" : soundOn ? "Sound: ON" : "Sound: OFF"}
        </button>
        <button onClick={togglePause} style={styles.qrBtn}>
          {isPaused ? "Resume" : "Pause"}
        </button>
        <span style={styles.connectedPill}>Phone Connected</span>
        <button onClick={onShowQr} style={styles.qrBtn}>
          Show QR
        </button>
      </div>

      {/* Bottom Right: Live Mini Pedal Indicators */}
      <div style={styles.pedalHud}>
        <div
          style={{
            ...styles.miniPedal,
            background: activePedals.brake ? "#ef4444" : "rgba(15,23,42,0.7)",
          }}
        >
          BRAKE
        </div>
        <div
          style={{
            ...styles.miniPedal,
            background: activePedals.gas ? "#22c55e" : "rgba(15,23,42,0.7)",
          }}
        >
          GAS
        </div>
      </div>

      {/* Pause Overlay */}
      {isPaused && !hud.isOut && (
        <div style={styles.outOverlay}>
          <div style={styles.outCard}>
            <h2 style={styles.outTitle}>PAUSED</h2>
            <p style={styles.outSub}>Tap Resume or Restart on your phone</p>
            <button onClick={togglePause} style={styles.playAgainBtn}>
              Resume Driving
            </button>
          </div>
        </div>
      )}

      {/* Game Over ("Out") Modal */}
      {hud.isOut && (
        <div style={styles.outOverlay}>
          <div style={styles.outCard}>
            <div style={styles.outBadge}>OUT!</div>
            <h2 style={styles.outTitle}>{hud.outTitle}</h2>
            <p style={styles.outSub}>{hud.outMessage}</p>

            <div style={styles.outGrid}>
              <div style={styles.outStat}>
                <span style={styles.statLabel}>DISTANCE</span>
                <strong style={styles.outNum}>{hud.bestRunDistance} m</strong>
              </div>
              <div style={styles.outStat}>
                <span style={styles.statLabel}>ALL-TIME BEST</span>
                <strong style={styles.outNum}>{hud.allTimeBest} m</strong>
              </div>
              <div style={styles.outStat}>
                <span style={styles.statLabel}>COINS EARNED</span>
                <strong style={{ ...styles.outNum, color: "#facc15" }}>
                  +{hud.runCoins}
                </strong>
              </div>
              <div style={styles.outStat}>
                <span style={styles.statLabel}>CHECKPOINTS / FLIPS</span>
                <strong style={styles.outNum}>
                  {hud.checkpointsReached} / {hud.flipsCount}
                </strong>
              </div>
            </div>

            <button onClick={handleRestart} style={styles.playAgainBtn}>
              Play Again
            </button>
            <p style={styles.phoneHint}>
              Tap <strong>PLAY AGAIN</strong> right on your phone!
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

const styles = {
  wrapper: { position: "relative", width: "100vw", height: "100vh", overflow: "hidden" },
  canvas: { display: "block", width: "100%", height: "100%" },
  hudLeft: {
    position: "absolute",
    top: 16,
    left: 16,
    display: "flex",
    flexWrap: "wrap",
    gap: 10,
    alignItems: "stretch",
  },
  fuelBox: {
    background: "rgba(15, 23, 42, 0.82)",
    border: "1px solid rgba(255,255,255,0.15)",
    borderRadius: 12,
    padding: "10px 14px",
    minWidth: 205,
    display: "flex",
    flexDirection: "column",
    justifyContent: "center",
    gap: 8,
  },
  fuelHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 10,
  },
  fuelNext: { fontSize: 11, fontWeight: 700, color: "#fca5a5" },
  fuelTrack: {
    width: "100%",
    height: 12,
    background: "#334155",
    borderRadius: 999,
    overflow: "hidden",
  },
  fuelFill: {
    height: "100%",
    borderRadius: 999,
    transition: "width 90ms linear, background 200ms ease",
  },
  statBox: {
    background: "rgba(15, 23, 42, 0.82)",
    border: "1px solid rgba(255,255,255,0.15)",
    borderRadius: 12,
    padding: "8px 14px",
    display: "flex",
    flexDirection: "column",
    justifyContent: "center",
    minWidth: 105,
  },
  statLabel: { fontSize: 11, fontWeight: 700, color: "#94a3b8", letterSpacing: 0.8 },
  statValue: { fontSize: 21, fontWeight: 800, color: "#f8fafc" },
  lowFuelBanner: {
    position: "absolute",
    top: 90,
    left: "50%",
    transform: "translateX(-50%)",
    background: "rgba(220, 38, 38, 0.92)",
    color: "#ffffff",
    padding: "8px 20px",
    borderRadius: 999,
    fontWeight: 900,
    fontSize: 15,
    letterSpacing: 1,
    boxShadow: "0 6px 20px rgba(0,0,0,0.35)",
  },
  hudRight: {
    position: "absolute",
    top: 16,
    right: 16,
    display: "flex",
    alignItems: "center",
    gap: 8,
  },
  connectedPill: {
    background: "rgba(20, 83, 45, 0.9)",
    color: "#86efac",
    padding: "8px 14px",
    borderRadius: 999,
    fontSize: 13,
    fontWeight: 700,
  },
  qrBtn: {
    background: "rgba(15, 23, 42, 0.85)",
    color: "#f8fafc",
    border: "1px solid rgba(255,255,255,0.2)",
    padding: "8px 14px",
    borderRadius: 10,
    fontSize: 13,
    fontWeight: 700,
    cursor: "pointer",
  },
  pedalHud: {
    position: "absolute",
    bottom: 20,
    right: 20,
    display: "flex",
    gap: 10,
  },
  miniPedal: {
    padding: "8px 16px",
    borderRadius: 10,
    fontWeight: 800,
    fontSize: 13,
    color: "#fff",
    border: "1px solid rgba(255,255,255,0.2)",
  },
  outOverlay: {
    position: "fixed",
    inset: 0,
    background: "rgba(15, 23, 42, 0.72)",
    backdropFilter: "blur(4px)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
    zIndex: 40,
  },
  outCard: {
    background: "#1e293b",
    border: "2px solid #475569",
    borderRadius: 22,
    padding: 28,
    width: "100%",
    maxWidth: 420,
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: 12,
    textAlign: "center",
  },
  outBadge: {
    background: "#dc2626",
    color: "#ffffff",
    padding: "4px 14px",
    borderRadius: 999,
    fontSize: 12,
    fontWeight: 900,
    letterSpacing: 2,
  },
  outTitle: { fontSize: 30, fontWeight: 900, color: "#f8fafc" },
  outSub: { fontSize: 15, color: "#cbd5e1", marginBottom: 6 },
  outGrid: {
    display: "grid",
    gridTemplateColumns: "1fr 1fr",
    gap: 10,
    width: "100%",
    marginBottom: 8,
  },
  outStat: {
    background: "#0f172a",
    borderRadius: 12,
    padding: "12px 10px",
    display: "flex",
    flexDirection: "column",
    gap: 4,
  },
  outNum: { fontSize: 22, fontWeight: 800, color: "#f8fafc" },
  playAgainBtn: {
    width: "100%",
    padding: "14px 20px",
    borderRadius: 12,
    border: "none",
    background: "#22c55e",
    color: "#052e16",
    fontSize: 18,
    fontWeight: 900,
    cursor: "pointer",
  },
  phoneHint: { fontSize: 13, color: "#94a3b8", marginTop: 4 },
};