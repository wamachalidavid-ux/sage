import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import { fetch } from "expo/fetch";
import React, { useCallback, useEffect, useRef, useState, memo } from "react";
import {
  Animated,
  FlatList,
  Image,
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
import { useSage, ChatMessage } from "@/context/SageContext";
import { supabase, supabaseConfigured } from "@/lib/supabase";

const ACCENT = "#63D2AA";
const BG_TOP  = "#080810";
const BG_MID  = "#0e0e1c";
const BG_BOT  = "#0a1018";

const SUGGESTIONS = [
  "I'm feeling anxious today",
  "I need some motivation",
  "Help me reframe a negative thought",
  "I'm struggling to sleep",
  "I feel overwhelmed",
  "I want to practice gratitude",
];

// ─── XSS sanitiser (keeps harmful content away from the API) ─────────────────
function sanitize(s: string): string {
  return s
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "")
    .replace(/javascript:/gi, "")
    .replace(/on\w+\s*=/gi, "")
    .replace(/<iframe/gi, "")
    .replace(/data:text\/html/gi, "")
    .replace(/\s{4,}/g, "   ")
    .trim()
    .slice(0, 1000);
}

function apiUrl(path: string): string {
  const explicit = process.env.EXPO_PUBLIC_API_BASE?.trim().replace(/\/+$/, "");
  const domain = process.env.EXPO_PUBLIC_DOMAIN?.trim();
  const base = explicit || (domain ? `https://${domain}` : "");
  if (!base) return "";

  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  if (base.endsWith("/api") && cleanPath.startsWith("/api/")) {
    return `${base}${cleanPath.slice(4)}`;
  }
  return `${base}${cleanPath}`;
}

async function requestSageReply(messages: { role: "user" | "assistant"; content: string }[], signal: AbortSignal): Promise<string> {
  if (supabaseConfigured) {
    const { data, error } = await supabase.functions.invoke("sage-chat", {
      body: { messages },
    });

    if (error) {
      if (error.message?.includes("non-2xx") || error.message?.includes("FunctionsHttpError")) {
        return "";
      }
      throw new Error(error.message);
    }
    const reply = typeof data?.reply === "string" ? data.reply.trim() : "";
    if (reply) return reply;
    throw new Error("Sage returned an empty response.");
  }

  const url = apiUrl("/api/chat");
  if (!url) return "";

  const res = await fetch(url, {
    method:  "POST",
    headers: { "Content-Type": "application/json" },
    body:    JSON.stringify({ messages }),
    signal,
  });

  const data = await res.json() as { reply?: string; error?: string };
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
  if (data.error) throw new Error(data.error);
  return data.reply?.trim() || "";
}

function fallbackSageReply(text: string): string {
  const lower = text.toLowerCase();
  const opener = "I'm using on-device support mode right now, so I can respond without the Replit backend.";
  if (lower.includes("sleep")) {
    return `${opener}\n\nFor sleep, try this: place one hand on your chest, breathe out longer than you breathe in, and name three things you can let wait until tomorrow.`;
  }
  if (lower.includes("anxious") || lower.includes("overwhelm") || lower.includes("stress")) {
    return `${opener}\n\nHere is a grounding step: notice five things you can see, four you can feel, three you can hear, two you can smell, and one slow breath you can take next.`;
  }
  if (lower.includes("motivat") || lower.includes("stuck")) {
    return `${opener}\n\nLet us make this smaller. Choose one action that takes less than five minutes, do only that, then check how your energy feels.`;
  }
  return `${opener}\n\nA gentle reflection: what is the main feeling under what you wrote, and what would it need from you if you treated it kindly?`;
}

// ─── Animated typing dots ─────────────────────────────────────────────────────
const TypingDots = memo(function TypingDots() {
  const dots = [
    useRef(new Animated.Value(0)).current,
    useRef(new Animated.Value(0)).current,
    useRef(new Animated.Value(0)).current,
  ];

  useEffect(() => {
    const loops = dots.map((anim, i) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(i * 200),
          Animated.timing(anim, { toValue: -5, duration: 280, useNativeDriver: true }),
          Animated.timing(anim, { toValue: 0,  duration: 280, useNativeDriver: true }),
          Animated.delay(500),
        ])
      )
    );
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, []);

  return (
    <View style={td.row}>
      {dots.map((anim, i) => (
        <Animated.View
          key={i}
          style={[td.dot, { transform: [{ translateY: anim }] }]}
        />
      ))}
    </View>
  );
});
const td = StyleSheet.create({
  row: { flexDirection: "row", gap: 5, alignItems: "center", paddingVertical: 4 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: "rgba(255,255,255,0.45)" },
});

// ─── Message bubble ───────────────────────────────────────────────────────────
const Bubble = memo(function Bubble({ msg }: { msg: ChatMessage }) {
  const isUser = msg.role === "user";
  return (
    <View style={[b.row, isUser ? b.userRow : b.sageRow]}>
      {!isUser && (
        <View style={b.avatarWrap}>
          <Image source={require("@/assets/images/sage-logo.png")} style={b.avatarImg} resizeMode="contain" />
        </View>
      )}
      <View
        style={[
          b.bubble,
          isUser
            ? { backgroundColor: ACCENT + "33", borderColor: ACCENT + "55", borderBottomRightRadius: 4 }
            : { backgroundColor: "rgba(255,255,255,0.07)", borderColor: "rgba(255,255,255,0.09)", borderBottomLeftRadius: 4 },
        ]}
      >
        <Text style={b.text}>{msg.content}</Text>
      </View>
    </View>
  );
});
const b = StyleSheet.create({
  row:       { flexDirection: "row", alignItems: "flex-end", gap: 8 },
  userRow:   { justifyContent: "flex-end" },
  sageRow:   { justifyContent: "flex-start" },
  avatarWrap:{ width: 28, height: 28, borderRadius: 14, backgroundColor: "rgba(99,210,170,0.18)", borderWidth: 1, borderColor: "rgba(99,210,170,0.35)", alignItems: "center", justifyContent: "center", flexShrink: 0 },
  avatarImg:  { width: 18, height: 18 },
  bubble:    { maxWidth: "78%", paddingHorizontal: 16, paddingVertical: 11, borderRadius: 18, borderWidth: 1 },
  text:      { color: "rgba(255,255,255,0.92)", fontSize: 14, lineHeight: 23, fontFamily: "Inter_400Regular" },
});

// ─── Stable input bar (memoised so keyboard stays open) ──────────────────────
const ChatInputBar = memo(function ChatInputBar({
  onSend,
  loading,
  bottomPad,
}: {
  onSend: (text: string) => void;
  loading: boolean;
  bottomPad: number;
}) {
  const [val, setVal] = useState("");
  const ref = useRef<TextInput>(null);

  const send = useCallback(() => {
    const clean = sanitize(val);
    if (!clean || loading) return;
    onSend(clean);
    setVal("");
  }, [val, loading, onSend]);

  const canSend = !!val.trim() && !loading;

  return (
    <View
      style={[
        inp.bar,
        { paddingBottom: bottomPad + 12 },
      ]}
    >
      <TextInput
        ref={ref}
        style={inp.input}
        value={val}
        onChangeText={setVal}
        placeholder="Share what's on your mind…"
        placeholderTextColor="rgba(255,255,255,0.3)"
        multiline
        maxLength={1000}
        returnKeyType="default"
      />
      <Pressable
        onPress={send}
        disabled={!canSend}
        style={({ pressed }) => [
          inp.btn,
          { backgroundColor: canSend ? ACCENT : "rgba(255,255,255,0.08)", opacity: pressed ? 0.75 : 1 },
        ]}
      >
        <Feather name="arrow-up" size={18} color={canSend ? "#0a1a0a" : "rgba(255,255,255,0.2)"} />
      </Pressable>
    </View>
  );
});
const inp = StyleSheet.create({
  bar: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.07)",
    backgroundColor: "rgba(8,8,16,0.95)",
  },
  input: {
    flex: 1,
    backgroundColor: "rgba(255,255,255,0.06)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
    color: "#fff",
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    maxHeight: 110,
    lineHeight: 21,
  },
  btn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
});

// ─── Main screen ──────────────────────────────────────────────────────────────
export default function SageScreen() {
  const insets = useSafeAreaInsets();
  const { chatMessages, addChatMessage } = useSage();
  const [loading, setLoading] = useState(false);
  const [error,   setError]   = useState("");
  const [showSuggest, setShowSuggest] = useState(true);
  const flatRef = useRef<FlatList>(null);

  const topPad    = Platform.OS === "web" ? 67 : insets.top;
  const bottomPad = Platform.OS === "ios" ? insets.bottom : 24;

  // Opening message once on mount
  useEffect(() => {
    if (chatMessages.length === 0) {
      addChatMessage(
        "sage",
        "Hi 👋 I'm Sage — your reflection companion. How are you feeling right now? You can tell me anything."
      );
    }
  }, []);

  const scrollDown = useCallback(() => {
    setTimeout(() => flatRef.current?.scrollToEnd({ animated: true }), 80);
  }, []);

  const send = useCallback(async (text: string) => {
    setError("");
    setShowSuggest(false);
    addChatMessage("user", text);
    setLoading(true);
    scrollDown();

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 30_000);

    try {
      const history = [...chatMessages, { id: "", role: "user" as const, content: text, timestamp: Date.now() }]
        .map((m) => ({
          role:    m.role === "sage" ? "assistant" as const : "user" as const,
          content: m.content,
        }));

      const reply = await requestSageReply(history, controller.signal);
      if (!reply) {
        addChatMessage("sage", fallbackSageReply(text));
        return;
      }
      addChatMessage("sage", reply);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "";
      const isAborted = msg === "Aborted" || msg.includes("aborted") || msg.includes("AbortError");
      const isNetwork = msg.includes("Network") || msg.includes("Failed to fetch") || msg.includes("fetch");
      const isFunctionHttp = msg.includes("non-2xx") || msg.includes("FunctionsHttpError");
      setError(
        isAborted
          ? "Taking a bit longer than usual — please try again."
          : isNetwork
          ? "Can't reach Sage right now. Check your connection and try again."
          : isFunctionHttp
          ? ""
          : msg || "Something interrupted our connection. Want to try again?"
      );
      addChatMessage("sage", fallbackSageReply(text));
    } finally {
      clearTimeout(timer);
      setLoading(false);
      scrollDown();
    }
  }, [chatMessages, addChatMessage, scrollDown]);

  const reset = useCallback(() => {
    // Clear messages by reinserting opening
    addChatMessage(
      "sage",
      "Hi 👋 I'm Sage — your reflection companion. How are you feeling right now? You can tell me anything."
    );
    setShowSuggest(true);
    setError("");
  }, [addChatMessage]);

  // Orb pulse animation
  const orbAnim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(orbAnim, { toValue: 1, duration: 2000, useNativeDriver: true }),
        Animated.timing(orbAnim, { toValue: 0, duration: 2000, useNativeDriver: true }),
      ])
    ).start();
  }, []);
  const orbOpacity = orbAnim.interpolate({ inputRange: [0, 1], outputRange: [0.18, 0.38] });

  return (
    <LinearGradient
      colors={[BG_TOP, BG_MID, BG_BOT]}
      locations={[0, 0.55, 1]}
      style={s.root}
    >
      {/* Ambient orb */}
      <Animated.View style={[s.orb, { opacity: orbOpacity }]} pointerEvents="none" />

      <KeyboardAvoidingView
        style={s.flex}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        {/* Header */}
        <View style={[s.header, { paddingTop: topPad + 12 }]}>
          <View style={s.headerLeft}>
            <View style={[s.avatarLg, { borderColor: ACCENT + "55" }]}>
              <Image source={require("@/assets/images/sage-logo.png")} style={s.avatarLgImg} resizeMode="contain" />
            </View>
            <View>
              <Text style={s.headerName}>Sage</Text>
              <View style={s.headerStatusRow}>
                <View style={s.statusDot} />
                <Text style={s.headerSub}>Your AI wellbeing companion</Text>
              </View>
            </View>
          </View>
          <Pressable
            onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); reset(); }}
            style={s.newChatBtn}
          >
            <Text style={s.newChatText}>New chat</Text>
          </Pressable>
        </View>

        {/* Messages */}
        <FlatList
          ref={flatRef}
          data={chatMessages}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => <Bubble msg={item} />}
          contentContainerStyle={s.messages}
          onContentSizeChange={scrollDown}
          showsVerticalScrollIndicator={false}
          ListFooterComponent={
            <>
              {loading && (
                <View style={s.typingRow}>
                  <View style={b.avatarWrap}>
                    <Image source={require("@/assets/images/sage-logo.png")} style={b.avatarImg} resizeMode="contain" />
                  </View>
                  <View style={s.typingBubble}>
                    <TypingDots />
                  </View>
                </View>
              )}

              {!!error && (
                <View style={s.errorBox}>
                  <Text style={s.errorText}>{error}</Text>
                  <Pressable onPress={() => setError("")}>
                    <Text style={s.errorDismiss}>Dismiss</Text>
                  </Pressable>
                </View>
              )}

              {/* Suggestion chips — shown only at the start */}
              {showSuggest && chatMessages.length <= 1 && !loading && (
                <View style={s.suggestWrap}>
                  <Text style={s.suggestLabel}>Or start with a topic</Text>
                  <View style={s.chips}>
                    {SUGGESTIONS.map((sg) => (
                      <Pressable
                        key={sg}
                        onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); send(sg); }}
                        style={({ pressed }) => [s.chip, { opacity: pressed ? 0.7 : 1 }]}
                      >
                        <Text style={s.chipText}>{sg}</Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              )}
            </>
          }
        />

        {/* Input */}
        <ChatInputBar onSend={send} loading={loading} bottomPad={bottomPad} />
      </KeyboardAvoidingView>
    </LinearGradient>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const s = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },

  orb: {
    position: "absolute",
    top: -80,
    right: -60,
    width: 260,
    height: 260,
    borderRadius: 130,
    backgroundColor: ACCENT,
    pointerEvents: "none",
  } as never,

  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(255,255,255,0.07)",
    backgroundColor: "rgba(8,8,16,0.85)",
  },
  headerLeft: { flexDirection: "row", alignItems: "center", gap: 12 },
  avatarLg: {
    width: 46, height: 46, borderRadius: 23,
    backgroundColor: "rgba(99,210,170,0.18)",
    borderWidth: 1,
    alignItems: "center", justifyContent: "center",
  },
  avatarLgImg:     { width: 28, height: 28 },
  headerName:      { fontSize: 17, color: "#fff", fontFamily: "Inter_600SemiBold" },
  headerStatusRow: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 2 },
  statusDot:       { width: 6, height: 6, borderRadius: 3, backgroundColor: ACCENT },
  headerSub:       { fontSize: 11, color: "rgba(255,255,255,0.4)", fontFamily: "Inter_400Regular" },
  newChatBtn: {
    backgroundColor: "rgba(255,255,255,0.05)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.1)",
    borderRadius: 40,
    paddingVertical: 6,
    paddingHorizontal: 13,
  },
  newChatText: { fontSize: 11, color: "rgba(255,255,255,0.4)", fontFamily: "Inter_400Regular" },

  messages: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 8, gap: 13 },

  typingRow:   { flexDirection: "row", gap: 8, alignItems: "flex-end" },
  typingBubble:{
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 18,
    borderBottomLeftRadius: 4,
    backgroundColor: "rgba(255,255,255,0.07)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.09)",
  },

  errorBox: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "rgba(224,123,123,0.12)",
    borderWidth: 1,
    borderColor: "rgba(224,123,123,0.3)",
    borderRadius: 12,
    padding: 12,
    marginTop: 4,
  },
  errorText:    { flex: 1, fontSize: 13, color: "#E07B7B", fontFamily: "Inter_400Regular" },
  errorDismiss: { fontSize: 12, color: "#E07B7B", fontFamily: "Inter_400Regular", textDecorationLine: "underline", marginLeft: 8 },

  suggestWrap:  { marginTop: 12, alignItems: "center", gap: 10 },
  suggestLabel: { fontSize: 10, letterSpacing: 2, color: "rgba(255,255,255,0.3)", fontFamily: "Inter_500Medium", textTransform: "uppercase" },
  chips:        { flexDirection: "row", flexWrap: "wrap", gap: 8, justifyContent: "center" },
  chip: {
    paddingVertical: 7,
    paddingHorizontal: 14,
    backgroundColor: ACCENT + "14",
    borderWidth: 1,
    borderColor: ACCENT + "33",
    borderRadius: 40,
  },
  chipText: { fontSize: 12, color: "rgba(255,255,255,0.65)", fontFamily: "Inter_400Regular" },

});
