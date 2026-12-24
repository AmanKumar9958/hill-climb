const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const os = require("os");
const { Socket } = require("dgram");
const { callbackify } = require("util");
const { emit } = require("cluster");
const { timeStamp } = require("console");

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
    cors: { origin: "*"},
});

// Stores active rooms in memory
const rooms = new Map();

// To find the laptop's local Wi-Fi IP
function getLocalIP(){
    const interfaces = os.networkInterfaces();
    for (const name of Object.keys(interfaces)){
        for(const net of interfaces[name]){
            if(net.family === "IPv4" && !net.internal){
                return net.address;
            }
        }
    }
    return "localhost";
}

// To generate a unique 6-digit code
function generateRoomCode(){
    let code;
    do{
        code = Math.floor(100000 + Math.random() * 900000).toString();
    } while(rooms.has(code));
    return code;
}

io.on("connection", (socket) => {
    // 1. Laptop asks to create a new room
    socket.on("create-room", (callback) => {
        for(const [code, room] of rooms.entries()){
            if(room.laptopId === socket.id) rooms.delete(code);
        }

        const roomCode = generateRoomCode();
        rooms.set(roomCode, {laptopId: socket.id, phoneId: null});
        socket.join(roomCode);

        callback({
            roomCode,
            lanIp: getLocalIP(),
        });
    });

    // 2. Phone tries to join a room using QR code or manual 6-digit ID
    socket.on("join-room", ({roomCode}, callback) => {
        const cleanCode = String(roomCode || "").trim();
        const room = rooms.get(cleanCode);

        if(!room){
            return callback({ok: false, error: "Room not found. Check the 6-digit code"});
        }

        // if old phone was connected, disconnect it so re-scanning works
        if(room.phoneId && room.phoneId !==socket.id){
            io.to(room.phoneId).emit("replace-by-new-phone");
        }

        room.phoneId = socket.id;
        socket.join(cleanCode);

        // Tell laptop phone is connected
        io.to(room.laptopId).emit("phone-connected");
        callback({ok: true, roomCode: cleanCode});
    });

    // 3. Phone send live Gas/Brake state to laptop
    socket.on("controls", ({ roomCode, gas, brake }) => {
        const room = rooms.get(roomCode);
        if(!room || room.phoneId !== socket.id) return;
        io.to(room.laptopId).emit("controls", {gas: Boolean(gas), brake: Boolean(brake)});
    });

    // 4. Phone sends one-tap actions + optional payload (e.g., upgrade key or map name)
    socket.on("action", ({ roomCode, type, payload }) => {
        const room = rooms.get(roomCode);
        if (!room || room.phoneId !== socket.id) return;
        io.to(room.laptopId).emit("action", { type, payload });
    });

    // 4b. Laptop sends live dashboard data (speed, fuel, screen state) to phone
    socket.on("hud-update", ({ roomCode, data }) => {
        const room = rooms.get(roomCode);
        if (!room || room.laptopId !== socket.id || !room.phoneId) return;
        io.to(room.phoneId).emit("hud-update", data);
    });

    // 4c. Laptop sends instant events (coin, fuel, flip, crash) for phone feedback
    socket.on("game-event", ({ roomCode, type }) => {
        const room = rooms.get(roomCode);
        if (!room || room.laptopId !== socket.id || !room.phoneId) return;
        io.to(room.phoneId).emit("game-event", { type });
    });

    // 5. Simple speed test
    socket.on("ping-check", (timeStamp, callback) => {
        callback(timeStamp);
    });

    // 6. Handle disconnect
    socket.on("disconnect", () => {
        for(const [code, room] of rooms.entries()){
            if(room.laptopId === socket.id){
                if(room.phoneId) io.to(room.phoneId).emit("host-disconnected");
                rooms.delete(code);
                break;
            }
            if(room.phoneId === socket.id){
                room.phoneId = null;
                io.to(room.laptopId).emit("phone-disconnected");
                break;
            }
        }
    });
});

app.get("/", (req, res) => {
  res.status(200).send("Hill Climb Backend is running!");
});

app.get("/health", (req, res) => {
  res.status(200).json({ status: "ok", activeRooms: rooms.size });
});

const PORT = process.env.PORT || 3001;
server.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://${getLocalIP()}: ${PORT}`);
});