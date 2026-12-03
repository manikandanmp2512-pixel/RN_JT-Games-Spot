const jwt = require("jsonwebtoken");
const { randomUUID } = require("crypto");

const BOARD = 320;
const R = 8;
const STRIKER_R = 12;
const POCKET_R = 19;
const FRICTION = 0.986;
const RESTITUTION = 0.92;
const MAX_POWER = 100;
const TURN_MS = 30000;
const STEP_MS = 16;
const MAX_STEPS = 900;

const pockets = [
  { x: 17, y: 17 }, { x: 303, y: 17 },
  { x: 17, y: 303 }, { x: 303, y: 303 },
];

function initialCoins() {
  const coins = [{ id: 1, color: "queen", x: 160, y: 160, vx: 0, vy: 0, pocketed: false }];
  let id = 2;
  const coords = [];
  for (let i = 0; i < 6; i++) {
    const a = Math.PI * 2 * i / 6;
    coords.push([160 + Math.cos(a) * 19, 160 + Math.sin(a) * 19]);
  }
  for (let i = 0; i < 12; i++) {
    const a = Math.PI * 2 * i / 12;
    coords.push([160 + Math.cos(a) * 37, 160 + Math.sin(a) * 37]);
  }
  coords.forEach(([x, y], i) => coins.push({
    id: id++, color: i % 2 === 0 ? "white" : "black",
    x, y, vx: 0, vy: 0, pocketed: false,
  }));
  return coins;
}

function publicState(game) {
  return {
    roomId: game.roomId,
    players: game.players.map(p => ({
      userId: p.userId, name: p.name, side: p.side, connected: p.connected,
    })),
    coins: game.coins.map(({ id, color, x, y, pocketed }) => ({ id, color, x, y, pocketed })),
    striker: { ...game.striker },
    scores: { ...game.scores },
    currentTurn: game.currentTurn,
    status: game.status,
    winner: game.winner || null,
    turnEndsAt: game.turnEndsAt,
    lastShot: game.lastShot || null,
  };
}

function resolveShot(game, angle, power, strikerX) {
  const startPocketed = new Set(game.coins.filter(c => c.pocketed).map(c => c.id));
  const striker = { ...game.striker, x: Math.max(55, Math.min(265, Number(strikerX) || 160)), vx: Math.cos(angle) * (power * 0.105), vy: Math.sin(angle) * (power * 0.105), pocketed: false };
  const bodies = [...game.coins.filter(c => !c.pocketed), striker];
  const coinBodies = bodies.filter(b => b !== striker);
  for (let step = 0; step < MAX_STEPS; step++) {
    for (const b of bodies) {
      if (b.pocketed) continue;
      b.x += b.vx; b.y += b.vy;
      b.vx *= FRICTION; b.vy *= FRICTION;
      if (b.x < 27) { b.x = 27; b.vx = Math.abs(b.vx) * RESTITUTION; }
      if (b.x > 293) { b.x = 293; b.vx = -Math.abs(b.vx) * RESTITUTION; }
      if (b.y < 27) { b.y = 27; b.vy = Math.abs(b.vy) * RESTITUTION; }
      if (b.y > 293) { b.y = 293; b.vy = -Math.abs(b.vy) * RESTITUTION; }
      if (pockets.some(p => Math.hypot(b.x - p.x, b.y - p.y) < POCKET_R)) {
        b.pocketed = true; b.vx = 0; b.vy = 0;
      }
    }
    const active = bodies.filter(b => !b.pocketed);
    for (let i = 0; i < active.length; i++) {
      for (let j = i + 1; j < active.length; j++) {
        const a = active[i], b = active[j];
        const dx = b.x - a.x, dy = b.y - a.y;
        const d = Math.hypot(dx, dy) || 0.001;
        const minD = (a === striker ? STRIKER_R : R) + (b === striker ? STRIKER_R : R);
        if (d >= minD) continue;
        const nx = dx / d, ny = dy / d;
        const overlap = minD - d;
        a.x -= nx * overlap / 2; a.y -= ny * overlap / 2;
        b.x += nx * overlap / 2; b.y += ny * overlap / 2;
        const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (rel < 0) {
          const impulse = -(1 + RESTITUTION) * rel / 2;
          a.vx -= impulse * nx; a.vy -= impulse * ny;
          b.vx += impulse * nx; b.vy += impulse * ny;
        }
      }
    }
    if (active.every(b => Math.hypot(b.vx, b.vy) < 0.055)) break;
  }
  game.coins.forEach(c => {
    const b = coinBodies.find(x => x.id === c.id);
    if (b) Object.assign(c, { x: b.x, y: b.y, pocketed: b.pocketed });
  });
  const newlyPocketed = game.coins.filter(c => c.pocketed && !startPocketed.has(c.id));
  const side = game.currentTurn;
  const ownPotted = newlyPocketed.filter(c => c.color === side);
  const queenPotted = newlyPocketed.some(c => c.color === "queen");
  // Simple score model: own coin = 1, queen = 3. Queen is awarded to the player who pocketed it.
  game.scores[side] += ownPotted.length + (queenPotted ? 3 : 0);
  game.striker = { x: 160, y: 285 };
  const remainingWhite = game.coins.some(c => c.color === "white" && !c.pocketed);
  const remainingBlack = game.coins.some(c => c.color === "black" && !c.pocketed);
  if (!remainingWhite || !remainingBlack) {
    game.status = "finished";
    game.winner = game.scores.white === game.scores.black ? side :
      (game.scores.white > game.scores.black ? "white" : "black");
  } else if (ownPotted.length === 0) {
    game.currentTurn = side === "white" ? "black" : "white";
  }
  game.turnEndsAt = Date.now() + TURN_MS;
  game.lastShot = { pocketed: newlyPocketed.map(c => ({ id: c.id, color: c.color })), at: Date.now() };
  return newlyPocketed;
}

module.exports = function setupCarromSocket(io) {
  const waiting = [];
  const games = new Map();
  const socketRooms = new Map();
  const userSockets = new Map();

  function getUser(socket) {
    const token = socket.handshake.auth && socket.handshake.auth.token;
    if (!token) throw new Error("Authentication token missing");
    const decoded = jwt.verify(token, process.env.JWT_SECRET || process.env.JWT_SECRET_KEY);
    const userId = String(decoded.id || decoded.userId || decoded._id || "");
    if (!userId) throw new Error("Invalid token payload");
    return { userId, name: decoded.fname || decoded.name || decoded.username || "Player" };
  }
  function emitState(game) {
    const state = publicState(game);
    game.players.forEach(p => {
      const s = userSockets.get(p.userId);
      if (s && s.connected) s.emit("carrom:state", state);
    });
  }
  function removeFromQueue(userId) {
    const i = waiting.findIndex(p => p.userId === userId);
    if (i >= 0) waiting.splice(i, 1);
  }
  function startGame(a, b) {
    const roomId = randomUUID();
    const first = Math.random() < 0.5 ? a : b;
    const game = {
      roomId,
      players: [
        { ...a, side: "white", connected: true },
        { ...b, side: "black", connected: true },
      ],
      coins: initialCoins(),
      striker: { x: 160, y: 285 },
      scores: { white: 0, black: 0 },
      currentTurn: first.userId === a.userId ? "white" : "black",
      status: "playing",
      turnEndsAt: Date.now() + TURN_MS,
      busy: false,
    };
    games.set(roomId, game);
    [a, b].forEach(p => {
      const s = userSockets.get(p.userId);
      if (s) {
        socketRooms.set(s.id, roomId);
        s.emit("carrom:match:found", {
          roomId, you: p.userId,
          opponent: game.players.find(x => x.userId !== p.userId),
          state: publicState(game),
        });
      }
    });
    return game;
  }

  io.on("connection", socket => {
    let identity;
    try { identity = getUser(socket); }
    catch (e) { socket.emit("carrom:error", { message: e.message }); socket.disconnect(true); return; }
    const old = userSockets.get(identity.userId);
    if (old && old.id !== socket.id) old.disconnect(true);
    userSockets.set(identity.userId, socket);
    socket.emit("carrom:connected", { userId: identity.userId });

    socket.on("carrom:queue:join", () => {
      removeFromQueue(identity.userId);
      const roomId = socketRooms.get(socket.id);
      if (roomId && games.has(roomId)) {
        emitState(games.get(roomId));
        return;
      }
      const opponentIndex = waiting.findIndex(p => p.userId !== identity.userId);
      if (opponentIndex >= 0) {
        const opponent = waiting.splice(opponentIndex, 1)[0];
        startGame(opponent, identity);
      } else {
        waiting.push(identity);
        socket.emit("carrom:queue:waiting");
      }
    });

    socket.on("carrom:shot", payload => {
      const roomId = socketRooms.get(socket.id);
      const game = roomId && games.get(roomId);
      if (!game || game.status !== "playing") return;
      const player = game.players.find(p => p.userId === identity.userId);
      if (!player || player.side !== game.currentTurn) {
        socket.emit("carrom:error", { message: "It is not your turn." }); return;
      }
      if (game.busy) return;
      const angle = Number(payload && payload.angle);
      const power = Number(payload && payload.power);
      const strikerX = Number(payload && payload.strikerX);
      if (!Number.isFinite(angle) || !Number.isFinite(power) || power < 5 || power > MAX_POWER || !Number.isFinite(strikerX)) {
        socket.emit("carrom:error", { message: "Invalid shot." }); return;
      }
      game.busy = true;
      game.players.forEach(p => {
        const s = userSockets.get(p.userId);
        if (s) s.emit("carrom:shot:start", { by: p.userId, angle, power });
      });
      setTimeout(() => {
        try {
          resolveShot(game, angle, power, strikerX);
          game.busy = false;
          emitState(game);
        } catch (e) {
          game.busy = false;
          socket.emit("carrom:error", { message: "Shot calculation failed." });
        }
      }, 850);
    });

    socket.on("carrom:leave", () => {
      const roomId = socketRooms.get(socket.id);
      const game = roomId && games.get(roomId);
      if (game && game.status === "playing") {
        game.status = "finished";
        game.winner = game.players.find(p => p.userId !== identity.userId)?.side;
        emitState(game);
      }
      removeFromQueue(identity.userId);
      socketRooms.delete(socket.id);
    });

    socket.on("disconnect", () => {
      if (userSockets.get(identity.userId)?.id === socket.id) userSockets.delete(identity.userId);
      removeFromQueue(identity.userId);
      const roomId = socketRooms.get(socket.id);
      const game = roomId && games.get(roomId);
      if (game) {
        const p = game.players.find(x => x.userId === identity.userId);
        if (p) p.connected = false;
        emitState(game);
      }
      socketRooms.delete(socket.id);
    });
  });
};
