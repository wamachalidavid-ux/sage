import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import React from "react";
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSage } from "@/context/SageContext";
import { useColors } from "@/hooks/useColors";

function moodLabel(m: number) {
  if (m >= 8) return "Great";
  if (m >= 5) return "Okay";
  return "Low";
}

function moodColor(m: number, primary: string, destructive: string) {
  if (m >= 8) return primary;
  if (m >= 5) return "#f59e0b";
  return destructive;
}

export default function InsightsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const {
    moodEntries,
    journalEntries,
    challengeEntries,
    chatConversations,
    sleepEntries,
    avgMood,
    dayStreak,
    totalEntries,
  } = useSage();

  const topPad = Platform.OS === "web" ? 16 : insets.top + 16;
  const bottomPad = Platform.OS === "web" ? 40 : insets.bottom + 24;

  const recent14 = moodEntries.slice(0, 14).reverse();

  const moodDist = { high: 0, mid: 0, low: 0 };
  for (const e of moodEntries) {
    if (e.mood >= 8) moodDist.high++;
    else if (e.mood >= 5) moodDist.mid++;
    else moodDist.low++;
  }
  const distTotal = moodEntries.length || 1;

  const highPct = Math.round((moodDist.high / distTotal) * 100);
  const midPct  = Math.round((moodDist.mid  / distTotal) * 100);
  const lowPct  = Math.round((moodDist.low  / distTotal) * 100);

  const peakMood = moodEntries.length
    ? Math.max(...moodEntries.map((e) => e.mood))
    : 0;
  const lowestMood = moodEntries.length
    ? Math.min(...moodEntries.map((e) => e.mood))
    : 0;

  const thisWeek = moodEntries.filter((e) => {
    const d = new Date(e.createdAt);
    const now = new Date();
    const diff = (now.getTime() - d.getTime()) / (1000 * 60 * 60 * 24);
    return diff <= 7;
  });
  const weekJournalEntries = journalEntries.filter((entry) => {
    const diff = (Date.now() - new Date(entry.createdAt).getTime()) / (1000 * 60 * 60 * 24);
    return diff <= 7;
  });
  const weekSleepEntries = sleepEntries.filter((entry) => {
    const diff = (Date.now() - new Date(entry.createdAt).getTime()) / (1000 * 60 * 60 * 24);
    return diff <= 7;
  });
  const weekChatThreads = chatConversations.filter((conversation) =>
    conversation.messages.some((message) => {
      const diff = (Date.now() - new Date(message.createdAt).getTime()) / (1000 * 60 * 60 * 24);
      return diff <= 7 && message.role === "user";
    })
  );
  const weekChatUserMessages = weekChatThreads.reduce(
    (sum, conversation) =>
      sum +
      conversation.messages.filter((message) => {
        const diff = (Date.now() - new Date(message.createdAt).getTime()) / (1000 * 60 * 60 * 24);
        return diff <= 7 && message.role === "user";
      }).length,
    0
  );
  const weekAvg = thisWeek.length
    ? Math.round((thisWeek.reduce((s, e) => s + e.mood, 0) / thisWeek.length) * 10) / 10
    : null;

  const journalWords = journalEntries.reduce(
    (sum, e) => sum + e.body.split(/\s+/).filter(Boolean).length,
    0
  );
  const totalChatUserMessages = chatConversations.reduce(
    (sum, conversation) => sum + conversation.messages.filter((m) => m.role === "user").length,
    0
  );
  const totalChatThreads = chatConversations.filter((conversation) =>
    conversation.messages.some((m) => m.role === "user")
  ).length;

  const lastCheckIn = moodEntries[0]
    ? new Date(moodEntries[0].createdAt).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" })
    : null;

  const lastJournal = journalEntries[0]
    ? new Date(journalEntries[0].createdAt).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" })
    : null;

  const lastSleep = sleepEntries[0]
    ? new Date(sleepEntries[0].createdAt).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" })
    : null;

  function getNarrativeSummary(): string {
    if (totalEntries === 0) {
      return "You haven't logged any activity yet. Start with a mood check-in to begin building your wellbeing picture.";
    }
    const parts: string[] = [];
    if (moodEntries.length > 0) {
      const trend = avgMood >= 7 ? "generally positive" : avgMood >= 5 ? "moderate" : "challenging";
      parts.push(`Your overall mood trend has been ${trend}, averaging ${avgMood.toFixed(1)}/10 across ${moodEntries.length} check-in${moodEntries.length > 1 ? "s" : ""}.`);
    }
    if (dayStreak > 1) {
      parts.push(`You've maintained a ${dayStreak}-day streak — consistency like this is a strong predictor of lasting wellbeing.`);
    }
    if (journalEntries.length > 0) {
      parts.push(`Your ${journalEntries.length} journal entr${journalEntries.length > 1 ? "ies" : "y"} (${journalWords} words total) show a commitment to self-reflection.`);
    }
    if (challengeEntries.length > 0) {
      parts.push(`You've completed ${challengeEntries.length} reframe${challengeEntries.length > 1 ? "s" : ""} — this kind of reflection builds emotional resilience over time.`);
    }
    if (totalChatThreads > 0) {
      parts.push(`You've opened ${totalChatThreads} chat thread${totalChatThreads > 1 ? "s" : ""} with Sage and sent ${totalChatUserMessages} message${totalChatUserMessages > 1 ? "s" : ""}, suggesting you're actively engaging with your inner world.`);
    }
    if (highPct > 50) {
      parts.push(`Over ${highPct}% of your moods have been in the 'great' range — that's something to acknowledge and build on.`);
    } else if (lowPct > 40) {
      parts.push(`A significant portion of your moods have been in the lower range. This is worth paying attention to — consider whether there are patterns (times, situations, people) that correlate.`);
    }
    return parts.join(" ");
  }

  function getWeeklyReflectionSummary(): string {
    if (
      thisWeek.length === 0 &&
      weekJournalEntries.length === 0 &&
      weekSleepEntries.length === 0 &&
      weekChatUserMessages === 0
    ) {
      return "This week has been quiet in Sage so far. One quick check-in or journal entry would give next week's reflection something real to build from.";
    }

    const parts: string[] = [];
    if (weekAvg !== null) {
      const tone = weekAvg >= 7 ? "steadier and lighter" : weekAvg >= 5 ? "mixed" : "heavier than usual";
      parts.push(`This week your mood pattern has felt ${tone}, averaging ${weekAvg}/10 across ${thisWeek.length} check-in${thisWeek.length === 1 ? "" : "s"}.`);
    }
    if (weekJournalEntries.length > 0) {
      parts.push(`You gave yourself ${weekJournalEntries.length} journal reflection${weekJournalEntries.length === 1 ? "" : "s"} this week, which suggests you have been trying to stay in conversation with what is happening inside you.`);
    }
    if (weekSleepEntries.length > 0) {
      parts.push(`Sleep reflections showed up ${weekSleepEntries.length} time${weekSleepEntries.length === 1 ? "" : "s"}, which can be a good clue for how much your nights are shaping your days.`);
    }
    if (weekChatUserMessages > 0) {
      parts.push(`You reached out to Sage in ${weekChatThreads.length} conversation${weekChatThreads.length === 1 ? "" : "s"} and sent ${weekChatUserMessages} message${weekChatUserMessages === 1 ? "" : "s"}, so this week was not one you carried entirely in silence.`);
    }
    return parts.join(" ");
  }

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { paddingTop: topPad, borderBottomColor: colors.border }]}>
        <Pressable
          onPress={() => router.back()}
          hitSlop={12}
          style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
        >
          <Feather name="x" size={22} color={colors.foreground} />
        </Pressable>
        <Text style={[styles.headerTitle, { color: colors.foreground, fontFamily: "Inter_700Bold" }]}>
          Your Insights
        </Text>
        <View style={{ width: 22 }} />
      </View>

      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: bottomPad }]}
        showsVerticalScrollIndicator={false}
      >
        {totalEntries === 0 ? (
          <View style={[styles.emptyCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Feather name="bar-chart-2" size={40} color={colors.mutedForeground} />
            <Text style={[styles.emptyTitle, { color: colors.foreground, fontFamily: "Inter_600SemiBold" }]}>
              Nothing to analyse yet
            </Text>
            <Text style={[styles.emptyText, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
              Start logging your moods, writing journal entries, and using the app — your insights will appear here.
            </Text>
          </View>
        ) : (
          <>
            {/* ── Narrative summary ─────────────────────────── */}
            <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={styles.cardHead}>
                <View style={[styles.iconBadge, { backgroundColor: colors.primary + "18" }]}>
                  <Feather name="activity" size={16} color={colors.primary} />
                </View>
                <Text style={[styles.cardTitle, { color: colors.foreground, fontFamily: "Inter_600SemiBold" }]}>
                  Summary
                </Text>
              </View>
              <Text style={[styles.narrative, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
                {getNarrativeSummary()}
              </Text>
            </View>

            {/* ── Key numbers ──────────────────────────────── */}
            <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={styles.cardHead}>
                <View style={[styles.iconBadge, { backgroundColor: colors.primary + "18" }]}>
                  <Feather name="calendar" size={16} color={colors.primary} />
                </View>
                <Text style={[styles.cardTitle, { color: colors.foreground, fontFamily: "Inter_600SemiBold" }]}>
                  Weekly Reflection
                </Text>
              </View>
              <Text style={[styles.narrative, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
                {getWeeklyReflectionSummary()}
              </Text>
            </View>

            <Text style={[styles.groupTitle, { color: colors.mutedForeground, fontFamily: "Inter_500Medium" }]}>
              AT A GLANCE
            </Text>
            <View style={styles.statsGrid}>
              {[
                { label: "Avg Mood", value: avgMood > 0 ? avgMood.toFixed(1) : "—", icon: "heart" as const, color: colors.primary },
                { label: "Day Streak", value: `${dayStreak}d`, icon: "zap" as const, color: "#f59e0b" },
                { label: "Total Entries", value: String(totalEntries), icon: "book-open" as const, color: "#a78bfa" },
                { label: "This Week", value: weekAvg ? String(weekAvg) : "—", icon: "calendar" as const, color: "#60a5fa" },
                { label: "Peak Mood", value: String(peakMood), icon: "trending-up" as const, color: colors.primary },
                { label: "Reframes", value: String(challengeEntries.length), icon: "shield" as const, color: colors.primary },
              ].map((s) => (
                <View
                  key={s.label}
                  style={[styles.statTile, { backgroundColor: colors.card, borderColor: colors.border }]}
                >
                  <Feather name={s.icon} size={16} color={s.color} />
                  <Text style={[styles.statVal, { color: colors.foreground, fontFamily: "Inter_700Bold" }]}>
                    {s.value}
                  </Text>
                  <Text style={[styles.statLbl, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
                    {s.label}
                  </Text>
                </View>
              ))}
            </View>

            {/* ── Mood trend ───────────────────────────────── */}
            {recent14.length > 0 && (
              <>
                <Text style={[styles.groupTitle, { color: colors.mutedForeground, fontFamily: "Inter_500Medium" }]}>
                  MOOD TREND · LAST 14 DAYS
                </Text>
                <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
                  <View style={[styles.barChart]}>
                    {recent14.map((e) => {
                      const pct = e.mood / 10;
                      const bar = moodColor(e.mood, colors.primary, colors.destructive);
                      return (
                        <View key={e.id} style={styles.barCol}>
                          <View style={styles.barTrack}>
                            <View style={[styles.barFill, { height: `${pct * 100}%`, backgroundColor: bar }]} />
                          </View>
                          <Text style={[styles.barNum, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
                            {e.mood}
                          </Text>
                        </View>
                      );
                    })}
                  </View>
                </View>
              </>
            )}

            {/* ── Mood distribution ────────────────────────── */}
            {moodEntries.length > 0 && (
              <>
                <Text style={[styles.groupTitle, { color: colors.mutedForeground, fontFamily: "Inter_500Medium" }]}>
                  MOOD DISTRIBUTION
                </Text>
                <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
                  {[
                    { label: "Great (8–10)", count: moodDist.high, pct: highPct, color: colors.primary },
                    { label: "Okay (5–7)",  count: moodDist.mid,  pct: midPct,  color: "#f59e0b" },
                    { label: "Low (1–4)",   count: moodDist.low,  pct: lowPct,  color: colors.destructive },
                  ].map((d) => (
                    <View key={d.label} style={styles.distRow}>
                      <Text style={[styles.distLabel, { color: colors.foreground, fontFamily: "Inter_400Regular" }]}>
                        {d.label}
                      </Text>
                      <View style={[styles.distBar, { backgroundColor: colors.muted }]}>
                        <View style={[styles.distFill, { width: `${d.pct}%`, backgroundColor: d.color }]} />
                      </View>
                      <Text style={[styles.distCount, { color: colors.mutedForeground, fontFamily: "Inter_500Medium" }]}>
                        {d.pct}%
                      </Text>
                    </View>
                  ))}
                </View>
              </>
            )}

            {/* ── Activity log ─────────────────────────────── */}
            <Text style={[styles.groupTitle, { color: colors.mutedForeground, fontFamily: "Inter_500Medium" }]}>
              ACTIVITY LOG
            </Text>
            <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
              {[
                { label: "Mood check-ins", count: moodEntries.length, icon: "heart" as const, last: lastCheckIn },
                { label: "Journal entries", count: journalEntries.length, icon: "book-open" as const, last: lastJournal },
                { label: "Reframes completed", count: challengeEntries.length, icon: "zap" as const, last: null },
                { label: "Words journalled", count: journalWords, icon: "edit-3" as const, last: null },
                { label: "Sleep reflections", count: sleepEntries.length, icon: "moon" as const, last: lastSleep },
                { label: "Sage conversations", count: totalChatThreads, icon: "message-circle" as const, last: null },
              ].map((a) => (
                <View key={a.label} style={[styles.activityRow, { borderBottomColor: colors.border }]}>
                  <View style={[styles.activityIcon, { backgroundColor: colors.muted }]}>
                    <Feather name={a.icon} size={14} color={colors.primary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.activityLabel, { color: colors.foreground, fontFamily: "Inter_400Regular" }]}>
                      {a.label}
                    </Text>
                    {a.last && (
                      <Text style={[styles.activityLast, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
                        Last: {a.last}
                      </Text>
                    )}
                  </View>
                  <Text style={[styles.activityCount, { color: colors.primary, fontFamily: "Inter_700Bold" }]}>
                    {a.count}
                  </Text>
                </View>
              ))}
            </View>

            {/* ── Recent journal entries ────────────────────── */}
            {journalEntries.length > 0 && (
              <>
                <Text style={[styles.groupTitle, { color: colors.mutedForeground, fontFamily: "Inter_500Medium" }]}>
                  RECENT JOURNAL ENTRIES
                </Text>
                <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
                  {journalEntries.slice(0, 5).map((e) => (
                    <View key={e.id} style={[styles.journalRow, { borderBottomColor: colors.border }]}>
                      <Text style={[styles.journalTitle, { color: colors.foreground, fontFamily: "Inter_500Medium" }]} numberOfLines={1}>
                        {e.title || "Untitled"}
                      </Text>
                      <Text style={[styles.journalBody, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]} numberOfLines={2}>
                        {e.body}
                      </Text>
                      <Text style={[styles.journalDate, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
                        {new Date(e.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                      </Text>
                    </View>
                  ))}
                </View>
              </>
            )}

            {/* ── Recent mood log ──────────────────────────── */}
            {moodEntries.length > 0 && (
              <>
                <Text style={[styles.groupTitle, { color: colors.mutedForeground, fontFamily: "Inter_500Medium" }]}>
                  RECENT MOOD LOG
                </Text>
                <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
                  {moodEntries.slice(0, 7).map((e) => (
                    <View key={e.id} style={[styles.moodRow, { borderBottomColor: colors.border }]}>
                      <View style={[styles.moodDot, { backgroundColor: moodColor(e.mood, colors.primary, colors.destructive) }]} />
                      <Text style={[styles.moodValue, { color: colors.foreground, fontFamily: "Inter_600SemiBold" }]}>
                        {e.mood}/10
                      </Text>
                      <Text style={[styles.moodLbl, { color: moodColor(e.mood, colors.primary, colors.destructive), fontFamily: "Inter_500Medium" }]}>
                        {moodLabel(e.mood)}
                      </Text>
                      <Text style={[styles.moodNote, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]} numberOfLines={1}>
                        {e.note || "—"}
                      </Text>
                      <Text style={[styles.moodDate, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
                        {new Date(e.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                      </Text>
                    </View>
                  ))}
                </View>
              </>
            )}

          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
  },
  headerTitle: { fontSize: 17 },
  scroll: { paddingHorizontal: 20, gap: 12, paddingTop: 20 },
  emptyCard: { borderRadius: 16, borderWidth: 1, padding: 32, alignItems: "center", gap: 14 },
  emptyTitle: { fontSize: 17 },
  emptyText: { fontSize: 13, textAlign: "center", lineHeight: 19 },
  groupTitle: { fontSize: 11, letterSpacing: 1, marginTop: 6 },
  card: { borderRadius: 16, borderWidth: 1, padding: 18, gap: 12 },
  cardHead: { flexDirection: "row", alignItems: "center", gap: 10 },
  iconBadge: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center" },
  cardTitle: { fontSize: 15 },
  narrative: { fontSize: 13, lineHeight: 21 },
  statsGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  statTile: {
    width: "30%",
    flexGrow: 1,
    alignItems: "center",
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    gap: 4,
  },
  statVal: { fontSize: 20 },
  statLbl: { fontSize: 10, textAlign: "center" },
  barChart: { flexDirection: "row", alignItems: "flex-end", height: 90, gap: 4 },
  barCol: { flex: 1, alignItems: "center", gap: 3 },
  barTrack: { flex: 1, width: "100%", justifyContent: "flex-end", borderRadius: 4, overflow: "hidden" },
  barFill: { width: "100%", borderRadius: 4 },
  barNum: { fontSize: 8 },
  distRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  distLabel: { width: 85, fontSize: 11 },
  distBar: { flex: 1, height: 8, borderRadius: 4, overflow: "hidden" },
  distFill: { height: "100%", borderRadius: 4 },
  distCount: { width: 32, fontSize: 11, textAlign: "right" },
  activityRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  activityIcon: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  activityLabel: { fontSize: 13 },
  activityLast: { fontSize: 10, marginTop: 2 },
  activityCount: { fontSize: 18 },
  journalRow: { gap: 4, paddingBottom: 12, borderBottomWidth: 1 },
  journalTitle: { fontSize: 13 },
  journalBody: { fontSize: 12, lineHeight: 17 },
  journalDate: { fontSize: 10 },
  moodRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingBottom: 10,
    borderBottomWidth: 1,
  },
  moodDot: { width: 8, height: 8, borderRadius: 4 },
  moodValue: { fontSize: 13 },
  moodLbl: { fontSize: 11 },
  moodNote: { flex: 1, fontSize: 11 },
  moodDate: { fontSize: 10 },
});
