import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

type Props = {
  angle: number;
  power: number;
  strikerX: number;
  onAngleChange: (value: number) => void;
  onPowerChange: (value: number) => void;
  onStrikerChange: (value: number) => void;
  onShoot: () => void;
  disabled?: boolean;
};

export default function CarromControls({
  angle, power, strikerX, onAngleChange, onPowerChange, onStrikerChange, onShoot, disabled,
}: Props) {
  return (
    <View style={styles.wrap}>
      <View style={styles.positionHead}>
        <Text style={styles.label}>STRIKER POSITION</Text>
        <Text style={styles.value}>{Math.round(strikerX)}%</Text>
      </View>
      <View style={styles.row}>
        <TouchableOpacity disabled={disabled} style={styles.step} onPress={() => onStrikerChange(Math.max(12, strikerX - 4))}><Text style={styles.stepText}>−</Text></TouchableOpacity>
        <View style={styles.track}><View style={[styles.fill, { width: `${strikerX}%` }]} /><View style={[styles.thumb, { left: `${strikerX}%` }]} /></View>
        <TouchableOpacity disabled={disabled} style={styles.step} onPress={() => onStrikerChange(Math.min(88, strikerX + 4))}><Text style={styles.stepText}>+</Text></TouchableOpacity>
      </View>
      <View style={styles.adjustRow}>
        <TouchableOpacity disabled={disabled} onPress={() => onAngleChange(Math.max(-65, angle - 5))} style={styles.angleButton}><Text style={styles.angleText}>↶</Text></TouchableOpacity>
        <View style={styles.readout}><Text style={styles.label}>AIM ANGLE</Text><Text style={styles.value}>{angle > 0 ? "+" : ""}{Math.round(angle)}°</Text></View>
        <TouchableOpacity disabled={disabled} onPress={() => onAngleChange(Math.min(65, angle + 5))} style={styles.angleButton}><Text style={styles.angleText}>↷</Text></TouchableOpacity>
      </View>
      <View style={styles.adjustRow}>
        <Text style={styles.label}>POWER</Text>
        <TouchableOpacity disabled={disabled} onPress={() => onPowerChange(Math.max(10, power - 5))} style={styles.powerButton}><Text style={styles.stepText}>−</Text></TouchableOpacity>
        <View style={styles.powerTrack}><View style={[styles.powerFill, { width: `${power}%` }]} /></View>
        <TouchableOpacity disabled={disabled} onPress={() => onPowerChange(Math.min(100, power + 5))} style={styles.powerButton}><Text style={styles.stepText}>+</Text></TouchableOpacity>
        <Text style={styles.value}>{power}%</Text>
      </View>
      <TouchableOpacity disabled={disabled} onPress={onShoot} style={[styles.shoot, disabled && styles.disabled]}>
        <Text style={styles.shootText}>STRIKE  ›</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: "100%", marginTop: 12, padding: 12, borderRadius: 15, backgroundColor: "#4A140F", borderWidth: 1, borderColor: "#9D5732" },
  positionHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  label: { color: "#EBC9A0", fontSize: 9, fontWeight: "900", letterSpacing: 1 },
  value: { color: "#FFF1D8", fontSize: 11, fontWeight: "900" },
  row: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 8 },
  step: { width: 30, height: 30, borderRadius: 15, backgroundColor: "#7C3322", alignItems: "center", justifyContent: "center" },
  stepText: { color: "#FFF0D6", fontSize: 20, fontWeight: "800" },
  track: { flex: 1, height: 8, borderRadius: 8, backgroundColor: "#29100D", justifyContent: "center" },
  fill: { height: 8, borderRadius: 8, backgroundColor: "#E9B36F" },
  thumb: { position: "absolute", width: 16, height: 16, borderRadius: 9, marginLeft: -8, backgroundColor: "#FFF1D9", borderWidth: 2, borderColor: "#A96A3D" },
  adjustRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 12, gap: 9 },
  angleButton: { width: 36, height: 34, borderRadius: 10, backgroundColor: "#733020", alignItems: "center", justifyContent: "center" },
  angleText: { color: "#FFE3BB", fontSize: 23, fontWeight: "800" },
  readout: { alignItems: "center", minWidth: 90 },
  powerButton: { width: 28, height: 28, borderRadius: 8, backgroundColor: "#733020", alignItems: "center", justifyContent: "center" },
  powerTrack: { flex: 1, height: 6, borderRadius: 8, backgroundColor: "#29100D", overflow: "hidden" },
  powerFill: { height: 6, backgroundColor: "#E9B36F" },
  shoot: { marginTop: 14, height: 44, borderRadius: 12, backgroundColor: "#E5A94F", alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "#F8D69B" },
  shootText: { color: "#411B12", fontSize: 13, fontWeight: "900", letterSpacing: 1.4 },
  disabled: { opacity: 0.4 },
});
