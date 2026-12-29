import { useEffect, useRef, useState } from "react";
import { socket } from "../socket";
import {
  MAP_LIST,
  VEHICLE_LIST,
  CHARACTER_LIST,
  UPGRADES,
  MAX_UPGRADE_LEVEL,
  getUpgradeCost,
} from "../laptop/engine/config";

export default function PhoneApp() {
  const [roomInput, setRoomInput] = useState("");
  const [activeRoom, setActiveRoom] = useState("");
  const [playerSlot, setPlayerSlot] = useState(() => {
    const p = new URLSearchParams(window.location.search).get("player");
    return Number(p) === 2 ? 2 : 1;
  });
  const [status, setStatus] = useState("idle");
  const [errorMsg, setErrorMsg] = useState("");
  const [pingMs, setPingMs] = useState(null);

  const [gasOn, setGasOn] = useState(false);
  const [brakeOn, setBrakeOn] = useState(false);
  const [flashColor, setFlashColor] = useState("");
  const [garageTab, setGarageTab] = useState("upgrades");

  // Track real phone orientation + optional manual Landscape toggle
  const [isPhysicalLandscape, setIsPhysicalLandscape] = useState(
    () => window.innerWidth > window.innerHeight
  );
  // const [forceLandscape, setForceLandscape] = useState(false);
  const [forceLandscape, setForceLandscape] = useState(true);

  const [gameHud, setGameHud] = useState({
    screen: "driving",
    speedKmh: 0,
    fuel: 100,
    distance: 0,
    bestRunDistance: 0,
    runCoins: 0,
    totalCoins: 0,
    outTitle: "",
    outMessage: "",
    upgrades: { engine: 1, suspension: 1, tires: 1, fuel: 1 },
    unlockedMaps: ["countryside"],
    selectedMap: "countryside",
    unlockedVehicles: ["jeep"],
    selectedVehicle: "jeep",
    unlockedCharacters: ["racer"],
    selectedCharacter: "racer",
  });

  const gasRef = useRef(false);
  const brakeRef = useRef(false);
  const activeRoomRef = useRef("");
  const playerSlotRef = useRef(playerSlot);
  const flashTimerRef = useRef(null);

  useEffect(() => {
    const onResize = () => {
      setIsPhysicalLandscape(window.innerWidth > window.innerHeight);
    };
    window.addEventListener("resize", onResize);
    window.addEventListener("orientationchange", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      window.removeEventListener("orientationchange", onResize);
    };
  }, []);

  const useLandscape = isPhysicalLandscape || forceLandscape;
  const needsCssRotate = forceLandscape && !isPhysicalLandscape;

  // Keeps the whole controller fitted cleanly in Portrait OR forced Landscape
  const getShellStyle = (extra = {}) => {
    if (needsCssRotate) {
      return {
        position: "fixed",
        top: "50%",
        left: "50%",
        width: "100dvh",
        height: "100vw",
        transform: "translate(-50%, -50%) rotate(90deg)",
        overflow: "hidden",
        background: "#0f172a",
        ...extra,
      };
    }
    return {
      position: "fixed",
      inset: 0,
      width: "100vw",
      height: "100dvh",
      overflow: "hidden",
      background: "#0f172a",
      ...extra,
    };
  };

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
        player: playerSlotRef.current,
        gas: false,
        brake: false,
      });
    }
  };

  const joinRoom = (codeToJoin, slotOverride) => {
    const clean = String(codeToJoin || "").replace(/\s+/g, "");
    if (clean.length !== 6) {
      setErrorMsg("Please enter a 6-digit Room ID.");
      setStatus("error");
      return;
    }

    const slot = Number(slotOverride ?? playerSlotRef.current) === 2 ? 2 : 1;
    playerSlotRef.current = slot;
    setPlayerSlot(slot);

    setStatus("connecting");
    setErrorMsg("");

    socket.emit("join-room", { roomCode: clean, player: slot }, (res) => {
      if (res.ok) {
        activeRoomRef.current = res.roomCode;
        setActiveRoom(res.roomCode);
        setStatus("connected");
        if ("wakeLock" in navigator) {
          navigator.wakeLock.request("screen").catch(() => { });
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
    const urlPlayer = Number(params.get("player")) === 2 ? 2 : 1;
    playerSlotRef.current = urlPlayer;
    setPlayerSlot(urlPlayer);
    if (urlRoom) {
      setRoomInput(urlRoom);
      if (socket.connected) {
        joinRoom(urlRoom, urlPlayer);
      } else {
        socket.once("connect", () => joinRoom(urlRoom, urlPlayer));
      }
    }

    socket.on("hud-update", (data) => {
      if (data?.player && Number(data.player) !== playerSlotRef.current) return;
      setGameHud((prev) => ({ ...prev, ...data }));
      if (data.screen !== "driving") {
        releaseAllPedals();
      }
    });

    socket.on("game-event", ({ type, player }) => {
      if (player && Number(player) !== playerSlotRef.current) return;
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
      player: playerSlotRef.current,
      gas: gasRef.current,
      brake: brakeRef.current,
    });
  };

  const sendAction = (type, payload) => {
    if (!activeRoom) return;
    if (navigator.vibrate) navigator.vibrate(22);
    socket.emit("action", {
      roomCode: activeRoom,
      player: playerSlotRef.current,
      type,
      payload,
    });
  };

  // Small button to flip between Portrait and Forced Landscape whenever desired
  const renderModeToggle = () =>
    !isPhysicalLandscape ? (
      <button
        onClick={() => setForceLandscape((v) => !v)}
        style={styles.rotateBtn}
      >
        {forceLandscape ? "Portrait" : "Landscape"}
      </button>
    ) : null;

  // 1. Manual Room ID Join Screen (Always comfortable in Portrait)
  if (status !== "connected") {
    return (
      <div style={styles.joinPage}>
        <h2 style={{ fontSize: 26, fontWeight: 900 }}>Hill Climb Controller</h2>
        <p style={{ color: "#94a3b8", textAlign: "center", fontSize: 14 }}>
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

        <div style={{ display: "flex", gap: 10 }}>
          {[1, 2].map((slot) => (
            <button
              key={slot}
              type="button"
              onClick={() => {
                playerSlotRef.current = slot;
                setPlayerSlot(slot);
              }}
              style={{
                padding: "8px 18px",
                borderRadius: 10,
                border:
                  playerSlot === slot ? "2px solid #22c55e" : "1px solid #334155",
                background: playerSlot === slot ? "#14532d" : "#1e293b",
                color: "#f8fafc",
                fontWeight: 800,
                fontSize: 14,
                cursor: "pointer",
              }}
            >
              P{slot}
            </button>
          ))}
        </div>

        <button onClick={() => joinRoom(roomInput, playerSlot)} style={styles.joinBtn}>
          {status === "connecting" ? "Connecting..." : "Connect"}
        </button>

        {errorMsg && (
          <p style={{ color: "#f87171", textAlign: "center", fontSize: 14 }}>
            {errorMsg}
          </p>
        )}
      </div>
    );
  }

  // 2. GARAGE Remote Screen (Stacked in Portrait, Grid in Landscape)
  if (gameHud.screen === "garage") {
    const upgrades = gameHud.upgrades || { engine: 1, suspension: 1, tires: 1, fuel: 1 };
    const unlockedMaps = gameHud.unlockedMaps || ["countryside"];
    const unlockedVehicles = gameHud.unlockedVehicles || ["jeep"];
    const unlockedCharacters = gameHud.unlockedCharacters || ["racer"];

    const tabs = [
      { id: "upgrades", label: "Upgrades" },
      { id: "vehicles", label: "Vehicles" },
      { id: "characters", label: "Driver" },
      { id: "maps", label: "Maps" },
    ];

    const listGridStyle = useLandscape
      ? garageTab === "maps"
        ? styles.phoneGrid3
        : styles.phoneGrid2
      : styles.portraitStack;

    return (
      <div
        style={getShellStyle({
          ...styles.garagePage,
          boxShadow: flashColor ? `inset 0 0 0 5px ${flashColor}` : "none",
        })}
      >
        <div style={styles.garageHeaderRow}>
          <strong style={{ fontSize: 16 }}>GARAGE</strong>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span style={styles.phoneCoins}>{gameHud.totalCoins} coins</span>
            {renderModeToggle()}
          </div>
        </div>

        <div style={styles.tabGroup}>
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setGarageTab(t.id)}
              style={{
                ...styles.tabBtn,
                background: garageTab === t.id ? "#38bdf8" : "#1e293b",
                color: garageTab === t.id ? "#0f172a" : "#f8fafc",
              }}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div style={styles.garageBody}>
          {garageTab === "upgrades" && (
            <div style={listGridStyle}>
              {UPGRADES.map((u) => {
                const lvl = upgrades[u.key] || 1;
                const cost = getUpgradeCost(u.key, lvl);
                const canAfford = cost !== null && gameHud.totalCoins >= cost;

                return (
                  <button
                    key={u.key}
                    onClick={() => sendAction("buy-upgrade", { key: u.key })}
                    style={{
                      ...styles.phoneCardBtn,
                      borderColor: canAfford ? "#facc15" : "#334155",
                    }}
                  >
                    <div style={styles.phoneCardTop}>
                      <strong>{u.name}</strong>
                      <span style={{ color: "#86efac", fontSize: 12 }}>
                        Lv.{lvl}/{MAX_UPGRADE_LEVEL}
                      </span>
                    </div>
                    {!useLandscape && (
                      <span style={{ fontSize: 12, color: "#94a3b8" }}>{u.desc}</span>
                    )}
                    <div style={styles.phoneBars}>
                      {[1, 2, 3, 4, 5].map((n) => (
                        <span
                          key={n}
                          style={{
                            ...styles.phoneBar,
                            background: n <= lvl ? "#22c55e" : "#334155",
                          }}
                        />
                      ))}
                    </div>
                    <span
                      style={{
                        fontSize: 13,
                        fontWeight: 800,
                        color:
                          cost === null
                            ? "#94a3b8"
                            : canAfford
                              ? "#facc15"
                              : "#64748b",
                      }}
                    >
                      {cost === null ? "MAX LEVEL" : `Upgrade • ${cost} coins`}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {garageTab === "vehicles" && (
            <div style={listGridStyle}>
              {VEHICLE_LIST.map((v) => {
                const unlocked = unlockedVehicles.includes(v.id);
                const selected = gameHud.selectedVehicle === v.id;
                const canBuy = !unlocked && gameHud.totalCoins >= v.cost;

                return (
                  <button
                    key={v.id}
                    onClick={() => sendAction("select-vehicle", { vehicleId: v.id })}
                    style={{
                      ...styles.phoneCardBtn,
                      borderColor: selected ? "#22c55e" : canBuy ? "#facc15" : "#334155",
                      background: selected ? "#14532d" : "#1e293b",
                    }}
                  >
                    <strong style={{ fontSize: 16 }}>{v.name}</strong>
                    <span style={{ fontSize: 12, color: "#cbd5e1" }}>{v.description}</span>
                    <span
                      style={{
                        marginTop: 4,
                        fontSize: 13,
                        fontWeight: 900,
                        color: selected
                          ? "#86efac"
                          : unlocked
                            ? "#38bdf8"
                            : canBuy
                              ? "#facc15"
                              : "#64748b",
                      }}
                    >
                      {selected ? "SELECTED" : unlocked ? "TAP TO USE" : `UNLOCK • ${v.cost} coins`}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {garageTab === "characters" && (
            <div style={listGridStyle}>
              {CHARACTER_LIST.map((ch) => {
                const unlocked = unlockedCharacters.includes(ch.id);
                const selected = gameHud.selectedCharacter === ch.id;
                const canBuy = !unlocked && gameHud.totalCoins >= ch.cost;

                return (
                  <button
                    key={ch.id}
                    onClick={() => sendAction("select-character", { characterId: ch.id })}
                    style={{
                      ...styles.phoneCardBtn,
                      borderColor: selected ? "#22c55e" : canBuy ? "#facc15" : "#334155",
                      background: selected ? "#14532d" : "#1e293b",
                    }}
                  >
                    <strong style={{ fontSize: 16 }}>{ch.name}</strong>
                    <span style={{ fontSize: 12, color: "#cbd5e1" }}>{ch.description}</span>
                    <span
                      style={{
                        marginTop: 4,
                        fontSize: 13,
                        fontWeight: 900,
                        color: selected
                          ? "#86efac"
                          : unlocked
                            ? "#38bdf8"
                            : canBuy
                              ? "#facc15"
                              : "#64748b",
                      }}
                    >
                      {selected ? "SELECTED" : unlocked ? "TAP TO USE" : `UNLOCK • ${ch.cost} coins`}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {garageTab === "maps" && (
            <div style={listGridStyle}>
              {MAP_LIST.map((m) => {
                const unlocked = unlockedMaps.includes(m.id);
                const selected = gameHud.selectedMap === m.id;
                const canBuy = !unlocked && gameHud.totalCoins >= m.cost;

                return (
                  <button
                    key={m.id}
                    onClick={() => sendAction("select-map", { mapId: m.id })}
                    style={{
                      ...styles.phoneCardBtn,
                      borderColor: selected ? "#22c55e" : canBuy ? "#facc15" : "#334155",
                      background: selected ? "#14532d" : "#1e293b",
                    }}
                  >
                    <div
                      style={{
                        height: 22,
                        width: "100%",
                        borderRadius: 6,
                        background: `linear-gradient(180deg, ${m.skyTop}, ${m.surfaceColor})`,
                      }}
                    />
                    <strong style={{ fontSize: 15 }}>{m.name}</strong>
                    <span style={{ fontSize: 12, color: "#cbd5e1" }}>
                      {m.description}
                    </span>
                    <span
                      style={{
                        marginTop: 2,
                        fontSize: 12,
                        fontWeight: 900,
                        color: selected
                          ? "#86efac"
                          : unlocked
                            ? "#38bdf8"
                            : canBuy
                              ? "#facc15"
                              : "#64748b",
                      }}
                    >
                      {selected ? "SELECTED" : unlocked ? "TAP TO USE" : `UNLOCK • ${m.cost} coins`}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <button onClick={() => sendAction("close-garage")} style={styles.driveFooterBtn}>
          DRIVE NOW
        </button>
      </div>
    );
  }

  // 3. Game Over Remote
  if (gameHud.screen === "out") {
    return (
      <div
        style={getShellStyle({
          ...styles.remoteScreen,
          boxShadow: flashColor ? `inset 0 0 0 6px ${flashColor}` : "none",
        })}
      >
        <div style={styles.outBadge}>OUT!</div>
        <h2 style={{ fontSize: 28, fontWeight: 900 }}>{gameHud.outTitle || "GAME OVER"}</h2>
        <p style={{ color: "#cbd5e1", fontSize: 14 }}>{gameHud.outMessage}</p>

        <div style={styles.summaryRow}>
          <div style={styles.summaryBox}>
            <span style={styles.dashLabel}>DISTANCE</span>
            <strong style={styles.summaryVal}>{gameHud.bestRunDistance} m</strong>
          </div>
          <div style={styles.summaryBox}>
            <span style={styles.dashLabel}>TOTAL COINS</span>
            <strong style={{ ...styles.summaryVal, color: "#facc15" }}>
              {gameHud.totalCoins}
            </strong>
          </div>
        </div>

        <div
          style={{
            ...styles.remoteBtnRow,
            flexDirection: useLandscape ? "row" : "column",
          }}
        >
          <button onClick={() => sendAction("restart")} style={styles.bigPlayBtn}>
            PLAY AGAIN
          </button>
          <button onClick={() => sendAction("open-garage")} style={styles.bigGarageBtn}>
            GARAGE
          </button>
        </div>
      </div>
    );
  }

  // 4. Pause Remote
  if (gameHud.screen === "paused") {
    return (
      <div style={getShellStyle(styles.remoteScreen)}>
        <h2 style={{ fontSize: 28, fontWeight: 900 }}>GAME PAUSED</h2>
        <div
          style={{
            ...styles.remoteBtnRow,
            flexDirection: useLandscape ? "row" : "column",
          }}
        >
          <button onClick={() => sendAction("pause")} style={styles.bigPlayBtn}>
            RESUME
          </button>
          <button onClick={() => sendAction("open-garage")} style={styles.bigGarageBtn}>
            GARAGE
          </button>
          <button onClick={() => sendAction("restart")} style={styles.bigSecondaryBtn}>
            RESTART
          </button>
        </div>
      </div>
    );
  }

  // 5. Driving Screen (Adapts cleanly to Portrait OR Landscape!)
  const fuelColor =
    gameHud.fuel <= 25 ? "#ef4444" : gameHud.fuel <= 50 ? "#facc15" : "#22c55e";
  const borderGlow = flashColor
    ? `inset 0 0 0 6px ${flashColor}`
    : gameHud.fuel <= 25
      ? "inset 0 0 0 5px rgba(239, 68, 68, 0.75)"
      : "none";
  const isBike = gameHud.selectedVehicle === "bicycle";

  const brakePedal = (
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
  );

  const gasPedal = (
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
      <span style={styles.pedalText}>{isBike ? "PEDAL" : "GAS"}</span>
      <span style={styles.pedalSub}>Accelerate / Tilt Right</span>
    </div>
  );

  // PORTRAIT DRIVING VIEW (Dashboard on top, 2 huge thumb pedals below)
  if (!useLandscape) {
    return (
      <div
        style={getShellStyle({
          ...styles.controllerPage,
          padding: 12,
          gap: 12,
          boxShadow: borderGlow,
        })}
      >
        {/* Row 1: Room info + Mode toggle */}
        <div style={styles.portraitHeader}>
          <span style={{ fontSize: 13 }}>
            Room <strong>{activeRoom}</strong>{" "}
            <span style={{ color: "#94a3b8" }}>
              • {pingMs !== null ? `${pingMs} ms` : "Live"}
            </span>
          </span>
          {renderModeToggle()}
        </div>

        {/* Row 2: 3 Clean Action Buttons */}
        <div style={styles.portraitActions}>
          <button onClick={() => sendAction("open-garage")} style={styles.portraitGarageBtn}>
            Garage
          </button>
          <button onClick={() => sendAction("pause")} style={styles.portraitPauseBtn}>
            Pause
          </button>
          <button onClick={() => sendAction("restart")} style={styles.portraitRestartBtn}>
            Restart
          </button>
        </div>

        {/* Row 3: Sleek Horizontal Live Dashboard */}
        <div style={styles.portraitDash}>
          <div style={styles.portraitDashTop}>
            <div style={styles.portraitStatCell}>
              <span style={styles.dashLabel}>SPEED</span>
              <span style={styles.portraitSpeedNum}>
                {gameHud.speedKmh} <small style={{ fontSize: 12, color: "#94a3b8" }}>km/h</small>
              </span>
            </div>
            <div style={styles.portraitStatCell}>
              <span style={styles.dashLabel}>DISTANCE</span>
              <span style={styles.portraitBigVal}>{gameHud.distance} m</span>
            </div>
            <div style={styles.portraitStatCell}>
              <span style={styles.dashLabel}>COINS</span>
              <span style={{ ...styles.portraitBigVal, color: "#facc15" }}>
                {gameHud.totalCoins}
              </span>
            </div>
          </div>

          <div style={styles.fuelSection}>
            <div style={styles.fuelRow}>
              <span style={styles.dashLabel}>
                {isBike ? "ENERGY" : "FUEL"}
                {gameHud.fuel <= 25 ? " — LOW!" : ""}
              </span>
              <span style={{ fontSize: 13, fontWeight: 900, color: fuelColor }}>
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
          </div>
        </div>

        {/* Row 4: Two Massive Side-by-Side Pedals */}
        <div style={styles.portraitPedalsRow}>
          {brakePedal}
          {gasPedal}
        </div>
      </div>
    );
  }

  // LANDSCAPE DRIVING VIEW (Left BRAKE | Center Dashboard | Right GAS)
  return (
    <div style={getShellStyle({ ...styles.controllerPage, boxShadow: borderGlow })}>
      <div style={styles.topBar}>
        <span>
          Room <strong>{activeRoom}</strong>
        </span>
        <span style={{ color: "#94a3b8" }}>
          {pingMs !== null ? `${pingMs} ms` : "Live"}
        </span>
        <div style={{ display: "flex", gap: 6 }}>
          {renderModeToggle()}
          <button onClick={() => sendAction("open-garage")} style={styles.miniGarageBtn}>
            Garage
          </button>
          <button onClick={() => sendAction("pause")} style={styles.pauseBtn}>
            Pause
          </button>
          <button onClick={() => sendAction("restart")} style={styles.actionBtn}>
            Restart
          </button>
        </div>
      </div>

      <div style={styles.pedalsArea}>
        {brakePedal}

        <div style={styles.dashboard}>
          <div style={styles.speedBlock}>
            <span style={styles.speedNum}>{gameHud.speedKmh}</span>
            <span style={styles.dashLabel}>KM/H</span>
          </div>

          <div style={styles.fuelSection}>
            <div style={styles.fuelRow}>
              <span style={styles.dashLabel}>{isBike ? "ENERGY" : "FUEL"}</span>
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
            {gameHud.fuel <= 25 && <span style={styles.lowFuelTag}>LOW!</span>}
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

        {gasPedal}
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
    display: "flex",
    flexDirection: "column",
    padding: 10,
    gap: 10,
    touchAction: "none",
    userSelect: "none",
    WebkitUserSelect: "none",
    transition: "box-shadow 120ms ease",
  },
  rotateBtn: {
    padding: "6px 10px",
    borderRadius: 8,
    border: "1px solid #475569",
    background: "#0f172a",
    color: "#e2e8f0",
    fontWeight: 700,
    fontSize: 12,
  },
  /* Portrait Driving Styles */
  portraitHeader: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    background: "#1e293b",
    padding: "10px 14px",
    borderRadius: 12,
  },
  portraitActions: {
    display: "grid",
    gridTemplateColumns: "1fr 1fr 1fr",
    gap: 8,
  },
  portraitGarageBtn: {
    padding: "11px 8px",
    borderRadius: 10,
    border: "none",
    background: "#facc15",
    color: "#0f172a",
    fontWeight: 900,
    fontSize: 14,
  },
  portraitPauseBtn: {
    padding: "11px 8px",
    borderRadius: 10,
    border: "none",
    background: "#475569",
    color: "#f8fafc",
    fontWeight: 800,
    fontSize: 14,
  },
  portraitRestartBtn: {
    padding: "11px 8px",
    borderRadius: 10,
    border: "none",
    background: "#38bdf8",
    color: "#0f172a",
    fontWeight: 900,
    fontSize: 14,
  },
  portraitDash: {
    background: "#1e293b",
    border: "1px solid #334155",
    borderRadius: 16,
    padding: 14,
    display: "flex",
    flexDirection: "column",
    gap: 12,
  },
  portraitDashTop: {
    display: "grid",
    gridTemplateColumns: "1.2fr 1fr 1fr",
    gap: 8,
    textAlign: "center",
  },
  portraitStatCell: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: 2,
  },
  portraitSpeedNum: { fontSize: 26, fontWeight: 900, color: "#f8fafc" },
  portraitBigVal: { fontSize: 22, fontWeight: 900, color: "#f8fafc" },
  portraitPedalsRow: {
    flex: 1,
    display: "flex",
    gap: 12,
    minHeight: 0,
  },
  /* Landscape Driving Styles */
  topBar: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    background: "#1e293b",
    padding: "8px 12px",
    borderRadius: 12,
    fontSize: 13,
  },
  miniGarageBtn: {
    padding: "6px 10px",
    borderRadius: 8,
    border: "none",
    background: "#facc15",
    color: "#0f172a",
    fontWeight: 800,
    fontSize: 12,
  },
  pauseBtn: {
    padding: "6px 10px",
    borderRadius: 8,
    border: "none",
    background: "#475569",
    color: "#f8fafc",
    fontWeight: 700,
    fontSize: 12,
  },
  actionBtn: {
    padding: "6px 10px",
    borderRadius: 8,
    border: "none",
    background: "#38bdf8",
    color: "#0f172a",
    fontWeight: 700,
    fontSize: 12,
  },
  pedalsArea: { flex: 1, display: "flex", gap: 10, minHeight: 0 },
  pedal: {
    flex: 1,
    borderRadius: 20,
    border: "3px solid rgba(255,255,255,0.22)",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    padding: 8,
    touchAction: "none",
    transition: "transform 50ms ease, background 50ms ease",
  },
  pedalText: { fontSize: 28, fontWeight: 900, letterSpacing: 1.5 },
  pedalSub: { fontSize: 12, opacity: 0.85, textAlign: "center" },
  dashboard: {
    flex: 0.85,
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
  fuelSection: { width: "100%", display: "flex", flexDirection: "column", gap: 6 },
  fuelRow: { display: "flex", justifyContent: "space-between", alignItems: "center" },
  fuelTrack: {
    width: "100%",
    height: 14,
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
  /* Remote Overlay Screens */
  remoteScreen: {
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
  summaryRow: { display: "flex", gap: 12, width: "100%", maxWidth: 400, margin: "4px 0" },
  summaryBox: {
    flex: 1,
    background: "#1e293b",
    border: "1px solid #334155",
    borderRadius: 12,
    padding: "12px",
    display: "flex",
    flexDirection: "column",
    gap: 4,
  },
  summaryVal: { fontSize: 22, fontWeight: 900, color: "#f8fafc" },
  remoteBtnRow: { display: "flex", gap: 10, width: "100%", maxWidth: 420 },
  bigPlayBtn: {
    flex: 1,
    padding: "16px",
    borderRadius: 14,
    border: "none",
    background: "#22c55e",
    color: "#052e16",
    fontSize: 18,
    fontWeight: 900,
  },
  bigGarageBtn: {
    flex: 1,
    padding: "16px",
    borderRadius: 14,
    border: "none",
    background: "#facc15",
    color: "#0f172a",
    fontSize: 18,
    fontWeight: 900,
  },
  bigSecondaryBtn: {
    flex: 1,
    padding: "16px",
    borderRadius: 14,
    border: "none",
    background: "#38bdf8",
    color: "#0f172a",
    fontSize: 18,
    fontWeight: 900,
  },
  /* Garage Styles */
  garagePage: {
    display: "flex",
    flexDirection: "column",
    padding: 12,
    gap: 10,
    userSelect: "none",
    WebkitUserSelect: "none",
  },
  garageHeaderRow: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    background: "#1e293b",
    padding: "10px 14px",
    borderRadius: 12,
  },
  tabGroup: {
    display: "grid",
    gridTemplateColumns: "repeat(4, 1fr)",
    gap: 6,
  },
  tabBtn: {
    padding: "10px 6px",
    borderRadius: 10,
    border: "1px solid #334155",
    fontWeight: 800,
    fontSize: 12,
  },
  phoneCoins: {
    background: "#0f172a",
    color: "#facc15",
    padding: "5px 12px",
    borderRadius: 999,
    fontWeight: 900,
    fontSize: 13,
    whiteSpace: "nowrap",
  },
  garageBody: { flex: 1, overflowY: "auto", minHeight: 0, paddingBottom: 4 },
  portraitStack: {
    display: "flex",
    flexDirection: "column",
    gap: 10,
  },
  phoneGrid2: {
    display: "grid",
    gridTemplateColumns: "1fr 1fr",
    gap: 8,
    height: "100%",
  },
  phoneGrid3: {
    display: "grid",
    gridTemplateColumns: "repeat(3, 1fr)",
    gap: 8,
    height: "100%",
  },
  phoneCardBtn: {
    background: "#1e293b",
    border: "2px solid #334155",
    borderRadius: 14,
    padding: 12,
    color: "#f8fafc",
    display: "flex",
    flexDirection: "column",
    justifyContent: "space-between",
    gap: 8,
    textAlign: "left",
  },
  phoneCardTop: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    width: "100%",
    fontSize: 15,
  },
  phoneBars: { display: "flex", gap: 5, width: "100%" },
  phoneBar: { flex: 1, height: 7, borderRadius: 999 },
  driveFooterBtn: {
    width: "100%",
    padding: "14px 16px",
    borderRadius: 14,
    border: "none",
    background: "#22c55e",
    color: "#052e16",
    fontSize: 18,
    fontWeight: 900,
    letterSpacing: 1,
  },
};