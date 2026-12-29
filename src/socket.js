import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error(
    "Missing VITE_SUPABASE_URL or VITE_SUPABASE_PUBLISHABLE_KEY in client/.env"
  );
}

export const supabase = createClient(SUPABASE_URL || "", SUPABASE_KEY || "", {
  realtime: {
    params: {
      eventsPerSecond: 40,
    },
  },
});

const clientId =
  typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

const listeners = new Map();
const pendingPings = new Map();

let activeChannel = null;
let activeRole = null; // "laptop" | "phone" | null
const activePhones = new Map(); // player (1 | 2) -> clientId
let pingSeq = 0;
let channelOpSeq = 0;

function emitLocal(event, ...args) {
  const set = listeners.get(event);
  if (!set) return;
  for (const fn of [...set]) {
    fn(...args);
  }
}

async function cleanupChannel() {
  if (activeChannel) {
    const ch = activeChannel;
    activeChannel = null;
    activeRole = null;
    activePhones.clear();
    try {
      await supabase.removeChannel(ch);
    } catch {
      // ignore cleanup errors
    }
  }
}

function generateRoomCode() {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

async function createRoom(callback) {
  const myOp = ++channelOpSeq;
  await cleanupChannel();
  if (myOp !== channelOpSeq) return;

  const roomCode = generateRoomCode();
  activeRole = "laptop";
  activePhones.clear();

  const channel = supabase.channel(`hill-climb-room-${roomCode}`, {
    config: {
      broadcast: { self: false },
      presence: { key: clientId },
    },
  });

  channel
    .on("broadcast", { event: "controls" }, ({ payload }) => {
      emitLocal("controls", payload);
    })
    .on("broadcast", { event: "action" }, ({ payload }) => {
      emitLocal("action", payload);
    })
    .on("broadcast", { event: "ping-check" }, ({ payload }) => {
      channel.send({
        type: "broadcast",
        event: "ping-ack",
        payload,
      });
    })
    .on("broadcast", { event: "phone-connected" }, ({ payload }) => {
      const player = Number(payload?.player) === 2 ? 2 : 1;
      const incomingPhoneId = payload?.clientId;
      const prevPhoneId = activePhones.get(player);
      if (prevPhoneId && incomingPhoneId && prevPhoneId !== incomingPhoneId) {
        channel.send({
          type: "broadcast",
          event: "replaced-by-new-phone",
          payload: { targetClientId: prevPhoneId },
        });
      }
      activePhones.set(player, incomingPhoneId || `phone-${player}`);
      emitLocal("phone-connected", { player });
    })
    .on("presence", { event: "leave" }, ({ leftPresences }) => {
      for (const p of leftPresences || []) {
        if (p.role !== "phone") continue;
        const player = Number(p.player) === 2 ? 2 : 1;
        const trackedId = activePhones.get(player);
        if (!trackedId || p.clientId === trackedId) {
          activePhones.delete(player);
          emitLocal("phone-disconnected", { player });
        }
      }
    });

  activeChannel = channel;
  let settled = false;

  channel.subscribe(async (status) => {
    if (status === "SUBSCRIBED" && !settled) {
      settled = true;
      await channel.track({ role: "laptop", clientId });
      if (typeof callback === "function") {
        const lanIp = typeof __LAN_IP__ !== "undefined" ? __LAN_IP__ : "";
        callback({ roomCode, lanIp });
      }
    } else if (
      (status === "CHANNEL_ERROR" || status === "TIMED_OUT") &&
      !settled
    ) {
      settled = true;
      console.error("Supabase Realtime channel error:", status);
    }
  });
}

async function joinRoom({ roomCode, player = 1 }, callback) {
  const myOp = ++channelOpSeq;
  await cleanupChannel();
  if (myOp !== channelOpSeq) return;

  const cleanCode = String(roomCode || "").trim();
  const cleanPlayer = Number(player) === 2 ? 2 : 1;
  activeRole = "phone";

  const channel = supabase.channel(`hill-climb-room-${cleanCode}`, {
    config: {
      broadcast: { self: false },
      presence: { key: clientId },
    },
  });

  let settled = false;
  let subscribed = false;
  let lookupTimer = null;

  const finishJoin = async () => {
    if (settled) return;
    settled = true;
    clearTimeout(lookupTimer);

    await channel.track({ role: "phone", player: cleanPlayer, clientId });
    await channel.send({
      type: "broadcast",
      event: "phone-connected",
      payload: { clientId, player: cleanPlayer },
    });

    if (typeof callback === "function") {
      callback({ ok: true, roomCode: cleanCode });
    }
  };

  const failJoin = async (error) => {
    if (settled) return;
    settled = true;
    clearTimeout(lookupTimer);
    await cleanupChannel();
    if (typeof callback === "function") {
      callback({ ok: false, error });
    }
  };

  const hasLaptopPresent = () => {
    const state = channel.presenceState();
    return Object.values(state)
      .flat()
      .some((p) => p.role === "laptop");
  };

  channel
    .on("broadcast", { event: "hud-update" }, ({ payload }) => {
      emitLocal("hud-update", payload);
    })
    .on("broadcast", { event: "game-event" }, ({ payload }) => {
      emitLocal("game-event", payload);
    })
    .on("broadcast", { event: "replaced-by-new-phone" }, ({ payload }) => {
      if (payload?.targetClientId === clientId) {
        cleanupChannel();
        emitLocal("replaced-by-new-phone");
      }
    })
    .on("broadcast", { event: "ping-ack" }, ({ payload }) => {
      if (payload?.clientId !== clientId) return;
      const cb = pendingPings.get(payload.pingId);
      if (cb) {
        pendingPings.delete(payload.pingId);
        cb(payload.timestamp);
      }
    })
    .on("presence", { event: "sync" }, () => {
      if (subscribed && !settled && hasLaptopPresent()) {
        finishJoin();
      }
    })
    .on("presence", { event: "leave" }, ({ leftPresences }) => {
      const laptopLeft = leftPresences?.some((p) => p.role === "laptop");
      if (laptopLeft && settled) {
        cleanupChannel();
        emitLocal("host-disconnected");
      }
    });

  activeChannel = channel;

  channel.subscribe((status) => {
    if (status === "SUBSCRIBED") {
      subscribed = true;
      if (hasLaptopPresent()) {
        finishJoin();
      } else {
        lookupTimer = setTimeout(() => {
          if (hasLaptopPresent()) {
            finishJoin();
          } else {
            failJoin("Room not found. Check the 6-digit code");
          }
        }, 3000);
      }
    } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
      failJoin("Could not connect to Supabase Realtime.");
    }
  });
}

export const socket = {
  connected: true,

  on(event, fn) {
    if (!listeners.has(event)) listeners.set(event, new Set());
    listeners.get(event).add(fn);
    return this;
  },

  once(event, fn) {
    const wrapper = (...args) => {
      this.off(event, wrapper);
      fn(...args);
    };
    return this.on(event, wrapper);
  },

  off(event, fn) {
    if (!fn) {
      listeners.delete(event);
    } else {
      listeners.get(event)?.delete(fn);
    }
    return this;
  },

  emit(event, ...args) {
    if (event === "create-room") {
      createRoom(args[0]);
      return this;
    }

    if (event === "join-room") {
      joinRoom(args[0] || {}, args[1]);
      return this;
    }

    if (!activeChannel) return this;

    if (event === "controls") {
      const payload = args[0] || {};
      activeChannel.send({
        type: "broadcast",
        event: "controls",
        payload: {
          player: Number(payload.player) === 2 ? 2 : 1,
          gas: Boolean(payload.gas),
          brake: Boolean(payload.brake),
        },
      });
    } else if (event === "action") {
      const payload = args[0] || {};
      activeChannel.send({
        type: "broadcast",
        event: "action",
        payload: {
          player: Number(payload.player) === 2 ? 2 : 1,
          type: payload.type,
          payload: payload.payload,
        },
      });
    } else if (event === "hud-update") {
      const payload = args[0] || {};
      activeChannel.send({
        type: "broadcast",
        event: "hud-update",
        payload: payload.player
          ? { ...payload.data, player: payload.player }
          : payload.data,
      });
    } else if (event === "game-event") {
      const payload = args[0] || {};
      activeChannel.send({
        type: "broadcast",
        event: "game-event",
        payload: payload.player
          ? { type: payload.type, player: payload.player }
          : { type: payload.type },
      });
    } else if (event === "ping-check" && activeRole === "phone") {
      const timestamp = args[0];
      const cb = args[1];
      const pingId = ++pingSeq;
      if (typeof cb === "function") {
        pendingPings.set(pingId, cb);
        setTimeout(() => pendingPings.delete(pingId), 5000);
      }
      activeChannel.send({
        type: "broadcast",
        event: "ping-check",
        payload: { pingId, timestamp, clientId },
      });
    }

    return this;
  },
};
