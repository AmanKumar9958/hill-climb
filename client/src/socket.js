import { io } from "socket.io-client";

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL;

export const socket = BACKEND_URL
  ? io(BACKEND_URL, { transports: ["websocket", "polling"] })
  : io({ transports: ["websocket", "polling"] });