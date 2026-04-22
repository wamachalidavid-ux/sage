import React, { useEffect, useRef } from "react";
import { Animated, StyleSheet } from "react-native";

interface GlowOrbProps {
  color: string;
  visible: boolean;
  centerY: number;
}

const ORB_W = 380;
const ORB_H = 300;

export default function GlowOrb({ color, visible, centerY }: GlowOrbProps) {
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(opacity, {
      toValue: visible ? 1 : 0,
      duration: 800,
      useNativeDriver: true,
    }).start();
  }, [visible]);

  const top = centerY - ORB_H / 2;

  return (
    <Animated.View
      style={[
        styles.container,
        { opacity, top, left: "50%" as any, marginLeft: -(ORB_W / 2), pointerEvents: "none" as any },
      ]}
    >
      <Animated.View style={[styles.outerRing, { backgroundColor: color + "0A" }]} />
      <Animated.View style={[styles.midRing, { backgroundColor: color + "14" }]} />
      <Animated.View style={[styles.innerRing, { backgroundColor: color + "22" }]} />
      <Animated.View style={[styles.core, { backgroundColor: color + "33" }]} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: "absolute",
    width: ORB_W,
    height: ORB_H,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 0,
  },
  outerRing: {
    position: "absolute",
    width: ORB_W,
    height: ORB_H,
    borderRadius: ORB_W / 2,
  },
  midRing: {
    position: "absolute",
    width: ORB_W * 0.72,
    height: ORB_H * 0.72,
    borderRadius: (ORB_W * 0.72) / 2,
  },
  innerRing: {
    position: "absolute",
    width: ORB_W * 0.5,
    height: ORB_H * 0.5,
    borderRadius: (ORB_W * 0.5) / 2,
  },
  core: {
    position: "absolute",
    width: ORB_W * 0.3,
    height: ORB_H * 0.3,
    borderRadius: (ORB_W * 0.3) / 2,
  },
});
