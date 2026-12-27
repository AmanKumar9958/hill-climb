import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { socket } from "../socket";

export default function LaptopApp() {
  const [roomCode, setRoomCode] = useState("");
  const [lanIp, setLanIp] = useState("");
  const [phoneConnected, setPhoneConnected] = useState(false);
  const [controls, setControls] = useState({ gas: false, brake: false });
  const [lastAction, setLastAction] = useState("None yet");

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
    });

    socket.on("phone-disconnected", () => {
      setPhoneConnected(false);
      setControls({ gas: false, brake: false });
    });

    socket.on("controls", (data) => {
      setControls(data);
    });

    socket.on("action", ({ type }) => {
      setLastAction(`${type.toUpperCase()} at ${new Date().toLocaleTimeString()}`);
    });

    return () => {
      socket.off("connect", requestRoom);
      socket.off("phone-connected");
      socket.off("phone-disconnected");
      socket.off("controls");
      socket.off("action");
    };
  }, []);

  // Build the URL for the QR code.
  // If laptop is on localhost, swap in the Wi-Fi IP so the phone can reach it!
  const getJoinUrl = () => {
    if (!roomCode) return "";
    const { protocol, hostname, port, origin } = window.location;
    const isLocalhost = hostname === "localhost" || hostname === "127.0.0.1";
    const base = isLocalhost && lanIp
      ? `${protocol}//${lanIp}${port ? `:${port}` : ""}`
      : origin;
    return `${base}/play?room=${roomCode}`;
  };

  const joinUrl = getJoinUrl();
  const formattedCode = roomCode ? `${roomCode.slice(0, 3)} ${roomCode.slice(3)}` : "......";

  return (
    <div style={styles.page}>
      <h1 style={styles.title}>Hill Climb Remote — Laptop Host</h1>

      {!phoneConnected ? (
        <div style={styles.card}>
          <p style={styles.subtitle}>Scan this QR code with your phone camera</p>

          <div style={styles.qrBox}>
            {joinUrl ? <QRCodeSVG value={joinUrl} size={220} /> : <p>Loading...</p>}
          </div>

          <p style={styles.orText}>Or open on phone and enter Room ID:</p>
          <div style={styles.codeBox}>{formattedCode}</div>
          <p style={styles.urlText}>{joinUrl}</p>

          <div style={styles.waitingBadge}>Waiting for phone to connect...</div>
        </div>
      ) : (
        <div style={styles.card}>
          <div style={styles.connectedBadge}>Phone Connected — Ready to Drive!</div>

          <div style={styles.pedalsRow}>
            <div
              style={{
                ...styles.indicator,
                background: controls.brake ? "#ef4444" : "#1e293b",
                borderColor: controls.brake ? "#fca5a5" : "#334155",
                transform: controls.brake ? "scale(1.04)" : "scale(1)",
              }}
            >
              <span style={styles.indicatorLabel}>BRAKE</span>
              <span>{controls.brake ? "PRESSED" : "RELEASED"}</span>
            </div>

            <div
              style={{
                ...styles.indicator,
                background: controls.gas ? "#22c55e" : "#1e293b",
                borderColor: controls.gas ? "#86efac" : "#334155",
                transform: controls.gas ? "scale(1.04)" : "scale(1)",
              }}
            >
              <span style={styles.indicatorLabel}>GAS</span>
              <span>{controls.gas ? "PRESSED" : "RELEASED"}</span>
            </div>
          </div>

          <p style={styles.actionLog}>Last Button Action: <strong>{lastAction}</strong></p>
        </div>
      )}
    </div>
  );
}

const styles = {
  page: {
    minHeight: "100vh",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    gap: 20,
  },
  title: { fontSize: 28, fontWeight: 800 },
  card: {
    background: "#1e293b",
    border: "1px solid #334155",
    borderRadius: 20,
    padding: 32,
    width: "100%",
    maxWidth: 520,
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: 16,
  },
  subtitle: { color: "#cbd5e1", fontSize: 16 },
  qrBox: {
    background: "#ffffff",
    padding: 16,
    borderRadius: 16,
  },
  orText: { color: "#94a3b8", fontSize: 14, marginTop: 4 },
  codeBox: {
    fontSize: 36,
    fontWeight: 800,
    letterSpacing: 6,
    background: "#0f172a",
    padding: "10px 24px",
    borderRadius: 12,
    border: "1px solid #475569",
  },
  urlText: { fontSize: 13, color: "#64748b", wordBreak: "break-all", textAlign: "center" },
  waitingBadge: {
    marginTop: 8,
    padding: "8px 16px",
    borderRadius: 999,
    background: "#334155",
    color: "#fde047",
    fontWeight: 600,
    fontSize: 14,
  },
  connectedBadge: {
    padding: "8px 16px",
    borderRadius: 999,
    background: "#14532d",
    color: "#86efac",
    fontWeight: 700,
  },
  pedalsRow: {
    display: "flex",
    gap: 20,
    width: "100%",
    marginTop: 12,
  },
  indicator: {
    flex: 1,
    height: 140,
    borderRadius: 16,
    border: "3px solid",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    transition: "all 60ms ease",
  },
  indicatorLabel: { fontSize: 24, fontWeight: 800 },
  actionLog: { color: "#94a3b8", fontSize: 14, marginTop: 8 },
};