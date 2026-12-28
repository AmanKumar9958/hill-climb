import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import os from "os";

function getLocalIP() {
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    for (const net of interfaces[name]) {
      if (net.family === "IPv4" && !net.internal) {
        return net.address;
      }
    }
  }
  return "";
}

export default defineConfig(({ command }) => ({
  plugins: [react()],
  define: {
    __LAN_IP__: JSON.stringify(command === "serve" ? getLocalIP() : ""),
  },
  server: {
    host: true,
    port: 5000,
    allowedHosts: true,
  },
}));