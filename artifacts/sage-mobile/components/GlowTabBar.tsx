import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import { Feather, MaterialCommunityIcons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import React, { ComponentProps, useEffect, useRef } from "react";
import { Animated, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useColors } from "@/hooks/useColors";

type FeatherName = ComponentProps<typeof Feather>["name"];
type MaterialIconName = ComponentProps<typeof MaterialCommunityIcons>["name"];

interface TabDef {
  route: string;
  label: string;
  icon: FeatherName | MaterialIconName;
  iconFamily?: "feather" | "material";
  glow: string;
}

const TABS: TabDef[] = [
  { route: "index",      label: "Home",       icon: "home",           glow: "#1aba8f" },
  { route: "checkin",    label: "Check In",   icon: "heart",          glow: "#f472b6" },
  { route: "journal",    label: "Journal",    icon: "book-open",      glow: "#a78bfa" },
  { route: "challenges", label: "Reframe",   icon: "brain",          iconFamily: "material", glow: "#a78bfa" },
  { route: "sage",       label: "Sage",       icon: "message-circle", glow: "#60a5fa" },
  { route: "sleep",      label: "Sleep",      icon: "moon",           glow: "#818cf8" },
];

const BAR_H = 64;
const CIRCLE = 46;

export function GlowTabBar({ state, navigation }: BottomTabBarProps) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const isWeb = Platform.OS === "web";
  const bottomPad = isWeb ? 0 : insets.bottom;

  // Animated value per visible tab: 0 = inactive, 1 = active (lifted + glowing)
  const anims = useRef(TABS.map(() => new Animated.Value(0))).current;

  // Filter hidden routes (insights) and find the active visible-tab index
  const visibleRoutes = state.routes.filter((r) => TABS.some((t) => t.route === r.name));
  const activeRouteName = state.routes[state.index]?.name ?? "";
  const activeVisibleIdx = TABS.findIndex((t) => t.route === activeRouteName);

  useEffect(() => {
    const useDriver = Platform.OS !== "web";
    TABS.forEach((_, i) => {
      Animated.spring(anims[i], {
        toValue: i === activeVisibleIdx ? 1 : 0,
        useNativeDriver: useDriver,
        friction: 6,
        tension: 130,
      }).start();
    });
  }, [activeVisibleIdx]);

  return (
    <View
      style={[
        styles.bar,
        {
          backgroundColor: colors.card,
          borderTopColor: colors.border,
          height: BAR_H + bottomPad,
          paddingBottom: bottomPad,
        },
      ]}
    >
      {TABS.map((tab, i) => {
        const route = visibleRoutes[i];
        const isActive = i === activeVisibleIdx;
        const anim = anims[i];
        const tabGlow = tab.route === "challenges" ? colors.primary : tab.glow;

        const lift = anim.interpolate({ inputRange: [0, 1], outputRange: [0, -18] });
        const labelOpacity = anim.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 0, 0] });
        const dotOpacity = anim.interpolate({ inputRange: [0, 1], outputRange: [0, 1] });

        return (
          <Pressable
            key={tab.route}
            onPress={() => {
              if (!route) return;
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              const event = navigation.emit({
                type: "tabPress",
                target: route.key,
                canPreventDefault: true,
              });
              if (!event.defaultPrevented) {
                navigation.navigate(route.name as never);
              }
            }}
            style={styles.tabItem}
            hitSlop={4}
          >
            {/* Floating glowing circle */}
            <Animated.View
              style={[
                styles.iconCircle,
                {
                  backgroundColor: isActive ? tabGlow : "transparent",
                  transform: [{ translateY: lift }],
                  boxShadow: isActive
                    ? `0px 8px 18px ${tabGlow}AA`
                    : undefined,
                },
              ]}
            >
              {tab.iconFamily === "material" ? (
                <MaterialCommunityIcons
                  name={tab.icon as MaterialIconName}
                  size={21}
                  color={isActive ? "#fff" : colors.mutedForeground}
                />
              ) : (
                <Feather
                  name={tab.icon as FeatherName}
                  size={20}
                  color={isActive ? "#fff" : colors.mutedForeground}
                />
              )}
            </Animated.View>

            {/* Label — fades out when icon lifts */}
            <Animated.Text
              numberOfLines={1}
              style={[
                styles.label,
                {
                  color: tabGlow,
                  fontFamily: "Inter_500Medium",
                  opacity: labelOpacity,
                },
              ]}
            >
              {tab.label}
            </Animated.Text>

            {/* Active indicator dot */}
            <Animated.View
              style={[styles.dot, { backgroundColor: tabGlow, opacity: dotOpacity }]}
            />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    borderTopWidth: 1,
    overflow: "visible",
  },
  tabItem: {
    flex: 1,
    alignItems: "center",
    justifyContent: "flex-end",
    paddingBottom: 8,
    paddingTop: 4,
    overflow: "visible",
  },
  iconCircle: {
    width: CIRCLE,
    height: CIRCLE,
    borderRadius: CIRCLE / 2,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 2,
  },
  label: {
    fontSize: 9,
    textAlign: "center",
    letterSpacing: 0.2,
  },
  dot: {
    position: "absolute",
    bottom: 2,
    width: 4,
    height: 4,
    borderRadius: 2,
  },
});
