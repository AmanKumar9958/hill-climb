import { useEffect, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { socket } from "../socket";
import GameCanvas from "./GameCanvas";

export default function LaptopApp() {
  const [roomCode, setRoomCode] = useState("");
  const [lanIp, setLanIp] = useState("");
  const [phoneConnected, setPhoneConnected] = useState(false);
  const [showQrOverlay, setShowQrOverlay] = useState(false);
  const [restartCount, setRestartCount] = useState(0);
  const [pauseToggleCount, setPauseToggleCount] = useState(0);

  const controlsRef = useRef({ gas: false, brake: false });

  useEffect(() => {
    const requestRoom = () => {
      socket.emit("create-room", ({ roomCode: code, lanIp: ip }) => {
        setRoomCode(code);
        setLanIp(ip);
      });
    };

    if (socket.connected) requestRoom();
    socket.on("connect", requestRoom);

    socket.on("phone-connected", () => {
      setPhoneConnected(true);
      setShowQrOverlay(false);
    });

    socket.on("phone-disconnected", () => {
      setPhoneConnected(false);
      controlsRef.current = { gas: false, brake: false };
    });

    socket.on("controls", (data) => {
      controlsRef.current = { gas: Boolean(data.gas), brake: Boolean(data.brake) };
    });

    socket.on("action", ({ type }) => {
      if (type === "restart") setRestartCount((c) => c + 1);
      if (type === "pause") setPauseToggleCount((c) => c + 1);
    });

    return () => {
      socket.off("connect", requestRoom);
      socket.off("phone-connected");
      socket.off("phone-disconnected");
      socket.off("controls");
      socket.off("action");
    };
  }, []);

  const getJoinUrl = () => {
    if (!roomCode) return "";
    const { protocol, hostname, port, origin } = window.location;
    const isLocalhost = hostname === "localhost" || hostname === "127.0.0.1";
    const base =
      isLocalhost && lanIp
        ? `${protocol}//${lanIp}${port ? `:${port}` : ""}`
        : origin;
    return `${base}/play?room=${roomCode}`;
  };

  const joinUrl = getJoinUrl();
  const formattedCode = roomCode ? `${roomCode.slice(0, 3)} ${roomCode.slice(3)}` : "......";

  return (
    <div style={{ width: "100vw", height: "100vh", position: "relative" }}>
      {phoneConnected && (
        <GameCanvas
          roomCode={roomCode}
          controlsRef={controlsRef}
          restartCount={restartCount}
          pauseToggleCount={pauseToggleCount}
          onShowQr={() => setShowQrOverlay(true)}
        />
      )}

      {(!phoneConnected || showQrOverlay) && (
        <div style={styles.overlay}>
          <div style={styles.card}>
            <h1 style={styles.title}>Hill Climb Remote</h1>
            <p style={styles.subtitle}>Scan this QR code with your phone to drive</p>

            <div style={styles.qrBox}>
              {joinUrl ? <QRCodeSVG value={joinUrl} size={210} /> : <p>Loading...</p>}
            </div>

            <p style={styles.orText}>Or enter Room ID on your phone:</p>
            <div style={styles.codeBox}>{formattedCode}</div>

            {phoneConnected ? (
              <button onClick={() => setShowQrOverlay(false)} style={styles.resumeBtn}>
                Back to Game
              </button>
            ) : (
              <div style={styles.waitingBadge}>Waiting for phone to connect...</div>
            )}
          </div>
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
  subtitle: { color: "#cbd5e1", fontSize: 15 },
  qrBox: { background: "#ffffff", padding: 14, borderRadius: 16 },
  orText: { color: "#94a3b8", fontSize: 14, marginTop: 4 },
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
};