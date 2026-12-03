import { io, Socket } from "socket.io-client";

// const SOCKET_URL =
//   process.env.EXPO_PUBLIC_SOCKET_URL ||
//   process.env.EXPO_PUBLIC_API_URL ||
//   "http://192.168.31.214:5000";

const SOCKET_URL = (
  process.env.EXPO_PUBLIC_SOCKET_URL?.trim() ||
  "https://jaytech-backend-4.onrender.com"
).replace(/\/+$/, "");

let socket: Socket | null = null;
let activeToken: string | null = null;

export function connectCarromSocket(token: string): Socket {
  if (!token?.trim()) throw new Error("Login token is missing. Please sign in again.");
  if (socket && activeToken === token) {
    if (!socket.connected && !socket.active) socket.connect();
    return socket;
  }
  if (socket) {
    socket.removeAllListeners();
    socket.disconnect();
    socket = null;
  }
  activeToken = token;
  socket = io(SOCKET_URL, {
    path: "/socket.io",
    transports: ["websocket"],
    autoConnect: false,
    auth: { token },
    reconnection: true,
    reconnectionAttempts: 10,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000,
    timeout: 20000,
  });
  socket.connect();
  return socket;
}

export function getCarromSocket() { return socket; }
export function disconnectCarromSocket() {
  if (socket) {
    socket.removeAllListeners();
    socket.disconnect();
    socket = null;
  }
  activeToken = null;
}
