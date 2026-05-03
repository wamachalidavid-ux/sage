import { Feather, MaterialCommunityIcons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import React, { useEffect, useMemo, useRef, useState } from "react";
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
  "Your feelings are valid - and temporary.",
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

const QUICK_ACTIONS = [
  {
    key: "checkin",
    title: "Check In",
    subtitle: "Log mood",
    icon: "heart",
    route: "/(tabs)/checkin",
  },
  {
    key: "journal",
    title: "Journal",
    subtitle: "Write",
    icon: "book-open",
    route: "/(tabs)/journal",
  },
  {
    key: "challenge",
    title: "Reframe",
    subtitle: "Reframe",
    icon: "brain",
    route: "/(tabs)/challenges",
  },
  {
    key: "sage",
    title: "Talk to Sage",
    subtitle: "Chat",
    icon: "message-square",
    route: "/(tabs)/sage",
  },
  {
    key: "sleep",
    title: "Sleep",
    subtitle: "Wind down",
    icon: "moon",
    route: "/(tabs)/sleep",
  },
] as const;

function withAlpha(color: string, alpha: number) {
  if (!color.startsWith("#")) return color;
  let value = color.slice(1);
  if (value.length === 3) {
    value = value.split("").map((part) => part + part).join("");
  }
  const int = Number.parseInt(value, 16);
  const r = (int >> 16) & 255;
  const g = (int >> 8) & 255;
  const b = int & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

type QuickActionIcon = (typeof QUICK_ACTIONS)[number]["icon"];

function QuickActionRailTile({
  title,
  subtitle,
  icon,
  onPress,
}: {
  title: string;
  subtitle: string;
  icon: QuickActionIcon;
  onPress: () => void;
}) {
  const colors = useColors();

  return (
    <Pressable
      onPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        onPress();
      }}
      style={({ pressed }) => [
        styles.actionTile,
        {
          backgroundColor: colors.card,
          borderColor: colors.border,
          opacity: pressed ? 0.82 : 1,
        },
      ]}
    >
      <View
        style={[
          styles.actionIconWrap,
          {
            backgroundColor: withAlpha(colors.primary, 0.12),
            borderColor: withAlpha(colors.primary, 0.22),
          },
        ]}
      >
        {icon === "brain" ? (
          <MaterialCommunityIcons name="brain" size={18} color={colors.primary} />
        ) : (
          <Feather name={icon} size={17} color={colors.primary} />
        )}
      </View>
      <Text
        style={[styles.actionTitle, { color: colors.foreground, fontFamily: "Inter_600SemiBold" }]}
        numberOfLines={1}
      >
        {title}
      </Text>
      <Text
        style={[styles.actionSubtitle, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}
        numberOfLines={1}
      >
        {subtitle}
      </Text>
    </Pressable>
  );
}

function HomeStat({
  value,
  label,
}: {
  value: string;
  label: string;
}) {
  const colors = useColors();

  return (
    <View
      style={[
        styles.statCard,
        {
          backgroundColor: colors.card,
          borderColor: colors.border,
        },
      ]}
    >
      <Text style={[styles.statValue, { color: colors.primary, fontFamily: "Inter_700Bold" }]}>
        {value}
      </Text>
      <Text style={[styles.statLabel, { color: colors.mutedForeground, fontFamily: "Inter_500Medium" }]}>
        {label}
      </Text>
    </View>
  );
}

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
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [quoteFade]);

  const greeting = userProfile.name ? `${getGreeting()}, ${userProfile.name}` : getGreeting();

  const recentActivity = [
    ...moodEntries.slice(0, 3).map((entry) => ({
      id: entry.id,
      type: "mood" as const,
      mood: entry.mood,
      text: entry.note || `Mood logged: ${entry.mood}/10`,
      date: entry.createdAt,
    })),
    ...journalEntries.slice(0, 2).map((entry) => ({
      id: entry.id,
      type: "journal" as const,
      mood: 0,
      text: entry.title,
      date: entry.createdAt,
    })),
  ]
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    .slice(0, 4);

  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const latestMood = moodEntries[0];
  const primaryQuickAction = useMemo(
    () => (latestMood ? { title: "Check In", route: "/(tabs)/checkin" } : { title: "Talk to Sage", route: "/(tabs)/sage" }),
    [latestMood]
  );

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={[
        styles.content,
        { paddingTop: topPad + 14, paddingBottom: Math.max(insets.bottom + 28, 30) },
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
            {
              backgroundColor: colors.card,
              borderColor: colors.border,
              opacity: pressed ? 0.72 : 1,
            },
          ]}
          hitSlop={8}
        >
          <Feather name="settings" size={18} color={colors.mutedForeground} />
        </Pressable>
      </View>

      <Animated.View
        style={[
          styles.overviewCard,
          {
            backgroundColor: colors.card,
            borderColor: colors.border,
            opacity: quoteFade,
          },
        ]}
      >
        <View style={styles.overviewTop}>
          <View
            style={[
              styles.overviewBadge,
              {
                backgroundColor: withAlpha(colors.primary, 0.12),
                borderColor: withAlpha(colors.primary, 0.24),
              },
            ]}
          >
            <Feather name="sun" size={16} color={colors.primary} />
          </View>
          <View style={styles.overviewCopy}>
            <Text style={[styles.overviewLabel, { color: colors.primary, fontFamily: "Inter_600SemiBold" }]}>
              TODAY
            </Text>
            <Text style={[styles.overviewQuote, { color: colors.foreground, fontFamily: "Inter_600SemiBold" }]}>
              {QUOTES[quoteIdx]}
            </Text>
          </View>
        </View>

        <View style={styles.overviewMetaRow}>
          <View
            style={[
              styles.overviewMetaChip,
              { backgroundColor: colors.secondary, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.overviewMetaValue, { color: colors.foreground, fontFamily: "Inter_600SemiBold" }]}>
              {avgMood > 0 ? avgMood.toFixed(1) : "--"}
            </Text>
            <Text style={[styles.overviewMetaLabel, { color: colors.mutedForeground, fontFamily: "Inter_500Medium" }]}>
              Mood
            </Text>
          </View>

          <View
            style={[
              styles.overviewMetaChip,
              { backgroundColor: colors.secondary, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.overviewMetaValue, { color: colors.foreground, fontFamily: "Inter_600SemiBold" }]}>
              {dayStreak}d
            </Text>
            <Text style={[styles.overviewMetaLabel, { color: colors.mutedForeground, fontFamily: "Inter_500Medium" }]}>
              Streak
            </Text>
          </View>

          <Pressable
            onPress={() => router.push(primaryQuickAction.route as never)}
            style={({ pressed }) => [
              styles.overviewActionChip,
              {
                backgroundColor: withAlpha(colors.primary, 0.16),
                borderColor: withAlpha(colors.primary, 0.3),
                opacity: pressed ? 0.8 : 1,
              },
            ]}
          >
            <Feather name="arrow-up-right" size={14} color={colors.primary} />
            <Text style={[styles.overviewActionText, { color: colors.primary, fontFamily: "Inter_600SemiBold" }]}>
              {primaryQuickAction.title}
            </Text>
          </Pressable>
        </View>
      </Animated.View>

      <View style={styles.statsRow}>
        <HomeStat value={avgMood > 0 ? avgMood.toFixed(1) : "--"} label="Avg Mood" />
        <HomeStat value={String(dayStreak)} label="Day Streak" />
        <HomeStat value={String(totalEntries)} label="Entries" />
      </View>

      <View style={styles.sectionHeader}>
        <Text style={[styles.sectionTitle, { color: colors.foreground, fontFamily: "Inter_600SemiBold" }]}>
          Quick Actions
        </Text>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.actionRail}
      >
        {QUICK_ACTIONS.map((action) => (
          <QuickActionRailTile
            key={action.key}
            title={action.title}
            subtitle={action.subtitle}
            icon={action.icon}
            onPress={() => router.push(action.route as never)}
          />
        ))}
      </ScrollView>

      {recentActivity.length > 0 ? (
        <>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: colors.foreground, fontFamily: "Inter_600SemiBold" }]}>
              Recent Activity
            </Text>
          </View>

          <View
            style={[
              styles.activityCard,
              {
                backgroundColor: colors.card,
                borderColor: colors.border,
              },
            ]}
          >
            {recentActivity.map((item, index) => (
              <View
                key={item.id}
                style={[
                  styles.activityItem,
                  index > 0 && {
                    borderTopWidth: StyleSheet.hairlineWidth,
                    borderTopColor: colors.border,
                  },
                ]}
              >
                <View style={styles.activityLeft}>
                  <View
                    style={[
                      styles.activityIconWrap,
                      {
                        backgroundColor:
                          item.type === "mood"
                            ? withAlpha(colors.primary, 0.12)
                            : withAlpha(colors.mutedForeground, 0.12),
                      },
                    ]}
                  >
                    {item.type === "mood" ? (
                      <MoodDot mood={item.mood} size={8} />
                    ) : (
                      <Feather name="book-open" size={12} color={colors.mutedForeground} />
                    )}
                  </View>

                  <View style={styles.activityCopy}>
                    <Text
                      numberOfLines={1}
                      style={[styles.activityText, { color: colors.foreground, fontFamily: "Inter_500Medium" }]}
                    >
                      {item.text}
                    </Text>
                    <Text
                      style={[styles.activitySubtext, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}
                    >
                      {item.type === "mood" ? "Mood check-in" : "Journal entry"}
                    </Text>
                  </View>
                </View>

                <Text
                  style={[styles.activityDate, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}
                >
                  {new Date(item.date).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                </Text>
              </View>
            ))}
          </View>
        </>
      ) : (
        <View style={[styles.emptyState, { borderColor: colors.border }]}>
          <Feather name="heart" size={30} color={colors.primary} />
          <Text style={[styles.emptyTitle, { color: colors.foreground, fontFamily: "Inter_600SemiBold" }]}>
            Welcome to Sage
          </Text>
          <Text style={[styles.emptySubtitle, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
            Start with a quick check-in, a journal note, or a conversation with Sage.
          </Text>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { paddingHorizontal: 20, gap: 14 },
  header: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
  },
  headerLeft: { flex: 1, gap: 4 },
  date: { fontSize: 13 },
  greeting: { fontSize: 26, lineHeight: 32 },
  settingsBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 4,
  },
  overviewCard: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 16,
    gap: 14,
  },
  overviewTop: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
  },
  overviewBadge: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2,
  },
  overviewCopy: { flex: 1, gap: 5 },
  overviewLabel: {
    fontSize: 11,
    letterSpacing: 0.8,
  },
  overviewQuote: {
    fontSize: 18,
    lineHeight: 25,
  },
  overviewMetaRow: {
    flexDirection: "row",
    alignItems: "stretch",
    gap: 10,
  },
  overviewMetaChip: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
    gap: 2,
  },
  overviewMetaValue: {
    fontSize: 15,
    lineHeight: 18,
  },
  overviewMetaLabel: {
    fontSize: 11,
    letterSpacing: 0.3,
  },
  overviewActionChip: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    minWidth: 108,
  },
  overviewActionText: {
    fontSize: 12,
  },
  statsRow: { flexDirection: "row", gap: 10 },
  statCard: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 13,
    paddingHorizontal: 8,
    alignItems: "center",
    gap: 3,
  },
  statValue: {
    fontSize: 24,
    lineHeight: 28,
  },
  statLabel: {
    fontSize: 11,
    letterSpacing: 0.35,
    textTransform: "uppercase",
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 2,
  },
  sectionTitle: {
    fontSize: 13,
    textTransform: "uppercase",
    letterSpacing: 0.8,
  },
  actionRail: {
    gap: 10,
    paddingRight: 4,
  },
  actionTile: {
    width: 108,
    minHeight: 98,
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 12,
    justifyContent: "space-between",
  },
  actionIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  actionTitle: {
    fontSize: 13,
    lineHeight: 16,
    marginTop: 10,
  },
  actionSubtitle: {
    fontSize: 11,
    lineHeight: 14,
    marginTop: 3,
  },
  activityCard: {
    borderWidth: 1,
    borderRadius: 16,
    overflow: "hidden",
  },
  activityItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  activityLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
  },
  activityIconWrap: {
    width: 28,
    height: 28,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  activityCopy: {
    flex: 1,
    gap: 2,
    minWidth: 0,
  },
  activityText: {
    fontSize: 13,
    lineHeight: 17,
  },
  activitySubtext: {
    fontSize: 11,
    lineHeight: 14,
  },
  activityDate: {
    fontSize: 11,
    lineHeight: 14,
  },
  emptyState: {
    alignItems: "center",
    gap: 10,
    paddingVertical: 38,
    borderTopWidth: 1,
    marginTop: 6,
  },
  emptyTitle: { fontSize: 17 },
  emptySubtitle: { fontSize: 13, textAlign: "center", lineHeight: 19 },
});
