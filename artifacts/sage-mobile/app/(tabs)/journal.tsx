import { Audio, AVPlaybackStatus } from "expo-av";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Alert,
  Animated,
  Easing,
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
import { useSage, JournalEntry } from "@/context/SageContext";
import { useColors } from "@/hooks/useColors";
import {
  requestAudioPermission,
  startRecording,
  stopRecording,
  copyAudioJournalLocally,
  formatDuration,
} from "@/utils/audioRecorder";

type ColorTokens = ReturnType<typeof useColors>;
type FormMode = "text" | "audio";
type AudioState = "idle" | "recording" | "preview";

const BAR_COUNT = 20;
const LIVE_BAR_COUNT = 28;
const MAX_RECORD_SECONDS = 600;

type WaveConfig = {
  centerBias: number;
  slowSpeed: number;
  fastSpeed: number;
  rippleSpeed: number;
  microSpeed: number;
  phase: number;
  offset: number;
  skew: number;
  pulseWeight: number;
};

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function createIdleBars() {
  return Array.from({ length: BAR_COUNT }, (_, index) => {
    const centerDistance = Math.abs(index - (BAR_COUNT - 1) / 2) / ((BAR_COUNT - 1) / 2);
    const centerBias = 1 - centerDistance ** 1.35;
    return 0.12 + centerBias * 0.22 + ((index % 3) - 1) * 0.015;
  });
}

function createWaveConfigs(count: number): WaveConfig[] {
  return Array.from({ length: count }, (_, index) => {
    const centerDistance = Math.abs(index - (count - 1) / 2) / ((count - 1) / 2);
    const centerBias = 1 - centerDistance ** 1.45;
    return {
      centerBias,
      slowSpeed: 0.7 + Math.random() * 1.1,
      fastSpeed: 2 + Math.random() * 3.8,
      rippleSpeed: 1.2 + Math.random() * 1.9,
      microSpeed: 0.8 + Math.random() * 1.4,
      phase: Math.random() * Math.PI * 2,
      offset: Math.random() * Math.PI * 2,
      skew: (Math.random() * 2 - 1) * (0.3 + centerBias * 0.7),
      pulseWeight: 0.65 + Math.random() * 0.5,
    };
  });
}

function Waveform({ bars, color, animated = false }: { bars: number[]; color: string; animated?: boolean }) {
  return (
    <View style={[waveStyles.container, animated && waveStyles.liveContainer]}>
      {bars.map((v, i) => (
        <View
          key={i}
          style={[
            waveStyles.bar,
            animated && waveStyles.liveBar,
            { height: Math.max(4, Math.min(animated ? 72 : 60, v * (animated ? 72 : 60))), backgroundColor: color, opacity: v < 0.05 ? 0.2 : 1 },
          ]}
        />
      ))}
    </View>
  );
}

function LiveRecordingWaveform({ color, intensity = 0.35 }: { color: string; intensity?: number }) {
  const configsRef = useRef<WaveConfig[]>(createWaveConfigs(LIVE_BAR_COUNT));
  const energyRef = useRef(clamp(intensity, 0, 1));
  const driftRef = useRef(Math.random() * Math.PI * 2);
  const [bars, setBars] = useState<number[]>(() =>
    configsRef.current.map((config) => 0.14 + config.centerBias * 0.22)
  );

  useEffect(() => {
    energyRef.current = clamp(intensity, 0, 1);
  }, [intensity]);

  useEffect(() => {
    const frame = setInterval(() => {
      const t = Date.now() / 1000;
      driftRef.current += 0.05;
      const drift = driftRef.current;
      const energy = 0.3 + energyRef.current * 0.7;
      const envelope =
        0.7 +
        0.18 * Math.sin(t * 0.8 + drift * 0.7) +
        0.12 * Math.sin(t * 1.35 + 1.2);

      setBars(
        configsRef.current.map((config, index) => {
          const centerShape = 0.14 + config.centerBias * 0.42;
          const slowPulse = 0.5 + 0.5 * Math.sin(t * config.slowSpeed + config.phase);
          const quickPulse = 0.5 + 0.5 * Math.sin(t * config.fastSpeed + config.offset);
          const ripple = 0.5 + 0.5 * Math.sin(t * config.rippleSpeed + index * 0.46 + drift);
          const shimmer = 0.5 + 0.5 * Math.sin(t * (6.5 + config.microSpeed) + config.phase * 0.7);
          const organicLift =
            centerShape * envelope * (0.55 + slowPulse * 0.4) +
            quickPulse * 0.18 * config.pulseWeight +
            ripple * 0.14 +
            shimmer * 0.06 +
            config.skew * 0.04 * (0.5 + 0.5 * Math.sin(t * 0.9 + config.offset));

          return clamp(organicLift * (0.62 + energy * 0.58), 0.08, 1);
        })
      );
    }, 33);

    return () => clearInterval(frame);
  }, []);

  return <Waveform bars={bars} color={color} animated />;
}

const waveStyles = StyleSheet.create({
  container: { flexDirection: "row", alignItems: "center", gap: 3, height: 64 },
  liveContainer: { height: 78, gap: 2.5 },
  bar: { width: 4, borderRadius: 2 },
  liveBar: { width: 5, borderRadius: 3 },
});

function AudioPlaybackModal({
  entry,
  onClose,
  colors,
}: {
  entry: JournalEntry;
  onClose: () => void;
  colors: ColorTokens;
}) {
  const [sound, setSound] = useState<Audio.Sound | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [positionMs, setPositionMs] = useState(0);
  const [durationMs, setDurationMs] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [scrubberWidth, setScrubberWidth] = useState(0);
  const progressAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    loadAudio();
    return () => {
      sound?.unloadAsync().catch(() => {});
    };
  }, []);

  useEffect(() => {
    if (durationMs <= 0) {
      progressAnim.setValue(0);
      return;
    }

    progressAnim.stopAnimation();
    const pct = Math.max(0, Math.min(1, positionMs / durationMs));
    progressAnim.setValue(pct);
    if (isPlaying) {
      Animated.timing(progressAnim, {
        toValue: 1,
        duration: Math.max(0, durationMs - positionMs),
        easing: Easing.linear,
        useNativeDriver: false,
      }).start();
    }
  }, [isPlaying, durationMs, positionMs, progressAnim]);

  async function loadAudio() {
    try {
      setLoading(true);
      const uri = entry.audioPath ?? "";
      const { sound: s } = await Audio.Sound.createAsync({ uri }, { shouldPlay: false, volume: 1 });
      s.setOnPlaybackStatusUpdate((st: AVPlaybackStatus) => {
        if (!st.isLoaded) return;
        setPositionMs(st.positionMillis);
        setDurationMs(st.durationMillis ?? 0);
        setIsPlaying(st.isPlaying);
        if (st.didJustFinish) {
          s.pauseAsync().catch(() => {});
          s.setPositionAsync(0).catch(() => {});
          progressAnim.stopAnimation();
          progressAnim.setValue(0);
          setPositionMs(0);
          setIsPlaying(false);
        }
      });
      setSound(s);
    } catch (e) {
      setLoadError("Could not play this recording. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function togglePlay() {
    if (!sound) return;
    if (isPlaying) {
      await sound.pauseAsync();
    } else {
      await sound.playAsync();
    }
  }

  async function seek(x: number) {
    if (!sound || durationMs === 0 || scrubberWidth === 0) return;
    const pct = Math.max(0, Math.min(1, x / scrubberWidth));
    progressAnim.setValue(pct);
    await sound.setPositionAsync(Math.floor(pct * durationMs));
  }

  const pct = durationMs > 0 ? positionMs / durationMs : 0;
  const animatedPct = progressAnim.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] });
  const totalSec = entry.durationSeconds ?? Math.floor(durationMs / 1000);
  const date = new Date(entry.createdAt).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
  const time = new Date(entry.createdAt).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });

  return (
    <View style={[mpStyles.overlay, { backgroundColor: colors.background }]}>
      <View style={[mpStyles.header]}>
        <Pressable onPress={onClose} hitSlop={10} style={({ pressed }) => ({ opacity: pressed ? 0.5 : 1 })}>
          <Feather name="x" size={22} color={colors.mutedForeground} />
        </Pressable>
      </View>

      <View style={mpStyles.body}>
        <View style={[mpStyles.iconCircle, { backgroundColor: colors.primary + "20" }]}>
          <Feather name="mic" size={36} color={colors.primary} />
        </View>
        <Text style={[mpStyles.title, { color: colors.foreground, fontFamily: "Inter_700Bold" }]} numberOfLines={2}>
          {entry.title || "Audio Journal"}
        </Text>
        <Text style={[mpStyles.meta, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
          {date} · {time}
        </Text>
        {totalSec > 0 && (
          <Text style={[mpStyles.dur, { color: colors.primary, fontFamily: "Inter_500Medium" }]}>
            {formatDuration(totalSec)}
          </Text>
        )}

        {loadError ? (
          <Text style={[mpStyles.error, { color: colors.destructive, fontFamily: "Inter_400Regular" }]}>{loadError}</Text>
        ) : loading ? (
          <Text style={[mpStyles.loadTxt, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>Loading…</Text>
        ) : (
          <>
            <Pressable
              onPress={togglePlay}
              style={({ pressed }) => [mpStyles.playBtn, { backgroundColor: colors.primary, opacity: pressed ? 0.85 : 1 }]}
            >
              <Feather name={isPlaying ? "pause" : "play"} size={28} color="#fff" />
            </Pressable>

            <View
              style={[mpStyles.scrubberTrack, { backgroundColor: colors.muted }]}
              onLayout={(e) => setScrubberWidth(e.nativeEvent.layout.width)}
            >
              <Animated.View style={[mpStyles.scrubberFill, { backgroundColor: colors.primary, width: animatedPct }]} />
              <Pressable
                style={StyleSheet.absoluteFill}
                onPress={(e) => seek(e.nativeEvent.locationX)}
              />
            </View>

            <View style={mpStyles.timeRow}>
              <Text style={[mpStyles.timeTxt, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
                {formatDuration(Math.floor(positionMs / 1000))}
              </Text>
              <Text style={[mpStyles.timeTxt, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
                {formatDuration(Math.floor(durationMs / 1000))}
              </Text>
            </View>
          </>
        )}
      </View>
    </View>
  );
}

function TextEntryModal({
  entry,
  onClose,
  colors,
}: {
  entry: JournalEntry;
  onClose: () => void;
  colors: ColorTokens;
}) {
  const date = new Date(entry.createdAt).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });

  return (
    <View style={[mpStyles.overlay, { backgroundColor: colors.background }]}>
      <View style={mpStyles.header}>
        <Pressable onPress={onClose} hitSlop={10} style={({ pressed }) => ({ opacity: pressed ? 0.5 : 1 })}>
          <Feather name="x" size={22} color={colors.mutedForeground} />
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={mpStyles.textBody} showsVerticalScrollIndicator={false}>
        <View style={[mpStyles.iconCircle, { backgroundColor: colors.primary + "20" }]}>
          <Feather name="book-open" size={32} color={colors.primary} />
        </View>
        <Text style={[mpStyles.title, { color: colors.foreground, fontFamily: "Inter_700Bold" }]}>
          {entry.title || "Journal Entry"}
        </Text>
        <Text style={[mpStyles.meta, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
          {date}
        </Text>
        <Text style={[mpStyles.entryText, { color: colors.foreground, fontFamily: "Inter_400Regular" }]}>
          {entry.body || "No written content."}
        </Text>
      </ScrollView>
    </View>
  );
}

const mpStyles = StyleSheet.create({
  overlay: { flex: 1, paddingHorizontal: 24, paddingTop: 60 },
  header: { alignItems: "flex-end", marginBottom: 8 },
  body: { alignItems: "center", gap: 14, paddingTop: 16 },
  iconCircle: { width: 88, height: 88, borderRadius: 44, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 20, textAlign: "center" },
  meta: { fontSize: 12 },
  dur: { fontSize: 16 },
  playBtn: { width: 72, height: 72, borderRadius: 36, alignItems: "center", justifyContent: "center", marginVertical: 8 },
  scrubberTrack: { width: "100%", height: 6, borderRadius: 3, overflow: "hidden", position: "relative" },
  scrubberFill: { height: "100%", borderRadius: 3 },
  timeRow: { flexDirection: "row", justifyContent: "space-between", width: "100%" },
  timeTxt: { fontSize: 12 },
  loadTxt: { fontSize: 14, marginTop: 16 },
  error: { fontSize: 13, textAlign: "center", marginTop: 8 },
  textBody: { alignItems: "center", gap: 14, paddingTop: 16, paddingBottom: 48 },
  entryText: { width: "100%", fontSize: 15, lineHeight: 24, marginTop: 12 },
});

function EntryCard({
  entry,
  colors,
  onDelete,
  onPlayAudio,
  onOpenText,
}: {
  entry: JournalEntry;
  colors: ColorTokens;
  onDelete: (id: string) => void;
  onPlayAudio: (entry: JournalEntry) => void;
  onOpenText: (entry: JournalEntry) => void;
}) {
  const isAudio = entry.type === "audio";
  const monthDay = new Date(entry.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric" });

  function confirmDelete() {
    if (Platform.OS === "web") {
      if (window.confirm("Delete this journal entry? This cannot be undone.")) onDelete(entry.id);
    } else {
      Alert.alert("Delete Entry", "This cannot be undone.", [
        { text: "Cancel", style: "cancel" },
        { text: "Delete", style: "destructive", onPress: () => onDelete(entry.id) },
      ]);
    }
  }

  return (
    <Pressable
      onPress={isAudio ? () => onPlayAudio(entry) : () => onOpenText(entry)}
      style={({ pressed }) => [styles.card, { backgroundColor: colors.card, borderColor: colors.border, opacity: pressed ? 0.85 : 1 }]}
    >
      <View style={styles.cardHeader}>
        <View style={styles.cardLeft}>
          <View style={[styles.typeIcon, { backgroundColor: isAudio ? colors.primary + "20" : colors.muted }]}>
            <Feather name={isAudio ? "mic" : "edit-3"} size={13} color={isAudio ? colors.primary : colors.mutedForeground} />
          </View>
          <Text style={[styles.cardTitle, { color: colors.foreground, fontFamily: "Inter_600SemiBold" }]} numberOfLines={1}>
            {entry.title || (isAudio ? "Audio Journal" : "Untitled")}
          </Text>
        </View>
        <View style={styles.cardMeta}>
          <View style={[styles.datePill, { backgroundColor: colors.muted }]}>
            <Text style={[styles.cardDate, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>{monthDay}</Text>
          </View>
          <Pressable onPress={confirmDelete} hitSlop={10} style={({ pressed }) => ({ opacity: pressed ? 0.5 : 1 })}>
            <Feather name="trash-2" size={15} color={colors.destructive} />
          </Pressable>
        </View>
      </View>
      {isAudio ? (
        <View style={styles.audioRow}>
          <Feather name="play-circle" size={14} color={colors.primary} />
          <Text style={[styles.cardBody, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
            {entry.durationSeconds ? formatDuration(entry.durationSeconds) : "Audio recording"} · Tap to play
          </Text>
        </View>
      ) : (
        <Text style={[styles.cardBody, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]} numberOfLines={2}>
          {entry.body}
        </Text>
      )}
    </Pressable>
  );
}

export default function JournalScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { height: SCREEN_H } = useWindowDimensions();
  const { journalEntries, addJournalEntry, addAudioJournalEntry, deleteJournalEntry } = useSage();

  const [showForm, setShowForm] = useState(false);
  const [formMode, setFormMode] = useState<FormMode>("text");

  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [bodyHeight, setBodyHeight] = useState(120);
  const [textSaving, setTextSaving] = useState(false);
  const [textMsg, setTextMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const [audioState, setAudioState] = useState<AudioState>("idle");
  const [recordingUri, setRecordingUri] = useState<string | null>(null);
  const [recordingDuration, setRecordingDuration] = useState(0);
  const [bars, setBars] = useState<number[]>(() => createIdleBars());
  const [recordingLevel, setRecordingLevel] = useState(0.28);
  const [audioTitle, setAudioTitle] = useState("");
  const [audioSaving, setAudioSaving] = useState(false);
  const [audioMsg, setAudioMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [permissionDenied, setPermissionDenied] = useState(false);

  const [previewPlaying, setPreviewPlaying] = useState(false);
  const [previewPositionMs, setPreviewPositionMs] = useState(0);
  const [previewDurationMs, setPreviewDurationMs] = useState(0);
  const [scrubberWidth, setScrubberWidth] = useState(0);

  const [playingEntry, setPlayingEntry] = useState<JournalEntry | null>(null);
  const [readingEntry, setReadingEntry] = useState<JournalEntry | null>(null);

  const recordingRef = useRef<Audio.Recording | null>(null);
  const meteringIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const previewSoundRef = useRef<Audio.Sound | null>(null);

  const useDriver = Platform.OS !== "web";
  const slideAnim = useRef(new Animated.Value(SCREEN_H)).current;
  const backdropAnim = useRef(new Animated.Value(0)).current;

  const canSave = body.trim().length > 0;
  const topPad = Platform.OS === "web" ? 67 : insets.top;

  useEffect(() => {
    return () => {
      clearInterval(meteringIntervalRef.current!);
      clearInterval(timerRef.current!);
      recordingRef.current?.stopAndUnloadAsync().catch(() => {});
      previewSoundRef.current?.unloadAsync().catch(() => {});
    };
  }, []);

  function openForm() {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setShowForm(true);
    Animated.parallel([
      Animated.spring(slideAnim, { toValue: 0, useNativeDriver: useDriver, friction: 9, tension: 110 }),
      Animated.timing(backdropAnim, { toValue: 1, duration: 280, useNativeDriver: useDriver }),
    ]).start();
  }

  function closeForm() {
    stopAllAudio();
    Animated.parallel([
      Animated.timing(slideAnim, { toValue: SCREEN_H, duration: 260, useNativeDriver: useDriver }),
      Animated.timing(backdropAnim, { toValue: 0, duration: 220, useNativeDriver: useDriver }),
    ]).start(() => {
      setShowForm(false);
      setTitle("");
      setBody("");
      setBodyHeight(120);
      setTextMsg(null);
      resetAudioState();
    });
  }

  function stopAllAudio() {
    clearInterval(meteringIntervalRef.current!);
    clearInterval(timerRef.current!);
    recordingRef.current?.stopAndUnloadAsync().catch(() => {});
    recordingRef.current = null;
    previewSoundRef.current?.unloadAsync().catch(() => {});
    previewSoundRef.current = null;
  }

  function resetAudioState() {
    setAudioState("idle");
    setRecordingUri(null);
    setRecordingDuration(0);
    setBars(createIdleBars());
    setRecordingLevel(0.28);
    setAudioTitle("");
    setAudioMsg(null);
    setPermissionDenied(false);
    setPreviewPlaying(false);
    setPreviewPositionMs(0);
    setPreviewDurationMs(0);
  }

  async function handleStartRecording() {
    const granted = await requestAudioPermission();
    if (!granted) { setPermissionDenied(true); return; }
    try {
      const rec = await startRecording();
      recordingRef.current = rec;
      setAudioState("recording");
      setRecordingDuration(0);
      setRecordingLevel(0.32);

      timerRef.current = setInterval(() => {
        setRecordingDuration((prev) => {
          if (prev >= MAX_RECORD_SECONDS) { handleStopRecording(); return prev; }
          return prev + 1;
        });
      }, 1000);

      meteringIntervalRef.current = setInterval(async () => {
        if (!recordingRef.current) return;
        try {
          const st = await recordingRef.current.getStatusAsync();
          if (!st.isRecording) return;
          const metering = (st as any).metering ?? -60;
          const normalized = Math.max(0, Math.min(1, (metering + 60) / 60));
          setRecordingLevel((prev) => prev * 0.62 + normalized * 0.38);
        } catch {}
      }, 150);
    } catch (e: any) {
      if (e?.message?.toLowerCase().includes("simulator") || e?.message?.toLowerCase().includes("not available")) {
        setAudioMsg({ ok: false, text: "Audio recording is not available in this environment." });
      } else {
        setAudioMsg({ ok: false, text: "Could not start recording. Please try again." });
      }
    }
  }

  async function handleStopRecording() {
    clearInterval(meteringIntervalRef.current!);
    clearInterval(timerRef.current!);
    if (!recordingRef.current) return;
    try {
      const uri = await stopRecording(recordingRef.current);
      recordingRef.current = null;
      setRecordingUri(uri);
      setAudioState("preview");
      if (uri) {
        const { sound } = await Audio.Sound.createAsync({ uri }, { shouldPlay: false, volume: 1 });
        previewSoundRef.current = sound;
        sound.setOnPlaybackStatusUpdate((st: AVPlaybackStatus) => {
          if (!st.isLoaded) return;
          setPreviewPositionMs(st.positionMillis);
          setPreviewDurationMs(st.durationMillis ?? 0);
          setPreviewPlaying(st.isPlaying);
          if (st.didJustFinish) {
            sound.pauseAsync().catch(() => {});
            sound.setPositionAsync(0).catch(() => {});
            setPreviewPositionMs(0);
            setPreviewPlaying(false);
          }
        });
        const st = await sound.getStatusAsync();
        if (st.isLoaded) setPreviewDurationMs(st.durationMillis ?? 0);
      }
    } catch {
      setAudioMsg({ ok: false, text: "Recording failed. Please try again." });
      setAudioState("idle");
    }
  }

  async function togglePreviewPlay() {
    const s = previewSoundRef.current;
    if (!s) return;
    if (previewPlaying) { await s.pauseAsync(); } else { await s.playAsync(); }
  }

  async function seekPreview(x: number) {
    const s = previewSoundRef.current;
    if (!s || previewDurationMs === 0 || scrubberWidth === 0) return;
    const pct = Math.max(0, Math.min(1, x / scrubberWidth));
    await s.setPositionAsync(Math.floor(pct * previewDurationMs));
  }

  function handleDiscard() {
    Alert.alert("Discard Recording", "Discard this recording? This cannot be undone.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Discard", style: "destructive",
        onPress: () => {
          previewSoundRef.current?.unloadAsync().catch(() => {});
          previewSoundRef.current = null;
          resetAudioState();
        },
      },
    ]);
  }

  async function handleSaveAudio() {
    if (!recordingUri) return;
    setAudioSaving(true);
    setAudioMsg(null);
    const durSec = Math.floor(recordingDuration > 0 ? recordingDuration : previewDurationMs / 1000);
    try {
      const titleText = audioTitle.trim() || "Audio Journal";
      const localPath = await copyAudioJournalLocally(recordingUri);
      addAudioJournalEntry({ title: titleText, audioPath: localPath, durationSeconds: durSec, isLocal: true });
      setAudioMsg({ ok: true, text: "Audio journal saved privately on this device." });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      previewSoundRef.current?.unloadAsync().catch(() => {});
      previewSoundRef.current = null;
      setTimeout(() => {
        resetAudioState();
        closeForm();
      }, 700);
    } catch (e: any) {
      setAudioMsg({ ok: false, text: "Could not save your recording. Please try again." });
    } finally {
      setAudioSaving(false);
    }
  }

  async function handleTextSave() {
    if (!canSave) return;
    setTextSaving(true);
    setTextMsg(null);
    try {
      addJournalEntry(title.trim() || "Untitled", body.trim());
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setTextMsg({ ok: true, text: "Journal entry saved." });
      setTitle(""); setBody(""); setBodyHeight(120);
      setTimeout(closeForm, 900);
    } catch {
      setTextMsg({ ok: false, text: "Could not save your entry. Please try again." });
    } finally {
      setTextSaving(false);
    }
  }

  function handleDelete(id: string) {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    deleteJournalEntry(id);
  }

  const today = new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
  const previewPct = previewDurationMs > 0 ? previewPositionMs / previewDurationMs : 0;

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      {playingEntry && (
        <AudioPlaybackModal
          entry={playingEntry}
          onClose={() => setPlayingEntry(null)}
          colors={colors}
        />
      )}

      {readingEntry && (
        <TextEntryModal
          entry={readingEntry}
          onClose={() => setReadingEntry(null)}
          colors={colors}
        />
      )}

      {!playingEntry && !readingEntry && (
        <>
          <View style={[styles.header, { paddingTop: topPad + 16 }]}>
            <Text style={[styles.screenTitle, { color: colors.foreground, fontFamily: "Inter_700Bold" }]}>Journal</Text>
            <Pressable onPress={openForm} style={[styles.addBtn, { backgroundColor: colors.primary }]}>
              <Feather name="plus" size={20} color="#fff" />
            </Pressable>
          </View>

          {journalEntries.length === 0 ? (
            <View style={styles.empty}>
              <View style={[styles.emptyIcon, { backgroundColor: colors.muted }]}>
                <Feather name="book-open" size={32} color={colors.primary} />
              </View>
              <Text style={[styles.emptyTitle, { color: colors.foreground, fontFamily: "Inter_600SemiBold" }]}>No entries yet</Text>
              <Text style={[styles.emptySub, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
                Tap the + button to write or record your first entry.
              </Text>
            </View>
          ) : (
            <FlatList
              data={journalEntries}
              keyExtractor={(item) => item.id}
              renderItem={({ item }) => (
                <EntryCard entry={item} colors={colors} onDelete={handleDelete} onPlayAudio={setPlayingEntry} onOpenText={setReadingEntry} />
              )}
              contentContainerStyle={[styles.list, { paddingBottom: 48 }]}
              showsVerticalScrollIndicator={false}
            />
          )}

          {showForm && (
            <>
              <Animated.View
                pointerEvents="none"
                style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(0,0,0,0.45)", opacity: backdropAnim }]}
              />
              <Pressable style={StyleSheet.absoluteFill} onPress={closeForm} />

              <Animated.View style={[styles.formSheet, { backgroundColor: colors.card, transform: [{ translateY: slideAnim }] }]}>
                <View style={styles.handleWrap}>
                  <View style={[styles.handle, { backgroundColor: colors.border }]} />
                </View>

                <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} keyboardVerticalOffset={0}>
                  <ScrollView contentContainerStyle={styles.formScroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>

                    {/* Form header */}
                    <View style={styles.formHead}>
                      <View style={[styles.formIconWrap, { backgroundColor: colors.primary + "18" }]}>
                        <Feather name={formMode === "audio" ? "mic" : "edit-3"} size={18} color={colors.primary} />
                      </View>
                      <Text style={[styles.formTitle, { color: colors.foreground, fontFamily: "Inter_700Bold" }]}>New Entry</Text>
                      <Text style={[styles.formDate, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>{today}</Text>
                    </View>

                    {/* Mode toggle */}
                    <View style={[styles.modeToggle, { backgroundColor: colors.muted, borderColor: colors.border }]}>
                      {(["text", "audio"] as FormMode[]).map((m) => (
                        <Pressable
                          key={m}
                          onPress={() => { setFormMode(m); setTextMsg(null); setAudioMsg(null); }}
                          style={[
                            styles.modeBtn,
                            formMode === m && { backgroundColor: colors.primary },
                          ]}
                        >
                          <Text style={[
                            styles.modeBtnText,
                            { color: formMode === m ? "#fff" : colors.mutedForeground, fontFamily: "Inter_600SemiBold" }
                          ]}>
                            {m === "text" ? "✏️  Type" : "🎙️  Record"}
                          </Text>
                        </Pressable>
                      ))}
                    </View>

                    {/* ── TEXT MODE ── */}
                    {formMode === "text" && (
                      <>
                        <View style={[styles.titleWrap, { backgroundColor: colors.muted, borderColor: colors.border }]}>
                          <Feather name="bookmark" size={14} color={colors.mutedForeground} />
                          <TextInput
                            style={[styles.titleInput, { color: colors.foreground, fontFamily: "Inter_600SemiBold" }]}
                            placeholder="Give it a title…"
                            placeholderTextColor={colors.mutedForeground}
                            value={title}
                            onChangeText={setTitle}
                            returnKeyType="next"
                          />
                        </View>

                        <View style={[styles.bodyWrap, { backgroundColor: colors.muted, borderColor: body.trim() ? colors.primary + "60" : colors.border }]}>
                          <TextInput
                            style={[styles.bodyInput, { color: colors.foreground, fontFamily: "Inter_400Regular", height: bodyHeight }]}
                            placeholder="Write freely… This is your space."
                            placeholderTextColor={colors.mutedForeground}
                            value={body}
                            onChangeText={setBody}
                            multiline
                            autoFocus
                            textAlignVertical="top"
                            scrollEnabled={false}
                            onContentSizeChange={(e) => {
                              const h = e.nativeEvent.contentSize.height + 8;
                              setBodyHeight((prev) => (h > prev ? h : prev));
                            }}
                          />
                          {body.length > 0 && (
                            <Text style={[styles.charCount, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
                              {body.length} chars
                            </Text>
                          )}
                        </View>

                        {textMsg && (
                          <Text style={[styles.statusMsg, { color: textMsg.ok ? colors.primary : colors.destructive, fontFamily: "Inter_400Regular" }]}>
                            {textMsg.text}
                          </Text>
                        )}

                        <View style={styles.formActions}>
                          <Pressable
                            onPress={closeForm}
                            style={({ pressed }) => [styles.btnCancel, { borderColor: colors.border, backgroundColor: colors.background, opacity: pressed ? 0.7 : 1 }]}
                          >
                            <Text style={[styles.btnCancelText, { color: colors.mutedForeground, fontFamily: "Inter_500Medium" }]}>Discard</Text>
                          </Pressable>
                          <Pressable
                            onPress={handleTextSave}
                            disabled={!canSave || textSaving}
                            style={({ pressed }) => [styles.btnSave, { backgroundColor: canSave ? colors.primary : colors.muted, opacity: pressed ? 0.85 : 1 }]}
                          >
                            <Feather name="check" size={16} color={canSave ? "#fff" : colors.mutedForeground} />
                            <Text style={[styles.btnSaveText, { color: canSave ? "#fff" : colors.mutedForeground, fontFamily: "Inter_600SemiBold" }]}>
                              {textSaving ? "Saving…" : "Save Entry"}
                            </Text>
                          </Pressable>
                        </View>
                      </>
                    )}

                    {/* ── AUDIO MODE ── */}
                    {formMode === "audio" && (
                      <View style={styles.audioContainer}>
                        {permissionDenied && (
                          <View style={[styles.permissionBox, { backgroundColor: colors.muted, borderColor: colors.border }]}>
                            <Text style={[styles.permissionText, { color: colors.foreground, fontFamily: "Inter_500Medium" }]}>
                              Microphone access is required to record audio journals. Please enable it in your device settings.
                            </Text>
                          </View>
                        )}

                        {/* Idle state */}
                        {audioState === "idle" && !permissionDenied && (
                          <View style={styles.audioCenter}>
                            <Waveform bars={bars} color={colors.primary} />
                            <Pressable
                              onPress={handleStartRecording}
                              style={({ pressed }) => [styles.recordBtn, { backgroundColor: colors.primary, opacity: pressed ? 0.85 : 1 }]}
                            >
                              <Feather name="mic" size={32} color="#fff" />
                            </Pressable>
                            <Text style={[styles.audioHint, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
                              Tap to start recording
                            </Text>
                          </View>
                        )}

                        {/* Recording state */}
                        {audioState === "recording" && (
                          <View style={styles.audioCenter}>
                            <Text style={[styles.timer, { color: colors.primary, fontFamily: "Inter_700Bold" }]}>
                              {formatDuration(recordingDuration)}
                            </Text>
                            <LiveRecordingWaveform color={colors.primary} intensity={recordingLevel} />
                            <Pressable
                              onPress={handleStopRecording}
                              style={({ pressed }) => [styles.recordBtn, styles.recordingBtn, { backgroundColor: colors.destructive, opacity: pressed ? 0.85 : 1 }]}
                            >
                              <Feather name="square" size={28} color="#fff" />
                            </Pressable>
                            <Text style={[styles.audioHint, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
                              Tap to stop
                            </Text>
                          </View>
                        )}

                        {/* Preview state */}
                        {audioState === "preview" && (
                          <View style={styles.previewContainer}>
                            <Text style={[styles.timer, { color: colors.foreground, fontFamily: "Inter_700Bold" }]}>
                              {formatDuration(Math.floor(previewDurationMs / 1000))}
                            </Text>

                            <Pressable
                              onPress={togglePreviewPlay}
                              style={({ pressed }) => [styles.playBtn, { backgroundColor: colors.primary, opacity: pressed ? 0.85 : 1 }]}
                            >
                              <Feather name={previewPlaying ? "pause" : "play"} size={24} color="#fff" />
                            </Pressable>

                            <View
                              style={[styles.scrubberTrack, { backgroundColor: colors.muted }]}
                              onLayout={(e) => setScrubberWidth(e.nativeEvent.layout.width)}
                            >
                              <View style={[styles.scrubberFill, { backgroundColor: colors.primary, width: `${previewPct * 100}%` as any }]} />
                              <Pressable style={StyleSheet.absoluteFill} onPress={(e) => seekPreview(e.nativeEvent.locationX)} />
                            </View>

                            <View style={styles.timeRow}>
                              <Text style={[styles.timeTxt, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
                                {formatDuration(Math.floor(previewPositionMs / 1000))}
                              </Text>
                              <Text style={[styles.timeTxt, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
                                {formatDuration(Math.floor(previewDurationMs / 1000))}
                              </Text>
                            </View>

                            <View style={[styles.titleWrap, { backgroundColor: colors.muted, borderColor: colors.border }]}>
                              <Feather name="bookmark" size={14} color={colors.mutedForeground} />
                              <TextInput
                                style={[styles.titleInput, { color: colors.foreground, fontFamily: "Inter_500Medium" }]}
                                placeholder="Give this entry a title (optional)"
                                placeholderTextColor={colors.mutedForeground}
                                value={audioTitle}
                                onChangeText={setAudioTitle}
                              />
                            </View>

                            {audioMsg && (
                              <Text style={[styles.statusMsg, { color: audioMsg.ok ? colors.primary : colors.destructive, fontFamily: "Inter_400Regular" }]}>
                                {audioMsg.text}
                              </Text>
                            )}

                            <View style={styles.formActions}>
                              <Pressable
                                onPress={handleDiscard}
                                style={({ pressed }) => [styles.btnCancel, { borderColor: colors.destructive + "60", backgroundColor: colors.background, opacity: pressed ? 0.7 : 1 }]}
                              >
                                <Feather name="trash-2" size={14} color={colors.destructive} />
                                <Text style={[styles.btnCancelText, { color: colors.destructive, fontFamily: "Inter_500Medium" }]}>Discard</Text>
                              </Pressable>
                              <Pressable
                                onPress={handleSaveAudio}
                                disabled={audioSaving}
                                style={({ pressed }) => [styles.btnSave, { backgroundColor: colors.primary, opacity: pressed || audioSaving ? 0.75 : 1 }]}
                              >
                                <Feather name="save" size={15} color="#fff" />
                                <Text style={[styles.btnSaveText, { color: "#fff", fontFamily: "Inter_600SemiBold" }]}>
                                  {audioSaving ? "Saving…" : "Save Recording"}
                                </Text>
                              </Pressable>
                            </View>
                          </View>
                        )}

                        {audioMsg && audioState !== "preview" && (
                          <Text style={[styles.statusMsg, { color: audioMsg.ok ? colors.primary : colors.destructive, fontFamily: "Inter_400Regular" }]}>
                            {audioMsg.text}
                          </Text>
                        )}
                      </View>
                    )}
                  </ScrollView>
                </KeyboardAvoidingView>
              </Animated.View>
            </>
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, overflow: "hidden" },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 20, paddingBottom: 16 },
  screenTitle: { fontSize: 28 },
  addBtn: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },

  list: { paddingHorizontal: 20, gap: 12, paddingTop: 4 },
  card: { padding: 16, borderRadius: 14, borderWidth: 1, gap: 10 },
  cardHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  cardLeft: { flex: 1, flexDirection: "row", alignItems: "center", gap: 8 },
  typeIcon: { width: 26, height: 26, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  cardTitle: { fontSize: 15, flex: 1 },
  cardMeta: { flexDirection: "row", alignItems: "center", gap: 10 },
  datePill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  cardDate: { fontSize: 11 },
  cardBody: { fontSize: 13, lineHeight: 19 },
  audioRow: { flexDirection: "row", alignItems: "center", gap: 6 },

  empty: { flex: 1, alignItems: "center", justifyContent: "center", gap: 14, paddingHorizontal: 40 },
  emptyIcon: { width: 72, height: 72, borderRadius: 36, alignItems: "center", justifyContent: "center" },
  emptyTitle: { fontSize: 18 },
  emptySub: { fontSize: 13, textAlign: "center", lineHeight: 20 },

  formSheet: { position: "absolute", bottom: 0, left: 0, right: 0, height: "88%", borderTopLeftRadius: 24, borderTopRightRadius: 24, overflow: "hidden" },
  handleWrap: { alignItems: "center", paddingTop: 10, paddingBottom: 2 },
  handle: { width: 36, height: 4, borderRadius: 2 },

  formScroll: { paddingHorizontal: 20, paddingBottom: 40, gap: 14 },
  formHead: { alignItems: "center", paddingVertical: 12, gap: 6 },
  formIconWrap: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", marginBottom: 4 },
  formTitle: { fontSize: 20 },
  formDate: { fontSize: 12 },

  modeToggle: { flexDirection: "row", borderRadius: 14, borderWidth: 1, padding: 4, gap: 4 },
  modeBtn: { flex: 1, paddingVertical: 10, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  modeBtnText: { fontSize: 14 },

  titleWrap: { flexDirection: "row", alignItems: "center", borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, gap: 10 },
  titleInput: { flex: 1, fontSize: 16 },
  bodyWrap: { borderWidth: 1.5, borderRadius: 14, padding: 14, gap: 6 },
  bodyInput: { fontSize: 15, lineHeight: 23 },
  charCount: { fontSize: 11, textAlign: "right" },

  statusMsg: { fontSize: 13, textAlign: "center" },

  formActions: { flexDirection: "row", gap: 10, marginTop: 4 },
  btnCancel: { flex: 1, flexDirection: "row", paddingVertical: 14, borderRadius: 14, borderWidth: 1, alignItems: "center", justifyContent: "center", gap: 6 },
  btnCancelText: { fontSize: 14 },
  btnSave: { flex: 2, paddingVertical: 14, borderRadius: 14, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7 },
  btnSaveText: { fontSize: 15 },

  audioContainer: { gap: 16 },
  audioCenter: { alignItems: "center", gap: 20, paddingVertical: 12 },
  recordBtn: { width: 84, height: 84, borderRadius: 42, alignItems: "center", justifyContent: "center" },
  recordingBtn: {},
  timer: { fontSize: 28, letterSpacing: 2 },
  audioHint: { fontSize: 13 },

  previewContainer: { gap: 14 },
  playBtn: { width: 64, height: 64, borderRadius: 32, alignItems: "center", justifyContent: "center", alignSelf: "center" },
  scrubberTrack: { height: 6, borderRadius: 3, overflow: "hidden", position: "relative" },
  scrubberFill: { height: "100%", borderRadius: 3 },
  timeRow: { flexDirection: "row", justifyContent: "space-between" },
  timeTxt: { fontSize: 12 },

  permissionBox: { borderWidth: 1, borderRadius: 14, padding: 16, gap: 10 },
  permissionText: { fontSize: 13, lineHeight: 19, textAlign: "center" },
});
