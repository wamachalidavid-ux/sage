import React from "react";
import { StyleSheet, View } from "react-native";
import { useColors } from "@/hooks/useColors";

function moodColor(mood: number, primary: string, destructive: string): string {
  if (mood >= 8) return primary;
  if (mood >= 5) return "#f59e0b";
  return destructive;
}

interface MoodDotProps {
  mood: number;
  size?: number;
}

export function MoodDot({ mood, size = 10 }: MoodDotProps) {
  const colors = useColors();
  const bg = moodColor(mood, colors.primary, colors.destructive);

  return (
    <View
      style={[
        styles.dot,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: bg },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  dot: {},
});
