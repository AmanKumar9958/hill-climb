import { io } from "socket.io-client";

// Connects to the same address that loaded the webpage (works on Wi-Fi, tunnels, and live sites)
export const socket = io({
  transports: ["websocket", "polling"],
});