import { Feather } from "@expo/vector-icons";
import React from "react";
import {
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MoodDot } from "@/components/MoodDot";
import { useSage } from "@/context/SageContext";
import { useColors } from "@/hooks/useColors";
import type { ComponentProps } from "react";

type FeatherIconName = ComponentProps<typeof Feather>["name"];

function moodLabel(mood: number): string {
  if (mood >= 8) return "Great";
  if (mood >= 5) return "Okay";
  return "Low";
}

function moodFgColor(mood: number, primary: string, destructive: string): string {
  if (mood >= 8) return primary;
  if (mood >= 5) return "#f59e0b";
  return destructive;
}

export default function InsightsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { moodEntries, journalEntries, challengeEntries, avgMood, dayStreak, totalEntries } = useSage();

  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const bottomPad = Platform.OS === "web" ? 84 : insets.bottom;

  const recent14 = moodEntries.slice(0, 14).reverse();

  const moodDist = { high: 0, mid: 0, low: 0 };
  for (const e of moodEntries) {
    if (e.mood >= 8) moodDist.high++;
    else if (e.mood >= 5) moodDist.mid++;
    else moodDist.low++;
  }

  const total = moodEntries.length || 1;

  const statTiles: { label: string; value: string; icon: FeatherIconName }[] = [
    { label: "Avg Mood", value: avgMood > 0 ? avgMood.toFixed(1) : "—", icon: "heart" },
    { label: "Day Streak", value: String(dayStreak), icon: "zap" },
    { label: "Mood Logs", value: String(moodEntries.length), icon: "activity" },
    { label: "Journal", value: String(journalEntries.length), icon: "book-open" },
    { label: "Challenges", value: String(challengeEntries.length), icon: "shield" },
    { label: "Total Entries", value: String(totalEntries), icon: "layers" },
  ];

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={[
        styles.content,
        { paddingTop: topPad + 16, paddingBottom: bottomPad + 24 },
      ]}
      showsVerticalScrollIndicator={false}
    >
      <Text style={[styles.title, { color: colors.foreground, fontFamily: "Inter_700Bold" }]}>
        Insights
      </Text>

      <View style={styles.statsGrid}>
        {statTiles.map((stat) => (
          <View
            key={stat.label}
            style={[styles.statTile, { backgroundColor: colors.card, borderColor: colors.border }]}
          >
            <Feather name={stat.icon} size={18} color={colors.primary} />
            <Text style={[styles.statValue, { color: colors.foreground, fontFamily: "Inter_700Bold" }]}>
              {stat.value}
            </Text>
            <Text style={[styles.statLabel, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
              {stat.label}
            </Text>
          </View>
        ))}
      </View>

      {moodEntries.length > 0 && (
        <>
          <Text style={[styles.sectionTitle, { color: colors.foreground, fontFamily: "Inter_600SemiBold" }]}>
            Mood Trend (last 14 days)
          </Text>
          <View style={[styles.chartCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            {recent14.length === 0 ? (
              <Text style={[styles.chartEmpty, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
                No data yet
              </Text>
            ) : (
              <View style={styles.barChart}>
                {recent14.map((e) => {
                  const pct = e.mood / 10;
                  const barColor = moodFgColor(e.mood, colors.primary, colors.destructive);
                  return (
                    <View key={e.id} style={styles.barCol}>
                      <View style={styles.barTrack}>
                        <View
                          style={[
                            styles.barFill,
                            { height: `${pct * 100}%` as unknown as number, backgroundColor: barColor },
                          ]}
                        />
                      </View>
                      <Text style={[styles.barNum, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
                        {e.mood}
                      </Text>
                    </View>
                  );
                })}
              </View>
            )}
          </View>

          <Text style={[styles.sectionTitle, { color: colors.foreground, fontFamily: "Inter_600SemiBold" }]}>
            Mood Distribution
          </Text>
          <View style={[styles.distCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            {[
              { label: "Great (8-10)", count: moodDist.high, color: colors.primary },
              { label: "Okay (5-7)", count: moodDist.mid, color: "#f59e0b" },
              { label: "Low (1-4)", count: moodDist.low, color: colors.destructive },
            ].map((d) => (
              <View key={d.label} style={styles.distRow}>
                <Text style={[styles.distLabel, { color: colors.foreground, fontFamily: "Inter_400Regular" }]}>
                  {d.label}
                </Text>
                <View style={[styles.distBar, { backgroundColor: colors.muted }]}>
                  <View
                    style={[
                      styles.distFill,
                      { width: `${(d.count / total) * 100}%` as unknown as number, backgroundColor: d.color },
                    ]}
                  />
                </View>
                <Text style={[styles.distCount, { color: colors.mutedForeground, fontFamily: "Inter_500Medium" }]}>
                  {d.count}
                </Text>
              </View>
            ))}
          </View>

          <Text style={[styles.sectionTitle, { color: colors.foreground, fontFamily: "Inter_600SemiBold" }]}>
            Recent Check-ins
          </Text>
          <View style={styles.recentList}>
            {moodEntries.slice(0, 5).map((e) => (
              <View
                key={e.id}
                style={[styles.recentItem, { backgroundColor: colors.card, borderColor: colors.border }]}
              >
                <MoodDot mood={e.mood} size={10} />
                <View style={styles.recentMid}>
                  <Text style={[styles.recentMood, { color: colors.foreground, fontFamily: "Inter_600SemiBold" }]}>
                    {e.mood}/10 · {moodLabel(e.mood)}
                  </Text>
                  {e.note ? (
                    <Text numberOfLines={1} style={[styles.recentNote, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
                      {e.note}
                    </Text>
                  ) : null}
                </View>
                <Text style={[styles.recentDate, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
                  {new Date(e.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                </Text>
              </View>
            ))}
          </View>
        </>
      )}

      {moodEntries.length === 0 && (
        <View style={[styles.empty, { borderColor: colors.border }]}>
          <Feather name="bar-chart-2" size={40} color={colors.mutedForeground} />
          <Text style={[styles.emptyTitle, { color: colors.foreground, fontFamily: "Inter_600SemiBold" }]}>
            No data yet
          </Text>
          <Text style={[styles.emptySubtitle, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
            Start checking in with your mood to see insights over time.
          </Text>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { paddingHorizontal: 20, gap: 16 },
  title: { fontSize: 28 },
  statsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  statTile: {
    width: "31%",
    alignItems: "center",
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    gap: 4,
  },
  statValue: { fontSize: 20 },
  statLabel: { fontSize: 11, textAlign: "center" },
  sectionTitle: { fontSize: 13, textTransform: "uppercase", letterSpacing: 0.8 },
  chartCard: { padding: 16, borderRadius: 14, borderWidth: 1 },
  chartEmpty: { fontSize: 13, textAlign: "center", padding: 20 },
  barChart: { flexDirection: "row", alignItems: "flex-end", height: 100, gap: 6 },
  barCol: { flex: 1, alignItems: "center", gap: 4 },
  barTrack: { flex: 1, width: "100%", justifyContent: "flex-end", borderRadius: 4, overflow: "hidden", backgroundColor: "transparent" },
  barFill: { width: "100%", borderRadius: 4 },
  barNum: { fontSize: 9 },
  distCard: { padding: 16, borderRadius: 14, borderWidth: 1, gap: 12 },
  distRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  distLabel: { width: 90, fontSize: 12 },
  distBar: { flex: 1, height: 8, borderRadius: 4, overflow: "hidden" },
  distFill: { height: "100%", borderRadius: 4 },
  distCount: { width: 24, fontSize: 12, textAlign: "right" },
  recentList: { gap: 8 },
  recentItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
  },
  recentMid: { flex: 1, gap: 2 },
  recentMood: { fontSize: 13 },
  recentNote: { fontSize: 12 },
  recentDate: { fontSize: 11 },
  empty: { alignItems: "center", gap: 10, paddingVertical: 40, borderTopWidth: 1 },
  emptyTitle: { fontSize: 18 },
  emptySubtitle: { fontSize: 13, textAlign: "center", lineHeight: 19 },
});
