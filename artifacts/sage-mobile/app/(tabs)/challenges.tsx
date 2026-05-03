import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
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
import { useSage } from "@/context/SageContext";
import { useColors } from "@/hooks/useColors";

type PatternKey =
  | "catastrophising"
  | "all_or_nothing"
  | "mind_reading"
  | "should_statements"
  | "mental_filter"
  | "personalisation"
  | "other";

type PatternOption = {
  key: PatternKey;
  title: string;
  description: string;
  gentleFrame: string;
};

const PATTERN_OPTIONS: PatternOption[] = [
  {
    key: "catastrophising",
    title: "Catastrophising",
    description: "Assuming the worst will happen",
    gentleFrame: "Your mind may be jumping straight to the most painful outcome.",
  },
  {
    key: "all_or_nothing",
    title: "All-or-Nothing",
    description: "Seeing things as perfect or total failure",
    gentleFrame: "This thought may be pushing you into extremes instead of leaving room for nuance.",
  },
  {
    key: "mind_reading",
    title: "Mind Reading",
    description: "Assuming you know what others think",
    gentleFrame: "It sounds like your mind may be filling in other people's thoughts without real proof.",
  },
  {
    key: "should_statements",
    title: "'Should' Statements",
    description: "Rigid rules about how things must be",
    gentleFrame: "There may be a harsh inner rule here about how you must show up or cope.",
  },
  {
    key: "mental_filter",
    title: "Mental Filter",
    description: "Focusing only on the negatives",
    gentleFrame: "This thought may be narrowing your attention to what hurts while leaving out the fuller picture.",
  },
  {
    key: "personalisation",
    title: "Personalisation",
    description: "Blaming yourself for things outside control",
    gentleFrame: "You may be carrying more responsibility here than actually belongs to you.",
  },
  {
    key: "other",
    title: "Other",
    description: "Describe your own pattern",
    gentleFrame: "There seems to be a pattern here that matters, even if it does not fit a neat label yet.",
  },
];

const STEP_META = [
  { step: 1, label: "Thought" },
  { step: 2, label: "Pattern" },
  { step: 3, label: "Reframe" },
] as const;

function getRelativeLuminance(hexColor: string) {
  if (!hexColor.startsWith("#")) return 0;
  let value = hexColor.slice(1);
  if (value.length === 3) {
    value = value
      .split("")
      .map((part) => part + part)
      .join("");
  }
  if (value.length !== 6) return 0;

  const rgb = [0, 2, 4].map((start) => Number.parseInt(value.slice(start, start + 2), 16) / 255);
  const [r, g, b] = rgb.map((channel) =>
    channel <= 0.03928 ? channel / 12.92 : Math.pow((channel + 0.055) / 1.055, 2.4)
  );

  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function buildReframe(thought: string, pattern?: PatternOption, customPattern: string = "") {
  const trimmedThought = thought.trim();
  const cleanThought = trimmedThought.replace(/^"+|"+$/g, "");
  const displayedThought = cleanThought || trimmedThought;
  const quotedThought = displayedThought ? `"${displayedThought}"` : "this thought";
  const lowerThought = displayedThought.toLowerCase();
  const customLabel = customPattern.trim().toLowerCase();

  let opening =
    `I can sense that ${quotedThought} feels overwhelming right now, and it's completely understandable to feel that way.`;

  if (lowerThought.includes("always") || lowerThought.includes("never")) {
    opening =
      `I can sense how absolute ${quotedThought} feels right now, and when a thought lands that hard it can make everything else disappear for a moment.`;
  } else if (lowerThought.includes("nobody") || lowerThought.includes("no one")) {
    opening =
      `I can feel the loneliness inside ${quotedThought}, and thoughts like that can sound especially convincing when you already feel tender or alone.`;
  } else if (lowerThought.includes("not good enough")) {
    opening =
      `I can hear the ache inside ${quotedThought}, and it makes sense that a thought like this would leave you feeling small, exposed, or discouraged.`;
  } else if (lowerThought === "it") {
    opening =
      `I can sense that ${quotedThought} feels overwhelming right now, and it's completely understandable to feel that way.`;
  }

  let middle =
    `Sometimes, our minds compress complicated feelings into one sharp sentence, but that sentence is rarely the whole truth.`;

  if (pattern?.key === "other" && customLabel) {
    middle =
      `The pattern you noticed, ${customLabel}, may be shaping how this moment looks from the inside, even if it is not telling the whole story.`;
  } else if (pattern?.key) {
    middle = pattern.gentleFrame;
  }

  let ending =
    `It may help to hold this thought a little more gently and remember that what hurts right now does not automatically define who you are, what others feel about you, or what happens next.`;

  if (pattern?.key === "catastrophising") {
    ending =
      `It may help to remember that fear often rushes ahead and paints the darkest ending first. This moment can feel intense without meaning the worst outcome is already on its way.`;
  } else if (pattern?.key === "all_or_nothing") {
    ending =
      `It may help to remember that life is rarely as total as this thought makes it seem. Something can feel painful, disappointing, or unfinished without meaning everything is broken.`;
  } else if (pattern?.key === "mind_reading") {
    ending =
      `It may help to remember that your mind is trying to fill in blanks it cannot truly know. What you fear others think may be a reflection of your worry, not a settled fact.`;
  } else if (pattern?.key === "should_statements") {
    ending =
      `It may help to loosen the rule hidden inside this thought. You are allowed to be imperfect, uncertain, and still worthy of patience while you find your footing.`;
  } else if (pattern?.key === "mental_filter") {
    ending =
      `It may help to remember that pain narrows attention. What feels loudest right now is real, but it may not be the only truth in the room.`;
  } else if (pattern?.key === "personalisation") {
    ending =
      `It may help to remember that not everything difficult belongs on your shoulders. You can care deeply without turning yourself into the cause of every hard thing around you.`;
  } else if (lowerThought === "it") {
    ending =
      `Sometimes, one small word ends up carrying an entire emotional storm. It can be helpful to stay curious about what ${quotedThought} is really pointing to beneath the surface, and to remember that even this feeling can be met with tenderness rather than judgment.`;
  }

  return `${opening}\n\n${middle} ${ending}`;
}

function StepHeader({
  colors,
  title,
  subtitle,
}: {
  colors: ReturnType<typeof useColors>;
  title: string;
  subtitle?: string;
}) {
  return (
    <View style={styles.headerBlock}>
      <Text
        style={[
          styles.eyebrow,
          { color: colors.primary + "BB", fontFamily: "Inter_500Medium" },
        ]}
      >
        Reframe
      </Text>
      <Text style={[styles.heroTitle, { color: colors.foreground }]}>
        {title}
      </Text>
      {subtitle ? (
        <Text
          style={[
            styles.heroSubtitle,
            { color: colors.mutedForeground, fontFamily: "Inter_400Regular" },
          ]}
        >
          {subtitle}
        </Text>
      ) : null}
    </View>
  );
}

function ThoughtPreview({
  colors,
  label,
  value,
}: {
  colors: ReturnType<typeof useColors>;
  label: string;
  value: string;
}) {
  return (
    <View style={[styles.previewCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <Text
        style={[
          styles.previewLabel,
          { color: colors.mutedForeground, fontFamily: "Inter_500Medium" },
        ]}
      >
        {label}
      </Text>
      <Text style={[styles.previewThought, { color: colors.foreground }]}>
        "{value.trim()}"
      </Text>
    </View>
  );
}

export default function ChallengesScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { addChallengeEntry, challengeEntries } = useSage();

  const topPad = Platform.OS === "web" ? 30 : insets.top + 18;
  const bottomPad = Platform.OS === "web" ? 32 : insets.bottom + 28;

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [thought, setThought] = useState("");
  const [selectedPattern, setSelectedPattern] = useState<PatternKey | null>(null);
  const [customPattern, setCustomPattern] = useState("");
  const [generatedReframe, setGeneratedReframe] = useState("");
  const transitionAnim = useRef(new Animated.Value(1)).current;
  const reframeTextAnim = useRef(new Animated.Value(0)).current;

  const selectedPatternOption = useMemo(
    () => PATTERN_OPTIONS.find((option) => option.key === selectedPattern),
    [selectedPattern]
  );
  const backgroundLuminance = useMemo(
    () => getRelativeLuminance(colors.background),
    [colors.background]
  );
  const glowStrength = backgroundLuminance < 0.12 ? 0.28 : backgroundLuminance < 0.22 ? 0.2 : 0.12;
  const glowRadius = backgroundLuminance < 0.12 ? 28 : backgroundLuminance < 0.22 ? 22 : 14;
  const borderStrength = backgroundLuminance < 0.12 ? "44" : backgroundLuminance < 0.22 ? "34" : "22";

  const recentCount = challengeEntries.length;
  const canContinue = thought.trim().length > 0;
  const canReframe = selectedPattern !== "other" || customPattern.trim().length > 0;

  useEffect(() => {
    transitionAnim.setValue(0.86);
    Animated.spring(transitionAnim, {
      toValue: 1,
      damping: 18,
      stiffness: 160,
      mass: 0.7,
      useNativeDriver: true,
    }).start();
  }, [step, transitionAnim]);

  useEffect(() => {
    if (step !== 3) {
      reframeTextAnim.setValue(0);
      return;
    }

    reframeTextAnim.setValue(0);
    Animated.timing(reframeTextAnim, {
      toValue: 1,
      duration: 420,
      delay: 110,
      useNativeDriver: true,
    }).start();
  }, [step, reframeTextAnim]);

  function handleContinue() {
    if (!canContinue) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setStep(2);
  }

  function handleBack() {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setStep(1);
  }

  function handleReframe() {
    const reframe = buildReframe(thought, selectedPatternOption, customPattern);
    setGeneratedReframe(reframe);
    addChallengeEntry(thought.trim(), reframe);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setStep(3);
  }

  function resetFlow() {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setThought("");
    setSelectedPattern(null);
    setCustomPattern("");
    setGeneratedReframe("");
    setStep(1);
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View pointerEvents="none" style={styles.glowLayer}>
        <LinearGradient
          colors={[
            colors.primary + "18",
            colors.primary + "08",
            "rgba(8,10,18,0)",
          ]}
          start={{ x: 0.85, y: 0 }}
          end={{ x: 0.2, y: 0.75 }}
          style={styles.headerGlow}
        />
        <LinearGradient
          colors={[
            colors.primary + "10",
            "rgba(8,10,18,0)",
          ]}
          start={{ x: 0.2, y: 0 }}
          end={{ x: 0.8, y: 1 }}
          style={styles.sideGlow}
        />
      </View>

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={Platform.OS === "ios" ? 12 : 0}
      >
        <ScrollView
          contentContainerStyle={[
            styles.scroll,
            { paddingTop: topPad, paddingBottom: bottomPad },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.progressRow}>
            {STEP_META.map((item) => {
              const isActive = item.step === step;
              const isComplete = item.step < step;
              return (
                <View key={item.step} style={styles.progressItem}>
                  <View
                    style={[
                      styles.progressPill,
                      {
                        backgroundColor: isActive || isComplete ? colors.primary : colors.card,
                        opacity: isActive ? 1 : isComplete ? 0.72 : 1,
                      },
                    ]}
                  />
                  <Text
                    style={[
                      styles.progressLabel,
                      {
                        color: isActive ? colors.foreground : colors.mutedForeground,
                        fontFamily: isActive ? "Inter_600SemiBold" : "Inter_500Medium",
                      },
                    ]}
                  >
                    {item.label}
                  </Text>
                </View>
              );
            })}
          </View>

          <Animated.View
            style={[
              styles.stepStage,
              {
                opacity: transitionAnim,
                transform: [
                  {
                    translateY: transitionAnim.interpolate({
                      inputRange: [0.86, 1],
                      outputRange: [18, 0],
                    }),
                  },
                ],
              },
            ]}
          >
          {step === 1 ? (
            <>
              <StepHeader
                colors={colors}
                title={"Reframe what's\nweighing on you."}
                subtitle={
                  recentCount > 0
                    ? `${recentCount} saved reframes are still tucked into your history.`
                    : undefined
                }
              />

              <Text
                style={[
                  styles.promptLabel,
                  { color: colors.mutedForeground, fontFamily: "Inter_500Medium" },
                ]}
              >
                What thought feels heavy right now?
              </Text>

              <View
                style={[
                  styles.thoughtInputWrap,
                  {
                    backgroundColor: colors.card,
                    borderColor: thought.trim() ? colors.primary + "50" : colors.border,
                  },
                ]}
              >
                <TextInput
                  style={[
                    styles.thoughtInput,
                    { color: colors.foreground, fontFamily: "Inter_400Regular" },
                  ]}
                  placeholder="e.g. I always mess things up. Nobody really likes me..."
                  placeholderTextColor={colors.mutedForeground}
                  value={thought}
                  onChangeText={setThought}
                  multiline
                  textAlignVertical="top"
                  autoFocus
                />
              </View>

              <Pressable
                onPress={handleContinue}
                disabled={!canContinue}
                style={({ pressed }) => [
                  styles.primaryButton,
                  {
                    backgroundColor: canContinue ? colors.primary : colors.card,
                    opacity: pressed ? 0.88 : 1,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.primaryButtonText,
                    {
                      color: canContinue ? "#11131a" : colors.mutedForeground,
                      fontFamily: "Inter_600SemiBold",
                    },
                  ]}
                >
                  Continue →
                </Text>
              </Pressable>
            </>
          ) : null}

          {step === 2 ? (
            <>
              <StepHeader colors={colors} title={"Reframe what's\nweighing on you."} />

              <ThoughtPreview colors={colors} label="Your thought" value={thought} />

              <Text
                style={[
                  styles.promptLabel,
                  { color: colors.mutedForeground, fontFamily: "Inter_500Medium" },
                ]}
              >
                Do any of these patterns feel familiar? (optional)
              </Text>

              <View style={styles.patternList}>
                {PATTERN_OPTIONS.map((option) => {
                  const selected = selectedPattern === option.key;
                  return (
                    <Pressable
                      key={option.key}
                      onPress={() => {
                        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                        setSelectedPattern((current) =>
                          current === option.key ? null : option.key
                        );
                      }}
                      style={({ pressed }) => [
                        styles.patternCard,
                        {
                          backgroundColor: colors.card,
                          borderColor: selected ? colors.primary : colors.border,
                          shadowColor: selected ? colors.primary : "transparent",
                          shadowOpacity: selected ? 0.18 : 0,
                          shadowRadius: selected ? 18 : 0,
                          shadowOffset: { width: 0, height: 0 },
                          elevation: selected ? 5 : 0,
                          opacity: pressed ? 0.84 : 1,
                        },
                      ]}
                    >
                      <View style={styles.patternTextBlock}>
                        <Text
                          style={[
                            styles.patternTitle,
                            { color: colors.foreground, fontFamily: "Inter_600SemiBold" },
                          ]}
                        >
                          {option.title}
                        </Text>
                        <Text
                          style={[
                            styles.patternDescription,
                            { color: colors.mutedForeground, fontFamily: "Inter_400Regular" },
                          ]}
                        >
                          {option.description}
                        </Text>
                      </View>
                      {selected ? (
                        <View
                          style={[
                            styles.patternCheck,
                            { backgroundColor: colors.primary },
                          ]}
                        >
                          <Feather name="check" size={14} color="#11131a" />
                        </View>
                      ) : null}
                    </Pressable>
                  );
                })}
              </View>

              {selectedPattern === "other" ? (
                <View
                  style={[
                    styles.otherInputWrap,
                    { backgroundColor: colors.card, borderColor: colors.border },
                  ]}
                >
                  <TextInput
                    style={[
                      styles.otherInput,
                      { color: colors.foreground, fontFamily: "Inter_400Regular" },
                    ]}
                    placeholder="Describe the pattern you notice"
                    placeholderTextColor={colors.mutedForeground}
                    value={customPattern}
                    onChangeText={setCustomPattern}
                  />
                </View>
              ) : null}

              {selectedPatternOption ? (
                <View
                  style={[
                    styles.selectionHintCard,
                    {
                      backgroundColor: colors.card,
                      borderColor: colors.primary + "30",
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.selectionHintText,
                      { color: colors.mutedForeground, fontFamily: "Inter_400Regular" },
                    ]}
                  >
                    {selectedPatternOption.key === "other" && customPattern.trim().length > 0
                      ? `We'll reframe this with extra care around the pattern you noticed: ${customPattern.trim()}.`
                      : selectedPatternOption.gentleFrame}
                  </Text>
                </View>
              ) : null}

              <View style={styles.actionRow}>
                <Pressable
                  onPress={handleBack}
                  style={({ pressed }) => [
                    styles.secondaryButton,
                    {
                      backgroundColor: colors.card,
                      borderColor: colors.border,
                      opacity: pressed ? 0.84 : 1,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.secondaryButtonText,
                      { color: colors.mutedForeground, fontFamily: "Inter_500Medium" },
                    ]}
                  >
                    ← Back
                  </Text>
                </Pressable>

                <Pressable
                  onPress={handleReframe}
                  disabled={!canReframe}
                  style={({ pressed }) => [
                    styles.primaryButton,
                    styles.flexButton,
                    {
                      backgroundColor: canReframe ? colors.primary : colors.card,
                      opacity: pressed ? 0.88 : 1,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.primaryButtonText,
                      {
                        color: canReframe ? "#11131a" : colors.mutedForeground,
                        fontFamily: "Inter_700Bold",
                      },
                    ]}
                  >
                    Reframe this thought →
                  </Text>
                </Pressable>
              </View>
            </>
          ) : null}

          {step === 3 ? (
            <>
              <StepHeader colors={colors} title={"Reframe what's\nweighing on you."} />

              <ThoughtPreview colors={colors} label="Original thought" value={thought} />

              <View
                style={[
                  styles.reframeCard,
                  {
                    backgroundColor: colors.card,
                    borderColor: colors.primary + borderStrength,
                    shadowColor: colors.primary,
                    shadowOpacity: glowStrength,
                    shadowRadius: glowRadius,
                    shadowOffset: { width: 0, height: 10 },
                    elevation: backgroundLuminance < 0.22 ? 8 : 4,
                  },
                ]}
              >
                <LinearGradient
                  pointerEvents="none"
                  colors={[
                    colors.primary + (backgroundLuminance < 0.12 ? "18" : "10"),
                    colors.primary + "06",
                    "rgba(8,10,18,0)",
                  ]}
                  start={{ x: 0.12, y: 0 }}
                  end={{ x: 0.85, y: 0.68 }}
                  style={styles.reframeCardGlow}
                />
                <Text
                  style={[
                    styles.reframeEyebrow,
                    { color: colors.primary + "BB", fontFamily: "Inter_500Medium" },
                  ]}
                >
                  A kinder way to see this
                </Text>
                {selectedPatternOption ? (
                  <View style={styles.patternTagRow}>
                    <Text
                      style={[
                        styles.patternTagLabel,
                        { color: colors.mutedForeground, fontFamily: "Inter_500Medium" },
                      ]}
                    >
                      Pattern noticed
                    </Text>
                    <Text
                      style={[
                        styles.patternTagValue,
                        { color: colors.primary, fontFamily: "Inter_600SemiBold" },
                      ]}
                    >
                      {selectedPatternOption.title}
                    </Text>
                  </View>
                ) : null}
                <Animated.Text
                  style={[
                    styles.reframeText,
                    {
                      color: colors.foreground,
                      opacity: reframeTextAnim,
                      transform: [
                        {
                          translateY: reframeTextAnim.interpolate({
                            inputRange: [0, 1],
                            outputRange: [10, 0],
                          }),
                        },
                      ],
                    },
                  ]}
                >
                  {generatedReframe}
                </Animated.Text>
              </View>

              <Pressable
                onPress={resetFlow}
                style={({ pressed }) => [
                  styles.resetButton,
                  {
                    backgroundColor: colors.card,
                    borderColor: colors.border,
                    opacity: pressed ? 0.86 : 1,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.resetButtonText,
                    { color: colors.foreground, fontFamily: "Inter_600SemiBold" },
                  ]}
                >
                  Reframe another thought
                </Text>
              </Pressable>
            </>
          ) : null}
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  flex: { flex: 1 },
  glowLayer: {
    ...StyleSheet.absoluteFillObject,
  },
  headerGlow: {
    position: "absolute",
    top: -80,
    right: -30,
    width: 300,
    height: 320,
    borderRadius: 160,
  },
  sideGlow: {
    position: "absolute",
    top: 120,
    left: -80,
    width: 220,
    height: 240,
    borderRadius: 120,
  },
  scroll: {
    paddingHorizontal: 22,
    gap: 18,
  },
  progressRow: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 8,
  },
  progressItem: {
    flex: 1,
    gap: 8,
  },
  progressPill: {
    height: 6,
    borderRadius: 999,
  },
  progressLabel: {
    fontSize: 12,
  },
  stepStage: {
    gap: 18,
  },
  headerBlock: {
    gap: 10,
    marginBottom: 2,
  },
  eyebrow: {
    fontSize: 12,
    letterSpacing: 2.6,
    textTransform: "uppercase",
  },
  heroTitle: {
    fontSize: 34,
    lineHeight: 47,
    fontFamily: Platform.select({ ios: "Georgia", android: "serif", default: "serif" }),
  },
  heroSubtitle: {
    fontSize: 13,
    lineHeight: 19,
    maxWidth: 280,
  },
  promptLabel: {
    fontSize: 14,
    lineHeight: 20,
  },
  thoughtInputWrap: {
    borderRadius: 18,
    borderWidth: 1.2,
    paddingHorizontal: 18,
    paddingVertical: 16,
    minHeight: 170,
  },
  thoughtInput: {
    minHeight: 132,
    fontSize: 14,
    lineHeight: 21,
  },
  primaryButton: {
    minHeight: 64,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 18,
  },
  primaryButtonText: {
    fontSize: 20,
  },
  previewCard: {
    borderRadius: 18,
    borderWidth: 1.2,
    paddingHorizontal: 18,
    paddingVertical: 16,
    gap: 8,
  },
  previewLabel: {
    fontSize: 13,
  },
  previewThought: {
    fontSize: 20,
    lineHeight: 30,
    fontFamily: Platform.select({ ios: "Georgia", android: "serif", default: "serif" }),
  },
  patternList: {
    gap: 12,
  },
  patternCard: {
    borderRadius: 18,
    borderWidth: 1.2,
    paddingHorizontal: 18,
    paddingVertical: 18,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  patternTextBlock: {
    flex: 1,
    gap: 4,
  },
  patternTitle: {
    fontSize: 15,
  },
  patternDescription: {
    fontSize: 13,
    lineHeight: 18,
  },
  patternCheck: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  otherInputWrap: {
    borderRadius: 16,
    borderWidth: 1.2,
    paddingHorizontal: 16,
  },
  otherInput: {
    minHeight: 52,
    fontSize: 14,
  },
  selectionHintCard: {
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 14,
    marginTop: -2,
  },
  selectionHintText: {
    fontSize: 13,
    lineHeight: 20,
  },
  actionRow: {
    flexDirection: "row",
    gap: 12,
    marginTop: 2,
  },
  secondaryButton: {
    width: 100,
    minHeight: 64,
    borderRadius: 18,
    borderWidth: 1.2,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
  },
  secondaryButtonText: {
    fontSize: 15,
  },
  flexButton: {
    flex: 1,
  },
  reframeCard: {
    borderRadius: 22,
    borderWidth: 1.2,
    paddingHorizontal: 22,
    paddingTop: 24,
    paddingBottom: 26,
    gap: 18,
    minHeight: 360,
    overflow: "hidden",
  },
  reframeCardGlow: {
    ...StyleSheet.absoluteFillObject,
  },
  reframeEyebrow: {
    fontSize: 12,
    letterSpacing: 2.5,
    textTransform: "uppercase",
  },
  patternTagRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingBottom: 2,
  },
  patternTagLabel: {
    fontSize: 12,
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  patternTagValue: {
    fontSize: 13,
  },
  reframeText: {
    fontSize: 19,
    lineHeight: 43,
    fontFamily: Platform.select({ ios: "Georgia", android: "serif", default: "serif" }),
  },
  resetButton: {
    minHeight: 72,
    borderRadius: 18,
    borderWidth: 1.2,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 18,
    marginTop: 10,
  },
  resetButtonText: {
    fontSize: 18,
  },
});
