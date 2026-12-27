import { useEffect, useRef, useState } from "react";
import { socket } from "../socket";

export default function PhoneApp() {
  const [roomInput, setRoomInput] = useState("");
  const [activeRoom, setActiveRoom] = useState("");
  const [status, setStatus] = useState("idle"); // idle | connecting | connected | error
  const [errorMsg, setErrorMsg] = useState("");
  const [pingMs, setPingMs] = useState(null);

  // Visual pedal states
  const [gasOn, setGasOn] = useState(false);
  const [brakeOn, setBrakeOn] = useState(false);

  // Refs ensure pressing one pedal never resets the other
  const gasRef = useRef(false);
  const brakeRef = useRef(false);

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
        setActiveRoom(res.roomCode);
        setStatus("connected");
        // Keep phone screen awake when supported (HTTPS)
        if ("wakeLock" in navigator) {
          navigator.wakeLock.request("screen").catch(() => {});
        }
      } else {
        setStatus("error");
        setErrorMsg(res.error || "Could not join room.");
      }
    });
  };

  // Auto-join if opened from QR code (?room=123456)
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

    socket.on("host-disconnected", () => {
      setStatus("error");
      setErrorMsg("Laptop closed the game. Scan the new QR code.");
      setActiveRoom("");
    });

    socket.on("replaced-by-new-phone", () => {
      setStatus("error");
      setErrorMsg("Another phone connected to this room.");
      setActiveRoom("");
    });

    return () => {
      socket.off("host-disconnected");
      socket.off("replaced-by-new-phone");
    };
  }, []);

  // Measure live round-trip speed every 2 seconds while connected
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

  // Safety: release pedals if phone switches apps or locks screen
  useEffect(() => {
    const releaseAll = () => {
      if (!activeRoom) return;
      gasRef.current = false;
      brakeRef.current = false;
      setGasOn(false);
      setBrakeOn(false);
      socket.emit("controls", { roomCode: activeRoom, gas: false, brake: false });
    };
    window.addEventListener("blur", releaseAll);
    return () => window.removeEventListener("blur", releaseAll);
  }, [activeRoom]);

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

    // Light tap feedback on Android (safely ignored on iPhone)
    if (isPressed && navigator.vibrate) {
      navigator.vibrate(15);
    }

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

  // Screen 1: Manual Room ID Join Screen (or Error Screen)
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

  // Screen 2: Live Controller Pedals
  return (
    <div style={styles.controllerPage}>
      <div style={styles.topBar}>
        <span>Room: <strong>{activeRoom}</strong></span>
        <span>{pingMs !== null ? `Ping: ${pingMs} ms` : "Connected"}</span>
        <button onClick={() => sendAction("restart")} style={styles.actionBtn}>
          Restart
        </button>
      </div>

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
    padding: 12,
    gap: 12,
    touchAction: "none",
    userSelect: "none",
    WebkitUserSelect: "none",
  },
  topBar: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    background: "#1e293b",
    padding: "10px 16px",
    borderRadius: 12,
    fontSize: 14,
  },
  actionBtn: {
    padding: "6px 14px",
    borderRadius: 8,
    border: "none",
    background: "#38bdf8",
    color: "#0f172a",
    fontWeight: 700,
    fontSize: 14,
  },
  pedalsArea: {
    flex: 1,
    display: "flex",
    gap: 14,
  },
  pedal: {
    flex: 1,
    borderRadius: 20,
    border: "3px solid rgba(255,255,255,0.2)",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    touchAction: "none",
    transition: "transform 50ms ease, background 50ms ease",
  },
  pedalText: { fontSize: 32, fontWeight: 900, letterSpacing: 2 },
  pedalSub: { fontSize: 13, opacity: 0.85 },
};