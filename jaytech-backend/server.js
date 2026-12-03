require("dotenv").config();

const http = require("http");
const path = require("path");
const express = require("express");
const cors = require("cors");
const { Server } = require("socket.io");

const connectDB = require("./config/db");
const chessRewardRoutes = require("./routes/chessRewardRoutes");
const authRoutes = require("./routes/authRoutes");
const userRoutes = require("./routes/userRoutes");
const chessRoutes = require("./routes/chessRoutes");
const adRevenueRoutes = require("./routes/adRevenueRoutes");

const mobileOtpRoutes = require("./routes/mobileOtpRoutes");

const { setupChessSocket } = require("./socket/chessSocket");

const createCarromSocket = require("./socket/carromSocket");

const app = express();

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*", methods: ["GET", "POST"] } });

//  Database
connectDB();


//  App settings
app.locals.onlineCount = 0;

//  Middleware
app.use(cors({ origin: "*", methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"], allowedHeaders: ["Content-Type", "Authorization"] }));
app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true }));

app.use(express.json());

//  Static uploads
app.use("/uploads", express.static(path.join(__dirname, "uploads")));

// HEALTH CHECK
app.get("/", (req, res) => res.json({ status: "OK", message: "JayTech API running" }));
app.get("/health", (req, res) => res.json({ status: "OK" }));

//  API routes
app.use("/api/auth", authRoutes);
app.use("/api/user", userRoutes);
app.use("/api/chess", chessRoutes);

app.use("/api/chess-rewards", chessRewardRoutes);
app.use("/api/ad-revenue", adRevenueRoutes);
app.use("/api/chess-rankings",  require("./routes/chessRankingRoutes"));

app.use("/api/auth", mobileOtpRoutes);

//  Chess Socket.IO
setupChessSocket(io, app);

createCarromSocket(io);

// 404 handler — keep this after all API routes
app.use((req, res) => {
  return res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
});

//  Server
const PORT = process.env.PORT || 5000;

server.listen(PORT, "0.0.0.0", () => {
    console.log(`🚀 Jay Tech Server running on port ${PORT}`)
    console.log(`🌐 Environment: ${process.env.NODE_ENV || "development"}`);
});