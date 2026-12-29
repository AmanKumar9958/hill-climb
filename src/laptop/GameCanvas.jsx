import { useEffect, useRef, useState } from "react";
import { socket } from "../socket";
import { createGameEngine } from "./engine/physics";
import { renderGame } from "./engine/renderer";
import { createSoundEngine } from "./engine/audio";
import {
  MAPS,
  MAP_LIST,
  VEHICLES,
  VEHICLE_LIST,
  CHARACTERS,
  CHARACTER_LIST,
  UPGRADES,
  MAX_UPGRADE_LEVEL,
  getUpgradeCost,
  loadProgress,
  saveProgress,
} from "./engine/config";

export default function GameCanvas({
  roomCode,
  controlsRef,
  phoneAction,
  onShowQr,
}) {
  const canvasRef = useRef(null);
  const engineRef = useRef(null);
  const soundRef = useRef(null);
  const cameraRef = useRef({ x: 3.5, y: 2.5, particles: [] });
  const keyControlsRef = useRef({ gas: false, brake: false });

  const initialProgress = loadProgress();
  const progressRef = useRef(initialProgress);
  const [progress, setProgress] = useState(initialProgress);

  const pausedRef = useRef(false);
  const garageOpenRef = useRef(false);
  const [isPaused, setIsPaused] = useState(false);
  const [garageOpen, setGarageOpen] = useState(false);

  const [soundOn, setSoundOn] = useState(true);
  const [audioUnlocked, setAudioUnlocked] = useState(false);
  const [activePedals, setActivePedals] = useState({ gas: false, brake: false });
  const [garageNotice, setGarageNotice] = useState("");
  const noticeTimerRef = useRef(null);

  const [hud, setHud] = useState({
    distance: 0,
    bestRunDistance: 0,
    allTimeBest: 0,
    runCoins: 0,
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

  const flashNotice = (msg) => {
    setGarageNotice(msg);
    clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = setTimeout(() => setGarageNotice(""), 1600);
  };

  const commitProgress = (next) => {
    progressRef.current = next;
    saveProgress(next);
    setProgress(next);
  };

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
    if (garageOpenRef.current || engineRef.current?.getState().isOut) return;
    pausedRef.current = !pausedRef.current;
    setIsPaused(pausedRef.current);
  };

  const startFreshRun = () => {
    if (!engineRef.current) return;
    pausedRef.current = false;
    garageOpenRef.current = false;
    setIsPaused(false);
    setGarageOpen(false);
    engineRef.current.reset({
      mapId: progressRef.current.selectedMap,
      vehicleId: progressRef.current.selectedVehicle,
      characterId: progressRef.current.selectedCharacter,
      upgrades: progressRef.current.upgrades,
    });
    cameraRef.current = { x: 3.5, y: 2.5, particles: [] };
  };

  const openGarage = () => {
    pausedRef.current = false;
    garageOpenRef.current = true;
    setIsPaused(false);
    setGarageOpen(true);
  };

  const handleBuyUpgrade = (key) => {
    const curr = progressRef.current;
    const currentLevel = curr.upgrades[key] || 1;
    const cost = getUpgradeCost(key, currentLevel);

    if (cost === null) {
      flashNotice("Already at MAX level!");
      return;
    }
    if (curr.totalCoins < cost) {
      flashNotice(`Need ${cost - curr.totalCoins} more coins`);
      return;
    }

    const next = {
      ...curr,
      totalCoins: curr.totalCoins - cost,
      upgrades: { ...curr.upgrades, [key]: currentLevel + 1 },
    };
    commitProgress(next);
    soundRef.current?.playEvent("checkpoint");
    if (roomCode) socket.emit("game-event", { roomCode, type: "fuel" });
    flashNotice(`${key.toUpperCase()} upgraded to Lv.${currentLevel + 1}!`);
  };

  const handleSelectMap = (mapId) => {
    const map = MAPS[mapId];
    if (!map) return;

    const curr = progressRef.current;
    if (curr.unlockedMaps.includes(mapId)) {
      commitProgress({ ...curr, selectedMap: mapId });
      soundRef.current?.playEvent("coin");
      flashNotice(`Map selected: ${map.name}`);
      return;
    }

    if (curr.totalCoins < map.cost) {
      flashNotice(`Need ${map.cost - curr.totalCoins} more coins for ${map.name}`);
      return;
    }

    commitProgress({
      ...curr,
      totalCoins: curr.totalCoins - map.cost,
      unlockedMaps: [...curr.unlockedMaps, mapId],
      selectedMap: mapId,
    });
    soundRef.current?.playEvent("checkpoint");
    if (roomCode) socket.emit("game-event", { roomCode, type: "checkpoint" });
    flashNotice(`Unlocked ${map.name}!`);
  };

  const handleSelectVehicle = (vehicleId) => {
    const v = VEHICLES[vehicleId];
    if (!v) return;

    const curr = progressRef.current;
    if (curr.unlockedVehicles.includes(vehicleId)) {
      commitProgress({ ...curr, selectedVehicle: vehicleId });
      soundRef.current?.playEvent("coin");
      flashNotice(`Vehicle selected: ${v.name}`);
      return;
    }

    if (curr.totalCoins < v.cost) {
      flashNotice(`Need ${v.cost - curr.totalCoins} more coins for ${v.name}`);
      return;
    }

    commitProgress({
      ...curr,
      totalCoins: curr.totalCoins - v.cost,
      unlockedVehicles: [...curr.unlockedVehicles, vehicleId],
      selectedVehicle: vehicleId,
    });
    soundRef.current?.playEvent("checkpoint");
    if (roomCode) socket.emit("game-event", { roomCode, type: "checkpoint" });
    flashNotice(`Unlocked ${v.name}!`);
  };

  const handleSelectCharacter = (characterId) => {
    const ch = CHARACTERS[characterId];
    if (!ch) return;

    const curr = progressRef.current;
    if (curr.unlockedCharacters.includes(characterId)) {
      commitProgress({ ...curr, selectedCharacter: characterId });
      soundRef.current?.playEvent("coin");
      flashNotice(`Driver selected: ${ch.name}`);
      return;
    }

    if (curr.totalCoins < ch.cost) {
      flashNotice(`Need ${ch.cost - curr.totalCoins} more coins for ${ch.name}`);
      return;
    }

    commitProgress({
      ...curr,
      totalCoins: curr.totalCoins - ch.cost,
      unlockedCharacters: [...curr.unlockedCharacters, characterId],
      selectedCharacter: characterId,
    });
    soundRef.current?.playEvent("checkpoint");
    if (roomCode) socket.emit("game-event", { roomCode, type: "checkpoint" });
    flashNotice(`Unlocked ${ch.name}!`);
  };

  // Handle every button tapped on the Phone Controller
  useEffect(() => {
    if (!phoneAction) return;
    const { type, payload } = phoneAction;

    if (type === "restart" || type === "close-garage") startFreshRun();
    else if (type === "pause") togglePause();
    else if (type === "open-garage") openGarage();
    else if (type === "buy-upgrade" && payload?.key) handleBuyUpgrade(payload.key);
    else if (type === "select-map" && payload?.mapId) handleSelectMap(payload.mapId);
    else if (type === "select-vehicle" && payload?.vehicleId) {
      handleSelectVehicle(payload.vehicleId);
    } else if (type === "select-character" && payload?.characterId) {
      handleSelectCharacter(payload.characterId);
    }
  }, [phoneAction]);

  // Keyboard shortcuts on laptop
  useEffect(() => {
    const onKeyDown = (e) => {
      unlockAudio();
      if (e.key === "ArrowRight") keyControlsRef.current.gas = true;
      if (e.key === "ArrowLeft") keyControlsRef.current.brake = true;
      if (e.key.toLowerCase() === "r") startFreshRun();
      if (e.key.toLowerCase() === "p" || e.key === "Escape") togglePause();
      if (e.key.toLowerCase() === "g") {
        if (garageOpenRef.current) startFreshRun();
        else openGarage();
      }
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
      clearTimeout(noticeTimerRef.current);
    };
  }, []);

  // Main 60 FPS Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");

    const engine = createGameEngine(
      {
        mapId: progressRef.current.selectedMap,
        vehicleId: progressRef.current.selectedVehicle,
        characterId: progressRef.current.selectedCharacter,
        upgrades: progressRef.current.upgrades,
      },
      (earnedAmount) => {
        const next = {
          ...progressRef.current,
          totalCoins: progressRef.current.totalCoins + earnedAmount,
        };
        progressRef.current = next;
        saveProgress(next);
        setProgress(next);
      }
    );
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

      const isFrozen = pausedRef.current || garageOpenRef.current;
      if (!isFrozen) {
        engine.step(dt, mergedControls);
      }

      const state = engine.getState();

      const events = engine.consumeEvents();
      for (const evType of events) {
        sound.playEvent(evType);
        if (roomCode) {
          socket.emit("game-event", { roomCode, type: evType });
        }
      }

      // Silence car engine hum when riding the bicycle
      sound.updateEngine(
        state.speedKmh,
        mergedControls.gas,
        isFrozen || state.isOut || state.fuel <= 0 || state.vehicleId === "bicycle"
      );

      renderGame(ctx, canvas.width, canvas.height, state, cameraRef.current, mergedControls);

      const currentScreen = garageOpenRef.current
        ? "garage"
        : state.isOut
          ? "out"
          : pausedRef.current
            ? "paused"
            : "driving";

      if (now - lastHudUpdate > 95 || currentScreen !== lastSentScreen) {
        lastHudUpdate = now;
        lastSentScreen = currentScreen;

        const currProg = progressRef.current;

        setHud({
          distance: state.distance,
          bestRunDistance: state.bestRunDistance,
          allTimeBest: state.allTimeBest,
          runCoins: state.runCoins,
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
              totalCoins: currProg.totalCoins,
              outTitle: state.outTitle,
              outMessage: state.outMessage,
              upgrades: currProg.upgrades,
              unlockedMaps: currProg.unlockedMaps,
              selectedMap: currProg.selectedMap,
              unlockedVehicles: currProg.unlockedVehicles,
              selectedVehicle: currProg.selectedVehicle,
              unlockedCharacters: currProg.unlockedCharacters,
              selectedCharacter: currProg.selectedCharacter,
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
  const currentMapObj = MAPS[progress.selectedMap] || MAPS.countryside;
  const currentVehicleObj = VEHICLES[progress.selectedVehicle] || VEHICLES.jeep;
  const currentCharObj = CHARACTERS[progress.selectedCharacter] || CHARACTERS.racer;

  return (
    <div style={styles.wrapper}>
      <canvas ref={canvasRef} style={styles.canvas} />

      {/* Top Left HUD */}
      <div style={styles.hudLeft}>
        <div style={styles.fuelBox}>
          <div style={styles.fuelHeader}>
            <span style={styles.statLabel}>
              {progress.selectedVehicle === "bicycle" ? "ENERGY" : "FUEL"} ({hud.fuel}%)
            </span>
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
            {progress.totalCoins}
          </span>
        </div>

        <div style={styles.statBox}>
          <span style={styles.statLabel}>
            {currentMapObj.name.toUpperCase()} • CP {hud.nextCheckpoint}m
          </span>
          <span style={styles.statValue}>{hud.distance} m</span>
        </div>

        <div style={styles.statBox}>
          <span style={styles.statLabel}>SPEED</span>
          <span style={styles.statValue}>{hud.speedKmh} km/h</span>
        </div>
      </div>

      {/* Low Fuel Warning */}
      {!hud.isOut && !isPaused && !garageOpen && hud.fuel <= 25 && (
        <div style={styles.lowFuelBanner}>
          {hud.fuel === 0
            ? "EMPTY! COAST TO THE NEXT CAN!"
            : `LOW FUEL! Next can in ${hud.nextFuelDist}m`}
        </div>
      )}

      {/* Top Right Buttons */}
      <div style={styles.hudRight}>
        <button onClick={openGarage} style={styles.garageBtn}>
          Garage
        </button>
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

      {/* Bottom Right Mini Pedal Indicators */}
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
      {isPaused && !hud.isOut && !garageOpen && (
        <div style={styles.outOverlay}>
          <div style={styles.outCard}>
            <h2 style={styles.outTitle}>PAUSED</h2>
            <p style={styles.outSub}>Control from your phone or click below</p>
            <button onClick={togglePause} style={styles.playAgainBtn}>
              Resume Driving
            </button>
            <button onClick={openGarage} style={styles.secondaryBtn}>
              Open Garage & Shop
            </button>
          </div>
        </div>
      )}

      {/* Game Over ("Out") Modal */}
      {hud.isOut && !garageOpen && (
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

            <div style={{ display: "flex", gap: 10, width: "100%" }}>
              <button onClick={startFreshRun} style={styles.playAgainBtn}>
                Play Again
              </button>
              <button onClick={openGarage} style={styles.secondaryBtn}>
                Garage
              </button>
            </div>
            <p style={styles.phoneHint}>
              Use your phone to tap <strong>PLAY AGAIN</strong> or <strong>GARAGE</strong>!
            </p>
          </div>
        </div>
      )}

      {/* GARAGE: VEHICLES, CHARACTERS, UPGRADES & MAPS */}
      {garageOpen && (
        <div style={styles.outOverlay}>
          <div style={styles.garageModal}>
            <div style={styles.garageHeader}>
              <div>
                <h2 style={{ fontSize: 26, fontWeight: 900 }}>GARAGE & SHOP</h2>
                <p style={{ color: "#94a3b8", fontSize: 13 }}>
                  Pick vehicle, driver, upgrades & map from your phone or here
                </p>
              </div>
              <div style={styles.coinPill}>Coins: {progress.totalCoins}</div>
            </div>

            {garageNotice && <div style={styles.noticeBar}>{garageNotice}</div>}

            {/* VEHICLES & CHARACTERS SIDE BY SIDE */}
            <div style={styles.splitRow}>
              {/* Vehicles */}
              <div style={styles.splitCol}>
                <h3 style={styles.sectionHeading}>SELECT VEHICLE</h3>
                <div style={styles.twoColGrid}>
                  {VEHICLE_LIST.map((v) => {
                    const unlocked = progress.unlockedVehicles.includes(v.id);
                    const selected = progress.selectedVehicle === v.id;
                    const canBuy = !unlocked && progress.totalCoins >= v.cost;

                    return (
                      <div
                        key={v.id}
                        onClick={() => handleSelectVehicle(v.id)}
                        style={{
                          ...styles.choiceCard,
                          borderColor: selected ? "#22c55e" : "#334155",
                          background: selected ? "#14532d" : "#0f172a",
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          <span
                            style={{
                              ...styles.colorDot,
                              background: v.accentColor,
                            }}
                          />
                          <strong style={{ fontSize: 15 }}>{v.name}</strong>
                        </div>
                        <p style={{ fontSize: 12, color: "#cbd5e1" }}>{v.description}</p>
                        <div
                          style={{
                            ...styles.mapBadge,
                            background: selected
                              ? "#22c55e"
                              : unlocked
                                ? "#38bdf8"
                                : canBuy
                                  ? "#facc15"
                                  : "#334155",
                            color: !unlocked && !canBuy ? "#94a3b8" : "#0f172a",
                          }}
                        >
                          {selected ? "SELECTED" : unlocked ? "SELECT" : `UNLOCK (${v.cost})`}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Characters */}
              <div style={styles.splitCol}>
                <h3 style={styles.sectionHeading}>SELECT DRIVER</h3>
                <div style={styles.twoColGrid}>
                  {CHARACTER_LIST.map((ch) => {
                    const unlocked = progress.unlockedCharacters.includes(ch.id);
                    const selected = progress.selectedCharacter === ch.id;
                    const canBuy = !unlocked && progress.totalCoins >= ch.cost;

                    return (
                      <div
                        key={ch.id}
                        onClick={() => handleSelectCharacter(ch.id)}
                        style={{
                          ...styles.choiceCard,
                          borderColor: selected ? "#22c55e" : "#334155",
                          background: selected ? "#14532d" : "#0f172a",
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          <span
                            style={{
                              ...styles.colorDot,
                              background: ch.previewColor,
                            }}
                          />
                          <strong style={{ fontSize: 15 }}>{ch.name}</strong>
                        </div>
                        <p style={{ fontSize: 12, color: "#cbd5e1" }}>{ch.description}</p>
                        <div
                          style={{
                            ...styles.mapBadge,
                            background: selected
                              ? "#22c55e"
                              : unlocked
                                ? "#38bdf8"
                                : canBuy
                                  ? "#facc15"
                                  : "#334155",
                            color: !unlocked && !canBuy ? "#94a3b8" : "#0f172a",
                          }}
                        >
                          {selected ? "SELECTED" : unlocked ? "SELECT" : `UNLOCK (${ch.cost})`}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* 4 Upgrades */}
            <h3 style={styles.sectionHeading}>UPGRADES</h3>
            <div style={styles.upgradeGrid}>
              {UPGRADES.map((u) => {
                const lvl = progress.upgrades[u.key] || 1;
                const cost = getUpgradeCost(u.key, lvl);
                const canAfford = cost !== null && progress.totalCoins >= cost;

                return (
                  <div key={u.key} style={styles.upgradeCard}>
                    <div style={styles.upgradeTop}>
                      <strong>{u.name}</strong>
                      <span style={styles.lvlTag}>
                        Lv. {lvl}/{MAX_UPGRADE_LEVEL}
                      </span>
                    </div>
                    <p style={styles.upgradeDesc}>{u.desc}</p>
                    <div style={styles.barsRow}>
                      {[1, 2, 3, 4, 5].map((n) => (
                        <div
                          key={n}
                          style={{
                            ...styles.lvlBar,
                            background: n <= lvl ? "#22c55e" : "#334155",
                          }}
                        />
                      ))}
                    </div>
                    <button
                      onClick={() => handleBuyUpgrade(u.key)}
                      disabled={cost === null}
                      style={{
                        ...styles.buyBtn,
                        background:
                          cost === null
                            ? "#334155"
                            : canAfford
                              ? "#facc15"
                              : "#475569",
                        color: cost === null || !canAfford ? "#cbd5e1" : "#0f172a",
                      }}
                    >
                      {cost === null ? "MAXED" : `Upgrade (${cost} coins)`}
                    </button>
                  </div>
                );
              })}
            </div>

            {/* 3 Maps */}
            <h3 style={styles.sectionHeading}>SELECT MAP</h3>
            <div style={styles.mapGrid}>
              {MAP_LIST.map((m) => {
                const unlocked = progress.unlockedMaps.includes(m.id);
                const selected = progress.selectedMap === m.id;
                const canBuy = !unlocked && progress.totalCoins >= m.cost;

                return (
                  <div
                    key={m.id}
                    onClick={() => handleSelectMap(m.id)}
                    style={{
                      ...styles.mapCard,
                      borderColor: selected ? "#22c55e" : "#334155",
                      background: selected ? "#14532d" : "#0f172a",
                    }}
                  >
                    <div
                      style={{
                        ...styles.mapPreview,
                        background: `linear-gradient(180deg, ${m.skyTop}, ${m.surfaceColor})`,
                      }}
                    />
                    <strong style={{ fontSize: 15 }}>{m.name}</strong>
                    <p style={{ fontSize: 12, color: "#cbd5e1" }}>{m.description}</p>
                    <div
                      style={{
                        ...styles.mapBadge,
                        background: selected
                          ? "#22c55e"
                          : unlocked
                            ? "#38bdf8"
                            : canBuy
                              ? "#facc15"
                              : "#334155",
                        color: !unlocked && !canBuy ? "#94a3b8" : "#0f172a",
                      }}
                    >
                      {selected ? "SELECTED" : unlocked ? "SELECT" : `UNLOCK (${m.cost})`}
                    </div>
                  </div>
                );
              })}
            </div>

            <button onClick={startFreshRun} style={styles.driveNowBtn}>
              DRIVE NOW ({currentCharObj.name} • {currentVehicleObj.name} • {currentMapObj.name})
            </button>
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
  },
  hudRight: {
    position: "absolute",
    top: 16,
    right: 16,
    display: "flex",
    alignItems: "center",
    gap: 8,
  },
  garageBtn: {
    background: "#facc15",
    color: "#0f172a",
    border: "none",
    padding: "8px 14px",
    borderRadius: 10,
    fontSize: 13,
    fontWeight: 900,
    cursor: "pointer",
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
    background: "rgba(15, 23, 42, 0.8)",
    backdropFilter: "blur(5px)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: 18,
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
    flex: 1,
    width: "100%",
    padding: "14px 18px",
    borderRadius: 12,
    border: "none",
    background: "#22c55e",
    color: "#052e16",
    fontSize: 17,
    fontWeight: 900,
    cursor: "pointer",
  },
  secondaryBtn: {
    flex: 1,
    width: "100%",
    padding: "14px 18px",
    borderRadius: 12,
    border: "none",
    background: "#facc15",
    color: "#0f172a",
    fontSize: 17,
    fontWeight: 900,
    cursor: "pointer",
  },
  phoneHint: { fontSize: 13, color: "#94a3b8", marginTop: 4 },
  garageModal: {
    background: "#1e293b",
    border: "2px solid #475569",
    borderRadius: 22,
    padding: 22,
    width: "100%",
    maxWidth: 880,
    maxHeight: "94vh",
    overflowY: "auto",
    display: "flex",
    flexDirection: "column",
    gap: 12,
  },
  garageHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
  },
  coinPill: {
    background: "#0f172a",
    border: "2px solid #facc15",
    color: "#facc15",
    padding: "8px 18px",
    borderRadius: 999,
    fontSize: 18,
    fontWeight: 900,
  },
  noticeBar: {
    background: "#0f172a",
    border: "1px solid #38bdf8",
    color: "#38bdf8",
    padding: "8px 14px",
    borderRadius: 10,
    fontSize: 14,
    fontWeight: 700,
    textAlign: "center",
  },
  splitRow: {
    display: "grid",
    gridTemplateColumns: "1fr 1fr",
    gap: 14,
  },
  splitCol: { display: "flex", flexDirection: "column", gap: 8 },
  twoColGrid: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 },
  choiceCard: {
    border: "2px solid",
    borderRadius: 14,
    padding: 12,
    display: "flex",
    flexDirection: "column",
    gap: 6,
    cursor: "pointer",
  },
  colorDot: {
    width: 12,
    height: 12,
    borderRadius: "50%",
    display: "inline-block",
    flexShrink: 0,
  },
  sectionHeading: {
    fontSize: 12,
    fontWeight: 800,
    color: "#94a3b8",
    letterSpacing: 1.4,
    marginTop: 2,
  },
  upgradeGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(4, 1fr)",
    gap: 10,
  },
  upgradeCard: {
    background: "#0f172a",
    border: "1px solid #334155",
    borderRadius: 14,
    padding: 12,
    display: "flex",
    flexDirection: "column",
    gap: 7,
  },
  upgradeTop: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    fontSize: 14,
  },
  lvlTag: { fontSize: 11, color: "#86efac", fontWeight: 800 },
  upgradeDesc: { fontSize: 11, color: "#94a3b8" },
  barsRow: { display: "flex", gap: 4 },
  lvlBar: { flex: 1, height: 6, borderRadius: 999 },
  buyBtn: {
    marginTop: "auto",
    padding: "8px 10px",
    borderRadius: 10,
    border: "none",
    fontWeight: 800,
    fontSize: 12,
    cursor: "pointer",
  },
  mapGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(3, 1fr)",
    gap: 10,
  },
  mapCard: {
    border: "2px solid",
    borderRadius: 14,
    padding: 10,
    display: "flex",
    flexDirection: "column",
    gap: 6,
    cursor: "pointer",
  },
  mapPreview: { height: 36, borderRadius: 8 },
  mapBadge: {
    marginTop: "auto",
    textAlign: "center",
    padding: "6px 8px",
    borderRadius: 8,
    fontSize: 11,
    fontWeight: 900,
  },
  driveNowBtn: {
    marginTop: 4,
    width: "100%",
    padding: "13px 20px",
    borderRadius: 14,
    border: "none",
    background: "#22c55e",
    color: "#052e16",
    fontSize: 17,
    fontWeight: 900,
    cursor: "pointer",
  },
};