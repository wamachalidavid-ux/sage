import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import React, { useEffect, useState } from "react";
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAppLock } from "@/context/AppLockContext";
import { useColors } from "@/hooks/useColors";

const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9, null, 0, "del"] as const;
type Key = typeof DIGITS[number];

export function AppLockGate({ children }: { children: React.ReactNode }) {
  const { lockEnabled, lockType, isUnlocked, unlock, pinLength } = useAppLock();

  if (!lockEnabled || isUnlocked) return <>{children}</>;

  return <LockScreen lockType={lockType} unlock={unlock} pinLength={pinLength} />;
}

function LockScreen({
  lockType,
  unlock,
  pinLength,
}: {
  lockType: "pin" | "biometric" | null;
  unlock: (pin?: string) => Promise<boolean>;
  pinLength: number;
}) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const [pin, setPin] = useState("");
  const [error, setError] = useState(false);
  const [shaking, setShaking] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (lockType === "biometric") {
      triggerBiometric();
    }
  }, [lockType]);

  async function triggerBiometric() {
    const ok = await unlock();
    if (!ok) setError(true);
  }

  async function pressDigit(key: Key) {
    if (key === null) return;
    if (key === "del") {
      setPin((p) => p.slice(0, -1));
      setError(false);
      return;
    }
    if (submitting || pin.length >= pinLength) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setPin((current) =>
      current.length >= pinLength ? current : current + String(key)
    );
    setError(false);
  }

  async function submitPin() {
    if (pin.length !== pinLength || submitting) return;

    setSubmitting(true);
    const ok = await unlock(pin);
    setSubmitting(false);

    if (!ok) {
      setError(true);
      setShaking(true);
      setTimeout(() => {
        setPin("");
        setShaking(false);
        setError(false);
      }, 700);
    }
  }

  const topPad = Platform.OS === "web" ? 24 : insets.top + 16;

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: topPad }]}>
      <View style={[styles.logoWrap, { backgroundColor: colors.primary }]}>
        <Feather name="shield" size={28} color="#fff" />
      </View>
      <Text style={[styles.appName, { color: colors.foreground, fontFamily: "Inter_700Bold" }]}>
        Sage
      </Text>
      <Text style={[styles.subtitle, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
        {lockType === "biometric" ? "Authenticate to continue" : "Enter your PIN"}
      </Text>

      {lockType === "pin" && (
        <>
          <View style={[styles.dotsRow, shaking && styles.shake]}>
            {Array.from({ length: pinLength }).map((_, i) => (
              <View
                key={i}
                style={[
                  styles.dot,
                  {
                    backgroundColor: i < pin.length
                      ? (error ? colors.destructive : colors.primary)
                      : colors.muted,
                    borderColor: i < pin.length
                      ? (error ? colors.destructive : colors.primary)
                      : colors.border,
                  },
                ]}
              />
            ))}
          </View>

          {error && (
            <Text style={[styles.errorTxt, { color: colors.destructive, fontFamily: "Inter_400Regular" }]}>
              Incorrect PIN
            </Text>
          )}

          <View style={styles.pad}>
            {DIGITS.map((key, i) => (
              <Pressable
                key={i}
                onPress={() => pressDigit(key)}
                style={({ pressed }) => [
                  styles.padKey,
                  {
                    backgroundColor: key === null ? "transparent" : colors.card,
                    borderColor: colors.border,
                    opacity: pressed && key !== null ? 0.6 : 1,
                  },
                ]}
                disabled={key === null}
              >
                {key === "del" ? (
                  <Feather name="delete" size={18} color={colors.foreground} />
                ) : key !== null ? (
                  <Text style={[styles.padKeyTxt, { color: colors.foreground, fontFamily: "Inter_500Medium" }]}>
                    {key}
                  </Text>
                ) : null}
              </Pressable>
            ))}
          </View>

          <Pressable
            onPress={submitPin}
            disabled={pin.length !== pinLength || submitting}
            style={({ pressed }) => [
              styles.unlockBtn,
              {
                backgroundColor:
                  pin.length === pinLength && !submitting ? colors.primary : colors.muted,
                opacity: pressed ? 0.85 : 1,
              },
            ]}
          >
            <Text
              style={[
                styles.unlockBtnTxt,
                {
                  color:
                    pin.length === pinLength && !submitting
                      ? "#fff"
                      : colors.mutedForeground,
                  fontFamily: "Inter_600SemiBold",
                },
              ]}
            >
              {submitting ? "Checking..." : "OK"}
            </Text>
          </Pressable>
        </>
      )}

      {lockType === "biometric" && (
        <Pressable
          onPress={triggerBiometric}
          style={({ pressed }) => [
            styles.bioBtn,
            { backgroundColor: colors.primary, opacity: pressed ? 0.8 : 1 },
          ]}
        >
          <Feather name="user-check" size={20} color="#fff" />
          <Text style={[styles.bioBtnTxt, { fontFamily: "Inter_600SemiBold" }]}>
            Authenticate
          </Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    alignItems: "center",
    paddingHorizontal: 32,
    gap: 16,
  },
  logoWrap: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 40,
  },
  appName: { fontSize: 28 },
  subtitle: { fontSize: 14, marginTop: -8 },
  dotsRow: { flexDirection: "row", gap: 14, marginTop: 16 },
  dot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 1.5,
  },
  shake: { transform: [{ translateX: 8 }] },
  errorTxt: { fontSize: 13, marginTop: -8 },
  pad: {
    flexDirection: "row",
    flexWrap: "wrap",
    width: 260,
    gap: 14,
    marginTop: 12,
    justifyContent: "center",
  },
  padKey: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
  },
  padKeyTxt: { fontSize: 24 },
  unlockBtn: {
    width: 260,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 15,
    borderRadius: 18,
    marginTop: 4,
  },
  unlockBtnTxt: { fontSize: 16 },
  bioBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 32,
    paddingVertical: 16,
    borderRadius: 16,
    marginTop: 16,
  },
  bioBtnTxt: { fontSize: 16, color: "#fff" },
});
