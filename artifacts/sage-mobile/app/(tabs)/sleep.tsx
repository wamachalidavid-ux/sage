import { Feather, Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { Audio } from "expo-av";
import React, { useCallback, useEffect, useRef, useState } from "react";
import GlowOrb from "@/components/GlowOrb";
import {
  Animated,
  KeyboardAvoidingView,
  PanResponder,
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

// ─── Breathing pacer ────────────────────────────────────────────────────────
const BREATH_CYCLE_MS = (60 / 5.5) * 1000;
const HALF_CYCLE = BREATH_CYCLE_MS / 2;

// ─── Sound definitions ───────────────────────────────────────────────────────
type SoundId =
  | "rain" | "ocean" | "whitenoise" | "birds" | "thunder" | "fire"
  | "piano" | "flute" | "harp" | "guitar";

const NATURE: { id: SoundId; label: string; emoji: string }[] = [
  { id: "rain",       label: "Rain",          emoji: "🌧" },
  { id: "ocean",      label: "Ocean Waves",   emoji: "🌊" },
  { id: "whitenoise", label: "White Noise",   emoji: "💨" },
  { id: "birds",      label: "Forest Birds",  emoji: "🐦" },
  { id: "thunder",    label: "Thunderstorm",  emoji: "⛈" },
  { id: "fire",       label: "Fireplace",     emoji: "🔥" },
];
const MUSIC: { id: SoundId; label: string; emoji: string }[] = [
  { id: "piano",  label: "Piano",   emoji: "🎹" },
  { id: "flute",  label: "Flute",   emoji: "🪈" },
  { id: "harp",   label: "Harp",    emoji: "🎶" },
  { id: "guitar", label: "Guitar",  emoji: "🎸" },
];

const NATURE_IDS = new Set<SoundId>(NATURE.map((n) => n.id));

// Bundled audio assets — works offline, plays instantly
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const NATIVE_ASSETS: Record<SoundId, any> = {
  rain:       require("../../assets/sounds/rain.mp3"),
  ocean:      require("../../assets/sounds/ocean.mp3"),
  whitenoise: require("../../assets/sounds/whitenoise.mp3"),
  birds:      require("../../assets/sounds/birds.mp3"),
  thunder:    require("../../assets/sounds/thunder.mp3"),
  fire:       require("../../assets/sounds/fire.mp3"),
  piano:      require("../../assets/sounds/piano.mp3"),
  flute:      require("../../assets/sounds/flute.mp3"),
  harp:       require("../../assets/sounds/harp.mp3"),
  guitar:     require("../../assets/sounds/guitar.mp3"),
};

// ─── Pre-sleep prompts ───────────────────────────────────────────────────────
const SLEEP_PROMPTS: { key: string; label: string; placeholder: string }[] = [
  {
    key: "mindState",
    label: "How would you describe your state of mind right now?",
    placeholder: "Calm, restless, anxious, peaceful…",
  },
  {
    key: "gratitude",
    label: "What are you grateful for from today?",
    placeholder: "Even one small thing counts…",
  },
  {
    key: "release",
    label: "Is there anything weighing on your mind you'd like to release?",
    placeholder: "Write it out, then let it go…",
  },
  {
    key: "bodyCheck",
    label: "Where do you feel tension in your body right now?",
    placeholder: "Shoulders, jaw, stomach…",
  },
  {
    key: "intention",
    label: "What gentle intention will you carry into tomorrow?",
    placeholder: "e.g. Move slowly, speak kindly…",
  },
];

// ─── After-sleep prompts ─────────────────────────────────────────────────────
const AFTER_SLEEP_PROMPTS: { key: string; label: string; placeholder: string }[] = [
  {
    key: "sleepQuality",
    label: "How would you rate the quality of your sleep?",
    placeholder: "Deeply rested, light, restless…",
  },
  {
    key: "dreams",
    label: "Did you dream? What do you remember?",
    placeholder: "Any images, feelings, or themes…",
  },
  {
    key: "morningBody",
    label: "How does your body feel right now?",
    placeholder: "Energised, stiff, refreshed, heavy…",
  },
  {
    key: "morningMood",
    label: "What's your mood as you begin this day?",
    placeholder: "Hopeful, calm, anxious, grateful…",
  },
  {
    key: "todayFocus",
    label: "What one intention will guide your day?",
    placeholder: "e.g. Be present, move gently…",
  },
];

// ─── Web Audio helpers ───────────────────────────────────────────────────────
declare global {
  interface Window {
    AudioContext: typeof AudioContext;
    webkitAudioContext: typeof AudioContext;
  }
}

function getAudioCtxClass(): typeof AudioContext | null {
  if (typeof window === "undefined") return null;
  const w = window as Window & { webkitAudioContext?: typeof AudioContext };
  return w.AudioContext || w.webkitAudioContext || null;
}

function makeNoise(ctx: AudioContext, seconds = 4): AudioBufferSourceNode {
  const size = ctx.sampleRate * seconds;
  const buffer = ctx.createBuffer(1, size, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < size; i++) data[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.loop = true;
  return src;
}

const PENTA       = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25];
const PIANO_MELODY = [0, 2, 4, 5, 4, 2, 4, 5, 4, 2, 0, 1, 2, 4, 2, 0];
const PIANO_DUR    = [0.45, 0.35, 0.40, 0.65, 0.40, 0.35, 0.35, 0.60, 0.45, 0.40, 0.50, 0.35, 0.40, 0.50, 0.40, 0.90];
const PIANO_GAP    = 0.12;

interface SoundHandle {
  gainNode: GainNode;
  cleanup: () => void;
}

function buildSound(ctx: AudioContext, id: SoundId, dest: AudioNode): SoundHandle {
  const gainNode = ctx.createGain();
  gainNode.gain.setValueAtTime(0, ctx.currentTime);
  gainNode.connect(dest);
  let stopped = false;

  if (id === "whitenoise") {
    const src = makeNoise(ctx);
    src.connect(gainNode);
    src.start();
    gainNode.gain.linearRampToValueAtTime(0.4, ctx.currentTime + 1.5);
    return {
      gainNode,
      cleanup: () => {
        gainNode.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.8);
        setTimeout(() => { try { src.stop(); } catch {} gainNode.disconnect(); }, 900);
      },
    };
  }

  if (id === "rain") {
    const src = makeNoise(ctx);
    const filt = ctx.createBiquadFilter();
    filt.type = "bandpass";
    filt.frequency.value = 1100;
    filt.Q.value = 0.6;
    src.connect(filt);
    filt.connect(gainNode);
    src.start();
    gainNode.gain.linearRampToValueAtTime(0.55, ctx.currentTime + 2);
    return {
      gainNode,
      cleanup: () => {
        gainNode.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.8);
        setTimeout(() => { try { src.stop(); } catch {} gainNode.disconnect(); filt.disconnect(); }, 900);
      },
    };
  }

  if (id === "ocean") {
    const src = makeNoise(ctx, 6);
    const filt = ctx.createBiquadFilter();
    filt.type = "lowpass";
    filt.frequency.value = 500;
    const lfo = ctx.createOscillator();
    const lfoG = ctx.createGain();
    lfo.frequency.value = 0.06;
    lfoG.gain.value = 0.25;
    lfo.connect(lfoG);
    lfoG.connect(gainNode.gain);
    gainNode.gain.value = 0.3;
    src.connect(filt);
    filt.connect(gainNode);
    src.start();
    lfo.start();
    gainNode.gain.linearRampToValueAtTime(0.45, ctx.currentTime + 3);
    return {
      gainNode,
      cleanup: () => {
        gainNode.gain.linearRampToValueAtTime(0, ctx.currentTime + 1.2);
        setTimeout(() => {
          try { src.stop(); lfo.stop(); } catch {}
          gainNode.disconnect(); filt.disconnect(); lfo.disconnect(); lfoG.disconnect();
        }, 1400);
      },
    };
  }

  if (id === "birds") {
    gainNode.gain.setValueAtTime(1, ctx.currentTime);
    let timer: ReturnType<typeof setTimeout>;
    function chirp() {
      if (stopped) return;
      const count = 1 + Math.floor(Math.random() * 4);
      const species = Math.random();
      for (let i = 0; i < count; i++) {
        const t = ctx.currentTime + i * (0.12 + Math.random() * 0.08);
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        osc.type = "sine";
        if (species < 0.4) {
          const base = 3200 + Math.random() * 1400;
          osc.frequency.setValueAtTime(base, t);
          osc.frequency.exponentialRampToValueAtTime(base * 1.35, t + 0.09);
        } else if (species < 0.7) {
          const base = 2400 + Math.random() * 800;
          osc.frequency.setValueAtTime(base, t);
          osc.frequency.setValueAtTime(base * 1.6, t + 0.05);
        } else {
          const base = 4000 + Math.random() * 1000;
          osc.frequency.setValueAtTime(base, t);
          osc.frequency.exponentialRampToValueAtTime(base * 0.7, t + 0.12);
        }
        env.gain.setValueAtTime(0, t);
        env.gain.linearRampToValueAtTime(0.28, t + 0.018);
        env.gain.linearRampToValueAtTime(0, t + 0.13);
        osc.connect(env);
        env.connect(gainNode);
        osc.start(t);
        osc.stop(t + 0.2);
      }
      timer = setTimeout(chirp, 800 + Math.random() * 2800);
    }
    chirp();
    return {
      gainNode,
      cleanup: () => {
        stopped = true;
        clearTimeout(timer);
        gainNode.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.6);
        setTimeout(() => gainNode.disconnect(), 700);
      },
    };
  }

  if (id === "piano") {
    gainNode.gain.setValueAtTime(1, ctx.currentTime);
    let idx = 0;
    let timer: ReturnType<typeof setTimeout>;
    function playNote() {
      if (stopped) return;
      const freq = PENTA[PIANO_MELODY[idx % PIANO_MELODY.length]];
      const dur  = PIANO_DUR[idx % PIANO_DUR.length];
      [1, 2, 3].forEach((harmonic, hi) => {
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = freq * harmonic;
        const peak = hi === 0 ? 0.14 : hi === 1 ? 0.06 : 0.03;
        env.gain.setValueAtTime(0, ctx.currentTime);
        env.gain.linearRampToValueAtTime(peak, ctx.currentTime + 0.015);
        env.gain.setTargetAtTime(0, ctx.currentTime + 0.015, dur * 0.4);
        osc.connect(env);
        env.connect(gainNode);
        osc.start(ctx.currentTime);
        osc.stop(ctx.currentTime + dur + 0.1);
      });
      idx++;
      timer = setTimeout(playNote, (dur + PIANO_GAP) * 1000);
    }
    playNote();
    return {
      gainNode,
      cleanup: () => {
        stopped = true;
        clearTimeout(timer);
        gainNode.gain.linearRampToValueAtTime(0, ctx.currentTime + 1);
        setTimeout(() => gainNode.disconnect(), 1200);
      },
    };
  }

  if (id === "thunder") {
    const src = makeNoise(ctx, 8);
    const low = ctx.createBiquadFilter();
    low.type = "lowpass";
    low.frequency.value = 180;
    low.Q.value = 1.2;
    const lfo = ctx.createOscillator();
    const lfoG = ctx.createGain();
    lfo.frequency.value = 0.04;
    lfoG.gain.value = 0.18;
    lfo.connect(lfoG);
    lfoG.connect(gainNode.gain);
    gainNode.gain.value = 0.35;
    src.connect(low);
    low.connect(gainNode);
    src.start();
    lfo.start();
    gainNode.gain.linearRampToValueAtTime(0.55, ctx.currentTime + 4);
    return {
      gainNode,
      cleanup: () => {
        gainNode.gain.linearRampToValueAtTime(0, ctx.currentTime + 1.5);
        setTimeout(() => {
          try { src.stop(); lfo.stop(); } catch {}
          gainNode.disconnect(); low.disconnect(); lfo.disconnect(); lfoG.disconnect();
        }, 1700);
      },
    };
  }

  if (id === "fire") {
    // Layered fireplace: high-frequency hiss + random crackle pops + low body rumble
    gainNode.gain.setValueAtTime(0.5, ctx.currentTime);

    // 1. Continuous fire hiss — bandpass noise at 2k–4k Hz
    const hissSrc  = makeNoise(ctx, 3);
    const hissFilt = ctx.createBiquadFilter();
    hissFilt.type = "bandpass";
    hissFilt.frequency.value = 2800;
    hissFilt.Q.value = 1.8;
    const hissGain = ctx.createGain();
    hissGain.gain.value = 0.28;
    hissSrc.connect(hissFilt);
    hissFilt.connect(hissGain);
    hissGain.connect(gainNode);
    hissSrc.start();

    // 2. Low woody body — lowpass noise < 200 Hz for ember warmth
    const bodySrc  = makeNoise(ctx, 5);
    const bodyFilt = ctx.createBiquadFilter();
    bodyFilt.type = "lowpass";
    bodyFilt.frequency.value = 160;
    const bodyGain = ctx.createGain();
    bodyGain.gain.value = 0.18;
    bodySrc.connect(bodyFilt);
    bodyFilt.connect(bodyGain);
    bodyGain.connect(gainNode);
    bodySrc.start();

    // 3. Random crackle pops — short burst envelopes at random intervals
    let stopped = false;
    let crackTimer: ReturnType<typeof setTimeout>;
    function scheduleCrackle() {
      if (stopped) return;
      const delay = 80 + Math.random() * 700;   // 80–780 ms between pops
      crackTimer = setTimeout(() => {
        if (stopped) return;
        const popSrc  = makeNoise(ctx, 0.06);
        const popFilt = ctx.createBiquadFilter();
        popFilt.type = "highpass";
        popFilt.frequency.value = 1800 + Math.random() * 3000;
        const popEnv  = ctx.createGain();
        popEnv.gain.setValueAtTime(0, ctx.currentTime);
        popEnv.gain.linearRampToValueAtTime(0.35 + Math.random() * 0.25, ctx.currentTime + 0.004);
        popEnv.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.055 + Math.random() * 0.06);
        popSrc.connect(popFilt);
        popFilt.connect(popEnv);
        popEnv.connect(gainNode);
        popSrc.start();
        popSrc.stop(ctx.currentTime + 0.15);
        scheduleCrackle();
      }, delay);
    }
    scheduleCrackle();

    return {
      gainNode,
      cleanup: () => {
        stopped = true;
        clearTimeout(crackTimer);
        gainNode.gain.linearRampToValueAtTime(0, ctx.currentTime + 1.2);
        setTimeout(() => {
          try { hissSrc.stop(); bodySrc.stop(); } catch {}
          gainNode.disconnect(); hissFilt.disconnect(); hissGain.disconnect();
          bodyFilt.disconnect(); bodyGain.disconnect();
        }, 1400);
      },
    };
  }

  if (id === "flute") {
    gainNode.gain.setValueAtTime(1, ctx.currentTime);
    const FLUTE_FREQS = [523.25, 587.33, 659.25, 698.46, 783.99, 880.0];
    const FLUTE_MEL   = [0, 2, 4, 3, 2, 0, 1, 3, 4, 2, 0, 2, 3, 1, 0, 2];
    const FLUTE_DUR   = [1.4, 1.0, 1.8, 1.2, 1.6, 1.0, 1.3, 2.0, 1.4, 1.1, 1.7, 1.2, 1.9, 1.3, 1.0, 2.2];
    let idx = 0;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    function playNote() {
      if (stopped) return;
      const freq = FLUTE_FREQS[FLUTE_MEL[idx % FLUTE_MEL.length]];
      const dur  = FLUTE_DUR[idx % FLUTE_DUR.length];
      const osc  = ctx.createOscillator();
      const env  = ctx.createGain();
      const vib  = ctx.createOscillator();
      const vibG = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      vib.frequency.value = 5.5;
      vibG.gain.value = 4;
      vib.connect(vibG); vibG.connect(osc.frequency);
      env.gain.setValueAtTime(0, ctx.currentTime);
      env.gain.linearRampToValueAtTime(0.11, ctx.currentTime + 0.18);
      env.gain.setTargetAtTime(0.07, ctx.currentTime + 0.18, dur * 0.45);
      env.gain.linearRampToValueAtTime(0, ctx.currentTime + dur);
      osc.connect(env); env.connect(gainNode);
      osc.start(ctx.currentTime); vib.start(ctx.currentTime);
      osc.stop(ctx.currentTime + dur + 0.1); vib.stop(ctx.currentTime + dur + 0.1);
      idx++;
      timer = setTimeout(playNote, (dur - 0.08) * 1000);
    }
    playNote();
    return {
      gainNode,
      cleanup: () => {
        stopped = true; clearTimeout(timer);
        gainNode.gain.linearRampToValueAtTime(0, ctx.currentTime + 1.2);
        setTimeout(() => gainNode.disconnect(), 1400);
      },
    };
  }

  if (id === "harp") {
    gainNode.gain.setValueAtTime(1, ctx.currentTime);
    const HARP_FREQS = [261.63, 329.63, 392.0, 493.88, 523.25, 659.25, 783.99];
    const HARP_MEL   = [0, 2, 4, 6, 5, 3, 1, 2, 4, 5, 4, 2, 0, 3, 5, 6];
    let idx = 0;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    function pluck() {
      if (stopped) return;
      const freq = HARP_FREQS[HARP_MEL[idx % HARP_MEL.length]];
      [1, 2, 3].forEach((h) => {
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = freq * h;
        const peak = h === 1 ? 0.12 : h === 2 ? 0.05 : 0.02;
        env.gain.setValueAtTime(0, ctx.currentTime);
        env.gain.linearRampToValueAtTime(peak, ctx.currentTime + 0.008);
        env.gain.setTargetAtTime(0, ctx.currentTime + 0.008, 0.55);
        osc.connect(env); env.connect(gainNode);
        osc.start(ctx.currentTime); osc.stop(ctx.currentTime + 2.5);
      });
      idx++;
      timer = setTimeout(pluck, 480 + Math.random() * 320);
    }
    pluck();
    return {
      gainNode,
      cleanup: () => {
        stopped = true; clearTimeout(timer);
        gainNode.gain.linearRampToValueAtTime(0, ctx.currentTime + 1);
        setTimeout(() => gainNode.disconnect(), 1200);
      },
    };
  }

  if (id === "guitar") {
    gainNode.gain.setValueAtTime(1, ctx.currentTime);
    const GTR_FREQS = [196.0, 220.0, 246.94, 261.63, 293.66, 329.63, 349.23];
    const GTR_MEL   = [0, 2, 4, 3, 2, 4, 5, 3, 0, 2, 6, 4, 2, 0, 3, 5];
    const GTR_DUR   = [0.7, 0.55, 0.9, 0.65, 0.8, 0.55, 0.6, 1.0, 0.75, 0.6, 0.85, 0.7, 0.6, 0.9, 0.65, 1.2];
    let idx = 0;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    function strum() {
      if (stopped) return;
      const freq = GTR_FREQS[GTR_MEL[idx % GTR_MEL.length]];
      const dur  = GTR_DUR[idx % GTR_DUR.length];
      [1, 2, 3].forEach((h) => {
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        osc.type = h === 1 ? "triangle" : "sine";
        osc.frequency.value = freq * h;
        const peak = h === 1 ? 0.1 : h === 2 ? 0.04 : 0.015;
        env.gain.setValueAtTime(0, ctx.currentTime);
        env.gain.linearRampToValueAtTime(peak, ctx.currentTime + 0.01);
        env.gain.setTargetAtTime(0, ctx.currentTime + 0.01, dur * 0.38);
        osc.connect(env); env.connect(gainNode);
        osc.start(ctx.currentTime); osc.stop(ctx.currentTime + dur + 0.1);
      });
      idx++;
      timer = setTimeout(strum, (dur + 0.15 + Math.random() * 0.2) * 1000);
    }
    strum();
    return {
      gainNode,
      cleanup: () => {
        stopped = true; clearTimeout(timer);
        gainNode.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.8);
        setTimeout(() => gainNode.disconnect(), 1000);
      },
    };
  }

  return { gainNode, cleanup: () => gainNode.disconnect() };
}

// ─── Custom volume slider ─────────────────────────────────────────────────────
function VolumeSlider({
  volume,
  onVolumeChange,
}: {
  volume: number;
  onVolumeChange: (v: number) => void;
}) {
  const colors = useColors();
  const trackRef = useRef<View>(null);
  const trackW = useRef(1);
  const trackPageX = useRef(0);
  const onChangeRef = useRef(onVolumeChange);
  onChangeRef.current = onVolumeChange;

  const pr = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (e) => {
        const relX = e.nativeEvent.pageX - trackPageX.current;
        onChangeRef.current(Math.max(0, Math.min(1, relX / trackW.current)));
      },
      onPanResponderMove: (e) => {
        const relX = e.nativeEvent.pageX - trackPageX.current;
        onChangeRef.current(Math.max(0, Math.min(1, relX / trackW.current)));
      },
    })
  ).current;

  const THUMB = 22;

  return (
    <View style={styles.sliderWrap}>
      <Feather name="volume" size={14} color={colors.mutedForeground} />
      <View
        ref={trackRef}
        style={styles.sliderTrackWrap}
        onLayout={() => {
          trackRef.current?.measure((_, __, w, ___, pageX) => {
            trackPageX.current = pageX;
            if (w > 0) trackW.current = w;
          });
        }}
        {...pr.panHandlers}
      >
        <View style={[styles.sliderTrack, { backgroundColor: colors.muted }]}>
          <View style={[styles.sliderFill, { width: `${volume * 100}%`, backgroundColor: colors.primary }]} />
        </View>
        <View
          style={[
            styles.sliderThumb,
            {
              backgroundColor: colors.primary,
              left: `${volume * 100}%`,
              marginLeft: -(THUMB / 2),
            },
          ]}
        />
      </View>
      <Feather name="volume-2" size={14} color={colors.mutedForeground} />
    </View>
  );
}

// ─── Main screen ─────────────────────────────────────────────────────────────
export default function SleepScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { addSleepEntry, addJournalEntry } = useSage();

  const topPad    = Platform.OS === "web" ? 67 : insets.top;
  const bottomPad = 24;
  const isWeb     = Platform.OS === "web";

  const [activeSounds, setActiveSounds] = useState<Set<SoundId>>(new Set());
  const [natureVolume, setNatureVolume] = useState(0.8);
  const [musicVolume,  setMusicVolume]  = useState(0.8);
  const [breathPhase,  setBreathPhase]  = useState<"in" | "out">("in");
  const [breathRunning, setBreathRunning] = useState(false);

  // ── GlowOrb position tracking ─────────────────────────────────────────────
  const natureSectionLayout = useRef<{ y: number; height: number } | null>(null);
  const musicSectionLayout = useRef<{ y: number; height: number } | null>(null);
  const soundSectionLayout = useRef<{ y: number; height: number } | null>(null);
  const scrollOffsetY = useRef(0);
  const scrollRef = useRef<ScrollView>(null);
  const activeSoundsRef = useRef<Set<SoundId>>(new Set());
  const [orbCenterY, setOrbCenterY] = useState(300);

  function computeOrbY(_sounds: Set<SoundId>) {
    const pad = topPad + 16;
    const soundCenter = soundSectionLayout.current
      ? pad + soundSectionLayout.current.y + soundSectionLayout.current.height / 2 - scrollOffsetY.current
      : null;
    if (soundCenter !== null) {
      setOrbCenterY(soundCenter);
    }
  }

  useEffect(() => {
    activeSoundsRef.current = activeSounds;
    if (activeSounds.size > 0) computeOrbY(activeSounds);
  }, [activeSounds]);

  // Sleep timer
  const [sleepTimerMins,  setSleepTimerMins]  = useState<number | null>(null);
  const [timerSecsLeft,   setTimerSecsLeft]   = useState<number | null>(null);
  const timerIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const [soundTab, setSoundTab] = useState<"nature" | "music">("nature");
  const [reflectionTab, setReflectionTab] = useState<"pre" | "after">("pre");
  const [reflectionExpanded, setReflectionExpanded] = useState(false);
  const [preSleepForm, setPreSleepForm] = useState({
    mindState: "", gratitude: "", release: "", bodyCheck: "", intention: "",
  });
  const [preSleepSaved, setPreSleepSaved] = useState(false);
  const [afterSleepForm, setAfterSleepForm] = useState({
    sleepQuality: "", dreams: "", morningBody: "", morningMood: "", todayFocus: "",
  });
  const [afterSleepSaved, setAfterSleepSaved] = useState(false);

  const breathAnim       = useRef(new Animated.Value(0)).current;
  const audioCtxRef      = useRef<AudioContext | null>(null);
  const natureGainRef    = useRef<GainNode | null>(null);
  const musicGainRef     = useRef<GainNode | null>(null);
  const breathGainRef    = useRef<GainNode | null>(null);
  const handleMap        = useRef<Map<SoundId, SoundHandle>>(new Map());
  const breathLoop       = useRef<Animated.CompositeAnimation | null>(null);
  const phaseRef         = useRef<ReturnType<typeof setInterval> | null>(null);
  const breathSwellRef   = useRef<ReturnType<typeof setTimeout> | null>(null);

  const nativeSoundMap = useRef<Map<SoundId, Audio.Sound>>(new Map());

  // Pre-load all 12 sounds at mount so first tap plays instantly
  useEffect(() => {
    if (isWeb) return;
    const ids: SoundId[] = [...NATURE.map((s) => s.id), ...MUSIC.map((s) => s.id)];

    Audio.setAudioModeAsync({
      playsInSilentModeIOS: true,
      staysActiveInBackground: true,
      shouldDuckAndroid: true,
      allowsRecordingIOS: false,
    }).then(() =>
      Promise.all(
        ids.map(async (id) => {
          try {
            const { sound } = await Audio.Sound.createAsync(
              NATIVE_ASSETS[id],
              { isLooping: true, volume: 0.8, shouldPlay: false }
            );
            nativeSoundMap.current.set(id, sound);
          } catch {}
        })
      )
    ).catch(() => {});

    return () => {
      nativeSoundMap.current.forEach((s) => { try { s.unloadAsync(); } catch {} });
      nativeSoundMap.current.clear();
    };
  }, [isWeb]);

  // Apply nature volume to nature sounds only
  useEffect(() => {
    if (!isWeb) {
      nativeSoundMap.current.forEach((sound, id) => {
        if (NATURE_IDS.has(id)) try { sound.setVolumeAsync(natureVolume); } catch {}
      });
    }
    if (isWeb && natureGainRef.current && audioCtxRef.current) {
      natureGainRef.current.gain.setTargetAtTime(natureVolume, audioCtxRef.current.currentTime, 0.05);
    }
  }, [natureVolume, isWeb]);

  // Apply music volume to music sounds only
  useEffect(() => {
    if (!isWeb) {
      nativeSoundMap.current.forEach((sound, id) => {
        if (!NATURE_IDS.has(id)) try { sound.setVolumeAsync(musicVolume); } catch {}
      });
    }
    if (isWeb && musicGainRef.current && audioCtxRef.current) {
      musicGainRef.current.gain.setTargetAtTime(musicVolume, audioCtxRef.current.currentTime, 0.05);
    }
  }, [musicVolume, isWeb]);

  async function ensureCtx(): Promise<{ ctx: AudioContext; natureG: GainNode; musicG: GainNode } | null> {
    if (!isWeb) return null;
    const Ctx = getAudioCtxClass();
    if (!Ctx) return null;
    if (!audioCtxRef.current) {
      const ctx = new Ctx();
      audioCtxRef.current = ctx;
      const breathG = ctx.createGain();
      breathG.gain.value = 1;
      breathG.connect(ctx.destination);
      breathGainRef.current = breathG;
      const natG = ctx.createGain();
      natG.gain.value = natureVolume;
      natG.connect(breathG);
      natureGainRef.current = natG;
      const musG = ctx.createGain();
      musG.gain.value = musicVolume;
      musG.connect(breathG);
      musicGainRef.current = musG;
    }
    if (audioCtxRef.current.state === "suspended") {
      await audioCtxRef.current.resume();
    }
    return {
      ctx: audioCtxRef.current,
      natureG: natureGainRef.current!,
      musicG: musicGainRef.current!,
    };
  }

  async function playNative(id: SoundId) {
    try {
      let sound = nativeSoundMap.current.get(id);
      // Fallback: load on demand if pre-load hasn't completed yet
      if (!sound) {
        const { sound: s } = await Audio.Sound.createAsync(
          NATIVE_ASSETS[id],
          { isLooping: true, volume: 0.8, shouldPlay: false }
        );
        nativeSoundMap.current.set(id, s);
        sound = s;
      }
      const vol = NATURE_IDS.has(id) ? natureVolume : musicVolume;
      await sound.setVolumeAsync(vol);
      await sound.setPositionAsync(0);
      await sound.playAsync();
    } catch (e) {
      console.warn("[Sleep] Native audio error:", e);
      setActiveSounds((prev) => { const n = new Set(prev); n.delete(id); return n; });
    }
  }

  async function stopNative(id: SoundId) {
    const sound = nativeSoundMap.current.get(id);
    if (!sound) return;
    try {
      await sound.pauseAsync();
      await sound.setPositionAsync(0);
    } catch {}
    // Sound stays loaded in nativeSoundMap for instant re-play
  }

  function toggleSound(id: SoundId) {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (activeSounds.has(id)) {
      setActiveSounds((prev) => { const n = new Set(prev); n.delete(id); return n; });
      if (isWeb) {
        handleMap.current.get(id)?.cleanup();
        handleMap.current.delete(id);
      } else {
        stopNative(id);
      }
    } else {
      setActiveSounds((prev) => new Set([...prev, id]));
      if (isWeb) {
        ensureCtx().then((result) => {
          if (!result) return;
          const dest = NATURE_IDS.has(id) ? result.natureG : result.musicG;
          const handle = buildSound(result.ctx, id, dest);
          handleMap.current.set(id, handle);
        });
      } else {
        playNative(id);
      }
    }
  }

  // Breathing swell loop
  function runBreathSwell() {
    if (!breathGainRef.current || !audioCtxRef.current) return;
    const g = breathGainRef.current;
    const t = audioCtxRef.current.currentTime;
    g.gain.cancelScheduledValues(t);
    g.gain.setValueAtTime(g.gain.value, t);
    g.gain.linearRampToValueAtTime(1.0, t + HALF_CYCLE / 1000);
    breathSwellRef.current = setTimeout(() => {
      if (!breathGainRef.current || !audioCtxRef.current) return;
      const t2 = audioCtxRef.current.currentTime;
      breathGainRef.current.gain.cancelScheduledValues(t2);
      breathGainRef.current.gain.setValueAtTime(breathGainRef.current.gain.value, t2);
      breathGainRef.current.gain.linearRampToValueAtTime(0.65, t2 + HALF_CYCLE / 1000);
      breathSwellRef.current = setTimeout(runBreathSwell, HALF_CYCLE);
    }, HALF_CYCLE);
  }

  const startBreath = useCallback(async () => {
    setBreathRunning(true);
    setBreathPhase("in");
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(breathAnim, { toValue: 1, duration: HALF_CYCLE, useNativeDriver: true }),
        Animated.timing(breathAnim, { toValue: 0, duration: HALF_CYCLE, useNativeDriver: true }),
      ])
    );
    loop.start();
    breathLoop.current = loop;
    phaseRef.current = setInterval(() => setBreathPhase((p) => p === "in" ? "out" : "in"), HALF_CYCLE);
    if (isWeb) {
      const result = await ensureCtx();
      if (result) runBreathSwell();
    }
  }, [breathAnim, isWeb]);

  const stopBreath = useCallback(() => {
    setBreathRunning(false);
    breathLoop.current?.stop();
    breathAnim.setValue(0);
    if (phaseRef.current) clearInterval(phaseRef.current);
    if (breathSwellRef.current) clearTimeout(breathSwellRef.current);
    if (breathGainRef.current && audioCtxRef.current) {
      breathGainRef.current.gain.setTargetAtTime(1, audioCtxRef.current.currentTime, 0.1);
    }
  }, [breathAnim]);

  useEffect(() => {
    return () => {
      stopBreath();
      handleMap.current.forEach((h) => h.cleanup());
      audioCtxRef.current?.close();
      // Native sounds are managed by the pre-load effect (unloaded on unmount there)
    };
  }, [stopBreath]);

  const circleScale   = breathAnim.interpolate({ inputRange: [0, 1], outputRange: [0.62, 1.0] });
  const circleOpacity = breathAnim.interpolate({ inputRange: [0, 1], outputRange: [0.45, 1.0] });
  const ringScale     = breathAnim.interpolate({ inputRange: [0, 1], outputRange: [0.82, 1.22] });
  const ringOpacity   = breathAnim.interpolate({ inputRange: [0, 1], outputRange: [0.12, 0.45] });

  function handlePreSleepSave() {
    const { mindState, gratitude, release, bodyCheck, intention } = preSleepForm;
    if (!mindState && !gratitude && !release && !bodyCheck && !intention) return;
    addSleepEntry({ bedtime: "", hoursSlept: "", refreshed: 5, thoughts: release, intention });
    const parts: string[] = [];
    if (mindState) parts.push(`State of mind: ${mindState}`);
    if (gratitude) parts.push(`Gratitude: ${gratitude}`);
    if (release)   parts.push(`Releasing: ${release}`);
    if (bodyCheck) parts.push(`Body tension: ${bodyCheck}`);
    if (intention) parts.push(`Tonight's intention: ${intention}`);
    const dateStr = new Date().toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
    addJournalEntry(`Pre-sleep reflection · ${dateStr}`, parts.join("\n\n"));
    setPreSleepForm({ mindState: "", gratitude: "", release: "", bodyCheck: "", intention: "" });
    setPreSleepSaved(true);
    setReflectionExpanded(false);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setTimeout(() => setPreSleepSaved(false), 3200);
  }

  function handleAfterSleepSave() {
    const { sleepQuality, dreams, morningBody, morningMood, todayFocus } = afterSleepForm;
    if (!sleepQuality && !dreams && !morningBody && !morningMood && !todayFocus) return;
    const parts: string[] = [];
    if (sleepQuality) parts.push(`Sleep quality: ${sleepQuality}`);
    if (dreams)       parts.push(`Dreams: ${dreams}`);
    if (morningBody)  parts.push(`Body this morning: ${morningBody}`);
    if (morningMood)  parts.push(`Morning mood: ${morningMood}`);
    if (todayFocus)   parts.push(`Today's focus: ${todayFocus}`);
    const dateStr = new Date().toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
    addJournalEntry(`After-sleep reflection · ${dateStr}`, parts.join("\n\n"));
    setAfterSleepForm({ sleepQuality: "", dreams: "", morningBody: "", morningMood: "", todayFocus: "" });
    setAfterSleepSaved(true);
    setReflectionExpanded(false);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setTimeout(() => setAfterSleepSaved(false), 3200);
  }

  const hasNatureActive = [...activeSounds].some((id) => NATURE_IDS.has(id));
  const hasMusicActive  = [...activeSounds].some((id) => !NATURE_IDS.has(id));
  const visibleSounds = soundTab === "nature" ? NATURE : MUSIC;
  const activeSoundCount = activeSounds.size;
  const activeSoundEntries = [...activeSounds]
    .map((id) => [...NATURE, ...MUSIC].find((sound) => sound.id === id))
    .filter((sound): sound is { id: SoundId; label: string; emoji: string } => Boolean(sound));
  const activeSoundLabel = activeSoundCount === 0
    ? "Nothing playing"
    : activeSoundCount === 1
      ? `${activeSoundEntries[0]?.emoji ?? ""} ${activeSoundEntries[0]?.label ?? "1 sound playing"}`.trim()
      : activeSoundCount === 2
        ? `${activeSoundEntries.map((sound) => `${sound.emoji} ${sound.label}`).join(" + ")}`
        : `${activeSoundCount} sounds playing`;
  const reflectionPrompts = reflectionTab === "pre" ? SLEEP_PROMPTS : AFTER_SLEEP_PROMPTS;
  const reflectionSaved = reflectionTab === "pre" ? preSleepSaved : afterSleepSaved;

  function stopAll() {
    if (isWeb) {
      handleMap.current.forEach((h) => h.cleanup());
      handleMap.current.clear();
    } else {
      // Pause all active sounds — keep them loaded for instant re-play
      activeSounds.forEach((id) => {
        const sound = nativeSoundMap.current.get(id);
        if (sound) try { sound.pauseAsync(); sound.setPositionAsync(0); } catch {}
      });
    }
    setActiveSounds(new Set());
  }

  // Sleep timer options (null = Off)
  const TIMER_OPTIONS: (number | null)[] = [null, 5, 10, 20, 30, 60];

  function selectTimer(mins: number | null) {
    // Clear existing interval
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    setSleepTimerMins(mins);
    if (mins === null) {
      setTimerSecsLeft(null);
      return;
    }
    const totalSecs = mins * 60;
    setTimerSecsLeft(totalSecs);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    timerIntervalRef.current = setInterval(() => {
      setTimerSecsLeft((prev) => {
        if (prev === null || prev <= 1) {
          clearInterval(timerIntervalRef.current!);
          timerIntervalRef.current = null;
          // Stop all sounds when timer fires
          stopAll();
          setSleepTimerMins(null);
          return null;
        }
        return prev - 1;
      });
    }, 1000);
  }

  // Clean up timer on unmount
  useEffect(() => {
    return () => {
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    };
  }, []);

  function formatCountdown(secs: number): string {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${String(s).padStart(2, "0")}`;
  }

  function keepPromptVisible() {
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 220);
  }

  return (
    <KeyboardAvoidingView
      style={[styles.screenWrapper, { backgroundColor: colors.background }]}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      keyboardVerticalOffset={Platform.OS === "ios" ? 0 : 18}
    >
      <GlowOrb color={colors.primary} visible={activeSounds.size > 0} centerY={orbCenterY} />
      <ScrollView
        ref={scrollRef}
        style={styles.screen}
        contentContainerStyle={[
          styles.content,
          { paddingTop: topPad + 16, paddingBottom: bottomPad + 120 },
        ]}
        showsVerticalScrollIndicator={false}
        keyboardDismissMode="interactive"
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        scrollEventThrottle={16}
        onScroll={(e) => {
          scrollOffsetY.current = e.nativeEvent.contentOffset.y;
          if (activeSoundsRef.current.size > 0) computeOrbY(activeSoundsRef.current);
        }}
      >
      <Text style={[styles.title, { color: colors.foreground, fontFamily: "Inter_700Bold" }]}>
        Sleep
      </Text>

      {/* ── Breathing Pacer ─────────────────────────────────── */}
      <View style={[styles.section, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.sectionLabel, { color: colors.foreground, fontFamily: "Inter_600SemiBold" }]}>
          Breathing Pacer · 5.5 BPM
        </Text>
        <Text style={[styles.sectionSub, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
          Breathe slowly with the pulse — 5.5 seconds in, 5.5 seconds out.
        </Text>

        <View style={styles.breathCenter}>
          <Animated.View
            style={[
              styles.breathRing,
              {
                borderColor: colors.primary,
                opacity: breathRunning ? ringOpacity : 0.12,
                transform: [{ scale: breathRunning ? ringScale : 0.88 }],
              },
            ]}
          />
          <Animated.View
            style={[
              styles.breathCircle,
              {
                backgroundColor: colors.primary,
                opacity: breathRunning ? circleOpacity : 0.35,
                transform: [{ scale: breathRunning ? circleScale : 0.68 }],
              },
            ]}
          >
            <Text style={[styles.breathLabel, { color: "#fff", fontFamily: "Inter_600SemiBold" }]}>
              {breathRunning ? (breathPhase === "in" ? "Breathe in" : "Breathe out") : "Start"}
            </Text>
          </Animated.View>
        </View>

        <Pressable
          onPress={breathRunning ? stopBreath : startBreath}
          style={({ pressed }) => [
            styles.breathBtn,
            {
              backgroundColor: breathRunning ? colors.muted : colors.primary,
              opacity: pressed ? 0.8 : 1,
            },
          ]}
        >
          <Text style={[styles.breathBtnText, { color: breathRunning ? colors.mutedForeground : "#fff", fontFamily: "Inter_600SemiBold" }]}>
            {breathRunning ? "Stop" : "Begin"}
          </Text>
        </Pressable>
      </View>

      <View style={[styles.section, styles.sleepOverviewSection, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={styles.heroRow}>
          <View style={styles.heroTextBlock}>
            <Text style={[styles.sectionLabel, { color: colors.foreground, fontFamily: "Inter_600SemiBold" }]}>
              Sleep toolkit
            </Text>
            <Text style={[styles.sectionSub, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
              {activeSoundLabel}. Pick a sound, set a timer, or open a reflection.
            </Text>
          </View>
          <View style={[styles.activeSummaryPill, { backgroundColor: colors.muted, borderColor: colors.border }]}>
            <Text style={[styles.activeSummaryValue, { color: colors.primary, fontFamily: "Inter_700Bold" }]}>
              {activeSoundCount}
            </Text>
            <Text style={[styles.activeSummaryLabel, { color: colors.mutedForeground, fontFamily: "Inter_500Medium" }]}>
              Active
            </Text>
          </View>
        </View>

        <View style={styles.timerRowCompact}>
          {TIMER_OPTIONS.map((mins) => {
            const active = sleepTimerMins === mins;
            return (
              <Pressable
                key={mins ?? "off"}
                onPress={() => selectTimer(mins)}
                style={({ pressed }) => [
                  styles.timerChipCompact,
                  {
                    backgroundColor: active ? colors.primary : colors.muted,
                    borderColor: active ? colors.primary : colors.border,
                    opacity: pressed ? 0.8 : 1,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.timerChipTextCompact,
                    {
                      color: active ? "#fff" : colors.mutedForeground,
                      fontFamily: active ? "Inter_700Bold" : "Inter_500Medium",
                    },
                  ]}
                >
                  {mins === null ? "Off" : `${mins}m`}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View
          style={[styles.soundSectionCompact, { backgroundColor: colors.muted, borderColor: colors.border }]}
          onLayout={(e) => {
            soundSectionLayout.current = { y: e.nativeEvent.layout.y, height: e.nativeEvent.layout.height };
          }}
        >
          <View style={[styles.reflTabBar, styles.soundTabBar, { backgroundColor: colors.background, borderColor: colors.border }]}>
            <Pressable
              onPress={() => setSoundTab("nature")}
              style={[styles.reflTab, soundTab === "nature" && { backgroundColor: colors.card }]}
            >
              <Text style={styles.soundTabEmoji}>🌧</Text>
              <Text style={[styles.reflTabText, { fontFamily: "Inter_600SemiBold", color: soundTab === "nature" ? colors.primary : colors.mutedForeground }]}>
                Nature
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setSoundTab("music")}
              style={[styles.reflTab, soundTab === "music" && { backgroundColor: colors.card }]}
            >
              <Text style={styles.soundTabEmoji}>🎹</Text>
              <Text style={[styles.reflTabText, { fontFamily: "Inter_600SemiBold", color: soundTab === "music" ? colors.primary : colors.mutedForeground }]}>
                Music
              </Text>
            </Pressable>
          </View>

          <View style={styles.soundGridCompact}>
            {visibleSounds.map((s) => {
              const active = activeSounds.has(s.id);
              return (
                <Pressable
                  key={s.id}
                  onPress={() => toggleSound(s.id)}
                  style={({ pressed }) => [
                    styles.soundChipCompact,
                    {
                      backgroundColor: active ? colors.primary + "22" : colors.background,
                      borderColor: active ? colors.primary : colors.border,
                      opacity: pressed ? 0.76 : 1,
                    },
                  ]}
                >
                  <Text style={styles.soundEmoji}>{s.emoji}</Text>
                  <Text
                    style={[
                      styles.soundLabel,
                      { color: active ? colors.primary : colors.mutedForeground, fontFamily: "Inter_500Medium" },
                    ]}
                    numberOfLines={1}
                  >
                    {s.label}
                  </Text>
                  {active ? <View style={[styles.activeDot, { backgroundColor: colors.primary }]} /> : null}
                </Pressable>
              );
            })}
          </View>

          {soundTab === "nature" && hasNatureActive ? (
            <View style={[styles.volumeSection, { borderTopColor: colors.border }]}>
              <Text style={[styles.volumeLabel, { color: colors.mutedForeground, fontFamily: "Inter_500Medium" }]}>
                Nature volume
              </Text>
              <VolumeSlider volume={natureVolume} onVolumeChange={setNatureVolume} />
            </View>
          ) : null}

          {soundTab === "music" && hasMusicActive ? (
            <View style={[styles.volumeSection, { borderTopColor: colors.border }]}>
              <Text style={[styles.volumeLabel, { color: colors.mutedForeground, fontFamily: "Inter_500Medium" }]}>
                Music volume
              </Text>
              <VolumeSlider volume={musicVolume} onVolumeChange={setMusicVolume} />
            </View>
          ) : null}

          {activeSounds.size > 0 ? (
            <Pressable
              onPress={stopAll}
              style={({ pressed }) => [
                styles.stopAllCompact,
                { borderColor: colors.border, opacity: pressed ? 0.72 : 1 },
              ]}
            >
              <Text style={[styles.stopAllText, { color: colors.mutedForeground, fontFamily: "Inter_500Medium" }]}>
                Stop all
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      {/* ── Nature Soundscapes ──────────────────────────────── */}
      {false && (
      <>
      <View
        style={[styles.section, { backgroundColor: colors.card, borderColor: colors.border }]}
        onLayout={(e) => {
          natureSectionLayout.current = { y: e.nativeEvent.layout.y, height: e.nativeEvent.layout.height };
        }}
      >
        <Text style={[styles.sectionLabel, { color: colors.foreground, fontFamily: "Inter_600SemiBold" }]}>
          Nature Soundscapes
        </Text>

        <View style={styles.soundGrid}>
          {NATURE.map((s) => {
            const active = activeSounds.has(s.id);
            return (
              <Pressable
                key={s.id}
                onPress={() => toggleSound(s.id)}
                style={({ pressed }) => [
                  styles.soundChip,
                  {
                    backgroundColor: active ? colors.primary + "22" : colors.muted,
                    borderColor: active ? colors.primary : colors.border,
                    opacity: pressed ? 0.72 : 1,
                  },
                ]}
              >
                <Text style={styles.soundEmoji}>{s.emoji}</Text>
                <Text style={[styles.soundLabel, { color: active ? colors.primary : colors.mutedForeground, fontFamily: "Inter_500Medium" }]}>
                  {s.label}
                </Text>
                {active && <View style={[styles.activeDot, { backgroundColor: colors.primary }]} />}
              </Pressable>
            );
          })}
        </View>

        {hasNatureActive && (
          <View style={[styles.volumeSection, { borderTopColor: colors.border }]}>
            <Text style={[styles.volumeLabel, { color: colors.mutedForeground, fontFamily: "Inter_500Medium" }]}>
              Nature Volume
            </Text>
            <VolumeSlider volume={natureVolume} onVolumeChange={setNatureVolume} />
          </View>
        )}
      </View>

      {/* ── Calm Music ──────────────────────────────────────── */}
      <View
        style={[styles.section, { backgroundColor: colors.card, borderColor: colors.border }]}
        onLayout={(e) => {
          musicSectionLayout.current = { y: e.nativeEvent.layout.y, height: e.nativeEvent.layout.height };
        }}
      >
        <Text style={[styles.sectionLabel, { color: colors.foreground, fontFamily: "Inter_600SemiBold" }]}>
          Calm Music
        </Text>

        <View style={styles.soundGrid}>
          {MUSIC.map((s) => {
            const active = activeSounds.has(s.id);
            return (
              <Pressable
                key={s.id}
                onPress={() => toggleSound(s.id)}
                style={({ pressed }) => [
                  styles.soundChip,
                  {
                    backgroundColor: active ? colors.primary + "22" : colors.muted,
                    borderColor: active ? colors.primary : colors.border,
                    opacity: pressed ? 0.72 : 1,
                  },
                ]}
              >
                <Text style={styles.soundEmoji}>{s.emoji}</Text>
                <Text style={[styles.soundLabel, { color: active ? colors.primary : colors.mutedForeground, fontFamily: "Inter_500Medium" }]}>
                  {s.label}
                </Text>
                {active && <View style={[styles.activeDot, { backgroundColor: colors.primary }]} />}
              </Pressable>
            );
          })}
        </View>

        {hasMusicActive && (
          <View style={[styles.volumeSection, { borderTopColor: colors.border }]}>
            <Text style={[styles.volumeLabel, { color: colors.mutedForeground, fontFamily: "Inter_500Medium" }]}>
              Music Volume
            </Text>
            <VolumeSlider volume={musicVolume} onVolumeChange={setMusicVolume} />
          </View>
        )}

        {activeSounds.size > 0 && (
          <Pressable
            onPress={stopAll}
            style={({ pressed }) => [
              styles.stopAll,
              { borderColor: colors.border, opacity: pressed ? 0.7 : 1 },
            ]}
          >
            <Text style={[styles.stopAllText, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
              Stop all sounds
            </Text>
          </Pressable>
        )}
      </View>

      {/* ── Sleep Timer ──────────────────────────────────────── */}
      <View style={[styles.section, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={styles.timerHeader}>
          <Ionicons name="timer-outline" size={16} color={colors.mutedForeground} />
          <Text style={[styles.sectionLabel, { color: colors.foreground, fontFamily: "Inter_600SemiBold", marginBottom: 0 }]}>
            Sleep Timer
          </Text>
          {timerSecsLeft !== null && (
            <View style={[styles.timerBadge, { backgroundColor: colors.primary + "22" }]}>
              <Text style={[styles.timerBadgeText, { color: colors.primary, fontFamily: "Inter_600SemiBold" }]}>
                {formatCountdown(timerSecsLeft ?? 0)}
              </Text>
            </View>
          )}
        </View>
        <Text style={[styles.sectionSub, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
          Sounds will fade off after the selected time.
        </Text>

        <View style={styles.timerRow}>
          {TIMER_OPTIONS.map((mins) => {
            const active = sleepTimerMins === mins;
            return (
              <Pressable
                key={mins ?? "off"}
                onPress={() => selectTimer(mins)}
                style={({ pressed }) => [
                  styles.timerChip,
                  {
                    backgroundColor: active ? colors.primary : colors.muted,
                    borderColor: active ? colors.primary : colors.border,
                    opacity: pressed ? 0.75 : 1,
                  },
                ]}
              >
                <Text style={[
                  styles.timerChipText,
                  { color: active ? "#fff" : colors.mutedForeground, fontFamily: active ? "Inter_700Bold" : "Inter_500Medium" },
                ]}>
                  {mins === null ? "Off" : `${mins}m`}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      </>
      )}
      {/* ── Sleep Reflections ─────────────────────────────────── */}
      <View style={[styles.section, styles.reflectionSectionCompact, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={styles.reflectionHeader}>
          <View>
            <Text style={[styles.sectionLabel, { color: colors.foreground, fontFamily: "Inter_600SemiBold" }]}>
              Reflections
            </Text>
            <Text style={[styles.sectionSub, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
              Save a quick pre-sleep or morning note when you want it.
            </Text>
          </View>
          <Pressable
            onPress={() => setReflectionExpanded((value) => !value)}
            style={({ pressed }) => [
              styles.expandReflectionBtn,
              { backgroundColor: colors.muted, borderColor: colors.border, opacity: pressed ? 0.8 : 1 },
            ]}
          >
            <Text style={[styles.expandReflectionText, { color: colors.foreground, fontFamily: "Inter_600SemiBold" }]}>
              {reflectionExpanded ? "Hide" : "Open"}
            </Text>
          </Pressable>
        </View>

        {/* Tab bar */}
        <View style={[styles.reflTabBar, { backgroundColor: colors.muted, borderColor: colors.border }]}>
          <Pressable
            onPress={() => setReflectionTab("pre")}
            style={[
              styles.reflTab,
              reflectionTab === "pre" && { backgroundColor: colors.card },
            ]}
          >
            <Ionicons
              name="moon-outline"
              size={14}
              color={reflectionTab === "pre" ? colors.primary : colors.mutedForeground}
            />
            <Text style={[
              styles.reflTabText,
              { fontFamily: "Inter_600SemiBold" },
              { color: reflectionTab === "pre" ? colors.primary : colors.mutedForeground },
            ]}>
              Pre-Sleep
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setReflectionTab("after")}
            style={[
              styles.reflTab,
              reflectionTab === "after" && { backgroundColor: colors.card },
            ]}
          >
            <Ionicons
              name="sunny-outline"
              size={14}
              color={reflectionTab === "after" ? colors.primary : colors.mutedForeground}
            />
            <Text style={[
              styles.reflTabText,
              { fontFamily: "Inter_600SemiBold" },
              { color: reflectionTab === "after" ? colors.primary : colors.mutedForeground },
            ]}>
              Morning
            </Text>
          </Pressable>
        </View>

        {!reflectionExpanded ? (
          <View style={[styles.reflectionPreview, { backgroundColor: colors.muted, borderColor: colors.border }]}>
            <Text style={[styles.promptLabel, { color: colors.foreground, fontFamily: "Inter_500Medium" }]}>
              {reflectionPrompts[0]?.label}
            </Text>
            <Text style={[styles.sectionSub, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
              {reflectionTab === "pre"
                ? "Open this to wind down and save a few thoughts before sleep."
                : "Open this to capture your first morning reflections."}
            </Text>
          </View>
        ) : null}

        {/* Pre-sleep panel */}
        {reflectionExpanded && reflectionTab === "pre" && (
          <>
            <Text style={[styles.sectionSub, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
              Wind down your mind. Answers are saved to your journal.
            </Text>
            {SLEEP_PROMPTS.map((p, index) => (
              <View key={p.key} style={styles.promptRow}>
                <Text style={[styles.promptLabel, { color: colors.foreground, fontFamily: "Inter_500Medium" }]}>
                  {p.label}
                </Text>
                <TextInput
                  style={[
                    styles.promptInput,
                    {
                      backgroundColor: colors.muted,
                      borderColor: preSleepForm[p.key as keyof typeof preSleepForm]
                        ? colors.primary + "55" : colors.border,
                      color: colors.foreground,
                      fontFamily: "Inter_400Regular",
                    },
                  ]}
                  placeholder={p.placeholder}
                  placeholderTextColor={colors.mutedForeground}
                  value={preSleepForm[p.key as keyof typeof preSleepForm]}
                  onFocus={index >= SLEEP_PROMPTS.length - 2 ? keepPromptVisible : undefined}
                  onChangeText={(v) => setPreSleepForm((f) => ({ ...f, [p.key]: v }))}
                  multiline
                  textAlignVertical="top"
                />
              </View>
            ))}
            <Pressable
              onPress={handlePreSleepSave}
              style={({ pressed }) => [
                styles.journalSaveBtn,
                { backgroundColor: colors.primary, opacity: pressed ? 0.8 : 1 },
              ]}
            >
              <Feather name={preSleepSaved ? "check" : "moon"} size={15} color="#fff" />
              <Text style={[styles.journalSaveTxt, { fontFamily: "Inter_600SemiBold" }]}>
                {preSleepSaved ? "Saved — sleep well ✨" : "Save & Wind Down"}
              </Text>
            </Pressable>
          </>
        )}

        {/* After-sleep panel */}
        {reflectionExpanded && reflectionTab === "after" && (
          <>
            <Text style={[styles.sectionSub, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
              Greet your morning. Answers are saved to your journal.
            </Text>
            {AFTER_SLEEP_PROMPTS.map((p, index) => (
              <View key={p.key} style={styles.promptRow}>
                <Text style={[styles.promptLabel, { color: colors.foreground, fontFamily: "Inter_500Medium" }]}>
                  {p.label}
                </Text>
                <TextInput
                  style={[
                    styles.promptInput,
                    {
                      backgroundColor: colors.muted,
                      borderColor: afterSleepForm[p.key as keyof typeof afterSleepForm]
                        ? colors.primary + "55" : colors.border,
                      color: colors.foreground,
                      fontFamily: "Inter_400Regular",
                    },
                  ]}
                  placeholder={p.placeholder}
                  placeholderTextColor={colors.mutedForeground}
                  value={afterSleepForm[p.key as keyof typeof afterSleepForm]}
                  onFocus={index >= AFTER_SLEEP_PROMPTS.length - 2 ? keepPromptVisible : undefined}
                  onChangeText={(v) => setAfterSleepForm((f) => ({ ...f, [p.key]: v }))}
                  multiline
                  textAlignVertical="top"
                />
              </View>
            ))}
            <Pressable
              onPress={handleAfterSleepSave}
              style={({ pressed }) => [
                styles.journalSaveBtn,
                { backgroundColor: colors.primary, opacity: pressed ? 0.8 : 1 },
              ]}
            >
              <Feather name={afterSleepSaved ? "check" : "sun"} size={15} color="#fff" />
              <Text style={[styles.journalSaveTxt, { fontFamily: "Inter_600SemiBold" }]}>
                {afterSleepSaved ? "Saved — have a great day ✨" : "Save & Begin Your Day"}
              </Text>
            </Pressable>
          </>
        )}
      </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const CIRCLE = 136;

const styles = StyleSheet.create({
  screenWrapper: { flex: 1, position: "relative" },
  screen: { flex: 1, backgroundColor: "transparent" },
  content: { paddingHorizontal: 20, gap: 16 },
  title: { fontSize: 28 },
  heroRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  heroTextBlock: { flex: 1, gap: 4 },
  heroSub: { fontSize: 12, lineHeight: 18 },
  activeSummaryPill: {
    minWidth: 72,
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
  },
  activeSummaryValue: { fontSize: 20 },
  activeSummaryLabel: { fontSize: 11 },

  section: { borderRadius: 16, borderWidth: 1, padding: 18, gap: 12 },
  sleepOverviewSection: { paddingTop: 14, paddingBottom: 14 },
  sectionRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  sectionLabel: { fontSize: 15 },
  sectionSub: { fontSize: 12, lineHeight: 18 },
  nativeNote: { fontSize: 12, fontStyle: "italic" },

  breathCenter: { alignItems: "center", justifyContent: "center", height: CIRCLE * 1.18 },
  breathRing: {
    position: "absolute",
    width: CIRCLE * 1.18,
    height: CIRCLE * 1.18,
    borderRadius: (CIRCLE * 1.18) / 2,
    borderWidth: 1.5,
  },
  breathCircle: {
    width: CIRCLE * 0.82,
    height: CIRCLE * 0.82,
    borderRadius: (CIRCLE * 0.82) / 2,
    alignItems: "center",
    justifyContent: "center",
  },
  breathLabel: { fontSize: 13.5, textAlign: "center" },
  breathBtn: { alignSelf: "center", paddingHorizontal: 34, paddingVertical: 10, borderRadius: 24 },
  breathBtnText: { fontSize: 15 },

  soundGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  soundGridCompact: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  soundChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 24,
    borderWidth: 1,
  },
  soundChipCompact: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 18,
    borderWidth: 1,
    maxWidth: "48%",
  },
  soundSectionCompact: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    gap: 10,
  },
  soundHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  soundTabBar: { marginTop: 2 },
  soundTabEmoji: { fontSize: 14 },
  soundEmoji: { fontSize: 16 },
  soundLabel: { fontSize: 13 },
  activeDot: { width: 6, height: 6, borderRadius: 3 },

  volumeSection: { borderTopWidth: 1, paddingTop: 14, gap: 8 },
  volumeLabel: { fontSize: 12, textTransform: "uppercase", letterSpacing: 0.6 },

  sliderWrap: { flexDirection: "row", alignItems: "center", gap: 10 },
  sliderTrackWrap: { flex: 1, height: 36, justifyContent: "center", position: "relative" },
  sliderTrack: { height: 5, borderRadius: 3, overflow: "hidden" },
  sliderFill: { height: "100%", borderRadius: 3 },
  sliderThumb: {
    position: "absolute",
    width: 22,
    height: 22,
    borderRadius: 11,
    top: "50%",
    marginTop: -11,
    elevation: 3,
  },

  stopAll: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    alignSelf: "flex-end",
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  stopAllText: { fontSize: 12 },
  stopAllCompact: {
    alignSelf: "flex-start",
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
  },

  timerHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 4,
  },
  timerBadge: {
    paddingHorizontal: 10,
    paddingVertical: 2,
    borderRadius: 20,
    marginLeft: "auto",
  },
  timerBadgeText: { fontSize: 13 },
  timerRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 6,
  },
  timerChip: {
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: 40,
    borderWidth: 1.5,
  },
  timerChipText: { fontSize: 14 },
  timerRowCompact: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  timerChipCompact: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1.2,
  },
  timerChipTextCompact: { fontSize: 12 },
  miniMeta: { fontSize: 12 },

  promptRow: { gap: 6 },
  promptLabel: { fontSize: 13, lineHeight: 18 },
  promptInput: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    minHeight: 42,
    lineHeight: 19,
  },
  journalSaveBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
    borderRadius: 14,
    marginTop: 4,
  },
  journalSaveTxt: { fontSize: 15, color: "#fff" },
  reflectionSectionCompact: { paddingTop: 14 },
  reflectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  expandReflectionBtn: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  expandReflectionText: { fontSize: 12 },
  reflectionPreview: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 12,
    gap: 6,
  },

  reflTabBar: {
    flexDirection: "row",
    borderRadius: 12,
    borderWidth: 1,
    overflow: "hidden",
    padding: 3,
    gap: 3,
  },
  reflTab: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 9,
    borderRadius: 10,
  },
  reflTabText: { fontSize: 13 },
});
