import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import { fetch } from "expo/fetch";
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ChatConversation, ChatMessage, useSage } from "@/context/SageContext";
import { supabaseConfigured, supabaseKey, supabaseUrl } from "@/lib/supabase";

const ACCENT = "#63D2AA";
const BG_TOP = "#080810";
const BG_MID = "#0e0e1c";
const BG_BOT = "#0a1018";
const OPENING_MESSAGE = "Hi, I'm Sage - your reflection companion. How are you feeling right now? You can tell me anything.";

const SUGGESTIONS = [
  "I'm feeling anxious today",
  "I need some motivation",
  "Help me reframe a negative thought",
  "I'm struggling to sleep",
  "I feel overwhelmed",
  "I want to practice gratitude",
];

function sanitize(value: string): string {
  return value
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

async function requestSageReply(
  messages: { role: "user" | "assistant"; content: string }[],
  signal: AbortSignal
): Promise<string> {
  if (supabaseConfigured) {
    const response = await fetch(`${supabaseUrl}/functions/v1/sage-chat`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: supabaseKey,
        Authorization: `Bearer ${supabaseKey}`,
      },
      body: JSON.stringify({ messages }),
      signal,
    });

    const data = (await response.json()) as { reply?: string; error?: string };
    if (!response.ok) throw new Error(data.error ?? `HTTP ${response.status}`);
    const reply = typeof data.reply === "string" ? data.reply.trim() : "";
    if (reply) return reply;
    throw new Error("Sage returned an empty response.");
  }

  const url = apiUrl("/api/chat");
  if (!url) return "";

  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages }),
    signal,
  });

  const data = (await response.json()) as { reply?: string; error?: string };
  if (!response.ok) throw new Error(data.error ?? `HTTP ${response.status}`);
  if (data.error) throw new Error(data.error);
  return data.reply?.trim() || "";
}

function fallbackSageReply(text: string): string {
  const lower = text.toLowerCase();
  if (lower.includes("sleep")) {
    return "For sleep, place one hand on your chest, breathe out longer than you breathe in, and name three things that can wait until tomorrow.";
  }
  if (lower.includes("anxious") || lower.includes("overwhelm") || lower.includes("stress")) {
    return "Try this grounding step: notice five things you can see, four you can feel, three you can hear, two you can smell, and one slow breath you can take next.";
  }
  if (lower.includes("motivat") || lower.includes("stuck")) {
    return "Let's make this smaller. Choose one action that takes less than five minutes, do only that, then check how your energy feels.";
  }
  return "A gentle reflection: what is the main feeling under what you wrote, and what would it need from you if you treated it kindly?";
}

function conversationPreview(conversation: ChatConversation): string {
  const latestUser = [...conversation.messages].reverse().find((message) => message.role === "user");
  const latestMessage = latestUser ?? conversation.messages[conversation.messages.length - 1];
  if (!latestMessage?.content) return "New chat";
  const clean = latestMessage.content.replace(/\s+/g, " ").trim();
  return clean.length > 48 ? `${clean.slice(0, 48).trim()}...` : clean;
}

function conversationDateLabel(value: string): string {
  const date = new Date(value);
  const now = new Date();
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  return sameDay
    ? date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })
    : date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

const TypingDots = memo(function TypingDots() {
  const dots = [
    useRef(new Animated.Value(0)).current,
    useRef(new Animated.Value(0)).current,
    useRef(new Animated.Value(0)).current,
  ];

  useEffect(() => {
    const loops = dots.map((anim, index) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(index * 200),
          Animated.timing(anim, { toValue: -5, duration: 280, useNativeDriver: true }),
          Animated.timing(anim, { toValue: 0, duration: 280, useNativeDriver: true }),
          Animated.delay(500),
        ])
      )
    );
    loops.forEach((loop) => loop.start());
    return () => loops.forEach((loop) => loop.stop());
  }, [dots]);

  return (
    <View style={typingStyles.row}>
      {dots.map((anim, index) => (
        <Animated.View
          key={index}
          style={[typingStyles.dot, { transform: [{ translateY: anim }] }]}
        />
      ))}
    </View>
  );
});

const typingStyles = StyleSheet.create({
  row: { flexDirection: "row", gap: 5, alignItems: "center", paddingVertical: 4 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: "rgba(255,255,255,0.45)" },
});

const Bubble = memo(function Bubble({ msg }: { msg: ChatMessage }) {
  const isUser = msg.role === "user";
  return (
    <View style={[bubbleStyles.row, isUser ? bubbleStyles.userRow : bubbleStyles.sageRow]}>
      {!isUser && (
        <View style={bubbleStyles.avatarWrap}>
          <Image source={require("@/assets/images/sage-logo.png")} style={bubbleStyles.avatarImg} resizeMode="contain" />
        </View>
      )}
      <View
        style={[
          bubbleStyles.bubble,
          isUser
            ? {
                backgroundColor: `${ACCENT}33`,
                borderColor: `${ACCENT}55`,
                borderBottomRightRadius: 4,
              }
            : {
                backgroundColor: "rgba(255,255,255,0.07)",
                borderColor: "rgba(255,255,255,0.09)",
                borderBottomLeftRadius: 4,
              },
        ]}
      >
        <Text style={bubbleStyles.text}>{msg.content}</Text>
      </View>
    </View>
  );
});

const bubbleStyles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "flex-end", gap: 8 },
  userRow: { justifyContent: "flex-end" },
  sageRow: { justifyContent: "flex-start" },
  avatarWrap: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "rgba(99,210,170,0.18)",
    borderWidth: 1,
    borderColor: "rgba(99,210,170,0.35)",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  avatarImg: { width: 18, height: 18 },
  bubble: {
    maxWidth: "78%",
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 18,
    borderWidth: 1,
  },
  text: {
    color: "rgba(255,255,255,0.92)",
    fontSize: 14,
    lineHeight: 23,
    fontFamily: "Inter_400Regular",
  },
});

const ConversationRow = memo(function ConversationRow({
  conversation,
  active,
  onPress,
}: {
  conversation: ChatConversation;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        historyStyles.item,
        active && historyStyles.itemActive,
        { opacity: pressed ? 0.8 : 1 },
      ]}
    >
      <View style={historyStyles.itemTop}>
        <Text numberOfLines={1} style={historyStyles.itemTitle}>
          {conversation.title}
        </Text>
        <Text style={historyStyles.itemTime}>{conversationDateLabel(conversation.updatedAt)}</Text>
      </View>
      <Text numberOfLines={2} style={historyStyles.itemPreview}>
        {conversationPreview(conversation)}
      </Text>
    </Pressable>
  );
});

const historyStyles = StyleSheet.create({
  item: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
    backgroundColor: "rgba(255,255,255,0.03)",
    gap: 6,
  },
  itemActive: {
    borderColor: `${ACCENT}55`,
    backgroundColor: `${ACCENT}10`,
  },
  itemTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  itemTitle: {
    flex: 1,
    color: "#fff",
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
  },
  itemTime: {
    color: "rgba(255,255,255,0.35)",
    fontSize: 11,
    fontFamily: "Inter_400Regular",
  },
  itemPreview: {
    color: "rgba(255,255,255,0.55)",
    fontSize: 12,
    lineHeight: 18,
    fontFamily: "Inter_400Regular",
  },
});

const ChatInputBar = memo(function ChatInputBar({
  onSend,
  loading,
  bottomPad,
}: {
  onSend: (text: string) => void;
  loading: boolean;
  bottomPad: number;
}) {
  const [value, setValue] = useState("");
  const inputRef = useRef<TextInput>(null);

  const send = useCallback(() => {
    const clean = sanitize(value);
    if (!clean || loading) return;
    onSend(clean);
    setValue("");
  }, [value, loading, onSend]);

  const canSend = !!value.trim() && !loading;

  return (
    <View style={[inputStyles.bar, { paddingBottom: bottomPad + 12 }]}>
      <TextInput
        ref={inputRef}
        style={inputStyles.input}
        value={value}
        onChangeText={setValue}
        placeholder="Share what's on your mind..."
        placeholderTextColor="rgba(255,255,255,0.3)"
        multiline
        maxLength={1000}
        returnKeyType="default"
      />
      <Pressable
        onPress={send}
        disabled={!canSend}
        style={({ pressed }) => [
          inputStyles.btn,
          { backgroundColor: canSend ? ACCENT : "rgba(255,255,255,0.08)", opacity: pressed ? 0.75 : 1 },
        ]}
      >
        <Feather name="arrow-up" size={18} color={canSend ? "#0a1a0a" : "rgba(255,255,255,0.2)"} />
      </Pressable>
    </View>
  );
});

const inputStyles = StyleSheet.create({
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

export default function SageScreen() {
  const insets = useSafeAreaInsets();
  const {
    chatMessages,
    chatConversations,
    activeChatId,
    addChatMessage,
    startNewChat,
    openChatConversation,
  } = useSage();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showSuggest, setShowSuggest] = useState(true);
  const [historyOpen, setHistoryOpen] = useState(false);
  const flatRef = useRef<FlatList<ChatMessage>>(null);

  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const bottomPad = Platform.OS === "ios" ? insets.bottom : 24;
  const activeConversation = useMemo(
    () => chatConversations.find((conversation) => conversation.id === activeChatId) ?? null,
    [activeChatId, chatConversations]
  );

  useEffect(() => {
    if (activeChatId && chatMessages.length === 0) {
      addChatMessage("sage", OPENING_MESSAGE, activeChatId);
    }
  }, [activeChatId, chatMessages.length, addChatMessage]);

  useEffect(() => {
    setShowSuggest(chatMessages.length <= 1);
    setError("");
  }, [activeChatId, chatMessages.length]);

  const scrollDown = useCallback(() => {
    setTimeout(() => flatRef.current?.scrollToEnd({ animated: true }), 80);
  }, []);

  const send = useCallback(
    async (text: string) => {
      if (!activeChatId) return;
      setError("");
      setShowSuggest(false);
      addChatMessage("user", text, activeChatId);
      setLoading(true);
      scrollDown();

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 30_000);

      try {
        const history = [...chatMessages, { id: "", role: "user" as const, content: text, timestamp: Date.now() }]
          .map((message) => ({
            role: message.role === "sage" ? ("assistant" as const) : ("user" as const),
            content: message.content,
          }));

        const reply = await requestSageReply(history, controller.signal);
        if (!reply) {
          addChatMessage("sage", fallbackSageReply(text), activeChatId);
          return;
        }
        addChatMessage("sage", reply, activeChatId);
      } catch (e) {
        const message = e instanceof Error ? e.message : "";
        const isAborted = message === "Aborted" || message.includes("aborted") || message.includes("AbortError");
        const isNetwork = message.includes("Network") || message.includes("Failed to fetch") || message.includes("fetch");
        setError(
          isAborted
            ? "Taking a bit longer than usual - please try again."
            : isNetwork
            ? "Can't reach Sage right now. Check your connection and try again."
            : message || "Something interrupted our connection. Want to try again?"
        );
        addChatMessage("sage", fallbackSageReply(text), activeChatId);
      } finally {
        clearTimeout(timer);
        setLoading(false);
        scrollDown();
      }
    },
    [activeChatId, chatMessages, addChatMessage, scrollDown]
  );

  const handleNewChat = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    startNewChat();
    setShowSuggest(true);
    setError("");
    setHistoryOpen(false);
  }, [startNewChat]);

  const handleSelectConversation = useCallback(
    (conversationId: string) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      openChatConversation(conversationId);
      setHistoryOpen(false);
    },
    [openChatConversation]
  );

  const orbAnim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(orbAnim, { toValue: 1, duration: 2000, useNativeDriver: true }),
        Animated.timing(orbAnim, { toValue: 0, duration: 2000, useNativeDriver: true }),
      ])
    ).start();
  }, [orbAnim]);
  const orbOpacity = orbAnim.interpolate({ inputRange: [0, 1], outputRange: [0.18, 0.38] });

  return (
    <LinearGradient colors={[BG_TOP, BG_MID, BG_BOT]} locations={[0, 0.55, 1]} style={styles.root}>
      <Animated.View style={[styles.orb, { opacity: orbOpacity }]} pointerEvents="none" />

      <Modal
        visible={historyOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setHistoryOpen(false)}
      >
        <Pressable style={styles.historyBackdrop} onPress={() => setHistoryOpen(false)}>
          <Pressable style={styles.historySheet} onPress={() => undefined}>
            <View style={styles.historyHeader}>
              <Text style={styles.historyTitle}>Chats</Text>
              <Pressable
                onPress={handleNewChat}
                disabled={loading}
                style={({ pressed }) => [{ opacity: pressed || loading ? 0.75 : 1 }]}
              >
                <Text style={styles.historyNew}>New chat</Text>
              </Pressable>
            </View>
            <FlatList
              data={chatConversations}
              keyExtractor={(item) => item.id}
              contentContainerStyle={styles.historyList}
              renderItem={({ item }) => (
                <ConversationRow
                  conversation={item}
                  active={item.id === activeConversation?.id}
                  onPress={() => handleSelectConversation(item.id)}
                />
              )}
            />
          </Pressable>
        </Pressable>
      </Modal>

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : "height"}>
        <View style={[styles.header, { paddingTop: topPad + 12 }]}>
          <View style={styles.headerLeft}>
            <View style={[styles.avatarLg, { borderColor: `${ACCENT}55` }]}>
              <Image source={require("@/assets/images/sage-logo.png")} style={styles.avatarLgImg} resizeMode="contain" />
            </View>
            <View style={styles.headerMeta}>
              <Text style={styles.headerName}>Sage</Text>
              <View style={styles.headerStatusRow}>
                <View style={styles.statusDot} />
                <Text numberOfLines={1} style={styles.headerSub}>
                  {activeConversation?.title ?? "New chat"}
                </Text>
              </View>
            </View>
          </View>

          <View style={styles.headerActions}>
            <Pressable
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                setHistoryOpen(true);
              }}
              disabled={loading}
              style={({ pressed }) => [
                styles.iconBtn,
                { opacity: pressed || loading ? 0.75 : 1 },
              ]}
            >
              <Feather name="clock" size={15} color="rgba(255,255,255,0.68)" />
            </Pressable>
            <Pressable
              onPress={handleNewChat}
              disabled={loading}
              style={({ pressed }) => [
                styles.newChatBtn,
                { opacity: pressed || loading ? 0.75 : 1 },
              ]}
            >
              <Text style={styles.newChatText}>New chat</Text>
            </Pressable>
          </View>
        </View>

        <FlatList
          ref={flatRef}
          key={activeConversation?.id ?? "empty-chat"}
          data={chatMessages}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => <Bubble msg={item} />}
          contentContainerStyle={styles.messages}
          onContentSizeChange={scrollDown}
          showsVerticalScrollIndicator={false}
          ListFooterComponent={
            <>
              {loading && (
                <View style={styles.typingRow}>
                  <View style={bubbleStyles.avatarWrap}>
                    <Image source={require("@/assets/images/sage-logo.png")} style={bubbleStyles.avatarImg} resizeMode="contain" />
                  </View>
                  <View style={styles.typingBubble}>
                    <TypingDots />
                  </View>
                </View>
              )}

              {!!error && (
                <View style={styles.errorBox}>
                  <Text style={styles.errorText}>{error}</Text>
                  <Pressable onPress={() => setError("")}>
                    <Text style={styles.errorDismiss}>Dismiss</Text>
                  </Pressable>
                </View>
              )}

              {showSuggest && chatMessages.length <= 1 && !loading && (
                <View style={styles.suggestWrap}>
                  <Text style={styles.suggestLabel}>Or start with a topic</Text>
                  <View style={styles.chips}>
                    {SUGGESTIONS.map((suggestion) => (
                      <Pressable
                        key={suggestion}
                        onPress={() => {
                          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                          send(suggestion);
                        }}
                        style={({ pressed }) => [styles.chip, { opacity: pressed ? 0.7 : 1 }]}
                      >
                        <Text style={styles.chipText}>{suggestion}</Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              )}
            </>
          }
        />

        <ChatInputBar onSend={send} loading={loading} bottomPad={bottomPad} />
      </KeyboardAvoidingView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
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
  historyBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.55)",
    justifyContent: "flex-start",
    paddingTop: Platform.OS === "web" ? 80 : 92,
    paddingHorizontal: 16,
  },
  historySheet: {
    maxHeight: "72%",
    borderRadius: 22,
    backgroundColor: "rgba(10,10,18,0.97)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 8,
  },
  historyHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 4,
    paddingBottom: 12,
  },
  historyTitle: {
    color: "#fff",
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
  },
  historyNew: {
    color: ACCENT,
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
  },
  historyList: {
    gap: 10,
    paddingBottom: 10,
  },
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
  headerLeft: { flexDirection: "row", alignItems: "center", gap: 12, flex: 1 },
  headerMeta: { flex: 1 },
  avatarLg: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: "rgba(99,210,170,0.18)",
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarLgImg: { width: 28, height: 28 },
  headerName: { fontSize: 17, color: "#fff", fontFamily: "Inter_600SemiBold" },
  headerStatusRow: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 2 },
  statusDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: ACCENT },
  headerSub: {
    flex: 1,
    fontSize: 11,
    color: "rgba(255,255,255,0.4)",
    fontFamily: "Inter_400Regular",
  },
  headerActions: { flexDirection: "row", alignItems: "center", gap: 8 },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.05)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.1)",
  },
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
  typingRow: { flexDirection: "row", gap: 8, alignItems: "flex-end" },
  typingBubble: {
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
  errorText: {
    flex: 1,
    fontSize: 13,
    color: "#E07B7B",
    fontFamily: "Inter_400Regular",
  },
  errorDismiss: {
    fontSize: 12,
    color: "#E07B7B",
    fontFamily: "Inter_400Regular",
    textDecorationLine: "underline",
    marginLeft: 8,
  },
  suggestWrap: { marginTop: 12, alignItems: "center", gap: 10 },
  suggestLabel: {
    fontSize: 10,
    letterSpacing: 2,
    color: "rgba(255,255,255,0.3)",
    fontFamily: "Inter_500Medium",
    textTransform: "uppercase",
  },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, justifyContent: "center" },
  chip: {
    paddingVertical: 7,
    paddingHorizontal: 14,
    backgroundColor: `${ACCENT}14`,
    borderWidth: 1,
    borderColor: `${ACCENT}33`,
    borderRadius: 40,
  },
  chipText: {
    fontSize: 12,
    color: "rgba(255,255,255,0.65)",
    fontFamily: "Inter_400Regular",
  },
});
