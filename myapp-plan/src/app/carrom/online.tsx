import React, { useEffect, useRef, useState } from "react";
import { View, Text, StyleSheet, SafeAreaView, Pressable, ActivityIndicator } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { router } from "expo-router";
import { Socket } from "socket.io-client";
import { connectCarromSocket, disconnectCarromSocket } from "@/services/carromSocket";
import CarromBoard from "@/components/carrom/CarromBoard";
import { createInitialState, CarromState, clamp } from "@/components/carrom/CarromGameEngine";

type Side = "white" | "black";
type PlayerInfo = { userId: string; name: string; side: Side; connected: boolean };
type ServerState = CarromState & { roomId: string; players: PlayerInfo[]; turnEndsAt: number };

export default function OnlineCarromScreen() {
  const [phase, setPhase] = useState<"connecting" | "searching" | "playing" | "finished">("connecting");
  const [game, setGame] = useState<ServerState | null>(null);
  const [myId, setMyId] = useState("");
  const [angle, setAngle] = useState(-Math.PI / 2);
  const [power, setPower] = useState(45);
  const [strikerX, setStrikerX] = useState(160);
  const [message, setMessage] = useState("Connecting...");
  const socketRef = useRef<Socket | null>(null);
  const gameRef = useRef<ServerState | null>(null);

  useEffect(() => { gameRef.current = game; }, [game]);

  useEffect(() => {
    let alive = true;
    let s: Socket | null = null;
    const boot = async () => {
      try {
        const token = await AsyncStorage.getItem("token");
        if (!token) { setMessage("Please sign in again."); setPhase("connecting"); return; }
        s = connectCarromSocket(token);
        socketRef.current = s;
        s.on("connect", () => {
          if (!alive) return;
          setPhase("searching"); setMessage("Finding opponent...");
          s?.emit("carrom:queue:join");
        });
        s.on("carrom:queue:waiting", () => { if (alive) { setPhase("searching"); setMessage("Waiting for another player..."); } });
        s.on("carrom:match:found", (data) => {
          if (!alive) return;
          setMyId(data.you);
          setGame(data.state);
          setStrikerX(data.state.striker?.x ?? 160);
          setPhase(data.state.status === "finished" ? "finished" : "playing");
          setMessage("Match found!");
        });
        s.on("carrom:state", (state: ServerState) => {
          if (!alive) return;
          setGame(state);
          setStrikerX(state.striker?.x ?? 160);
          setPhase(state.status === "finished" ? "finished" : "playing");
          if (state.status === "finished") setMessage(`Winner: ${String(state.winner || "").toUpperCase()}`);
        });
        s.on("carrom:shot:start", () => setMessage("Shot in progress..."));
        s.on("carrom:error", (e) => setMessage(e?.message || "Game error"));
        s.on("connect_error", () => setMessage("Connection failed. Check your server."));
      } catch (e: any) { setMessage(e?.message || "Unable to connect."); }
    };
    boot();
    return () => {
      alive = false;
      s?.emit("carrom:leave");
      disconnectCarromSocket();
    };
  }, []);

  const myPlayer = game?.players?.find(p => p.userId === myId);
  const opponent = game?.players?.find(p => p.userId !== myId);
  const mySide = myPlayer?.side;
  const isMyTurn = !!game && game.currentTurn === mySide && game.status === "playing";
  const shoot = () => {
    if (!isMyTurn || !socketRef.current || !game) return;
    socketRef.current.emit("carrom:shot", { angle, power, strikerX });
  };
  const backToQueue = () => {
    setGame(null); setPhase("searching"); setMessage("Finding opponent...");
    socketRef.current?.emit("carrom:queue:join");
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()}><Text style={styles.back}>‹ Back</Text></Pressable>
        <Text style={styles.brand}>JAY TECH  •  CARROM</Text>
        <View style={{ width: 48 }} />
      </View>
      <View style={styles.players}>
        <View style={styles.player}>
          <Text style={styles.avatar}>◉</Text>
          <Text style={styles.name}>{myPlayer?.name || "YOU"}</Text>
          <Text style={styles.side}>{mySide ? mySide.toUpperCase() : "PLAYER"}</Text>
          <Text style={styles.score}>{mySide ? game?.scores?.[mySide] ?? 0 : 0}</Text>
        </View>
        <Text style={styles.vs}>VS</Text>
        <View style={styles.player}>
          <Text style={styles.avatar}>◉</Text>
          <Text style={styles.name}>{opponent?.name || "OPPONENT"}</Text>
          <Text style={styles.side}>{opponent?.side ? opponent.side.toUpperCase() : "WAITING"}</Text>
          <Text style={styles.score}>{opponent?.side ? game?.scores?.[opponent.side] ?? 0 : 0}</Text>
        </View>
      </View>

      {phase !== "playing" && phase !== "finished" && (
        <View style={styles.status}>
          <ActivityIndicator color="#ffd36c" />
          <Text style={styles.statusText}>{message}</Text>
        </View>
      )}

      {game && (
        <>
          <View style={styles.turnBanner}>
            <Text style={styles.turnText}>
              {game.status === "finished" ? `GAME FINISHED • ${String(game.winner || "").toUpperCase()} WINS` :
                `${game.currentTurn.toUpperCase()} PLAYER'S TURN`}
            </Text>
          </View>
          <CarromBoard
            coins={game.coins}
            striker={{ x: strikerX, y: 285 }}
            angle={angle}
            power={power}
            onStrikerMove={setStrikerX}
            onAimChange={(a, p) => { setAngle(a); setPower(p); }}
            disabled={!isMyTurn}
          />
          <View style={styles.controls}>
            <Text style={styles.power}>POWER  {Math.round(power)}%</Text>
            <View style={styles.powerTrack}><View style={[styles.powerFill, { width: `${power}%` }]} /></View>
            <Pressable style={[styles.shoot, !isMyTurn && styles.shootDisabled]} onPress={shoot} disabled={!isMyTurn}>
              <Text style={styles.shootText}>{isMyTurn ? "SHOOT" : "WAIT FOR TURN"}</Text>
            </Pressable>
          </View>
        </>
      )}

      {phase === "finished" && (
        <Pressable style={styles.playAgain} onPress={backToQueue}><Text style={styles.shootText}>PLAY AGAIN</Text></Pressable>
      )}
      <Text style={styles.footer}>{message}</Text>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#4a160f", paddingHorizontal: 14 },
  header: { height: 48, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  back: { color: "#ffe0a0", fontSize: 16, fontWeight: "700" },
  brand: { color: "#ffca66", fontWeight: "900", letterSpacing: 1.2, fontSize: 13 },
  players: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 12 },
  player: { width: "40%", alignItems: "center", backgroundColor: "#35100d", borderRadius: 12, padding: 9 },
  avatar: { color: "#fff0d1", fontSize: 25 },
  name: { color: "#fff", fontWeight: "800", fontSize: 12 },
  side: { color: "#e5bd7b", fontSize: 10, fontWeight: "800" },
  score: { color: "#fff", fontSize: 22, fontWeight: "900" },
  vs: { color: "#ffc65c", fontWeight: "900" },
  status: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 12, padding: 18 },
  statusText: { color: "#fff1d5", fontWeight: "700" },
  turnBanner: { alignSelf: "center", backgroundColor: "#30100c", paddingHorizontal: 18, paddingVertical: 8, borderRadius: 20, marginBottom: 12 },
  turnText: { color: "#ffcf73", fontSize: 12, fontWeight: "900" },
  controls: { paddingTop: 18, alignItems: "center" },
  power: { color: "#ffe4b0", fontWeight: "800", marginBottom: 7 },
  powerTrack: { width: "80%", height: 7, borderRadius: 9, backgroundColor: "#28100d", overflow: "hidden" },
  powerFill: { height: 7, backgroundColor: "#f4bd57" },
  shoot: { marginTop: 18, width: "75%", padding: 15, alignItems: "center", borderRadius: 10, backgroundColor: "#20b842" },
  shootDisabled: { backgroundColor: "#66513d" },
  shootText: { color: "#fff", fontWeight: "900", letterSpacing: 1 },
  playAgain: { alignSelf: "center", marginTop: 12, padding: 15, backgroundColor: "#20b842", borderRadius: 10, width: "75%", alignItems: "center" },
  footer: { color: "#e9cba2", textAlign: "center", marginTop: "auto", paddingVertical: 10, fontSize: 11 },
});
