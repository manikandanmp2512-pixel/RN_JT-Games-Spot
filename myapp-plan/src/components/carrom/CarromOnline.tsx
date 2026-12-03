import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  PanResponder,
  SafeAreaView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from "react-native";

type CoinColor = "queen" | "white" | "black";
type Coin = {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: CoinColor;
  pocketed: boolean;
};

const RAIL_MIN = 7;
const RAIL_MAX = 93;
const COIN_RADIUS = 2.25;
const STRIKER_RADIUS = 3.15;
const POCKET_RADIUS = 6.2;
const FRICTION = 0.985;
const STOP_SPEED = 0.045;

const createCoins = (): Coin[] => {
  const layout: Array<[number, number, CoinColor]> = [
    [50, 50, "queen"],
    [45.5, 50, "white"], [54.5, 50, "black"],
    [50, 45.5, "black"], [50, 54.5, "white"],
    [45.5, 45.5, "black"], [54.5, 45.5, "white"],
    [45.5, 54.5, "white"], [54.5, 54.5, "black"],
    [41, 50, "black"], [59, 50, "white"],
    [50, 41, "white"], [50, 59, "black"],
    [41, 45.5, "white"], [59, 45.5, "black"],
    [41, 54.5, "black"], [59, 54.5, "white"],
  ];

  return layout.map(([x, y, color], index) => ({
    id: index + 1, x, y, vx: 0, vy: 0, color, pocketed: false,
  }));
};

const POCKETS = [
  [5, 5], [95, 5], [5, 95], [95, 95],
] as const;

export default function CarromOnline() {
  const params = useLocalSearchParams();
  const mode = String(params.modes || "rapid");
  const { width: windowWidth } = useWindowDimensions();

  const [coins, setCoins] = useState<Coin[]>(createCoins);
  const [strikerX, setStrikerX] = useState(50);
  const [angle, setAngle] = useState(0);
  const [power, setPower] = useState(55);
  const [turn, setTurn] = useState<"you" | "rival">("you");
  const [seconds, setSeconds] = useState(60);
  const [shots, setShots] = useState(0);
  const [status, setStatus] = useState("DRAG THE STRIKER • AIM • SHOOT");
  const [isMoving, setIsMoving] = useState(false);
  const [winner, setWinner] = useState<string | null>(null);
  const [boardAreaHeight, setBoardAreaHeight] = useState(0);

  const coinsRef = useRef<Coin[]>(coins);
  const strikerXRef = useRef(strikerX);
  const angleRef = useRef(angle);
  const powerRef = useRef(power);
  const movingRef = useRef(false);
  const turnRef = useRef<"you" | "rival">("you");
  const startDragX = useRef(50);
  const shotRef = useRef({ x: 50, y: 87, vx: 0, vy: 0 });

  useEffect(() => { coinsRef.current = coins; }, [coins]);
  useEffect(() => { strikerXRef.current = strikerX; }, [strikerX]);
  useEffect(() => { angleRef.current = angle; }, [angle]);
  useEffect(() => { powerRef.current = power; }, [power]);
  useEffect(() => { turnRef.current = turn; }, [turn]);

  // Board size is calculated from the actual space left after header and controls.
  // This avoids a fixed-size board pushing controls off smaller phone screens.
  const boardSize = Math.max(
    190,
    Math.min(windowWidth - 28, boardAreaHeight > 0 ? boardAreaHeight - 12 : windowWidth - 28, 520)
  );

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () =>
        turnRef.current === "you" && !movingRef.current,
      onMoveShouldSetPanResponder: () =>
        turnRef.current === "you" && !movingRef.current,
      onPanResponderGrant: () => {
        startDragX.current = strikerXRef.current;
      },
      onPanResponderMove: (_, gesture) => {
        if (movingRef.current || turnRef.current !== "you") return;
        const next = Math.max(14, Math.min(86, startDragX.current + (gesture.dx / Math.max(1, boardSize)) * 100));
        strikerXRef.current = next;
        setStrikerX(next);
      },
      onPanResponderRelease: () => {
        startDragX.current = strikerXRef.current;
      },
    })
  ).current;

  const shoot = () => {
    if (movingRef.current || turnRef.current !== "you" || winner) return;

    const radians = ((-90 + angleRef.current) * Math.PI) / 180;
    const speed = 0.48 + (powerRef.current / 100) * 1.35;

    shotRef.current = {
      x: strikerXRef.current,
      y: 87,
      vx: Math.cos(radians) * speed,
      vy: Math.sin(radians) * speed,
    };

    movingRef.current = true;
    setIsMoving(true);
    setShots(value => value + 1);
    setStatus("SHOT IN MOTION");
  };

  // Local physics: striker/coin and coin/coin collisions, rail rebound,
  // friction and pocket detection. No random coin removal.
  useEffect(() => {
    if (!isMoving) return;

    let frameCount = 0;
    const timer = setInterval(() => {
      const next = coinsRef.current.map(coin => ({ ...coin }));
      const shot = { ...shotRef.current };
      let strikerActive = true;

      const isPocketed = (x: number, y: number) =>
        POCKETS.some(([px, py]) => Math.hypot(x - px, y - py) <= POCKET_RADIUS);

      shot.x += shot.vx;
      shot.y += shot.vy;

      if (shot.x < RAIL_MIN || shot.x > RAIL_MAX) {
        shot.x = Math.max(RAIL_MIN, Math.min(RAIL_MAX, shot.x));
        shot.vx *= -0.78;
      }
      if (shot.y < RAIL_MIN || shot.y > RAIL_MAX) {
        shot.y = Math.max(RAIL_MIN, Math.min(RAIL_MAX, shot.y));
        shot.vy *= -0.78;
      }
      if (isPocketed(shot.x, shot.y)) strikerActive = false;

      next.forEach(coin => {
        if (coin.pocketed) return;

        coin.x += coin.vx;
        coin.y += coin.vy;
        coin.vx *= FRICTION;
        coin.vy *= FRICTION;

        if (Math.hypot(coin.vx, coin.vy) < STOP_SPEED) {
          coin.vx = 0;
          coin.vy = 0;
        }

        if (isPocketed(coin.x, coin.y)) {
          coin.pocketed = true;
          coin.vx = 0;
          coin.vy = 0;
          return;
        }

        if (coin.x < RAIL_MIN || coin.x > RAIL_MAX) {
          coin.x = Math.max(RAIL_MIN, Math.min(RAIL_MAX, coin.x));
          coin.vx *= -0.82;
        }
        if (coin.y < RAIL_MIN || coin.y > RAIL_MAX) {
          coin.y = Math.max(RAIL_MIN, Math.min(RAIL_MAX, coin.y));
          coin.vy *= -0.82;
        }
      });

      if (strikerActive) {
        next.forEach(coin => {
          if (coin.pocketed) return;
          const dx = coin.x - shot.x;
          const dy = coin.y - shot.y;
          const distance = Math.hypot(dx, dy);
          const minimum = STRIKER_RADIUS + COIN_RADIUS;

          if (distance > 0 && distance < minimum) {
            const nx = dx / distance;
            const ny = dy / distance;
            const towardCoin = shot.vx * nx + shot.vy * ny;

            if (towardCoin > 0) {
              coin.vx += nx * towardCoin * 1.55;
              coin.vy += ny * towardCoin * 1.55;
              shot.vx -= nx * towardCoin * 0.68;
              shot.vy -= ny * towardCoin * 0.68;
            }

            const overlap = minimum - distance;
            coin.x += nx * overlap * 0.55;
            coin.y += ny * overlap * 0.55;
          }
        });
      }

      for (let i = 0; i < next.length; i++) {
        const a = next[i];
        if (a.pocketed) continue;

        for (let j = i + 1; j < next.length; j++) {
          const b = next[j];
          if (b.pocketed) continue;

          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const distance = Math.hypot(dx, dy);
          const minimum = COIN_RADIUS * 2;

          if (distance > 0 && distance < minimum) {
            const nx = dx / distance;
            const ny = dy / distance;
            const relativeSpeed = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;

            if (relativeSpeed > 0) {
              const impulse = relativeSpeed * 0.86;
              a.vx -= impulse * nx;
              a.vy -= impulse * ny;
              b.vx += impulse * nx;
              b.vy += impulse * ny;
            }

            const overlap = (minimum - distance) / 2;
            a.x -= nx * overlap;
            a.y -= ny * overlap;
            b.x += nx * overlap;
            b.y += ny * overlap;
          }
        }
      }

      shot.vx *= FRICTION;
      shot.vy *= FRICTION;
      shotRef.current = shot;
      coinsRef.current = next;
      setCoins(next);

      const coinsMoving = next.some(c => !c.pocketed && Math.hypot(c.vx, c.vy) >= STOP_SPEED);
      const strikerMoving = strikerActive && Math.hypot(shot.vx, shot.vy) >= STOP_SPEED;
      frameCount += 1;

      if ((!coinsMoving && !strikerMoving) || frameCount > 750) {
        clearInterval(timer);
        movingRef.current = false;
        setIsMoving(false);

        const remaining = next.filter(c => !c.pocketed).length;
        if (remaining === 0) {
          setWinner("YOU");
          setStatus("BOARD CLEARED");
        } else {
          setStatus("SHOT COMPLETE");
          turnRef.current = "rival";
          setTurn("rival");
          setSeconds(60);
        }
      }
    }, 16);

    return () => clearInterval(timer);
  }, [isMoving]);

  // This is a local demo rival turn, not a server-connected online player.
  useEffect(() => {
    if (turn !== "rival" || winner || isMoving) return;
    const rivalTimer = setTimeout(() => {
      setTurn("you");
      turnRef.current = "you";
      setSeconds(60);
      setStatus("YOUR TURN • DRAG, AIM & SHOOT");
    }, 1300);
    return () => clearTimeout(rivalTimer);
  }, [turn, winner, isMoving]);

  useEffect(() => {
    if (turn !== "you" || winner || isMoving) return;
    const clock = setInterval(() => {
      setSeconds(value => value <= 1 ? 60 : value - 1);
    }, 1000);
    return () => clearInterval(clock);
  }, [turn, winner, isMoving]);

  const resetGame = () => {
    const fresh = createCoins();
    coinsRef.current = fresh;
    setCoins(fresh);
    setStrikerX(50);
    strikerXRef.current = 50;
    setAngle(0);
    angleRef.current = 0;
    setPower(55);
    powerRef.current = 55;
    setTurn("you");
    turnRef.current = "you";
    setSeconds(60);
    setShots(0);
    setWinner(null);
    movingRef.current = false;
    setIsMoving(false);
    shotRef.current = { x: 50, y: 87, vx: 0, vy: 0 };
    setStatus("DRAG THE STRIKER • AIM • SHOOT");
  };

  const score = coins.filter(c => c.pocketed && c.color !== "queen").length;
  const remaining = coins.filter(c => !c.pocketed).length;

  const renderCoin = (coin: Coin) => {
    if (coin.pocketed) return null;
    const colorStyle =
      coin.color === "queen" ? styles.queenCoin :
      coin.color === "white" ? styles.whiteCoin : styles.blackCoin;

    return (
      <View
        key={coin.id}
        style={[
          styles.coin,
          colorStyle,
          {
            left: `${coin.x}%`,
            top: `${coin.y}%`,
            width: `${COIN_RADIUS * 2}%`,
            aspectRatio: 1,
            marginLeft: `${-COIN_RADIUS}%`,
            marginTop: `${-COIN_RADIUS}%`,
          },
        ]}
      >
        {coin.color === "queen" ? (
          <Text style={styles.queenMark}>✦</Text>
        ) : (
          <View style={styles.coinCenter} />
        )}
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="light-content" backgroundColor="#25004F" />
      <View style={styles.screen}>
        <View style={styles.header}>
          <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
            <Text style={styles.backText}>‹</Text>
          </TouchableOpacity>
          <View style={styles.headerTitle}>
            <Text style={styles.title}>CARROM ARENA</Text>
            <Text style={styles.mode}>ONLINE • {mode.toUpperCase()}</Text>
          </View>
          <View style={styles.onlineDot} />
        </View>

        <View style={styles.playersRow}>
          <View style={[styles.player, turn === "you" && styles.activePlayer]}>
            <View style={styles.avatar}><Text style={styles.avatarText}>😎</Text></View>
            <View>
              <Text style={styles.playerName}>YOU</Text>
              <Text style={styles.playerScore}>{score}</Text>
            </View>
          </View>
          <View style={styles.stake}>
            <Text style={styles.stakeIcon}>🪙</Text>
            <Text style={styles.stakeText}>100k</Text>
          </View>
          <View style={[styles.player, styles.rival, turn === "rival" && styles.activePlayer]}>
            <View style={styles.rivalInfo}>
              <Text style={styles.playerName}>RIVAL</Text>
              <Text style={styles.playerScore}>0</Text>
            </View>
            <View style={styles.avatar}><Text style={styles.avatarText}>🤖</Text></View>
          </View>
        </View>

        <View style={styles.turnBar}>
          <View style={styles.liveDot} />
          <Text style={styles.turnText} numberOfLines={1}>
            {isMoving ? "COINS MOVING..." : turn === "you" ? status : "RIVAL'S TURN..."}
          </Text>
          <Text style={styles.timer}>00:{String(seconds).padStart(2, "0")}</Text>
        </View>

        <View
          style={styles.boardArea}
          onLayout={event => setBoardAreaHeight(event.nativeEvent.layout.height)}
        >
          <View style={[styles.boardFrame, { width: boardSize, height: boardSize }]}>
            <View style={styles.goldRail}>
              <View style={styles.boardSurface}>
                <View style={styles.topLine} />
                <View style={styles.bottomLine} />
                <View style={styles.leftLine} />
                <View style={styles.rightLine} />
                <View style={styles.centerCircle}><View style={styles.centerDot} /></View>

                <View style={[styles.pocket, styles.pocketTL]} />
                <View style={[styles.pocket, styles.pocketTR]} />
                <View style={[styles.pocket, styles.pocketBL]} />
                <View style={[styles.pocket, styles.pocketBR]} />

                {coins.map(renderCoin)}

                {!isMoving && turn === "you" && (
                  <View
                    pointerEvents="none"
                    style={[
                      styles.aimGuide,
                      {
                        left: `${strikerX}%`,
                        top: "87%",
                        transform: [{ rotate: `${angle}deg` }],
                      },
                    ]}
                  >
                    <View style={[styles.aimLine, { width: `${Math.max(16, power * 0.62)}%` }]} />
                    <Text style={styles.aimArrow}>➤</Text>
                  </View>
                )}

                <View
                  {...panResponder.panHandlers}
                  style={[
                    styles.striker,
                    {
                      left: `${strikerX}%`,
                      top: "87%",
                      width: `${STRIKER_RADIUS * 2}%`,
                      aspectRatio: 1,
                      marginLeft: `${-STRIKER_RADIUS}%`,
                      marginTop: `${-STRIKER_RADIUS}%`,
                    },
                  ]}
                >
                  <View style={styles.strikerRing}><View style={styles.strikerDot} /></View>
                </View>
              </View>
            </View>
          </View>
        </View>

        <View style={styles.controls}>
          <View style={styles.positionHeader}>
            <Text style={styles.controlLabel}>STRIKER POSITION</Text>
            <Text style={styles.valueText}>{Math.round(strikerX)}%</Text>
          </View>
          <Text style={styles.hint}>Drag the striker on the board to move it left or right</Text>
          <View style={styles.positionRow}>
            <TouchableOpacity
              style={styles.adjustButton}
              onPress={() => setStrikerX(x => { const n = Math.max(14, x - 4); strikerXRef.current = n; return n; })}
              disabled={isMoving || turn !== "you"}
            ><Text style={styles.adjustText}>−</Text></TouchableOpacity>
            <View style={styles.positionTrack}>
              <View style={[styles.positionFill, { width: `${strikerX}%` }]} />
              <View style={[styles.trackThumb, { left: `${strikerX}%` }]} />
            </View>
            <TouchableOpacity
              style={styles.adjustButton}
              onPress={() => setStrikerX(x => { const n = Math.min(86, x + 4); strikerXRef.current = n; return n; })}
              disabled={isMoving || turn !== "you"}
            ><Text style={styles.adjustText}>+</Text></TouchableOpacity>
          </View>

          <View style={styles.aimPowerRow}>
            <View style={styles.aimControls}>
              <Text style={styles.controlLabel}>AIM ANGLE</Text>
              <View style={styles.angleRow}>
                <TouchableOpacity style={styles.angleButton} onPress={() => setAngle(a => Math.max(-65, a - 5))} disabled={isMoving || turn !== "you"}>
                  <Text style={styles.angleButtonText}>↶</Text>
                </TouchableOpacity>
                <Text style={styles.angleValue}>{angle}°</Text>
                <TouchableOpacity style={styles.angleButton} onPress={() => setAngle(a => Math.min(65, a + 5))} disabled={isMoving || turn !== "you"}>
                  <Text style={styles.angleButtonText}>↷</Text>
                </TouchableOpacity>
              </View>
            </View>
            <View style={styles.powerControls}>
              <View style={styles.powerHeader}>
                <Text style={styles.controlLabel}>POWER</Text>
                <Text style={styles.valueText}>{power}%</Text>
              </View>
              <View style={styles.powerTrack}>
                <View style={[styles.powerFill, { width: `${power}%` }]} />
              </View>
              <View style={styles.powerAdjustRow}>
                <TouchableOpacity style={styles.powerButton} onPress={() => setPower(p => Math.max(10, p - 5))} disabled={isMoving || turn !== "you"}><Text style={styles.adjustText}>−</Text></TouchableOpacity>
                <TouchableOpacity style={styles.powerButton} onPress={() => setPower(p => Math.min(100, p + 5))} disabled={isMoving || turn !== "you"}><Text style={styles.adjustText}>+</Text></TouchableOpacity>
              </View>
            </View>
          </View>

          <TouchableOpacity
            style={[styles.shootButton, (isMoving || turn !== "you" || !!winner) && styles.disabled]}
            onPress={shoot}
            disabled={isMoving || turn !== "you" || !!winner}
          >
            <Text style={styles.shootText}>🎯  SHOOT</Text>
          </TouchableOpacity>
          <Text style={styles.shotCount}>SHOTS {shots}  •  COINS LEFT {remaining}</Text>
        </View>

        <View style={styles.bottomBar}>
          <TouchableOpacity style={styles.bottomButton} onPress={() => setStatus("Drag the striker, set your aim and shoot.")}>
            <Text style={styles.bottomButtonText}>•••</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.bottomButton} onPress={resetGame}>
            <Text style={styles.bottomButtonText}>↻</Text>
          </TouchableOpacity>
        </View>

        {!!winner && (
          <View style={styles.overlay}>
            <View style={styles.winnerCard}>
              <Text style={styles.trophy}>🏆</Text>
              <Text style={styles.winnerTitle}>{winner} WIN!</Text>
              <Text style={styles.winnerSubtitle}>All coins have been pocketed.</Text>
              <TouchableOpacity style={styles.playAgain} onPress={resetGame}>
                <Text style={styles.playAgainText}>PLAY AGAIN</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => router.replace("/user")}>
                <Text style={styles.exitText}>EXIT GAME</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#25004F" },
  screen: { flex: 1, backgroundColor: "#31006A", paddingHorizontal: 9 },
  header: { height: 46, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  backButton: { width: 36, height: 36, borderRadius: 12, backgroundColor: "#4B1680", alignItems: "center", justifyContent: "center" },
  backText: { color: "#FFF", fontSize: 32, lineHeight: 34 },
  headerTitle: { alignItems: "center" },
  title: { color: "#FFD34E", fontSize: 15, fontWeight: "900", letterSpacing: 1 },
  mode: { color: "#D5B7F0", fontSize: 8, fontWeight: "800" },
  onlineDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: "#39E879" },
  playersRow: { minHeight: 54, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  player: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", padding: 4, borderRadius: 12, borderWidth: 1, borderColor: "transparent" },
  rival: { justifyContent: "flex-end" },
  activePlayer: { borderColor: "#55EF43", backgroundColor: "rgba(60,220,65,0.10)" },
  avatar: { width: 34, height: 34, borderRadius: 9, backgroundColor: "#E6D9C9", alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: "#F7C54B" },
  avatarText: { fontSize: 20 },
  playerName: { color: "#FFF", fontSize: 9, fontWeight: "900" },
  playerScore: { color: "#FFF", fontSize: 18, fontWeight: "900" },
  rivalInfo: { alignItems: "flex-end", marginRight: 6 },
  stake: { alignItems: "center", paddingHorizontal: 5 },
  stakeIcon: { fontSize: 22 },
  stakeText: { color: "#FFF", fontSize: 17, fontWeight: "900" },
  turnBar: { height: 25, borderRadius: 8, backgroundColor: "rgba(17,0,40,0.48)", flexDirection: "row", alignItems: "center", paddingHorizontal: 8 },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "#54EF54", marginRight: 6 },
  turnText: { flex: 1, color: "#F1E4FF", fontSize: 8, fontWeight: "900" },
  timer: { color: "#FFD34E", fontSize: 9, fontWeight: "900" },
  boardArea: { flex: 1, minHeight: 0, alignItems: "center", justifyContent: "center", paddingVertical: 4 },
  boardFrame: { padding: 6, borderRadius: 22, backgroundColor: "#42116F", borderWidth: 2, borderColor: "#F8B900", shadowColor: "#FFB800", shadowOpacity: 0.5, shadowRadius: 10, elevation: 9 },
  goldRail: { flex: 1, padding: 5, borderRadius: 16, backgroundColor: "#F4B900" },
  boardSurface: { flex: 1, position: "relative", overflow: "hidden", borderRadius: 12, borderWidth: 2, borderColor: "#70401E", backgroundColor: "#C99562" },
  topLine: { position: "absolute", top: "16%", left: "19%", right: "19%", height: 2, backgroundColor: "#87552F" },
  bottomLine: { position: "absolute", bottom: "16%", left: "19%", right: "19%", height: 2, backgroundColor: "#87552F" },
  leftLine: { position: "absolute", left: "16%", top: "19%", bottom: "19%", width: 2, backgroundColor: "#87552F" },
  rightLine: { position: "absolute", right: "16%", top: "19%", bottom: "19%", width: 2, backgroundColor: "#87552F" },
  centerCircle: { position: "absolute", left: "31%", top: "31%", width: "38%", aspectRatio: 1, borderRadius: 999, borderWidth: 2, borderColor: "#95633D", alignItems: "center", justifyContent: "center" },
  centerDot: { width: 11, height: 11, borderRadius: 6, backgroundColor: "#C8192D", borderWidth: 2, borderColor: "#F7D9A5" },
  pocket: { position: "absolute", width: "12%", aspectRatio: 1, borderRadius: 999, backgroundColor: "#080707", borderWidth: 2, borderColor: "#332014", zIndex: 5, elevation: 4 },
  pocketTL: { left: "0.5%", top: "0.5%" },
  pocketTR: { right: "0.5%", top: "0.5%" },
  pocketBL: { left: "0.5%", bottom: "0.5%" },
  pocketBR: { right: "0.5%", bottom: "0.5%" },
  coin: { position: "absolute", borderRadius: 999, borderWidth: 1.2, alignItems: "center", justifyContent: "center", zIndex: 8, elevation: 3 },
  whiteCoin: { backgroundColor: "#F4E6C9", borderColor: "#A97845" },
  blackCoin: { backgroundColor: "#242424", borderColor: "#A7A7A7" },
  queenCoin: { backgroundColor: "#D71937", borderColor: "#FFD18B" },
  coinCenter: { width: "38%", height: "38%", borderRadius: 99, backgroundColor: "#DDAE68", borderWidth: 1, borderColor: "#79502D" },
  queenMark: { color: "#FFE7A7", fontSize: 9, fontWeight: "900" },
  aimGuide: { position: "absolute", zIndex: 7, flexDirection: "row", alignItems: "center", transformOrigin: "left center" },
  aimLine: { height: 2, backgroundColor: "#F0441D", opacity: 0.9, borderStyle: "dashed" },
  aimArrow: { color: "#F0441D", fontSize: 17, marginLeft: -2 },
  striker: { position: "absolute", zIndex: 12, borderRadius: 999, backgroundColor: "#F8F5E9", borderWidth: 2, borderColor: "#B7B0A4", alignItems: "center", justifyContent: "center", elevation: 7 },
  strikerRing: { width: "76%", height: "76%", borderRadius: 999, borderWidth: 2, borderColor: "#D82742", alignItems: "center", justifyContent: "center" },
  strikerDot: { width: "42%", height: "42%", borderRadius: 999, backgroundColor: "#E52A42" },
  controls: { paddingHorizontal: 8, paddingTop: 3, paddingBottom: 2 },
  positionHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  controlLabel: { color: "#E1C7F5", fontSize: 8, fontWeight: "900", letterSpacing: 0.7 },
  valueText: { color: "#FFD34E", fontSize: 9, fontWeight: "900" },
  hint: { color: "#C5A5E0", fontSize: 7, marginTop: 1 },
  positionRow: { flexDirection: "row", alignItems: "center", gap: 7, marginTop: 4 },
  adjustButton: { width: 26, height: 23, borderRadius: 7, backgroundColor: "#5A2388", alignItems: "center", justifyContent: "center" },
  adjustText: { color: "#FFF", fontSize: 18, fontWeight: "900", lineHeight: 21 },
  positionTrack: { flex: 1, height: 6, borderRadius: 8, backgroundColor: "#784A91", justifyContent: "center" },
  positionFill: { height: 6, borderRadius: 8, backgroundColor: "#F6A900" },
  trackThumb: { position: "absolute", width: 12, height: 12, borderRadius: 6, marginLeft: -6, backgroundColor: "#FFF", borderWidth: 2, borderColor: "#F5B500" },
  aimPowerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 5 },
  aimControls: { flex: 0.9 },
  angleRow: { flexDirection: "row", alignItems: "center", gap: 7, marginTop: 2 },
  angleButton: { width: 27, height: 24, borderRadius: 7, backgroundColor: "#572080", alignItems: "center", justifyContent: "center" },
  angleButtonText: { color: "#FFD34E", fontSize: 18, fontWeight: "900" },
  angleValue: { color: "#FFF", fontSize: 11, fontWeight: "900", minWidth: 30, textAlign: "center" },
  powerControls: { flex: 1.1 },
  powerHeader: { flexDirection: "row", justifyContent: "space-between" },
  powerTrack: { height: 6, borderRadius: 8, backgroundColor: "#784A91", overflow: "hidden", marginTop: 4 },
  powerFill: { height: "100%", backgroundColor: "#FFB000" },
  powerAdjustRow: { flexDirection: "row", justifyContent: "flex-end", gap: 5, marginTop: 3 },
  powerButton: { width: 24, height: 21, borderRadius: 6, backgroundColor: "#572080", alignItems: "center", justifyContent: "center" },
  shootButton: { height: 38, borderRadius: 12, backgroundColor: "#FF9200", alignItems: "center", justifyContent: "center", marginTop: 5, elevation: 5 },
  shootText: { color: "#FFF", fontSize: 15, fontWeight: "900", letterSpacing: 1 },
  disabled: { opacity: 0.45 },
  shotCount: { color: "#C5A5E0", fontSize: 7, fontWeight: "800", textAlign: "center", marginTop: 2 },
  bottomBar: { height: 34, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 2 },
  bottomButton: { width: 29, height: 29, borderRadius: 15, backgroundColor: "#F8B900", borderWidth: 2, borderColor: "#FFE48A", alignItems: "center", justifyContent: "center" },
  bottomButtonText: { color: "#4B1375", fontSize: 16, fontWeight: "900" },
  overlay: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, backgroundColor: "rgba(0,0,0,0.72)", alignItems: "center", justifyContent: "center", zIndex: 30 },
  winnerCard: { width: "80%", borderRadius: 22, backgroundColor: "#421078", borderWidth: 1, borderColor: "#FFCA30", padding: 22, alignItems: "center" },
  trophy: { fontSize: 45 },
  winnerTitle: { color: "#FFD34E", fontSize: 25, fontWeight: "900", marginTop: 5 },
  winnerSubtitle: { color: "#E5D4F4", marginTop: 5, fontSize: 11 },
  playAgain: { width: "100%", height: 42, borderRadius: 12, backgroundColor: "#FF9200", alignItems: "center", justifyContent: "center", marginTop: 18 },
  playAgainText: { color: "#FFF", fontWeight: "900" },
  exitText: { color: "#E0C6F5", fontSize: 10, fontWeight: "800", marginTop: 12 },
});
