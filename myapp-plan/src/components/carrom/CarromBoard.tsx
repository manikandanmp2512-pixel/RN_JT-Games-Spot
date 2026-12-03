import React, { useMemo } from "react";
import {
  Dimensions, PanResponder,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Svg, { Circle, G, Line, Rect } from "react-native-svg";

import {
  BOARD_SIZE,
  COIN_RADIUS,
  STRIKER_RADIUS,
  clamp,
  getPocketPositions,
} from "./CarromGameEngine";

import type {
  Coin,
  Striker,
} from "./CarromGameEngine";

type Props = {
  coins: Coin[];
  striker: Striker;
  angle: number; // radians; direction the striker travels
  power: number; // 0..100
  onStrikerMove?: (x: number) => void;
  onAimChange?: (angle: number, power: number) => void;
  onShoot?: () => void;
  disabled?: boolean;
};

const SIZE = Math.min(Dimensions.get("window").width - 28, 390);
const SCALE = SIZE / BOARD_SIZE;
const px = (v: number) => v * SCALE;

export default function CarromBoard({
  coins, striker, angle, power, onStrikerMove, onAimChange, onShoot, disabled = false,
}: Props) {
  const pockets = useMemo(() => getPocketPositions(), []);
  const dragStart = React.useRef<{ x: number; y: number } | null>(null);

  const responder = PanResponder.create({
    onStartShouldSetPanResponder: () => !disabled,
    onMoveShouldSetPanResponder: () => !disabled,
    onPanResponderGrant: (evt) => {
      const x = evt.nativeEvent.locationX / SCALE;
      const y = evt.nativeEvent.locationY / SCALE;
      dragStart.current = { x, y };
      if (y > 260 && y < 310) onStrikerMove?.(clamp(x, 55, 265));
    },
    onPanResponderMove: (evt) => {
      if (!dragStart.current) return;
      const x = evt.nativeEvent.locationX / SCALE;
      const y = evt.nativeEvent.locationY / SCALE;
      if (y > 260 && y < 315) {
        onStrikerMove?.(clamp(x, 55, 265));
      } else {
        const dx = striker.x - x;
        const dy = striker.y - y;
        const distance = Math.max(1, Math.hypot(dx, dy));
        const nextAngle = Math.atan2(-dy, -dx);
        onAimChange?.(nextAngle, clamp(distance * 1.6, 10, 100));
      }
    },
    onPanResponderRelease: () => { dragStart.current = null; },
  });

  const aimLength = 22 + power * 0.85;
  const endX = striker.x + Math.cos(angle) * aimLength;
  const endY = striker.y + Math.sin(angle) * aimLength;

  return (
    <View style={[styles.frame, { width: SIZE, height: SIZE }]} {...responder.panHandlers}>
      <Svg width={SIZE} height={SIZE} viewBox={`0 0 ${BOARD_SIZE} ${BOARD_SIZE}`}>
        <Rect x="0" y="0" width="320" height="320" rx="15" fill="#5a2c17" />
        <Rect x="8" y="8" width="304" height="304" rx="10" fill="#d7a66c" stroke="#32190f" strokeWidth="5" />
        <Rect x="20" y="20" width="280" height="280" rx="5" fill="#e7bd87" stroke="#8a512b" strokeWidth="1.5" />
        <Rect x="42" y="42" width="236" height="236" fill="none" stroke="#a46c3d" strokeWidth="1.4" />
        <Circle cx="160" cy="160" r="39" fill="none" stroke="#a46c3d" strokeWidth="1.5" />
        <Circle cx="160" cy="160" r="5" fill="#a46c3d" />
        {pockets.map((p, i) => <Circle key={i} cx={p.x} cy={p.y} r="15" fill="#15100d" stroke="#402315" strokeWidth="3" />)}
        <Line x1="55" y1="285" x2="265" y2="285" stroke="#9a5e32" strokeWidth="2" />
        <Line x1="55" y1="275" x2="265" y2="275" stroke="#9a5e32" strokeWidth="1" />
        <Line x1={striker.x} y1={striker.y} x2={endX} y2={endY} stroke="#fff7d8" strokeWidth="1.8" strokeDasharray="4 4" />
        {coins.filter(c => !c.pocketed).map(c => (
          <G key={c.id}>
            <Circle cx={c.x} cy={c.y} r={COIN_RADIUS + 1} fill="#80512f" opacity=".35" />
            <Circle cx={c.x} cy={c.y} r={COIN_RADIUS} fill={c.color === "white" ? "#f7f1df" : c.color === "black" ? "#242321" : "#d52e25"} stroke={c.color === "white" ? "#b5a88e" : "#100e0d"} strokeWidth="1.4" />
            {c.color === "queen" && <Circle cx={c.x} cy={c.y} r="3" fill="#ffd5a1" />}
          </G>
        ))}
        <Circle cx={striker.x} cy={striker.y} r={STRIKER_RADIUS + 2} fill="#9a6b3e" opacity=".45" />
        <Circle cx={striker.x} cy={striker.y} r={STRIKER_RADIUS} fill="#f8f5e9" stroke="#a9a08d" strokeWidth="2" />
        <Circle cx={striker.x} cy={striker.y} r="4" fill="#d8cbb0" />
      </Svg>
      <Text style={styles.hint}>DRAG TO AIM • DRAG BOTTOM LINE TO POSITION</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { alignSelf: "center", borderRadius: 15, overflow: "hidden", backgroundColor: "#5a2c17" },
  hint: { position: "absolute", top: 12, alignSelf: "center", color: "#5a2c17", fontSize: 8, fontWeight: "900", letterSpacing: 1 },
});
