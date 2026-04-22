import { Feather, Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import React, { ComponentProps } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useColors } from "@/hooks/useColors";

type FeatherName = ComponentProps<typeof Feather>["name"];
type IoniconsName = ComponentProps<typeof Ionicons>["name"];
type IconSet = "feather" | "ionicons";

interface QuickActionCardProps {
  title: string;
  subtitle: string;
  iconName: FeatherName | IoniconsName;
  iconSet?: IconSet;
  onPress: () => void;
}

export function QuickActionCard({
  title,
  subtitle,
  iconName,
  iconSet = "feather",
  onPress,
}: QuickActionCardProps) {
  const colors = useColors();

  function renderIcon() {
    if (iconSet === "ionicons") {
      return <Ionicons name={iconName as IoniconsName} size={20} color={colors.primary} />;
    }
    return <Feather name={iconName as FeatherName} size={20} color={colors.primary} />;
  }

  return (
    <Pressable
      onPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        onPress();
      }}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: colors.card,
          borderColor: colors.border,
          opacity: pressed ? 0.75 : 1,
        },
      ]}
    >
      <View style={[styles.iconWrap, { backgroundColor: colors.muted }]}>
        {renderIcon()}
      </View>
      <View style={styles.text}>
        <Text style={[styles.title, { color: colors.foreground, fontFamily: "Inter_600SemiBold" }]}>
          {title}
        </Text>
        <Text style={[styles.subtitle, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
          {subtitle}
        </Text>
      </View>
      <Feather name="chevron-right" size={16} color={colors.mutedForeground} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    gap: 12,
  },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  text: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontSize: 15,
  },
  subtitle: {
    fontSize: 12,
  },
});
