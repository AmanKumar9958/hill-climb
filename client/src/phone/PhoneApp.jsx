import { useEffect, useRef, useState } from "react";
import { socket } from "../socket";

export default function PhoneApp() {
  const [roomInput, setRoomInput] = useState("");
  const [activeRoom, setActiveRoom] = useState("");
  const [status, setStatus] = useState("idle");
  const [errorMsg, setErrorMsg] = useState("");
  const [pingMs, setPingMs] = useState(null);

  const [gasOn, setGasOn] = useState(false);
  const [brakeOn, setBrakeOn] = useState(false);
  const [flashColor, setFlashColor] = useState("");

  // Live data sent from the laptop game
  const [gameHud, setGameHud] = useState({
    screen: "driving", // driving | paused | out
    speedKmh: 0,
    fuel: 100,
    distance: 0,
    bestRunDistance: 0,
    runCoins: 0,
    totalCoins: 0,
    outTitle: "",
    outMessage: "",
  });

  const gasRef = useRef(false);
  const brakeRef = useRef(false);
  const activeRoomRef = useRef("");
  const flashTimerRef = useRef(null);

  const triggerFlash = (color) => {
    setFlashColor(color);
    clearTimeout(flashTimerRef.current);
    flashTimerRef.current = setTimeout(() => setFlashColor(""), 220);
  };

  const releaseAllPedals = () => {
    if (!gasRef.current && !brakeRef.current) return;
    gasRef.current = false;
    brakeRef.current = false;
    setGasOn(false);
    setBrakeOn(false);
    if (activeRoomRef.current) {
      socket.emit("controls", {
        roomCode: activeRoomRef.current,
        gas: false,
        brake: false,
      });
    }
  };

  const joinRoom = (codeToJoin) => {
    const clean = String(codeToJoin || "").replace(/\s+/g, "");
    if (clean.length !== 6) {
      setErrorMsg("Please enter a 6-digit Room ID.");
      setStatus("error");
      return;
    }

    setStatus("connecting");
    setErrorMsg("");

    socket.emit("join-room", { roomCode: clean }, (res) => {
      if (res.ok) {
        activeRoomRef.current = res.roomCode;
        setActiveRoom(res.roomCode);
        setStatus("connected");
        if ("wakeLock" in navigator) {
          navigator.wakeLock.request("screen").catch(() => {});
        }
      } else {
        setStatus("error");
        setErrorMsg(res.error || "Could not join room.");
      }
    });
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const urlRoom = params.get("room");
    if (urlRoom) {
      setRoomInput(urlRoom);
      if (socket.connected) {
        joinRoom(urlRoom);
      } else {
        socket.once("connect", () => joinRoom(urlRoom));
      }
    }

    socket.on("hud-update", (data) => {
      setGameHud(data);
      // Automatically release pedals if run ended or paused so buttons never stick
      if (data.screen !== "driving") {
        releaseAllPedals();
      }
    });

    socket.on("game-event", ({ type }) => {
      // Android gets custom vibration patterns; iPhone gets crisp screen border flash
      if (type === "coin") {
        if (navigator.vibrate) navigator.vibrate(15);
        triggerFlash("#facc15");
      } else if (type === "fuel") {
        if (navigator.vibrate) navigator.vibrate([30, 40, 50]);
        triggerFlash("#22c55e");
      } else if (type === "checkpoint" || type === "flip") {
        if (navigator.vibrate) navigator.vibrate([35, 30, 60]);
        triggerFlash("#38bdf8");
      } else if (type === "crash") {
        if (navigator.vibrate) navigator.vibrate([120, 40, 180]);
        triggerFlash("#ef4444");
      }
    });

    socket.on("host-disconnected", () => {
      activeRoomRef.current = "";
      setStatus("error");
      setErrorMsg("Laptop closed the game. Scan the new QR code.");
      setActiveRoom("");
    });

    socket.on("replaced-by-new-phone", () => {
      activeRoomRef.current = "";
      setStatus("error");
      setErrorMsg("Another phone connected to this room.");
      setActiveRoom("");
    });

    return () => {
      socket.off("hud-update");
      socket.off("game-event");
      socket.off("host-disconnected");
      socket.off("replaced-by-new-phone");
      clearTimeout(flashTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (status !== "connected") return;
    const interval = setInterval(() => {
      const start = Date.now();
      socket.emit("ping-check", start, (sentAt) => {
        setPingMs(Date.now() - sentAt);
      });
    }, 2000);
    return () => clearInterval(interval);
  }, [status]);

  useEffect(() => {
    window.addEventListener("blur", releaseAllPedals);
    return () => window.removeEventListener("blur", releaseAllPedals);
  }, []);

  const updatePedal = (pedal, isPressed) => {
    if (!activeRoom) return;

    if (pedal === "gas") {
      if (gasRef.current === isPressed) return;
      gasRef.current = isPressed;
      setGasOn(isPressed);
    } else {
      if (brakeRef.current === isPressed) return;
      brakeRef.current = isPressed;
      setBrakeOn(isPressed);
    }

    if (isPressed && navigator.vibrate) navigator.vibrate(12);

    socket.emit("controls", {
      roomCode: activeRoom,
      gas: gasRef.current,
      brake: brakeRef.current,
    });
  };

  const sendAction = (type) => {
    if (!activeRoom) return;
    if (navigator.vibrate) navigator.vibrate(25);
    socket.emit("action", { roomCode: activeRoom, type });
  };

  // 1. Join Screen
  if (status !== "connected") {
    return (
      <div style={styles.joinPage}>
        <h2 style={{ fontSize: 24 }}>Phone Controller</h2>
        <p style={{ color: "#94a3b8", textAlign: "center" }}>
          Enter the 6-digit Room ID shown on your laptop
        </p>

        <input
          type="tel"
          maxLength={6}
          placeholder="482910"
          value={roomInput}
          onChange={(e) => setRoomInput(e.target.value.replace(/\D/g, ""))}
          style={styles.input}
        />

        <button onClick={() => joinRoom(roomInput)} style={styles.joinBtn}>
          {status === "connecting" ? "Connecting..." : "Connect"}
        </button>

        {errorMsg && <p style={{ color: "#f87171", textAlign: "center" }}>{errorMsg}</p>}
      </div>
    );
  }

  // 2. Auto-Switched Game Over Remote (when crashed or out of fuel)
  if (gameHud.screen === "out") {
    return (
      <div
        style={{
          ...styles.remoteScreen,
          boxShadow: flashColor ? `inset 0 0 0 6px ${flashColor}` : "none",
        }}
      >
        <div style={styles.outBadge}>OUT!</div>
        <h2 style={{ fontSize: 28, fontWeight: 900 }}>{gameHud.outTitle || "GAME OVER"}</h2>
        <p style={{ color: "#cbd5e1", fontSize: 15 }}>{gameHud.outMessage}</p>

        <div style={styles.summaryRow}>
          <div style={styles.summaryBox}>
            <span style={styles.dashLabel}>DISTANCE</span>
            <strong style={styles.summaryVal}>{gameHud.bestRunDistance} m</strong>
          </div>
          <div style={styles.summaryBox}>
            <span style={styles.dashLabel}>COINS EARNED</span>
            <strong style={{ ...styles.summaryVal, color: "#facc15" }}>
              +{gameHud.runCoins}
            </strong>
          </div>
        </div>

        <button onClick={() => sendAction("restart")} style={styles.bigPlayBtn}>
          PLAY AGAIN
        </button>
      </div>
    );
  }

  // 3. Auto-Switched Pause Remote
  if (gameHud.screen === "paused") {
    return (
      <div style={styles.remoteScreen}>
        <h2 style={{ fontSize: 28, fontWeight: 900 }}>GAME PAUSED</h2>
        <div style={{ display: "flex", gap: 14, width: "100%", maxWidth: 420 }}>
          <button onClick={() => sendAction("pause")} style={styles.bigPlayBtn}>
            RESUME
          </button>
          <button onClick={() => sendAction("restart")} style={styles.bigSecondaryBtn}>
            RESTART
          </button>
        </div>
      </div>
    );
  }

  // 4. Driving Screen: Left BRAKE | Center Live Dashboard | Right GAS
  const fuelColor =
    gameHud.fuel <= 25 ? "#ef4444" : gameHud.fuel <= 50 ? "#facc15" : "#22c55e";
  const borderGlow = flashColor
    ? `inset 0 0 0 6px ${flashColor}`
    : gameHud.fuel <= 25
      ? "inset 0 0 0 5px rgba(239, 68, 68, 0.75)"
      : "none";

  return (
    <div style={{ ...styles.controllerPage, boxShadow: borderGlow }}>
      {/* Top Mini Bar */}
      <div style={styles.topBar}>
        <span>Room <strong>{activeRoom}</strong></span>
        <span style={{ color: "#94a3b8" }}>
          {pingMs !== null ? `${pingMs} ms` : "Live"}
        </span>
        <div style={{ display: "flex", gap: 8 }}>
          <button onClick={() => sendAction("pause")} style={styles.pauseBtn}>
            Pause
          </button>
          <button onClick={() => sendAction("restart")} style={styles.actionBtn}>
            Restart
          </button>
        </div>
      </div>

      {/* Main Controls Row */}
      <div style={styles.pedalsArea}>
        {/* BRAKE PEDAL */}
        <div
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            updatePedal("brake", true);
          }}
          onPointerUp={() => updatePedal("brake", false)}
          onPointerCancel={() => updatePedal("brake", false)}
          style={{
            ...styles.pedal,
            background: brakeOn ? "#dc2626" : "#7f1d1d",
            transform: brakeOn ? "scale(0.96)" : "scale(1)",
          }}
        >
          <span style={styles.pedalText}>BRAKE</span>
          <span style={styles.pedalSub}>Tilt Left / Reverse</span>
        </div>

        {/* CENTER LIVE DASHBOARD (Your Phone USP) */}
        <div style={styles.dashboard}>
          <div style={styles.speedBlock}>
            <span style={styles.speedNum}>{gameHud.speedKmh}</span>
            <span style={styles.dashLabel}>KM/H</span>
          </div>

          <div style={styles.fuelSection}>
            <div style={styles.fuelRow}>
              <span style={styles.dashLabel}>FUEL</span>
              <span style={{ fontSize: 12, fontWeight: 800, color: fuelColor }}>
                {gameHud.fuel}%
              </span>
            </div>
            <div style={styles.fuelTrack}>
              <div
                style={{
                  ...styles.fuelFill,
                  width: `${gameHud.fuel}%`,
                  background: fuelColor,
                }}
              />
            </div>
            {gameHud.fuel <= 25 && (
              <span style={styles.lowFuelTag}>LOW FUEL!</span>
            )}
          </div>

          <div style={styles.miniStats}>
            <div>
              <span style={styles.dashLabel}>DIST</span>
              <div style={styles.miniVal}>{gameHud.distance}m</div>
            </div>
            <div>
              <span style={styles.dashLabel}>COINS</span>
              <div style={{ ...styles.miniVal, color: "#facc15" }}>
                {gameHud.totalCoins}
              </div>
            </div>
          </div>
        </div>

        {/* GAS PEDAL */}
        <div
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            updatePedal("gas", true);
          }}
          onPointerUp={() => updatePedal("gas", false)}
          onPointerCancel={() => updatePedal("gas", false)}
          style={{
            ...styles.pedal,
            background: gasOn ? "#16a34a" : "#14532d",
            transform: gasOn ? "scale(0.96)" : "scale(1)",
          }}
        >
          <span style={styles.pedalText}>GAS</span>
          <span style={styles.pedalSub}>Accelerate / Tilt Right</span>
        </div>
      </div>
    </div>
  );
}

const styles = {
  joinPage: {
    height: "100dvh",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    gap: 16,
  },
  input: {
    width: "100%",
    maxWidth: 260,
    fontSize: 32,
    textAlign: "center",
    letterSpacing: 8,
    padding: "12px 16px",
    borderRadius: 12,
    border: "2px solid #475569",
    background: "#1e293b",
    color: "#ffffff",
    outline: "none",
  },
  joinBtn: {
    width: "100%",
    maxWidth: 260,
    padding: "14px 20px",
    fontSize: 18,
    fontWeight: 700,
    borderRadius: 12,
    border: "none",
    background: "#22c55e",
    color: "#052e16",
    cursor: "pointer",
  },
  controllerPage: {
    height: "100dvh",
    width: "100vw",
    display: "flex",
    flexDirection: "column",
    padding: 10,
    gap: 10,
    touchAction: "none",
    userSelect: "none",
    WebkitUserSelect: "none",
    transition: "box-shadow 120ms ease",
  },
  topBar: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    background: "#1e293b",
    padding: "8px 14px",
    borderRadius: 12,
    fontSize: 13,
  },
  pauseBtn: {
    padding: "6px 12px",
    borderRadius: 8,
    border: "none",
    background: "#475569",
    color: "#f8fafc",
    fontWeight: 700,
    fontSize: 13,
  },
  actionBtn: {
    padding: "6px 12px",
    borderRadius: 8,
    border: "none",
    background: "#38bdf8",
    color: "#0f172a",
    fontWeight: 700,
    fontSize: 13,
  },
  pedalsArea: {
    flex: 1,
    display: "flex",
    gap: 10,
    minHeight: 0,
  },
  pedal: {
    flex: 1.25,
    borderRadius: 18,
    border: "3px solid rgba(255,255,255,0.2)",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    touchAction: "none",
    transition: "transform 50ms ease, background 50ms ease",
  },
  pedalText: { fontSize: 28, fontWeight: 900, letterSpacing: 2 },
  pedalSub: { fontSize: 11, opacity: 0.85, textAlign: "center" },
  dashboard: {
    flex: 0.9,
    minWidth: 135,
    background: "#1e293b",
    border: "1px solid #334155",
    borderRadius: 18,
    padding: 12,
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "space-between",
  },
  speedBlock: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    lineHeight: 1.05,
  },
  speedNum: { fontSize: 40, fontWeight: 900, color: "#f8fafc" },
  dashLabel: { fontSize: 10, fontWeight: 800, color: "#94a3b8", letterSpacing: 1 },
  fuelSection: {
    width: "100%",
    display: "flex",
    flexDirection: "column",
    gap: 5,
  },
  fuelRow: { display: "flex", justifyContent: "space-between", alignItems: "center" },
  fuelTrack: {
    width: "100%",
    height: 12,
    background: "#0f172a",
    borderRadius: 999,
    overflow: "hidden",
  },
  fuelFill: {
    height: "100%",
    borderRadius: 999,
    transition: "width 95ms linear, background 200ms ease",
  },
  lowFuelTag: {
    textAlign: "center",
    color: "#f87171",
    fontSize: 11,
    fontWeight: 900,
    letterSpacing: 1,
  },
  miniStats: {
    width: "100%",
    display: "flex",
    justifyContent: "space-around",
    textAlign: "center",
    borderTop: "1px solid #334155",
    paddingTop: 8,
  },
  miniVal: { fontSize: 15, fontWeight: 800, color: "#f8fafc" },
  remoteScreen: {
    height: "100dvh",
    width: "100vw",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
    gap: 12,
    textAlign: "center",
    touchAction: "none",
    userSelect: "none",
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
  summaryRow: {
    display: "flex",
    gap: 12,
    width: "100%",
    maxWidth: 360,
    margin: "4px 0",
  },
  summaryBox: {
    flex: 1,
    background: "#1e293b",
    border: "1px solid #334155",
    borderRadius: 12,
    padding: "10px 12px",
    display: "flex",
    flexDirection: "column",
    gap: 4,
  },
  summaryVal: { fontSize: 22, fontWeight: 900, color: "#f8fafc" },
  bigPlayBtn: {
    width: "100%",
    maxWidth: 360,
    padding: "16px 24px",
    borderRadius: 14,
    border: "none",
    background: "#22c55e",
    color: "#052e16",
    fontSize: 20,
    fontWeight: 900,
    letterSpacing: 1,
  },
  bigSecondaryBtn: {
    flex: 1,
    padding: "16px 20px",
    borderRadius: 14,
    border: "none",
    background: "#38bdf8",
    color: "#0f172a",
    fontSize: 18,
    fontWeight: 900,
  },
};