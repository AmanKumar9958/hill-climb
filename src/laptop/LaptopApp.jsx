import { useEffect, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { socket } from "../socket";
import GameCanvas from "./GameCanvas";

export default function LaptopApp() {
  const [roomCode, setRoomCode] = useState("");
  const [lanIp, setLanIp] = useState("");
  const [gameMode, setGameMode] = useState(null); // null (select) | "single" | "multi"
  const [p1Connected, setP1Connected] = useState(false);
  const [p2Connected, setP2Connected] = useState(false);
  const [showQrOverlay, setShowQrOverlay] = useState(false);
  const [phoneAction, setPhoneAction] = useState(null);

  const controlsRef = useRef({ gas: false, brake: false });
  const p2ControlsRef = useRef({ gas: false, brake: false });
  const gameModeRef = useRef(null);
  const actionCounterRef = useRef(0);

  const selectMode = (mode) => {
    gameModeRef.current = mode;
    setGameMode(mode);
  };

  useEffect(() => {
    const requestRoom = () => {
      socket.emit("create-room", ({ roomCode: code, lanIp: ip }) => {
        setRoomCode(code);
        setLanIp(ip);
      });
    };

    if (socket.connected) requestRoom();
    socket.on("connect", requestRoom);

    socket.on("phone-connected", (payload) => {
      const player = Number(payload?.player) === 2 ? 2 : 1;
      if (player === 2) {
        setP2Connected(true);
      } else {
        setP1Connected(true);
      }
    });

    socket.on("phone-disconnected", (payload) => {
      const player = Number(payload?.player) === 2 ? 2 : 1;
      if (player === 2) {
        setP2Connected(false);
        p2ControlsRef.current = { gas: false, brake: false };
      } else {
        setP1Connected(false);
        controlsRef.current = { gas: false, brake: false };
      }
    });

    socket.on("controls", (data) => {
      const player = Number(data?.player) === 2 ? 2 : 1;
      const next = { gas: Boolean(data.gas), brake: Boolean(data.brake) };
      if (player === 2) {
        p2ControlsRef.current = next;
      } else {
        controlsRef.current = next;
      }
    });

    socket.on("action", ({ type, payload, player }) => {
      actionCounterRef.current += 1;
      setPhoneAction({
        id: actionCounterRef.current,
        type,
        payload,
        player: Number(player) === 2 ? 2 : 1,
      });
    });

    return () => {
      socket.off("connect", requestRoom);
      socket.off("phone-connected");
      socket.off("phone-disconnected");
      socket.off("controls");
      socket.off("action");
    };
  }, []);

  const isGameReady =
    gameMode === "single"
      ? p1Connected
      : gameMode === "multi"
        ? p1Connected && p2Connected
        : false;

  useEffect(() => {
    if (isGameReady) {
      setShowQrOverlay(false);
    }
  }, [isGameReady]);

  const getJoinUrl = (playerNum) => {
    if (!roomCode) return "";
    const { protocol, hostname, port, origin } = window.location;
    const isLocalhost = hostname === "localhost" || hostname === "127.0.0.1";
    const base =
      isLocalhost && lanIp
        ? `${protocol}//${lanIp}${port ? `:${port}` : ""}`
        : origin;
    return playerNum
      ? `${base}/play?room=${roomCode}&player=${playerNum}`
      : `${base}/play?room=${roomCode}`;
  };

  const formattedCode = roomCode ? `${roomCode.slice(0, 3)} ${roomCode.slice(3)}` : "......";

  return (
    <div style={{ width: "100vw", height: "100vh", position: "relative" }}>
      {isGameReady && (
        <GameCanvas
          roomCode={roomCode}
          gameMode={gameMode}
          controlsRef={controlsRef}
          p2ControlsRef={p2ControlsRef}
          phoneAction={phoneAction}
          onShowQr={() => setShowQrOverlay(true)}
        />
      )}

      {(!isGameReady || showQrOverlay) && (
        <div style={styles.overlay}>
          {gameMode === null ? (
            <div style={styles.card}>
              <h1 style={styles.title}>Hill Climb Remote</h1>
              <p style={styles.subtitle}>Choose how you want to play</p>

              <div style={styles.modeGrid}>
                <button
                  onClick={() => selectMode("single")}
                  style={styles.modeBtn}
                >
                  <span style={styles.modeTitle}>Single Player</span>
                  <span style={styles.modeDesc}>1 phone controller • Solo run</span>
                </button>

                <button
                  onClick={() => selectMode("multi")}
                  style={{ ...styles.modeBtn, ...styles.modeBtnMulti }}
                >
                  <span style={styles.modeTitle}>Multiplayer</span>
                  <span style={styles.modeDesc}>2 phone controllers (P1 & P2)</span>
                </button>
              </div>
            </div>
          ) : gameMode === "single" ? (
            <div style={styles.card}>
              <h1 style={styles.title}>Hill Climb Remote</h1>
              <p style={styles.subtitle}>Scan this QR code with your phone to drive</p>

              <div style={styles.qrBox}>
                {roomCode ? <QRCodeSVG value={getJoinUrl()} size={210} /> : <p>Loading...</p>}
              </div>

              <p style={styles.orText}>Or enter Room ID on your phone:</p>
              <div style={styles.codeBox}>{formattedCode}</div>

              {isGameReady ? (
                <button onClick={() => setShowQrOverlay(false)} style={styles.resumeBtn}>
                  Back to Game
                </button>
              ) : (
                <div style={styles.waitingBadge}>Waiting for phone to connect...</div>
              )}

              {!isGameReady && (
                <button onClick={() => selectMode(null)} style={styles.backModeBtn}>
                  ← Change Mode
                </button>
              )}
            </div>
          ) : (
            <div style={{ ...styles.card, maxWidth: 680 }}>
              <h1 style={styles.title}>Multiplayer Pairing</h1>
              <p style={styles.subtitle}>
                Scan each QR code on a separate phone. Game starts when both connect.
              </p>

              <div style={styles.multiQrRow}>
                {[
                  { player: 1, label: "P1", connected: p1Connected, accent: "#38bdf8" },
                  { player: 2, label: "P2", connected: p2Connected, accent: "#f472b6" },
                ].map(({ player, label, connected, accent }) => (
                  <div key={player} style={styles.playerQrCard}>
                    <div style={{ ...styles.playerLabel, background: accent }}>
                      {label}
                    </div>
                    <div style={styles.qrBox}>
                      {roomCode ? (
                        <QRCodeSVG value={getJoinUrl(player)} size={175} />
                      ) : (
                        <p>Loading...</p>
                      )}
                    </div>
                    <div
                      style={{
                        ...styles.waitingBadge,
                        color: connected ? "#4ade80" : "#fde047",
                      }}
                    >
                      {connected ? `${label} Connected ✓` : `Waiting for ${label}...`}
                    </div>
                  </div>
                ))}
              </div>

              <p style={styles.orText}>Or enter Room ID and select P1 / P2 on your phone:</p>
              <div style={styles.codeBox}>{formattedCode}</div>

              {isGameReady && (
                <button onClick={() => setShowQrOverlay(false)} style={styles.resumeBtn}>
                  Back to Game
                </button>
              )}

              {!isGameReady && (
                <button onClick={() => selectMode(null)} style={styles.backModeBtn}>
                  ← Change Mode
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

const styles = {
  overlay: {
    position: "fixed",
    inset: 0,
    background: "rgba(15, 23, 42, 0.92)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    zIndex: 50,
  },
  card: {
    background: "#1e293b",
    border: "1px solid #334155",
    borderRadius: 20,
    padding: 32,
    width: "100%",
    maxWidth: 460,
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: 14,
  },
  title: { fontSize: 28, fontWeight: 800 },
  subtitle: { color: "#cbd5e1", fontSize: 15, textAlign: "center" },
  modeGrid: {
    display: "flex",
    flexDirection: "column",
    gap: 12,
    width: "100%",
    marginTop: 8,
  },
  modeBtn: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    gap: 4,
    padding: "16px 20px",
    borderRadius: 14,
    border: "1px solid #38bdf8",
    background: "#0f172a",
    color: "#f8fafc",
    cursor: "pointer",
    width: "100%",
  },
  modeBtnMulti: {
    border: "1px solid #f472b6",
  },
  modeTitle: { fontSize: 18, fontWeight: 800 },
  modeDesc: { fontSize: 13, color: "#94a3b8" },
  multiQrRow: {
    display: "flex",
    gap: 24,
    flexWrap: "wrap",
    justifyContent: "center",
    width: "100%",
    marginTop: 4,
  },
  playerQrCard: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: 10,
    background: "#0f172a",
    padding: 16,
    borderRadius: 16,
    border: "1px solid #334155",
  },
  playerLabel: {
    padding: "4px 16px",
    borderRadius: 999,
    color: "#0f172a",
    fontWeight: 900,
    fontSize: 15,
    letterSpacing: 1,
  },
  qrBox: { background: "#ffffff", padding: 14, borderRadius: 16 },
  orText: { color: "#94a3b8", fontSize: 14, marginTop: 4, textAlign: "center" },
  codeBox: {
    fontSize: 34,
    fontWeight: 800,
    letterSpacing: 6,
    background: "#0f172a",
    padding: "10px 24px",
    borderRadius: 12,
    border: "1px solid #475569",
  },
  waitingBadge: {
    marginTop: 6,
    padding: "8px 16px",
    borderRadius: 999,
    background: "#334155",
    color: "#fde047",
    fontWeight: 600,
    fontSize: 14,
  },
  resumeBtn: {
    marginTop: 6,
    padding: "10px 22px",
    borderRadius: 10,
    border: "none",
    background: "#22c55e",
    color: "#052e16",
    fontWeight: 800,
    fontSize: 15,
    cursor: "pointer",
  },
  backModeBtn: {
    marginTop: 4,
    background: "transparent",
    border: "none",
    color: "#94a3b8",
    fontSize: 13,
    fontWeight: 600,
    cursor: "pointer",
  },
};
