export const MAX_UPGRADE_LEVEL = 5;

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
    name: "Engine",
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
    const selectedMap = localStorage.getItem("hc_selected_map") || "countryside";

    return {
      totalCoins: Number(localStorage.getItem("hc_total_coins") || 0),
      upgrades: { ...DEFAULT_UPGRADES, ...(savedUpgrades || {}) },
      unlockedMaps: Array.isArray(savedMaps) ? savedMaps : ["countryside"],
      selectedMap: MAPS[selectedMap] ? selectedMap : "countryside",
    };
  } catch {
    return {
      totalCoins: Number(localStorage.getItem("hc_total_coins") || 0),
      upgrades: { ...DEFAULT_UPGRADES },
      unlockedMaps: ["countryside"],
      selectedMap: "countryside",
    };
  }
}

export function saveProgress(progress) {
  localStorage.setItem("hc_total_coins", String(progress.totalCoins));
  localStorage.setItem("hc_upgrades", JSON.stringify(progress.upgrades));
  localStorage.setItem("hc_unlocked_maps", JSON.stringify(progress.unlockedMaps));
  localStorage.setItem("hc_selected_map", progress.selectedMap);
}