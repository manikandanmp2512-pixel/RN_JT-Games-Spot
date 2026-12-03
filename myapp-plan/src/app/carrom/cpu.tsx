import { router } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, SafeAreaView, ScrollView, StatusBar, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import CarromBoard from "../../components/carrom/CarromBoard";
import CarromControls from "../../components/carrom/CarromControls";
import {
  BOARD_SIZE,
  clamp,
  COIN_RADIUS,
  createInitialState,
  getPocketPositions,
  POCKET_RADIUS,
  STRIKER_RADIUS,
} from "../../components/carrom/CarromGameEngine";

import type {
  Coin,
  Striker,
} from "../../components/carrom/CarromGameEngine";

type Turn = "YOU" | "CPU";
const YOU_LINE = BOARD_SIZE - 35;
const CPU_LINE = 35;
const FRICTION = 0.986;
const RAIL_BOUNCE = 0.78;
const MIN_SPEED = 0.12;

export default function CarromCPU() {
  const initial = createInitialState();
  const [coins, setCoins] = useState<Coin[]>(initial.coins);
  const [striker, setStriker] = useState({ x: BOARD_SIZE / 2, y: YOU_LINE });
  const [strikerX, setStrikerX] = useState(50);
  const [angle, setAngle] = useState(0);
  const [power, setPower] = useState(55);
  const [youScore, setYouScore] = useState(0);
  const [cpuScore, setCpuScore] = useState(0);
  const [turn, setTurn] = useState<Turn>("YOU");
  const [moving, setMoving] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [gameOver, setGameOver] = useState(false);
  const [message, setMessage] = useState("Drag to aim");
  const coinsRef = useRef(coins);
  const strikerRef = useRef<Striker>(striker);
  const strikerVelocity = useRef<Striker>({ x: 0, y: 0 });
  const velocities = useRef<Record<number, Striker>>({});
  const movingRef = useRef(false);
  const gameOverRef = useRef(false);
  const turnRef = useRef<Turn>("YOU");
  const shotOwner = useRef<Turn>("YOU");
  const points = useRef(0);
  const pocketed = useRef(false);
  const cpuTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const publish = (next: Coin[]) => { coinsRef.current = next; setCoins(next); };
  const setTurnSafe = (next: Turn) => { turnRef.current = next; setTurn(next); };
  const setPosition = (percent: number) => {
    const p = clamp(percent, 12, 88);
    setStrikerX(p);
    const x = (p / 100) * BOARD_SIZE;
    if (!movingRef.current && turnRef.current === "YOU") {
      strikerRef.current = { x, y: YOU_LINE };
      setStriker({ ...strikerRef.current });
    }
  };

  const startShot = useCallback((owner: Turn, shotAngle: number, shotPower: number, x: number) => {
    if (movingRef.current || gameOverRef.current) return;
    shotOwner.current = owner;
    points.current = 0;
    pocketed.current = false;
    velocities.current = {};
    const y = owner === "YOU" ? YOU_LINE : CPU_LINE;
    strikerRef.current = { x: clamp(x, 35, BOARD_SIZE - 35), y };
    const rad = shotAngle * Math.PI / 180;
    const speed = 2.5 + clamp(shotPower, 10, 100) * 0.115;
    strikerVelocity.current = { x: Math.sin(rad) * speed, y: -Math.cos(rad) * speed };
    movingRef.current = true;
    setMoving(true);
    setStriker({ ...strikerRef.current });
  }, []);

  const finishShot = useCallback(() => {
    const scored = points.current;
    if (scored > 0) {
      if (shotOwner.current === "YOU") setYouScore(v => v + scored);
      else setCpuScore(v => v + scored);
      setMessage(`Pocketed! +${scored}`);
    } else {
      setMessage("No coin pocketed");
    }
    points.current = 0;
    if (!coinsRef.current.some(c => !c.pocketed)) {
      gameOverRef.current = true;
      setGameOver(true);
      return;
    }
    const next = pocketed.current ? shotOwner.current : shotOwner.current === "YOU" ? "CPU" : "YOU";
    pocketed.current = false;
    setTurnSafe(next);
    const x = next === "YOU" ? (strikerX / 100) * BOARD_SIZE : BOARD_SIZE / 2;
    strikerRef.current = { x, y: next === "YOU" ? YOU_LINE : CPU_LINE };
    setStriker({ ...strikerRef.current });
  }, [strikerX]);

  useEffect(() => {
    if (!moving) return;
    let quietFrames = 0;
    const timer = setInterval(() => {
      const next = coinsRef.current.map(c => ({ ...c }));
      const holes = getPocketPositions();
      let active = false;

      for (const c of next) {
        if (c.pocketed) continue;
        const v = velocities.current[c.id] || { x: 0, y: 0 };
        c.x += v.x; c.y += v.y;
        if (holes.some(h => Math.hypot(c.x - h.x, c.y - h.y) < POCKET_RADIUS)) {
          c.pocketed = true;
          velocities.current[c.id] = { x: 0, y: 0 };
          points.current += c.color === "queen" ? 3 : 1;
          pocketed.current = true;
          continue;
        }
        if (c.x < 12 || c.x > BOARD_SIZE - 12) { c.x = clamp(c.x, 12, BOARD_SIZE - 12); v.x *= -RAIL_BOUNCE; }
        if (c.y < 12 || c.y > BOARD_SIZE - 12) { c.y = clamp(c.y, 12, BOARD_SIZE - 12); v.y *= -RAIL_BOUNCE; }
        v.x *= FRICTION; v.y *= FRICTION;
        if (Math.hypot(v.x, v.y) < MIN_SPEED) v.x = v.y = 0;
        else active = true;
        velocities.current[c.id] = v;
      }

      for (let i = 0; i < next.length; i++) {
        const a = next[i];
        if (a.pocketed) continue;
        for (let j = i + 1; j < next.length; j++) {
          const b = next[j];
          if (b.pocketed) continue;
          const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
          if (d < 0.01 || d >= COIN_RADIUS * 2) continue;
          const nx = dx / d, ny = dy / d, overlap = (COIN_RADIUS * 2 - d) / 2;
          a.x -= nx * overlap; a.y -= ny * overlap; b.x += nx * overlap; b.y += ny * overlap;
          const va = velocities.current[a.id] || { x: 0, y: 0 };
          const vb = velocities.current[b.id] || { x: 0, y: 0 };
          const rel = (va.x - vb.x) * nx + (va.y - vb.y) * ny;
          if (rel > 0) {
            const impulse = rel * 0.86;
            va.x -= impulse * nx; va.y -= impulse * ny;
            vb.x += impulse * nx; vb.y += impulse * ny;
            velocities.current[a.id] = va; velocities.current[b.id] = vb;
          }
        }
      }

      const s = strikerRef.current, sv = strikerVelocity.current;
      s.x += sv.x; s.y += sv.y;
      if (s.x < STRIKER_RADIUS || s.x > BOARD_SIZE - STRIKER_RADIUS) { s.x = clamp(s.x, STRIKER_RADIUS, BOARD_SIZE - STRIKER_RADIUS); sv.x *= -RAIL_BOUNCE; }
      if (s.y < STRIKER_RADIUS || s.y > BOARD_SIZE - STRIKER_RADIUS) { s.y = clamp(s.y, STRIKER_RADIUS, BOARD_SIZE - STRIKER_RADIUS); sv.y *= -RAIL_BOUNCE; }
      sv.x *= FRICTION; sv.y *= FRICTION;
      if (Math.hypot(sv.x, sv.y) < MIN_SPEED) sv.x = sv.y = 0;
      else active = true;

      for (const c of next) {
        if (c.pocketed) continue;
        const dx = c.x - s.x, dy = c.y - s.y, d = Math.hypot(dx, dy);
        const min = COIN_RADIUS + STRIKER_RADIUS;
        if (d < 0.01 || d >= min) continue;
        const nx = dx / d, ny = dy / d;
        const impact = Math.max(1.4, Math.abs(sv.x * nx + sv.y * ny) * 1.45);
        const v = velocities.current[c.id] || { x: 0, y: 0 };
        v.x += nx * impact; v.y += ny * impact;
        velocities.current[c.id] = v;
        c.x = s.x + nx * (min + 0.3); c.y = s.y + ny * (min + 0.3);
        sv.x *= -0.1; sv.y *= -0.1;
        active = true;
      }

      publish(next);
      setStriker({ x: s.x, y: s.y });
      quietFrames = active ? 0 : quietFrames + 1;
      if (quietFrames > 12) {
        clearInterval(timer);
        movingRef.current = false;
        strikerVelocity.current = { x: 0, y: 0 };
        setMoving(false);
        finishShot();
      }
    }, 16);
    return () => clearInterval(timer);
  }, [moving, finishShot]);

  useEffect(() => {
    if (turn !== "CPU" || moving || gameOver) return;
    setThinking(true);
    setMessage("Opponent is aiming...");
    cpuTimer.current = setTimeout(() => {
      const targets = coinsRef.current.filter(c => !c.pocketed && c.color !== "white");
      const list = targets.length ? targets : coinsRef.current.filter(c => !c.pocketed);
      if (!list.length) { setThinking(false); return; }
      const target = list.reduce((best, c) => Math.hypot(c.x - BOARD_SIZE / 2, c.y - CPU_LINE) < Math.hypot(best.x - BOARD_SIZE / 2, best.y - CPU_LINE) ? c : best, list[0]);
      const nearestPocket = getPocketPositions().reduce((best, p) => Math.hypot(target.x - p.x, target.y - p.y) < Math.hypot(target.x - best.x, target.y - best.y) ? p : best);
      const dir = Math.atan2(nearestPocket.x - target.x, -(nearestPocket.y - target.y));
      const hitX = target.x - Math.sin(dir) * (COIN_RADIUS + STRIKER_RADIUS + 2);
      const hitY = target.y + Math.cos(dir) * (COIN_RADIUS + STRIKER_RADIUS + 2);
      const sx = clamp(hitX, 35, BOARD_SIZE - 35);
      const a = Math.atan2(hitX - sx, -(hitY - CPU_LINE)) * 180 / Math.PI;
      setThinking(false);
      startShot("CPU", clamp(a, -55, 55), 62, sx);
    }, 1100);
    return () => { if (cpuTimer.current) clearTimeout(cpuTimer.current); };
  }, [turn, moving, gameOver, startShot]);

  useEffect(() => {
    if (!gameOver) return;
    const result = youScore > cpuScore ? "You win!" : cpuScore > youScore ? "CPU wins!" : "It's a draw!";
    Alert.alert("Match complete", `${result}\nYou: ${youScore}   CPU: ${cpuScore}`, [
      { text: "Play again", onPress: resetGame },
      { text: "Exit", onPress: () => router.replace("/carrom") },
    ]);
  }, [gameOver, youScore, cpuScore]);

  function resetGame() {
    if (cpuTimer.current) clearTimeout(cpuTimer.current);
    const fresh = createInitialState();
    publish(fresh.coins);
    velocities.current = {};
    strikerVelocity.current = { x: 0, y: 0 };
    strikerRef.current = { x: BOARD_SIZE / 2, y: YOU_LINE };
    setStriker({ ...strikerRef.current });
    setStrikerX(50); setAngle(0); setPower(55);
    setYouScore(0); setCpuScore(0);
    points.current = 0; pocketed.current = false;
    movingRef.current = false; gameOverRef.current = false;
    setMoving(false); setThinking(false); setGameOver(false);
    setTurnSafe("YOU"); setMessage("Drag to aim");
  }

  const locked = turn !== "YOU" || moving || thinking || gameOver;
  const remaining = coins.filter(c => !c.pocketed).length;

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="light-content" backgroundColor="#4A100D" />
      <View style={styles.page}>
        <View style={styles.topBar}>
          <TouchableOpacity onPress={() => router.back()} style={styles.back}><Text style={styles.backText}>‹</Text></TouchableOpacity>
          <View style={styles.logo}><Text style={styles.logoText}>CARROM</Text><Text style={styles.logoSub}>JAY TECH ARENA</Text></View>
          <View style={styles.playNow}><Text style={styles.playNowText}>PLAY NOW</Text></View>
        </View>
        <View style={styles.players}>
          <View style={styles.player}>
            <View style={styles.avatar}><Text style={styles.avatarText}>👤</Text></View>
            <Text style={styles.playerName}>YOU</Text>
            <Text style={styles.score}>{youScore}</Text>
          </View>
          <View style={styles.middle}><Text style={styles.vs}>•</Text><Text style={styles.turn}>{moving ? "PLAYING" : thinking ? "CPU TURN" : "VS"}</Text></View>
          <View style={styles.player}>
            <View style={styles.avatar}><Text style={styles.avatarText}>🤖</Text></View>
            <Text style={styles.playerName}>OPPONENT</Text>
            <Text style={styles.score}>{cpuScore}</Text>
          </View>
        </View>
        <View style={styles.boardArea}>
          <CarromBoard coins={coins} striker={striker} angle={angle} power={power} disabled={locked} />
        </View>
        <View style={styles.hint}><Text style={styles.hintText}>{moving ? "COINS IN MOTION" : thinking ? "OPPONENT IS PLAYING..." : message}</Text><Text style={styles.left}>{remaining} LEFT</Text></View>
        <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          <CarromControls
            angle={angle} power={power} strikerX={strikerX}
            onAngleChange={setAngle} onPowerChange={setPower} onStrikerChange={setPosition}
            onShoot={() => { if (!locked) { setMessage("Striker released!"); startShot("YOU", angle, power, (strikerX / 100) * BOARD_SIZE); } }}
            disabled={locked}
          />
          <View style={styles.footerRow}>
            <Text style={styles.footerText}>POCKETED {coins.length - remaining}/{coins.length}</Text>
            <TouchableOpacity onPress={resetGame} style={styles.reset}><Text style={styles.resetText}>RESET ↻</Text></TouchableOpacity>
          </View>
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#4A100D" },
  page: { flex: 1, backgroundColor: "#4A100D", paddingHorizontal: 13 },
  topBar: { height: 48, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  back: { width: 28, height: 30, justifyContent: "center" },
  backText: { color: "#F9D9B0", fontSize: 31, lineHeight: 34 },
  logo: { flex: 1, alignItems: "flex-start", marginLeft: 4 },
  logoText: { color: "#FFE3BC", fontSize: 16, fontWeight: "900", fontStyle: "italic", letterSpacing: 1.2 },
  logoSub: { color: "#D6A47C", fontSize: 7, fontWeight: "900", letterSpacing: 1.3 },
  playNow: { backgroundColor: "#22D447", paddingHorizontal: 13, paddingVertical: 6, borderRadius: 5, borderWidth: 1, borderColor: "#7AFF8D" },
  playNowText: { color: "#06340D", fontSize: 9, fontWeight: "900" },
  players: { height: 78, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  player: { width: "39%", alignItems: "center", flexDirection: "row", gap: 6 },
  avatar: { width: 32, height: 32, borderRadius: 7, backgroundColor: "#1264A9", alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "#74B8F2" },
  avatarText: { fontSize: 17 },
  playerName: { color: "#F5D7B7", fontSize: 8, fontWeight: "900" },
  score: { color: "#FFF1DC", fontSize: 15, fontWeight: "900" },
  middle: { width: "20%", alignItems: "center" },
  vs: { color: "#EFC89D", fontSize: 18, fontWeight: "900" },
  turn: { color: "#D7AD8B", fontSize: 7, fontWeight: "900" },
  boardArea: { alignItems: "center", justifyContent: "center", paddingVertical: 2 },
  hint: { height: 28, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 3 },
  hintText: { color: "#F3D6B6", fontSize: 9, fontWeight: "900", letterSpacing: 0.8 },
  left: { color: "#F4C27D", fontSize: 9, fontWeight: "900" },
  scroll: { flex: 1 },
  scrollContent: { paddingBottom: 14 },
  footerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 9 },
  footerText: { color: "#EBC8A5", fontSize: 9, fontWeight: "900" },
  reset: { backgroundColor: "#7C3021", borderRadius: 8, paddingHorizontal: 14, paddingVertical: 8, borderWidth: 1, borderColor: "#C57D50" },
  resetText: { color: "#FFE5C2", fontSize: 9, fontWeight: "900" },
});
