import React, { useEffect, useRef } from "react";
import { Animated, Image, StyleSheet, Text, View } from "react-native";

const BG = "#061a14";
const GREEN = "#1aba8f";
const CYAN = "#4ef0d8";

interface Props {
  onComplete: () => void;
}

export function SplashIntro({ onComplete }: Props) {
  const nameSlide = useRef(new Animated.Value(-24)).current;
  const nameOpacity = useRef(new Animated.Value(0)).current;
  const logoScale = useRef(new Animated.Value(0.35)).current;
  const logoOpacity = useRef(new Animated.Value(0)).current;
  const glowOpacity = useRef(new Animated.Value(0)).current;
  const taglineSlide = useRef(new Animated.Value(20)).current;
  const taglineOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.sequence([
      Animated.delay(150),
      Animated.parallel([
        Animated.timing(nameOpacity, { toValue: 1, duration: 650, useNativeDriver: true }),
        Animated.timing(nameSlide, { toValue: 0, duration: 650, useNativeDriver: true }),
      ]),
      Animated.delay(80),
      Animated.parallel([
        Animated.spring(logoScale, { toValue: 1, tension: 45, friction: 7, useNativeDriver: true }),
        Animated.timing(logoOpacity, { toValue: 1, duration: 550, useNativeDriver: true }),
        Animated.timing(glowOpacity, { toValue: 0.6, duration: 900, useNativeDriver: true }),
      ]),
      Animated.delay(120),
      Animated.parallel([
        Animated.timing(taglineOpacity, { toValue: 1, duration: 600, useNativeDriver: true }),
        Animated.timing(taglineSlide, { toValue: 0, duration: 600, useNativeDriver: true }),
      ]),
      Animated.delay(1100),
    ]).start(() => onComplete());
  }, []);

  return (
    <View style={styles.root}>
      <Animated.Text
        style={[
          styles.name,
          { opacity: nameOpacity, transform: [{ translateY: nameSlide }] },
        ]}
      >
        sage
      </Animated.Text>

      <View style={styles.logoContainer}>
        <Animated.View
          style={[styles.glow, { opacity: glowOpacity }]}
        />
        <Animated.Image
          source={require("@/assets/images/sage-logo.png")}
          style={[styles.logo, { opacity: logoOpacity, transform: [{ scale: logoScale }] }]}
          resizeMode="contain"
        />
      </View>

      <Animated.Text
        style={[
          styles.tagline,
          { opacity: taglineOpacity, transform: [{ translateY: taglineSlide }] },
        ]}
      >
        Your private sanctuary
      </Animated.Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: BG,
    alignItems: "center",
    justifyContent: "center",
    gap: 28,
  },
  name: {
    fontSize: 44,
    color: GREEN,
    fontFamily: "Inter_700Bold",
    letterSpacing: 8,
    textTransform: "lowercase",
  },
  logoContainer: {
    width: 180,
    height: 180,
    alignItems: "center",
    justifyContent: "center",
  },
  glow: {
    position: "absolute",
    width: 220,
    height: 220,
    borderRadius: 110,
    backgroundColor: "#1aba8f",
    shadowColor: "#1aba8f",
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.9,
    shadowRadius: 60,
    elevation: 20,
  },
  logo: {
    width: 170,
    height: 170,
  },
  tagline: {
    fontSize: 14,
    color: CYAN,
    fontFamily: "Inter_400Regular",
    letterSpacing: 3,
    textTransform: "lowercase",
  },
});
