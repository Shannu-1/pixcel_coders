// --- 1. LOAD ENVIRONMENT VARIABLES ---
require("dotenv").config({ path: ".env.local" });

// --- 2. IMPORTS ---
const express = require("express");
const http = require("http");
const next = require("next");
const nodemailer = require("nodemailer");
const { Server } = require("socket.io");

// --- 3. INITIAL SETUP ---
const dev = process.env.NODE_ENV !== "production";
const nextApp = next({ dev });
const handle = nextApp.getRequestHandler();
const port = process.env.PORT || 3000;

// Email credentials
const EMAIL_USER = process.env.EMAIL_USER;
const EMAIL_PASS = process.env.EMAIL_PASS;

// Debug print
console.log("EMAIL_USER:", EMAIL_USER);
console.log("EMAIL_PASS:", EMAIL_PASS ? "Loaded" : "Missing");

// --- 4. IN-MEMORY ROOM STORAGE ---
const userSocketMap = {}; // socket.id -> user
const rooms = {};         // roomId -> [user, user...]

nextApp.prepare().then(() => {
  const server = express();
  const httpServer = http.createServer(server);

  // --- 5. SOCKET.IO SERVER ---
  const io = new Server(httpServer, {
    cors: {
      origin: "*",
      methods: ["GET", "POST"],
    },
  });

  // SOCKET.IO CONNECTION
  io.on("connection", (socket) => {
    console.log("A user connected:", socket.id);

    // JOIN ROOM
    socket.on("join-room", (roomId, user) => {
      if (!roomId || !user) return;

      socket.join(roomId);
      console.log(`${user.displayName} (socket ${socket.id}) joined room ${roomId}`);

      // Save user
      userSocketMap[socket.id] = { ...user, roomId };

      // Add to room list
      if (!rooms[roomId]) rooms[roomId] = [];
      if (!rooms[roomId].find((u) => u.uid === user.uid)) {
        rooms[roomId].push(user);
      }

      // Broadcast updated list
      io.to(roomId).emit("update-user-list", rooms[roomId]);

      // System message
      socket.to(roomId).emit("receive-message", {
        id: `system-${Date.now()}`,
        sender: "System",
        text: `${user.displayName} joined the room.`,
      });
    });

    // CODE SYNC
    socket.on("code-change", (roomId, newCode) => {
      socket.to(roomId).emit("code-sync", newCode);
    });

    // CHAT MESSAGE
    socket.on("send-message", (roomId, message) => {
      io.to(roomId).emit("receive-message", message);
    });

    // DISCONNECT
    socket.on("disconnecting", () => {
      const info = userSocketMap[socket.id];
      if (!info) return;

      const { roomId, ...user } = info;

      console.log("A user disconnected:", socket.id);

      if (rooms[roomId]) {
        rooms[roomId] = rooms[roomId].filter((u) => u.uid !== user.uid);

        // Update list for others
        io.to(roomId).emit("update-user-list", rooms[roomId]);

        // System message
        io.to(roomId).emit("receive-message", {
          id: `system-${Date.now()}`,
          sender: "System",
          text: `${user.displayName} left the room.`,
        });
      }

      delete userSocketMap[socket.id];
    });
  });

  // --- 6. EXPRESS MIDDLEWARE ---
  server.use(express.json());

  // --- 7. INVITE EMAIL API ---
  server.post("/api/send-invite", async (req, res) => {
    const { email, url } = req.body;

    if (!email || !url) {
      return res.status(400).json({ error: "Email and URL are required." });
    }

    if (!EMAIL_USER || !EMAIL_PASS) {
      console.log("Missing email credentials!");
      return res.status(500).json({ error: "Server email not configured." });
    }

    try {
      const transporter = nodemailer.createTransport({
        host: "smtp.gmail.com",
        port: 465,
        secure: true,
        auth: {
          user: EMAIL_USER,
          pass: EMAIL_PASS,
        },
      });

      await transporter.sendMail({
        from: `Pixcel Coders <${EMAIL_USER}>`,
        to: email,
        subject: "You're Invited to Join a Coding Session 🚀",
        html: `
          <h1>Join Coding Session</h1>
          <p>Click the link below to join:</p>
          <a href="${url}" 
             style="padding:10px 20px; background:#4F46E5; color:white; border-radius:6px; text-decoration:none;">
            Join Session
          </a>
          <p>If the button doesn't work, copy this link:</p>
          <p>${url}</p>
        `,
      });

      return res.json({ success: true });
    } catch (error) {
      console.error("Email sending error:", error);
      return res.status(500).json({ error: "Failed to send email." });
    }
  });
  const path = require("path");
  server.use(
    "/socket.io",
    express.static(path.join(__dirname, "node_modules/socket.io/client-dist"))
  );

  // --- 8. NEXT.JS PAGE HANDLER ---
  server.all("*", (req, res) => handle(req, res));

  // --- 9. START SERVER ---
  httpServer.listen(port, () => {
    console.log(`> Pixcel Coders running at http://localhost:${port}`);
  });
});
