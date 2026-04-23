import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import React, { useMemo, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MOOD_OPTIONS, MOOD_QUOTES, MoodKey } from "@/constants/moodQuotes";
import { useSage } from "@/context/SageContext";
import { useColors } from "@/hooks/useColors";

const MOOD_LABELS: Record<number, string> = {
  1: "Terrible",
  2: "Very Bad",
  3: "Bad",
  4: "Not Great",
  5: "Okay",
  6: "Fine",
  7: "Good",
  8: "Great",
  9: "Very Good",
  10: "Amazing",
};

const MOOD_EMOJIS: Record<number, string> = {
  1: "😔", 2: "😞", 3: "😟", 4: "😕", 5: "😐",
  6: "🙂", 7: "😊", 8: "😄", 9: "😁", 10: "🤩",
};

function getMoodColor(mood: number, primary: string, destructive: string): string {
  if (mood >= 8) return primary;
  if (mood >= 5) return "#f59e0b";
  return destructive;
}

function keyFromMood(mood: number): MoodKey {
  if (mood <= 2) return "sad";
  if (mood === 3) return "anxious";
  if (mood === 4) return "numb";
  if (mood <= 6) return "okay";
  if (mood === 7) return "hopeful";
  if (mood === 8) return "grateful";
  return "motivated";
}

export default function CheckInScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { addMoodEntry, moodEntries } = useSage();
  const [mood, setMood] = useState(5);
  const [note, setNote] = useState("");
  const [saved, setSaved] = useState(false);
  const [quoteIndex, setQuoteIndex] = useState(0);

  const selectedMoodKey = keyFromMood(mood);
  const quotes = MOOD_QUOTES[selectedMoodKey];
  const quote = quotes[quoteIndex % quotes.length];
  const moodColor = getMoodColor(mood, colors.primary, colors.destructive);

  const todayEntry = useMemo(() => {
    const today = new Date().toDateString();
    return moodEntries.find((e) => new Date(e.createdAt).toDateString() === today);
  }, [moodEntries]);

  function setMoodFromTile(key: MoodKey) {
    const option = MOOD_OPTIONS.find((item) => item.key === key);
    if (!option) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setMood(option.score);
    setQuoteIndex(0);
  }

  function handleSave() {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    addMoodEntry(mood, note);
    setNote("");
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  function newQuote() {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setQuoteIndex((prev) => (prev + 1) % quotes.length);
  }

  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const bottomPad = 24;

  return (
    <KeyboardAvoidingView
      style={[styles.root, { backgroundColor: colors.background }]}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: topPad + 16, paddingBottom: bottomPad + 24 },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Text style={[styles.title, { color: colors.foreground, fontFamily: "Inter_700Bold" }]}>
          Check In
        </Text>
        <Text style={[styles.subtitle, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
          How are you feeling right now?
        </Text>

        {todayEntry && (
          <View style={[styles.todayBanner, { backgroundColor: colors.muted, borderColor: colors.border }]}>
            <Feather name="check-circle" size={14} color={colors.primary} />
            <Text style={[styles.todayText, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
              You checked in today with a mood of {todayEntry.mood}/10
            </Text>
          </View>
        )}

        <View style={[styles.moodDisplay, { borderColor: colors.border, backgroundColor: colors.card }]}>
          <Text style={[styles.moodEmoji]}>{MOOD_EMOJIS[mood]}</Text>
          <Text style={[styles.moodNumber, { color: moodColor, fontFamily: "Inter_700Bold" }]}>
            {mood}
          </Text>
          <Text style={[styles.moodLabel, { color: colors.foreground, fontFamily: "Inter_600SemiBold" }]}>
            {MOOD_LABELS[mood]}
          </Text>
        </View>

        <View style={styles.sliderRow}>
          {Array.from({ length: 10 }, (_, i) => i + 1).map((val) => (
            <Pressable
              key={val}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                setMood(val);
                setQuoteIndex(0);
              }}
              style={[
                styles.sliderButton,
                {
                  backgroundColor:
                    val === mood
                      ? moodColor
                      : val <= mood
                      ? moodColor + "40"
                      : colors.muted,
                  borderColor: val === mood ? moodColor : colors.border,
                },
              ]}
            >
              <Text
                style={[
                  styles.sliderNum,
                  {
                    color: val === mood ? "#fff" : colors.mutedForeground,
                    fontFamily: "Inter_600SemiBold",
                  },
                ]}
              >
                {val}
              </Text>
            </Pressable>
          ))}
        </View>

        <View style={styles.extremes}>
          <Text style={[styles.extreme, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
            Very low
          </Text>
          <Text style={[styles.extreme, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
            Very high
          </Text>
        </View>

        <View style={[styles.quoteSection, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.quoteSectionTitle, { color: colors.foreground, fontFamily: "Inter_700Bold" }]}>
            For this mood
          </Text>
          <View style={styles.moodGrid}>
            {MOOD_OPTIONS.map((item) => {
              const active = item.key === selectedMoodKey;
              return (
                <Pressable
                  key={item.key}
                  onPress={() => setMoodFromTile(item.key)}
                  style={({ pressed }) => [
                    styles.moodTile,
                    {
                      backgroundColor: active ? colors.primary + "18" : colors.muted,
                      borderColor: active ? colors.primary : colors.border,
                      shadowColor: colors.primary,
                    },
                    active && styles.moodTileActive,
                    { opacity: pressed ? 0.78 : 1 },
                  ]}
                >
                  <Text style={styles.tileEmoji}>{item.emoji}</Text>
                  <Text style={[
                    styles.tileLabel,
                    { color: active ? colors.primary : colors.mutedForeground, fontFamily: "Inter_600SemiBold" },
                  ]}>
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={[styles.quoteCard, { backgroundColor: colors.muted, borderColor: colors.border }]}>
            <Text style={[styles.quoteMark, { color: colors.primary + "18" }]}>"</Text>
            <Text style={[styles.quoteText, { color: colors.foreground }]}>{quote.quote}</Text>
            <Text style={[styles.author, { color: colors.primary, fontFamily: "Inter_600SemiBold" }]}>- {quote.author}</Text>

            <View style={[styles.reflectCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={[styles.reflectLabel, { color: colors.primary, fontFamily: "Inter_600SemiBold" }]}>Reflect</Text>
              <Text style={[styles.prompt, { color: colors.foreground }]}>{quote.prompt}</Text>
            </View>

            <Pressable onPress={newQuote} style={({ pressed }) => [styles.newQuoteButton, { opacity: pressed ? 0.7 : 1 }]}>
              <Feather name="refresh-cw" size={15} color={colors.primary} />
              <Text style={[styles.newQuoteText, { color: colors.primary, fontFamily: "Inter_600SemiBold" }]}>New quote</Text>
            </Pressable>
          </View>
        </View>

        <Text style={[styles.noteLabel, { color: colors.foreground, fontFamily: "Inter_600SemiBold" }]}>
          Add a note (optional)
        </Text>
        <TextInput
          style={[
            styles.noteInput,
            {
              backgroundColor: colors.card,
              borderColor: colors.border,
              color: colors.foreground,
              fontFamily: "Inter_400Regular",
            },
          ]}
          placeholder="What's on your mind?"
          placeholderTextColor={colors.mutedForeground}
          value={note}
          onChangeText={setNote}
          multiline
          numberOfLines={3}
          textAlignVertical="top"
        />

        <Pressable
          onPress={handleSave}
          style={({ pressed }) => [
            styles.saveButton,
            { backgroundColor: saved ? colors.accent : moodColor, opacity: pressed ? 0.8 : 1 },
          ]}
        >
          <Feather name={saved ? "check" : "save"} size={18} color="#fff" />
          <Text style={[styles.saveText, { fontFamily: "Inter_600SemiBold" }]}>
            {saved ? "Saved!" : "Save Check-In"}
          </Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { paddingHorizontal: 20, gap: 16 },
  title: { fontSize: 28 },
  subtitle: { fontSize: 14, marginTop: -8 },
  todayBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
  },
  todayText: { fontSize: 13, flex: 1 },
  moodDisplay: {
    alignItems: "center",
    paddingVertical: 28,
    borderRadius: 16,
    borderWidth: 1,
    gap: 6,
  },
  moodEmoji: { fontSize: 48 },
  moodNumber: { fontSize: 42 },
  moodLabel: { fontSize: 16 },
  sliderRow: {
    flexDirection: "row",
    gap: 6,
  },
  sliderButton: {
    flex: 1,
    aspectRatio: 1,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  sliderNum: { fontSize: 12 },
  extremes: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: -10,
  },
  extreme: { fontSize: 11 },
  quoteSection: {
    borderWidth: 1,
    borderRadius: 18,
    padding: 14,
    gap: 16,
  },
  quoteSectionTitle: {
    fontSize: 15,
  },
  moodGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
    justifyContent: "space-between",
  },
  moodTile: {
    width: "21.5%",
    minWidth: 66,
    aspectRatio: 1,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
  },
  moodTileActive: {
    shadowOpacity: 0.3,
    shadowRadius: 16,
    elevation: 5,
  },
  tileEmoji: { fontSize: 24 },
  tileLabel: { fontSize: 11 },
  quoteCard: {
    borderRadius: 24,
    borderWidth: 1,
    paddingHorizontal: 22,
    paddingTop: 26,
    paddingBottom: 20,
    gap: 14,
  },
  quoteMark: {
    position: "absolute",
    top: 14,
    left: 20,
    fontSize: 70,
    fontFamily: "serif",
  },
  quoteText: {
    fontSize: 22,
    lineHeight: 34,
    fontFamily: Platform.select({ ios: "Georgia", android: "serif", default: "serif" }),
  },
  author: {
    fontSize: 11,
    letterSpacing: 3,
    textTransform: "uppercase",
  },
  reflectCard: {
    marginTop: 4,
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    gap: 8,
  },
  reflectLabel: { fontSize: 13 },
  prompt: {
    fontSize: 14,
    lineHeight: 22,
    fontStyle: "italic",
    fontFamily: Platform.select({ ios: "Georgia", android: "serif", default: "serif" }),
  },
  newQuoteButton: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 8, alignSelf: "flex-start" },
  newQuoteText: { fontSize: 14 },
  noteLabel: { fontSize: 14 },
  noteInput: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    fontSize: 14,
    minHeight: 90,
  },
  saveButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 16,
    borderRadius: 14,
    marginTop: 4,
  },
  saveText: { color: "#fff", fontSize: 16 },
});
