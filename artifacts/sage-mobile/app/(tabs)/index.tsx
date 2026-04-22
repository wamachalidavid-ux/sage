import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useEffect, useRef, useState } from "react";
import {
  Animated,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { QuickActionCard } from "@/components/QuickActionCard";
import { StatCard } from "@/components/StatCard";
import { MoodDot } from "@/components/MoodDot";
import { useSage } from "@/context/SageContext";
import { useColors } from "@/hooks/useColors";

function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

function formatDate(): string {
  return new Date().toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}

const QUOTES = [
  "You don't have to solve everything today. Just show up.",
  "Small steps still move you forward.",
  "Your feelings are valid — and temporary.",
  "Be gentle with yourself today.",
  "Rest is productive too.",
  "You're allowed to be a work in progress.",
  "One breath at a time is enough.",
  "Healing isn't linear, and that's okay.",
  "You've made it through hard days before.",
  "It's okay to not be okay right now.",
  "Your worth isn't measured by your productivity.",
  "Feeling things deeply is a strength, not a weakness.",
  "You deserve the same compassion you give others.",
  "Progress, not perfection.",
  "Every day you try is a win.",
];

export default function HomeScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { avgMood, dayStreak, totalEntries, moodEntries, journalEntries, userProfile } = useSage();

  const [quoteIdx, setQuoteIdx] = useState(() => new Date().getDay() % QUOTES.length);
  const quoteFade = useRef(new Animated.Value(1)).current;
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    function scheduleNext() {
      const delay = 20000 + Math.random() * 25000;
      timerRef.current = setTimeout(() => {
        Animated.timing(quoteFade, { toValue: 0, duration: 500, useNativeDriver: true }).start(() => {
          setQuoteIdx((prev) => (prev + 1) % QUOTES.length);
          Animated.timing(quoteFade, { toValue: 1, duration: 600, useNativeDriver: true }).start();
          scheduleNext();
        });
      }, delay);
    }
    scheduleNext();
    return () => { if (timerRef.current) clearTimeout(timerRef.current); };
  }, []);

  const greeting = userProfile.name ? `${getGreeting()}, ${userProfile.name}` : getGreeting();

  const recentActivity = [
    ...moodEntries.slice(0, 3).map((e) => ({
      id: e.id,
      type: "mood" as const,
      mood: e.mood,
      text: e.note || `Mood logged: ${e.mood}/10`,
      date: e.createdAt,
    })),
    ...journalEntries.slice(0, 2).map((e) => ({
      id: e.id,
      type: "journal" as const,
      mood: 0,
      text: e.title,
      date: e.createdAt,
    })),
  ]
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    .slice(0, 4);

  const topPad = Platform.OS === "web" ? 67 : insets.top;

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={[
        styles.content,
        { paddingTop: topPad + 16, paddingBottom: 24 },
      ]}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Text style={[styles.date, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
            {formatDate()}
          </Text>
          <Text style={[styles.greeting, { color: colors.foreground, fontFamily: "Inter_700Bold" }]}>
            {greeting}
          </Text>
        </View>
        <Pressable
          onPress={() => router.push("/settings")}
          style={({ pressed }) => [
            styles.settingsBtn,
            { backgroundColor: colors.card, borderColor: colors.border, opacity: pressed ? 0.7 : 1 },
          ]}
          hitSlop={8}
        >
          <Feather name="settings" size={18} color={colors.mutedForeground} />
        </Pressable>
      </View>

      <Animated.View
        style={[styles.quoteCard, { backgroundColor: colors.card, borderColor: colors.border, opacity: quoteFade }]}
      >
        <Feather name="message-circle" size={14} color={colors.mutedForeground} style={{ marginTop: 2 }} />
        <Text style={[styles.quote, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
          "{QUOTES[quoteIdx]}"
        </Text>
      </Animated.View>

      <View style={styles.statsRow}>
        <StatCard value={avgMood > 0 ? avgMood.toFixed(1) : "—"} label="Avg mood" />
        <StatCard value={dayStreak} label="Day streak" />
        <StatCard value={totalEntries} label="Entries" />
      </View>

      <Text style={[styles.sectionTitle, { color: colors.foreground, fontFamily: "Inter_600SemiBold" }]}>
        Quick Actions
      </Text>

      <View style={styles.actions}>
        <QuickActionCard
          title="Check In"
          subtitle="Log your mood"
          iconName="heart"
          onPress={() => router.push("/(tabs)/checkin")}
        />
        <QuickActionCard
          title="Journal"
          subtitle="Write freely"
          iconName="book-open"
          onPress={() => router.push("/(tabs)/journal")}
        />
        <QuickActionCard
          title="Challenge"
          subtitle="Reframe a thought"
          iconName="zap"
          onPress={() => router.push("/(tabs)/challenges")}
        />
        <QuickActionCard
          title="Talk to Sage"
          subtitle="AI companion"
          iconName="message-square"
          onPress={() => router.push("/(tabs)/sage")}
        />
        <QuickActionCard
          title="Sleep"
          subtitle="Wind down"
          iconName="moon"
          onPress={() => router.push("/(tabs)/sleep")}
        />
      </View>

      {recentActivity.length > 0 && (
        <>
          <Text style={[styles.sectionTitle, { color: colors.foreground, fontFamily: "Inter_600SemiBold" }]}>
            Recent Activity
          </Text>
          <View style={styles.activity}>
            {recentActivity.map((item) => (
              <View
                key={item.id}
                style={[styles.activityItem, { backgroundColor: colors.card, borderColor: colors.border }]}
              >
                <View style={styles.activityLeft}>
                  {item.type === "mood" ? (
                    <MoodDot mood={item.mood} size={8} />
                  ) : (
                    <Feather name="book" size={10} color={colors.mutedForeground} />
                  )}
                  <Text
                    numberOfLines={1}
                    style={[styles.activityText, { color: colors.foreground, fontFamily: "Inter_400Regular" }]}
                  >
                    {item.text}
                  </Text>
                </View>
                <Text style={[styles.activityDate, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
                  {new Date(item.date).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                </Text>
              </View>
            ))}
          </View>
        </>
      )}

      {recentActivity.length === 0 && (
        <View style={[styles.emptyState, { borderColor: colors.border }]}>
          <Feather name="heart" size={32} color={colors.primary} />
          <Text style={[styles.emptyTitle, { color: colors.foreground, fontFamily: "Inter_600SemiBold" }]}>
            Welcome to Sage
          </Text>
          <Text style={[styles.emptySubtitle, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
            Start by checking in with your mood, or write your first journal entry.
          </Text>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { paddingHorizontal: 20, gap: 16 },
  header: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 12 },
  headerLeft: { flex: 1, gap: 4 },
  date: { fontSize: 13 },
  greeting: { fontSize: 26 },
  settingsBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 4,
  },
  quoteCard: {
    flexDirection: "row",
    gap: 8,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
  },
  quote: { flex: 1, fontSize: 13, lineHeight: 19, fontStyle: "italic" },
  statsRow: { flexDirection: "row", gap: 10 },
  sectionTitle: { fontSize: 13, textTransform: "uppercase", letterSpacing: 0.8 },
  actions: { gap: 10 },
  activity: { gap: 8 },
  activityItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    gap: 8,
  },
  activityLeft: { flexDirection: "row", alignItems: "center", gap: 8, flex: 1 },
  activityText: { fontSize: 13, flex: 1 },
  activityDate: { fontSize: 11 },
  emptyState: {
    alignItems: "center",
    gap: 10,
    paddingVertical: 40,
    borderTopWidth: 1,
    marginTop: 8,
  },
  emptyTitle: { fontSize: 17 },
  emptySubtitle: { fontSize: 13, textAlign: "center", lineHeight: 19 },
});
