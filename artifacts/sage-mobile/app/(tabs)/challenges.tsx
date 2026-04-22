import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import React, { useRef, useState } from "react";
import {
  Animated,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSage, ChallengeEntry } from "@/context/SageContext";
import { useColors } from "@/hooks/useColors";

type ColorTokens = ReturnType<typeof useColors>;

const PROMPTS = [
  "I'm not good enough",
  "Everything always goes wrong",
  "No one really cares about me",
  "I always mess things up",
  "Things will never get better",
];

function ChallengeCard({ entry, colors }: { entry: ChallengeEntry; colors: ColorTokens }) {
  return (
    <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={styles.cardSection}>
        <View style={[styles.badge, { backgroundColor: colors.destructive + "20" }]}>
          <Text style={[styles.badgeText, { color: colors.destructive, fontFamily: "Inter_500Medium" }]}>
            Thought
          </Text>
        </View>
        <Text style={[styles.cardText, { color: colors.foreground, fontFamily: "Inter_400Regular" }]}>
          {entry.thought}
        </Text>
      </View>
      <View style={[styles.divider, { backgroundColor: colors.border }]} />
      <View style={styles.cardSection}>
        <View style={[styles.badge, { backgroundColor: colors.primary + "20" }]}>
          <Text style={[styles.badgeText, { color: colors.primary, fontFamily: "Inter_500Medium" }]}>
            Reframe
          </Text>
        </View>
        <Text style={[styles.cardText, { color: colors.foreground, fontFamily: "Inter_400Regular" }]}>
          {entry.reframe}
        </Text>
      </View>
      <Text style={[styles.date, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
        {new Date(entry.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
      </Text>
    </View>
  );
}

export default function ChallengesScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { height: SCREEN_H } = useWindowDimensions();
  const { challengeEntries, addChallengeEntry } = useSage();

  const [showForm, setShowForm] = useState(false);
  const [thought, setThought] = useState("");
  const [reframe, setReframe] = useState("");

  const useDriver = Platform.OS !== "web";
  const slideAnim = useRef(new Animated.Value(SCREEN_H)).current;
  const backdropAnim = useRef(new Animated.Value(0)).current;

  const canSave = thought.trim().length > 0 && reframe.trim().length > 0;
  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const bottomPad = 24;

  function openForm() {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setShowForm(true);
    Animated.parallel([
      Animated.spring(slideAnim, {
        toValue: 0,
        useNativeDriver: useDriver,
        friction: 9,
        tension: 110,
      }),
      Animated.timing(backdropAnim, {
        toValue: 1,
        duration: 280,
        useNativeDriver: useDriver,
      }),
    ]).start();
  }

  function closeForm() {
    Animated.parallel([
      Animated.timing(slideAnim, {
        toValue: SCREEN_H,
        duration: 260,
        useNativeDriver: useDriver,
      }),
      Animated.timing(backdropAnim, {
        toValue: 0,
        duration: 220,
        useNativeDriver: useDriver,
      }),
    ]).start(() => {
      setShowForm(false);
      setThought("");
      setReframe("");
    });
  }

  function handleSave() {
    if (!canSave) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    addChallengeEntry(thought.trim(), reframe.trim());
    closeForm();
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* ── Header ────────────────────────────────────── */}
      <View style={[styles.header, { paddingTop: topPad + 16 }]}>
        <Text style={[styles.title, { color: colors.foreground, fontFamily: "Inter_700Bold" }]}>
          Challenges
        </Text>
        <Pressable
          onPress={openForm}
          style={[styles.addBtn, { backgroundColor: colors.primary }]}
        >
          <Feather name="plus" size={20} color="#fff" />
        </Pressable>
      </View>

      {/* ── Entry list ────────────────────────────────── */}
      {challengeEntries.length === 0 ? (
        <View style={styles.empty}>
          <View style={[styles.emptyIcon, { backgroundColor: colors.muted }]}>
            <Feather name="zap" size={32} color={colors.primary} />
          </View>
          <Text style={[styles.emptyTitle, { color: colors.foreground, fontFamily: "Inter_600SemiBold" }]}>
            No challenges yet
          </Text>
          <Text style={[styles.emptySubtitle, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
            Reframe difficult thoughts by identifying them and finding a balanced perspective.
          </Text>
        </View>
      ) : (
        <FlatList
          data={challengeEntries}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => <ChallengeCard entry={item} colors={colors} />}
          contentContainerStyle={[styles.list, { paddingBottom: bottomPad + 24 }]}
          showsVerticalScrollIndicator={false}
        />
      )}

      {/* ── Slide-up form ─────────────────────────────── */}
      {showForm && (
        <>
          {/* Backdrop — pure visual */}
          <Animated.View
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFill,
              { backgroundColor: "rgba(0,0,0,0.45)", opacity: backdropAnim },
            ]}
          />

          {/* Dismiss tap target */}
          <Pressable style={StyleSheet.absoluteFill} onPress={closeForm} />

          {/* Form sheet */}
          <Animated.View
            style={[
              styles.formSheet,
              {
                backgroundColor: colors.card,
                transform: [{ translateY: slideAnim }],
              },
            ]}
          >
            {/* Drag handle */}
            <View style={styles.handleWrap}>
              <View style={[styles.handle, { backgroundColor: colors.border }]} />
            </View>

            <KeyboardAvoidingView
              style={{ flex: 1 }}
              behavior={Platform.OS === "ios" ? "padding" : "height"}
              keyboardVerticalOffset={0}
            >
              <ScrollView
                contentContainerStyle={styles.formScroll}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
              >
                {/* Form header */}
                <View style={styles.formHead}>
                  <View style={[styles.formIconWrap, { backgroundColor: colors.primary + "18" }]}>
                    <Feather name="zap" size={18} color={colors.primary} />
                  </View>
                  <Text style={[styles.formTitle, { color: colors.foreground, fontFamily: "Inter_700Bold" }]}>
                    New Challenge
                  </Text>
                  <Text style={[styles.formSubtitle, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
                    Name the thought, then reframe it.
                  </Text>
                </View>

                {/* Difficult thought */}
                <Text style={[styles.fieldLabel, { color: colors.foreground, fontFamily: "Inter_600SemiBold" }]}>
                  Difficult thought
                </Text>
                <Text style={[styles.fieldHint, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
                  Write the thought that's troubling you, as clearly as you can.
                </Text>
                <View style={[styles.fieldWrap, { backgroundColor: colors.muted, borderColor: thought.trim() ? colors.destructive + "60" : colors.border }]}>
                  <TextInput
                    style={[styles.fieldInput, { color: colors.foreground, fontFamily: "Inter_400Regular" }]}
                    placeholder="e.g. I'm not good enough"
                    placeholderTextColor={colors.mutedForeground}
                    value={thought}
                    onChangeText={setThought}
                    multiline
                    textAlignVertical="top"
                    autoFocus
                  />
                </View>

                {/* Quick prompts */}
                <Text style={[styles.fieldLabel, { color: colors.foreground, fontFamily: "Inter_600SemiBold" }]}>
                  Quick prompts
                </Text>
                <View style={styles.prompts}>
                  {PROMPTS.map((p) => (
                    <Pressable
                      key={p}
                      onPress={() => setThought(p)}
                      style={({ pressed }) => [
                        styles.prompt,
                        {
                          backgroundColor: thought === p ? colors.destructive + "20" : colors.background,
                          borderColor: thought === p ? colors.destructive + "60" : colors.border,
                          opacity: pressed ? 0.7 : 1,
                        },
                      ]}
                    >
                      <Text style={[styles.promptText, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
                        {p}
                      </Text>
                    </Pressable>
                  ))}
                </View>

                {/* Balanced reframe */}
                <Text style={[styles.fieldLabel, { color: colors.foreground, fontFamily: "Inter_600SemiBold" }]}>
                  Balanced reframe
                </Text>
                <Text style={[styles.fieldHint, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
                  How might you look at this more compassionately or realistically?
                </Text>
                <View style={[styles.fieldWrap, { backgroundColor: colors.muted, borderColor: reframe.trim() ? colors.primary + "60" : colors.border }]}>
                  <TextInput
                    style={[styles.fieldInput, { color: colors.foreground, fontFamily: "Inter_400Regular" }]}
                    placeholder="e.g. I'm learning and growing, and that takes time"
                    placeholderTextColor={colors.mutedForeground}
                    value={reframe}
                    onChangeText={setReframe}
                    multiline
                    textAlignVertical="top"
                  />
                </View>

                {/* Actions */}
                <View style={styles.formActions}>
                  <Pressable
                    onPress={closeForm}
                    style={({ pressed }) => [
                      styles.btnCancel,
                      { borderColor: colors.border, backgroundColor: colors.background, opacity: pressed ? 0.7 : 1 },
                    ]}
                  >
                    <Text style={[styles.btnCancelText, { color: colors.mutedForeground, fontFamily: "Inter_500Medium" }]}>
                      Discard
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={handleSave}
                    style={({ pressed }) => [
                      styles.btnSave,
                      { backgroundColor: canSave ? colors.primary : colors.muted, opacity: pressed ? 0.85 : 1 },
                    ]}
                  >
                    <Feather name="check" size={16} color={canSave ? "#fff" : colors.mutedForeground} />
                    <Text style={[styles.btnSaveText, { color: canSave ? "#fff" : colors.mutedForeground, fontFamily: "Inter_600SemiBold" }]}>
                      Save
                    </Text>
                  </Pressable>
                </View>
              </ScrollView>
            </KeyboardAvoidingView>
          </Animated.View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, overflow: "hidden" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingBottom: 16,
  },
  title: { fontSize: 28 },
  addBtn: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },

  list: { paddingHorizontal: 20, gap: 12, paddingTop: 4 },
  card: { padding: 16, borderRadius: 14, borderWidth: 1, gap: 12 },
  cardSection: { gap: 8 },
  badge: { alignSelf: "flex-start", paddingHorizontal: 10, paddingVertical: 3, borderRadius: 6 },
  badgeText: { fontSize: 11, textTransform: "uppercase", letterSpacing: 0.5 },
  cardText: { fontSize: 14, lineHeight: 20 },
  divider: { height: 1 },
  date: { fontSize: 11, textAlign: "right" },

  empty: { flex: 1, alignItems: "center", justifyContent: "center", gap: 14, paddingHorizontal: 40 },
  emptyIcon: { width: 72, height: 72, borderRadius: 36, alignItems: "center", justifyContent: "center" },
  emptyTitle: { fontSize: 18 },
  emptySubtitle: { fontSize: 13, textAlign: "center", lineHeight: 19 },

  formSheet: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    height: "92%",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    overflow: "hidden",
  },
  handleWrap: { alignItems: "center", paddingTop: 10, paddingBottom: 2 },
  handle: { width: 36, height: 4, borderRadius: 2 },

  formScroll: { paddingHorizontal: 20, paddingBottom: 40, gap: 10 },
  formHead: { alignItems: "center", paddingVertical: 8, gap: 4 },
  formIconWrap: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", marginBottom: 4 },
  formTitle: { fontSize: 20 },
  formSubtitle: { fontSize: 12 },

  fieldLabel: { fontSize: 14, marginTop: 4 },
  fieldHint: { fontSize: 12, lineHeight: 17, marginTop: -4 },
  fieldWrap: { borderWidth: 1.5, borderRadius: 14, padding: 14 },
  fieldInput: { fontSize: 14, lineHeight: 21, minHeight: 72 },

  prompts: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  prompt: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20, borderWidth: 1 },
  promptText: { fontSize: 12 },

  formActions: { flexDirection: "row", gap: 10, marginTop: 4 },
  btnCancel: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  btnCancelText: { fontSize: 14 },
  btnSave: {
    flex: 2,
    paddingVertical: 14,
    borderRadius: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
  },
  btnSaveText: { fontSize: 15 },
});
