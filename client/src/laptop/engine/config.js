export const MAX_UPGRADE_LEVEL = 5;

export const VEHICLES = {
  jeep: {
    id: "jeep",
    name: "Red Jeep",
    cost: 0,
    description: "Primary 4x4 with tall bouncy suspension",
    wheelRadius: 0.58,
    wheelOffsetX: 1.32,
    wheelOffsetY: -1.2, // Your custom tall suspension height
    startY: 2.45,
    bodyHalfW: 1.85,
    bodyHalfH: 0.42,
    bodyDensity: 1.4,
    wheelDensity: 1.15,
    angularDamping: 0.5,
    headOffset: { x: -0.3, y: 1.18 },
    headRadius: 0.34,
    baseSpeed: 26,
    speedPerLvl: 3.0,
    rearTorqueBase: 52,
    rearTorquePerLvl: 6.5,
    frontTorqueBase: 36,
    frontTorquePerLvl: 4.5,
    airTorque: 20,
    springFreqBase: 2.1,
    springFreqPerLvl: 0.12,
    springDampBase: 0.34,
    springDampPerLvl: 0.05,
    fuelBurnMult: 1.0,
    accentColor: "#dc2626",
  },
  bicycle: {
    id: "bicycle",
    name: "Mountain Bike",
    cost: 400,
    description: "Lightweight & fast-flipping hill bicycle",
    wheelRadius: 0.54,
    wheelOffsetX: 1.08,
    wheelOffsetY: -0.78,
    startY: 2.05,
    bodyHalfW: 1.02,
    bodyHalfH: 0.2,
    bodyDensity: 0.52,
    wheelDensity: 0.65,
    angularDamping: 0.62,
    headOffset: { x: -0.12, y: 1.28 },
    headRadius: 0.32,
    baseSpeed: 24,
    speedPerLvl: 3.2,
    rearTorqueBase: 20,
    rearTorquePerLvl: 2.6,
    frontTorqueBase: 4, // Mostly rear-wheel pedal drive with tiny hill assist
    frontTorquePerLvl: 0.8,
    airTorque: 6.8,
    springFreqBase: 3.2,
    springFreqPerLvl: 0.18,
    springDampBase: 0.45,
    springDampPerLvl: 0.05,
    fuelBurnMult: 0.8, // Stamina lasts longer than gas
    accentColor: "#06b6d4",
  },
};

export const VEHICLE_LIST = [VEHICLES.jeep, VEHICLES.bicycle];

export const CHARACTERS = {
  racer: {
    id: "racer",
    name: "Classic Racer",
    cost: 0,
    description: "Blue racing suit & red helmet",
    previewColor: "#2563eb",
  },
  santa: {
    id: "santa",
    name: "Santa Claus",
    cost: 300,
    description: "Festive red coat, fluffy beard & Santa hat",
    previewColor: "#dc2626",
  },
};

export const CHARACTER_LIST = [CHARACTERS.racer, CHARACTERS.santa];

export const MAPS = {
  countryside: {
    id: "countryside",
    name: "Countryside",
    cost: 0,
    gravity: -18,
    groundFriction: 1.0,
    skyTop: "#38bdf8",
    skyBottom: "#bae6fd",
    farHillColor: "#7dd3a7",
    dirtColor: "#7c4a2d",
    surfaceColor: "#22c55e",
    particleColors: ["#78350f", "#22c55e"],
    description: "Classic green hills & normal gravity",
  },
  desert: {
    id: "desert",
    name: "Desert Dunes",
    cost: 500,
    gravity: -18,
    groundFriction: 0.85,
    skyTop: "#f97316",
    skyBottom: "#fde68a",
    farHillColor: "#f59e0b",
    dirtColor: "#b45309",
    surfaceColor: "#fbbf24",
    particleColors: ["#d97706", "#fde047"],
    description: "Rolling sand dunes & looser tire grip",
  },
  moon: {
    id: "moon",
    name: "Moon",
    cost: 1000,
    gravity: -6.5,
    groundFriction: 0.92,
    skyTop: "#020617",
    skyBottom: "#1e293b",
    farHillColor: "#334155",
    dirtColor: "#475569",
    surfaceColor: "#cbd5e1",
    particleColors: ["#94a3b8", "#e2e8f0"],
    description: "Low gravity for huge slow-mo flips!",
  },
};

export const MAP_LIST = [MAPS.countryside, MAPS.desert, MAPS.moon];

export const UPGRADES = [
  {
    key: "engine",
    name: "Engine / Pedals",
    desc: "More speed & hill climb power",
    costs: [150, 350, 700, 1200],
  },
  {
    key: "suspension",
    name: "Suspension",
    desc: "Smoother landings & stability",
    costs: [150, 350, 700, 1200],
  },
  {
    key: "tires",
    name: "Tires",
    desc: "Stronger grip on steep slopes",
    costs: [150, 350, 700, 1200],
  },
  {
    key: "fuel",
    name: "Fuel Tank",
    desc: "Slower fuel burn for longer runs",
    costs: [200, 450, 850, 1400],
  },
];

export function getUpgradeCost(upgradeKey, currentLevel) {
  if (currentLevel >= MAX_UPGRADE_LEVEL) return null;
  const def = UPGRADES.find((u) => u.key === upgradeKey);
  if (!def) return null;
  return def.costs[currentLevel - 1] ?? null;
}

const DEFAULT_UPGRADES = { engine: 1, suspension: 1, tires: 1, fuel: 1 };

export function loadProgress() {
  try {
    const savedUpgrades = JSON.parse(localStorage.getItem("hc_upgrades") || "null");
    const savedMaps = JSON.parse(localStorage.getItem("hc_unlocked_maps") || "null");
    const savedVehicles = JSON.parse(localStorage.getItem("hc_unlocked_vehicles") || "null");
    const savedChars = JSON.parse(localStorage.getItem("hc_unlocked_characters") || "null");

    const selectedMap = localStorage.getItem("hc_selected_map") || "countryside";
    const selectedVehicle = localStorage.getItem("hc_selected_vehicle") || "jeep";
    const selectedCharacter = localStorage.getItem("hc_selected_character") || "racer";

    return {
      totalCoins: Number(localStorage.getItem("hc_total_coins") || 0),
      upgrades: { ...DEFAULT_UPGRADES, ...(savedUpgrades || {}) },
      unlockedMaps: Array.isArray(savedMaps) ? savedMaps : ["countryside"],
      selectedMap: MAPS[selectedMap] ? selectedMap : "countryside",
      unlockedVehicles: Array.isArray(savedVehicles) ? savedVehicles : ["jeep"],
      selectedVehicle: VEHICLES[selectedVehicle] ? selectedVehicle : "jeep",
      unlockedCharacters: Array.isArray(savedChars) ? savedChars : ["racer"],
      selectedCharacter: CHARACTERS[selectedCharacter] ? selectedCharacter : "racer",
    };
  } catch {
    return {
      totalCoins: Number(localStorage.getItem("hc_total_coins") || 0),
      upgrades: { ...DEFAULT_UPGRADES },
      unlockedMaps: ["countryside"],
      selectedMap: "countryside",
      unlockedVehicles: ["jeep"],
      selectedVehicle: "jeep",
      unlockedCharacters: ["racer"],
      selectedCharacter: "racer",
    };
  }
}

export function saveProgress(progress) {
  localStorage.setItem("hc_total_coins", String(progress.totalCoins));
  localStorage.setItem("hc_upgrades", JSON.stringify(progress.upgrades));
  localStorage.setItem("hc_unlocked_maps", JSON.stringify(progress.unlockedMaps));
  localStorage.setItem("hc_selected_map", progress.selectedMap);
  localStorage.setItem("hc_unlocked_vehicles", JSON.stringify(progress.unlockedVehicles));
  localStorage.setItem("hc_selected_vehicle", progress.selectedVehicle);
  localStorage.setItem("hc_unlocked_characters", JSON.stringify(progress.unlockedCharacters));
  localStorage.setItem("hc_selected_character", progress.selectedCharacter);
}